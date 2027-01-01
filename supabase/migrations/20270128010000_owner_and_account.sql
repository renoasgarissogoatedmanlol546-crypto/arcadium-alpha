-- Duplicate chances in packs, XP gifts of any size, all items in one gift, taking single cosmetics or the pass away, the Account page,
-- and what happens to a moderator who tries to ban the owner. See SOCIAL.md and COSMETICS.md.

/* ---------- packs: the more you own of a rarity, the likelier a duplicate ---------- */
-- For each rarity: the highest chance of a duplicate in percent, and how the chance grows (1: evenly, more: late, less: early). The owner changes them under Content.
insert into public.settings (key, value) values ('pack_odds', '[[80, 1], [78, 1.1], [75, 1.2], [72, 1.3], [68, 1.4], [65, 1.5]]');
-- What one pack can hold for this player, split into new and owned, and the chance of a duplicate.
create function public.pack_pool(save jsonb, rarity integer, out fresh text[], out had text[], out dup numeric)
language plpgsql stable set search_path = '' as $$
declare o jsonb := (select s.value -> pack_pool.rarity from public.settings s where s.key = 'pack_odds'); mine jsonb := case when jsonb_typeof(save -> 'own') = 'array' then save -> 'own' else '[]'::jsonb end;
begin
  select coalesce(array_agg(p.item) filter (where not mine ? c.item), '{}'), coalesce(array_agg(p.item) filter (where mine ? c.item), '{}') into fresh, had
    from public.pack_items p join public.catalog c on c.item = 'w:' || p.item and c.enabled where p.rarity = pack_pool.rarity and public.can_wear(save, c.body);
  -- Only a player who owns everything can get nothing but duplicates: then there is nothing else in the pack.
  dup := case when cardinality(had) = 0 then 0 when cardinality(fresh) = 0 then 1
    else coalesce((o ->> 0)::numeric, 75) / 100 * power(cardinality(had)::numeric / (cardinality(had) + cardinality(fresh)), coalesce((o ->> 1)::numeric, 1)) end;
end $$;
create function public.pack_draw(fresh text[], had text[], dup numeric) returns text
language sql volatile set search_path = '' as $$
  select case when random() < dup then had[1 + floor(random() * cardinality(had))::integer] else fresh[1 + floor(random() * cardinality(fresh))::integer] end
$$;
create or replace function public.pack_pick(save jsonb, rarity integer) returns text
language sql volatile set search_path = '' as $$ select public.pack_draw(p.fresh, p.had, p.dup) from public.pack_pool(save, rarity) p $$;
-- Opens packs on paper: the same pool and the same draw, but nobody pays and nobody gets anything. who: a real collection, else owned percent of the items at random.
create function public.owner_pack_test(rarity integer, tries integer default 1000, owned numeric default 50, who uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s jsonb; p record; t timestamptz; res jsonb;
begin
  perform public.need_owner();
  if rarity not between 0 and 5 or tries not between 1 and 20000 or owned not between 0 and 100 or least(rarity, tries, owned) is null then raise exception 'odd amount' using errcode = 'P0001'; end if;
  if who is not null then s := public.save_of(who); if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  else
    select * into p from public.pack_pool('{}', rarity);
    s := jsonb_build_object('own', coalesce((select jsonb_agg('w:' || x.item) from (select i.item, row_number() over (order by random()) n from unnest(p.fresh) i (item)) x where x.n <= round(cardinality(p.fresh) * owned / 100)), '[]'));
  end if;
  select * into p from public.pack_pool(s, rarity);
  with d as materialized (select public.pack_draw(p.fresh, p.had, p.dup) item from generate_series(1, tries)), n as (select i.item, (select count(*) from d where d.item = i.item) n from unnest(p.fresh || p.had) i (item))
  select jsonb_build_object('items', cardinality(p.fresh) + cardinality(p.had), 'owned', cardinality(p.had), 'chance', round(p.dup, 4), 'tries', tries, 'dups', (select count(*) from d where d.item = any (p.had)), 'outside', (select count(*) from d where d.item is null or not d.item = any (p.fresh || p.had)),
    'new_least', (select min(n.n) from n where n.item = any (p.fresh)), 'new_most', (select max(n.n) from n where n.item = any (p.fresh)), 'dup_least', (select min(n.n) from n where n.item = any (p.had)), 'dup_most', (select max(n.n) from n where n.item = any (p.had))) into res;
  return res;
end $$;

/* ---------- XP of any size ---------- */
-- The level of a player with a quintillion XP does not fit into an integer.
drop function public.level_of(numeric);
create function public.level_of(xp numeric) returns bigint
language sql immutable set search_path = '' as $$ select (case when xp < 585 then 1 + floor(sqrt(greatest(0, xp) / 65)) else 4 + floor((xp - 585) / 400) end)::bigint $$;
alter table public.owner_log add column by_id uuid default auth.uid() references auth.users (id) on delete set null;
create index owner_log_by on public.owner_log (by_id);

do $patch$
declare p record; def text;
begin
  for p in select * from (values
    ('owner_set', $a$when 'weekend_off' then$a$, $b$when 'pack_odds' then case when jsonb_typeof(v) = 'array' then jsonb_array_length(v) = 6 and not exists (select 1 from jsonb_array_elements(v) e where not coalesce(case when jsonb_typeof(e) = 'array' then jsonb_array_length(e) = 2 and (e ->> 0)::numeric between 0 and 95 and (e ->> 1)::numeric between .5 and 3 end, false)) else false end when 'weekend_off' then$b$),
    -- A browser number is only exact up to about nine quadrillion, so XP also travels as text.
    ('purse', $a$'xp', floor(public.num(d.data -> 'xp')),$a$, $b$'xp', floor(public.num(d.data -> 'xp')), 'xp_text', floor(public.num(d.data -> 'xp'))::text,$b$),
    ('card', $a$jsonb_build_object('xp', xp,$a$, $b$jsonb_build_object('xp', xp, 'xp_text', floor(xp)::text,$b$),
    ('owner_player', $a$'own', coalesce(s -> 'own', '[]'),$a$, $b$'exact', jsonb_build_object('arc', floor(public.num(s -> 'arc'))::text, 'xp', floor(public.num(s -> 'xp'))::text, 'gems', coalesce((select w.gems from public.wallets w where w.player_id = who), 0)::text), 'own', coalesce(s -> 'own', '[]'),$b$),
    ('owner_gift', $a$greatest(arc, gems) > 999999999999999999 or xp > 100000000 or$a$, $b$greatest(arc, gems, xp) > 999999999999999999 or$b$),
    -- Up to here the level is a number every browser shows exactly.
    ('owner_gift', $a$  if arc + gems + xp + n$a$, $b$  if public.num(s -> 'xp') + xp > 3600000000000000000 then raise exception 'xp is full' using errcode = 'P0001'; end if;
  if arc + gems + xp + n$b$),
    ('owner_gift', $a$gave := jsonb_build_object('arc', arc, 'gems', gems, 'xp', xp,$a$, $b$gave := jsonb_build_object('arc', arc::text, 'gems', gems::text, 'xp', xp::text,$b$),
    ('owner_gift', $a$'who', who, 'gave', gave);$a$, $b$'who', who, 'gave', gave, 'xp_was', floor(public.num(s -> 'xp'))::text, 'xp_now', floor(public.num(s -> 'xp') + xp)::text);$b$),
    ('owner_gift', $a$gave || jsonb_build_object('message', words));
  return res;$a$, $b$gave || jsonb_build_object('message', words, 'result', 'delivered') || case when xp > 0 then jsonb_build_object('xp_before', res -> 'xp_was', 'xp_after', res -> 'xp_now') else '{}' end);
  return res;$b$),
    ('owner_history', $a$'name', case when l.target is not null then public.name_of(l.target) end$a$, $b$'name', case when l.target is not null then public.name_of(l.target) end, 'by', case when l.by_id is not null then public.name_of(l.by_id) end$b$),
    -- A moderator who tries to ban the owner. The functions of the owner refuse everybody else anyway; this is only about what it costs to try.
    ('mod_act', $a$where q.id = report for update;$a$, $b$where q.id = report for update;
  if act = 'ban' and public.tried_owner(r.target) then return false; end if;$b$),
    ('owner_status', $a$declare me uuid := public.need_owner();$a$, $b$declare me uuid;$b$),
    ('owner_status', $a$  if who = me then$a$, $b$  if state = 'banned' and public.tried_owner(who) then return false; end if;
  me := public.need_owner();
  if who = me then$b$),
    ('owner_ban_devices', $a$  perform public.need_owner();$a$, $b$  if public.tried_owner(who) then return null; end if;
  perform public.need_owner();$b$)
  ) v (fn, old, new) loop
    select pg_get_functiondef(f.oid) into strict def from pg_proc f where f.pronamespace = 'public'::regnamespace and f.proname = p.fn;
    if position(p.old in def) = 0 then raise exception 'unexpected text in %: %', p.fn, p.old; end if;
    execute replace(def, p.old, p.new);
  end loop;
end $patch$;

/* ---------- a moderator who tries to ban the owner ---------- */
-- True when an active moderator tried it. Every browser they used is banned for good, except one the owner uses too, and their rights are paused. The owner's account is never touched.
create function public.tried_owner(who uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); dev uuid; n integer := 0;
begin
  if me is null or me = who or not exists (select 1 from public.site_owner o where o.user_id = who) or not exists (select 1 from public.moderators m where m.player_id = me and m.state = 'active') then return false; end if;
  for dev in select q.device from public.devices q where q.player = me and not exists (select 1 from public.devices x where x.device = q.device and x.player = who) order by q.device loop
    perform pg_advisory_xact_lock(hashtextextended(dev::text, 72052));
    update public.device_bans q set ended_at = case when q.until < now() then q.until else now() end, end_reason = 'Replaced by a new decision' where q.device = dev and q.ended_at is null;
    insert into public.device_bans (device, kind, reason) values (dev, 'ban', 'You tried to ban the owner of ARCADIUM.');
    perform public.device_sign_out(dev);
    insert into public.device_log (device, player, what, note) values (dev, me, 'ban', 'Tried to ban the owner (permanent)');
    n := n + 1;
  end loop;
  update public.moderators m set state = 'paused', changed_at = now() where m.player_id = me;
  update public.reports q set assigned = null, claimed_at = null, state = case when q.state = 'reviewing' then 'await_mod' else q.state end where q.assigned = me and q.closed_at is null;
  update public.appeals a set assigned = null where a.assigned = me and a.closed_at is null;
  perform public.mod_note(me, 'moderator', 'tried to ban the owner', null, who, '', null, jsonb_build_object('devices', n));
  perform public.owner_note('tried to ban the owner', me, jsonb_build_object('devices banned for good', n, 'moderator rights', 'paused'));
  perform public.tell(who, 'guard', jsonb_build_object('from', me, 'name', public.name_of(me), 'devices', n));
  return true;
end $$;

/* ---------- every item in one gift ---------- */
-- Without a request this only counts. It adds what is missing and never touches what is there, so a second time adds nothing. What only the owner can have and what is switched off is left out.
create function public.owner_grant_all(who uuid, request uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; own jsonb; was public.receipts; fresh text[]; info jsonb; res jsonb; note bigint; gave jsonb;
begin
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  if request is not null then select * into was from public.receipts r where r.id = request; if found then return was.result; end if; end if;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  own := case when jsonb_typeof(s -> 'own') = 'array' then s -> 'own' else '[]'::jsonb end;
  select coalesce(array_agg(c.item order by c.slot, c.rarity, c.item), '{}') into fresh from public.catalog c where c.enabled and not c.owner_only and not own ? c.item;
  info := jsonb_build_object('who', who, 'new', cardinality(fresh), 'total', (select count(*) from public.catalog c where c.enabled and not c.owner_only), 'left_owner', (select count(*) from public.catalog c where c.owner_only), 'left_off', (select count(*) from public.catalog c where not c.enabled and not c.owner_only),
    'slots', (select jsonb_agg(x order by x.slot) from (select c.slot, count(*) total, count(*) filter (where not own ? c.item) new from public.catalog c where c.enabled and not c.owner_only group by c.slot) x),
    'rarities', (select jsonb_agg(x order by x.rarity) from (select c.rarity, count(*) total, count(*) filter (where not own ? c.item) new from public.catalog c where c.enabled and not c.owner_only group by c.rarity) x));
  if request is null then return info; end if;
  if cardinality(fresh) = 0 then raise exception 'they have all' using errcode = 'P0001'; end if;
  update public.docs d set data = s || jsonb_build_object('own', own || to_jsonb(fresh)) || public.save_at(s) where d.path = 'saves/' || who;
  -- Read back, so the answer says what is really there now.
  res := info || jsonb_build_object('id', request, 'kind', 'owner_all', 'missing', (select count(*) from public.catalog c where c.enabled and not c.owner_only and not public.save_of(who) -> 'own' ? c.item));
  if (res ->> 'missing')::integer > 0 then raise exception 'not all arrived' using errcode = 'P0001'; end if;
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_all', res);
  gave := jsonb_build_object('arc', '0', 'gems', '0', 'xp', '0', 'premium', false, 'items', '[]'::jsonb, 'packs', '{}'::jsonb, 'all', cardinality(fresh));
  insert into public.inbox (player_id, kind, data) values (who, 'gift_owner', gave || '{"message": ""}') returning id into note;
  insert into public.owner_gifts (id, recipient, gave, message, inbox) values (request, who, gave, '', note);
  perform public.owner_note('all game items granted', who, jsonb_build_object('items added', cardinality(fresh), 'items in the game', res -> 'total', 'result', 'complete'));
  return res;
end $$;

/* ---------- take away: also single cosmetics and the Arcadium Pass ---------- */
drop function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text, boolean, text, numeric);
create function public.owner_take(request uuid, who uuid, arc bigint default 0, gems bigint default 0, xp bigint default 0, why text default '', reason text default '', looks boolean default false, ban text default '', hours numeric default null, items text[] default '{}', pass boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid; s jsonb; own jsonb; was public.receipts; res jsonb; took jsonb; have numeric; had_gems bigint; line text; gone text[] := '{}'; pid uuid; had_pass boolean := false;
  note text := left(trim(regexp_replace(coalesce(why, ''), '[[:cntrl:]]+', ' ', 'g')), 500);
begin
  if coalesce(ban, '') <> '' and public.tried_owner(who) then return null; end if;
  me := public.need_owner();
  arc := coalesce(arc, 0); gems := coalesce(gems, 0); xp := coalesce(xp, 0); reason := coalesce(nullif(reason, ''), 'Another reason'); items := coalesce(items, '{}'); pass := coalesce(pass, false);
  if request is null or least(arc, gems, xp) < 0 or cardinality(items) > 2000 or (greatest(arc, gems, xp, cardinality(items)) = 0 and looks is not true and not pass) then raise exception 'odd amount' using errcode = 'P0001'; end if;
  if reason <> all (array['Added by mistake', 'Technical error', 'Account correction', 'You asked for it', 'Using a bug', 'Cheating or unfair play', 'Misuse of trades or gifts', 'Breaking the Community Guidelines', 'Another reason'])
    or (reason = 'Another reason' and char_length(note) < 3) then raise exception 'say why' using errcode = 'P0001'; end if;
  -- A mistake or a wish of the player is no reason for a ban.
  if coalesce(ban, '') not in ('', 'temp', 'ever') or (ban = 'temp' and hours is null) then raise exception 'odd date' using errcode = 'P0001'; end if;
  if ban <> '' and reason = any (array['Added by mistake', 'Technical error', 'Account correction', 'You asked for it']) then raise exception 'say why' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  select * into was from public.receipts r where r.id = request;
  if found then return was.result; end if;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  own := case when jsonb_typeof(s -> 'own') = 'array' then s -> 'own' else '[]'::jsonb end;
  had_gems := coalesce((select w.gems from public.wallets w where w.player_id = who for update), 0);
  arc := least(arc, floor(public.num(s -> 'arc'))); xp := least(xp, floor(public.num(s -> 'xp'))); gems := least(gems, had_gems);
  -- A reset leaves cars and motorcycles. What only the owner can have always stays.
  select coalesce(array_agg(c.item order by c.rarity desc, c.name), '{}') into gone from public.catalog c where own ? c.item and not c.owner_only and (c.item = any (items) or (looks and c.slot not in ('car', 'bike')));
  -- Only when it was chosen itself, never along with a cosmetic. The collected pass rewards stay.
  if pass then delete from public.pass_owners p where p.player_id = who; had_pass := found; end if;
  if greatest(arc, gems, xp, cardinality(gone)) <= 0 and not had_pass then raise exception 'nothing to take' using errcode = 'P0001'; end if;
  have := public.num(s -> 'arc') - arc; took := jsonb_build_object('arc', arc, 'gems', gems, 'xp', xp); line := left(reason || case when note = '' then '' else ': ' || note end, 140);
  res := jsonb_build_object('id', request, 'kind', 'owner_take', 'who', who, 'took', took, 'taken', jsonb_build_object('arc', arc::text, 'gems', gems::text, 'xp', xp::text), 'items', to_jsonb(gone), 'pass', had_pass, 'ban', coalesce(ban, ''));
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_take', res);
  -- What is taken is gone with every spare copy.
  perform public.swap_items(who, s || jsonb_build_object('arc', have, 'xp', public.num(s -> 'xp') - xp, 'dup', case when jsonb_typeof(s -> 'dup') = 'object' then (s -> 'dup') - gone else '{}'::jsonb end)
    || case when s ->> 'title' = any (gone) then '{"title": ""}'::jsonb else '{}' end || case when s ->> 'av' = any (gone) then '{"av": "🙂"}'::jsonb else '{}' end || case when s ->> 'car' = any (gone) then '{"car": "starter"}'::jsonb else '{}' end || case when s ->> 'bike' = any (gone) then '{"bike": "b0"}'::jsonb else '{}' end
    || case when looks or 'w:' || (s -> 'pend' ->> 'item') = any (gone) then '{"pend": {}}'::jsonb else '{}' end || case when had_pass then '{"prem": false}'::jsonb else '{}' end, gone, '{}');
  update public.docs d set data = d.data || jsonb_build_object('money', have) || (select jsonb_build_object('wear', coalesce(q.data -> 'wear', '{}'), 'av', coalesce(q.data -> 'av', '""')) from public.docs q where q.path = 'saves/' || who) where d.path = 'players/' || who;   -- the leaderboard, also while they are away
  perform public.book('owner_grant', 'ARC', 'player:' || who, 'system', arc, request, null, line);
  perform public.add_gems(who, -gems, 'owner_grant', line);
  perform public.owner_note('take', who, took || jsonb_build_object('why', line, 'result', 'removed') || case when cardinality(gone) > 0 then jsonb_build_object('cosmetics', cardinality(gone)) else '{}' end || case when cardinality(gone) between 1 and 20 then jsonb_build_object('items', to_jsonb(gone)) else '{}' end || case when had_pass then '{"Arcadium Pass": "removed"}'::jsonb else '{}' end);
  -- In the same transaction, so there is never only half of it.
  if ban <> '' then pid := public.punish(who, 'ban', case when ban = 'temp' then hours end, case when reason = 'Another reason' then note else reason end, null, me, 'owner'); end if;
  -- had and taken are text: a browser number is only exact up to about nine quadrillion.
  perform public.tell(who, 'grant', jsonb_build_object('arc', -arc, 'gems', -gems, 'xp', -xp, 'why', note, 'reason', reason, 'case', request, 'name', s ->> 'name', 'items', to_jsonb(gone), 'all', looks is true, 'pass', had_pass, 'penalty', pid,
    'had', jsonb_build_object('arc', floor(public.num(s -> 'arc'))::text, 'gems', had_gems::text, 'xp', floor(public.num(s -> 'xp'))::text, 'items', (select count(*) from public.catalog c where own ? c.item)::text), 'taken', jsonb_build_object('arc', arc::text, 'gems', gems::text, 'xp', xp::text)));
  return res;
end $$;

/* ---------- gifts that wait, with what is inside ---------- */
create function public.gifts_waiting() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object('n', (select count(*) from public.gifts g where g.recipient = me and g.opened_at is null),
    'list', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'from', g.sender, 'official', g.batch is not null, 'name', case when g.batch is not null then 'ARCADIUM' else public.name_of(g.sender) end, 'username', case when g.batch is null then (select p.username from public.profiles p where p.id = g.sender) end, 'what', g.what, 'ref', g.ref, 'message', g.message, 'at', g.at) order by g.at, g.id)
      from (select * from public.gifts q where q.recipient = me and q.opened_at is null order by q.at, q.id limit 60) g), '[]'),
    'bundles', coalesce((select jsonb_agg(to_jsonb(b)) from public.bundles b where b.id in (select g.ref from public.gifts g where g.recipient = me and g.opened_at is null and g.what = 'bundle')), '[]'));
end $$;

/* ---------- the Account page ---------- */
create function public.account_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return (select jsonb_build_object('name', public.name_of(me), 'username', p.username, 'code', p.code, 'joined', p.created_at, 'guest', u.email_confirmed_at is null, 'standing', public.standing(me), 'limits', jsonb_array_length(coalesce(public.bars_now(me), '[]')),
      'pass', (select o.created_at from public.pass_owners o where o.player_id = me), 'claims', (select count(*) from public.pass_claims c where c.player_id = me), 'packs', (select count(*) from public.receipts r where r.player_id = me and r.kind = 'pack'),
      'games', (select count(*) from public.game_runs g where g.player_id = me and g.finished_at is not null), 'gifts', (select count(*) from public.gifts g where g.recipient = me and g.opened_at is null), 'devices', (select count(*) from auth.sessions s where s.user_id = me))
    from public.profiles p join auth.users u on u.id = p.id where p.id = me);
end $$;
-- What happened on the own account: receipts, and what others did. Large numbers leave as text.
create function public.my_activity(show text default 'all', page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'kind', x.kind, 'd', x.d || jsonb_strip_nulls(jsonb_build_object('arc', nullif(floor(public.num(x.d -> 'arc')), 0)::text, 'xp', nullif(floor(public.num(x.d -> 'xp')), 0)::text, 'gems', nullif(floor(public.num(x.d -> 'gems')), 0)::text))) order by x.at desc)
    from (select * from (
        select r.created_at at, r.kind, r.result - array['bal', 'wallet', 'list', 'notes'] || case when r.sold then '{"sold": true}'::jsonb else '{}' end d from public.receipts r where r.player_id = me and r.kind not in ('owner_gift', 'owner_take', 'owner_all') and not (r.kind = 'owner_grant' and not r.result ? 'claim')
        union all
        select i.at, i.kind, case when i.data ? 'taken' then i.data || (i.data -> 'taken') else i.data end from public.inbox i where i.player_id = me and i.kind in ('gift_owner', 'grant', 'item', 'trade_done')
      ) a where case show when 'packs' then a.kind = 'pack' when 'buys' then a.kind in ('buy', 'buy_all', 'premium', 'gems', 'gift', 'sell') or (a.kind = 'pack' and public.num(a.d -> 'price') > 0) when 'gifts' then a.kind in ('gift_open', 'gift_owner', 'gift', 'item')
          when 'xp' then coalesce(a.d ->> 'xp', '0') not in ('0', '') when 'items' then a.kind in ('pack', 'buy', 'item') or (jsonb_typeof(a.d -> 'items') = 'array' and a.d -> 'items' <> '[]') or a.d ? 'all' else true end
      order by a.at desc limit 20 offset greatest(page, 0) * 20) x), '[]');
end $$;

/* ---------- access ---------- */
do $$ declare f text; begin
  foreach f in array array['pack_pool(jsonb, integer)', 'pack_draw(text[], text[], numeric)', 'level_of(numeric)', 'tried_owner(uuid)'] loop execute 'revoke execute on function public.' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['owner_pack_test(integer, integer, numeric, uuid)', 'owner_grant_all(uuid, uuid)', 'owner_take(uuid, uuid, bigint, bigint, bigint, text, text, boolean, text, numeric, text[], boolean)', 'gifts_waiting()', 'account_state()', 'my_activity(text, integer)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

select public.ship_update('2027-01-packs-gifts-account', $u${"title": "Better packs, gifts and a new Account page", "summary": "Packs show only what you won, gifts announce themselves, and your Account page has everything in one place.", "kind": "normal", "cats": ["features", "improvements", "cosmetics"],
  "body": [
    {"cat": "features", "title": "New", "items": [{"t": "Gift notices", "d": "When a gift arrives, you see who sent it, what it is and how rare it is. Open it right there. If several are waiting, open them all with one button.", "star": true}, {"t": "A new Account page", "d": "Your level, your pass, your security, your settings and everything that happened on your account, sorted into clear sections.", "star": true}, {"t": "Account history", "d": "Look up your packs, purchases, gifts, XP and cosmetics."}]},
    {"cat": "cosmetics", "title": "Packs", "items": [{"t": "Only the item you won", "d": "After a pack opens, the item is shown on a plain figure without anything you are wearing."}, {"t": "Something new is more likely", "d": "The less you own of a rarity, the better your chance of something new. Every pack shows your chance before you open it."}]},
    {"cat": "improvements", "title": "Better", "items": [{"t": "Level colors everywhere", "d": "The color of your level now also shows on profiles and next to your friends."}]}
  ]}$u$);
