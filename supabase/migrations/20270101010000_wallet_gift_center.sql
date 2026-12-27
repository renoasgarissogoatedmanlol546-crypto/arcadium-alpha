-- Balances the page can trust, the owner's ARC claim, the Gift Center, and rankings without the owner. See SOCIAL.md.

/* ---------- every answer carries the real balance ---------- */
-- Internal: what this player has right now. The page shows these numbers and never works out its own.
create function public.purse(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('bal', jsonb_build_object('arc', coalesce((select floor(public.num(d.data -> 'arc')) from public.docs d where d.path = 'saves/' || who), 0),
    'gems', coalesce((select w.gems from public.wallets w where w.player_id = who), 0)))
$$;
create or replace function public.shop_begin(request uuid, out uid uuid, out save jsonb, out balance numeric, out own jsonb, out answer jsonb)
language plpgsql set search_path = '' as $$
declare r public.receipts;
begin
  uid := public.need_player();
  if request is null then raise exception 'no request id' using errcode = 'P0001'; end if;
  select d.data into save from public.docs d where d.path = 'saves/' || uid for update;
  select * into r from public.receipts x where x.id = request;
  if found then
    if r.player_id <> uid then raise exception 'not your request' using errcode = '42501'; end if;
    answer := r.result || public.purse(uid);
    return;
  end if;
  if save is null then raise exception 'no save' using errcode = 'P0001'; end if;
  balance := case when jsonb_typeof(save -> 'arc') = 'number' then (save ->> 'arc')::numeric else 0 end;
  own := case when jsonb_typeof(save -> 'own') = 'array' then save -> 'own' else '[]'::jsonb end;
end $$;
create or replace function public.shop_finish(request uuid, uid uuid, save jsonb, patch jsonb, kind text, result jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare answer jsonb := result || jsonb_build_object('id', request, 'kind', kind); diff bigint := 0;
begin
  if patch ? 'arc' then
    if (patch ->> 'arc')::numeric < 0 then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
    diff := floor((patch ->> 'arc')::numeric) - floor(case when jsonb_typeof(save -> 'arc') = 'number' then (save ->> 'arc')::numeric else 0 end);
  end if;
  insert into public.receipts (id, player_id, kind, result) values (request, uid, kind, answer);
  update public.docs d set data = save || patch || public.save_at(save) where d.path = 'saves/' || uid;
  if diff < 0 then perform public.book(kind, 'ARC', 'player:' || uid, 'treasury', -diff, request, result ->> 'item', result ->> 'why'); end if;
  if diff > 0 then perform public.book(kind, 'ARC', 'system', 'player:' || uid, diff, request, result ->> 'item', result ->> 'why'); end if;
  return answer || public.purse(uid);   -- not stored: a repeated request gets the balance of that moment
end $$;
create or replace function public.find_receipt(request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.result || public.purse(r.player_id) from public.receipts r where r.id = request and r.player_id = auth.uid()
$$;
-- Also with every sign of life, so the page corrects itself after a lost connection.
create or replace function public.beat(playing text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); st public.player_status;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into st from public.player_status p where p.player_id = me;
  if public.standing(me) <> 'active' then return jsonb_build_object('state', st.state, 'until', st.until, 'reason', st.reason); end if;
  perform public.need_player();
  insert into public.presence (player_id, playing) values (me, case when exists (select 1 from public.game_rules g where g.game = beat.playing) then beat.playing else '' end)
    on conflict (player_id) do update set seen_at = now(), playing = excluded.playing;
  insert into public.activity (player_id, day) values (me, public.utc_day(now())) on conflict do nothing;
  -- Being online means the messages have arrived.
  insert into public.chats (player_id, friend_id, got) select me, q.sender, max(q.n) from public.messages q where q.recipient = me group by q.sender
    on conflict (player_id, friend_id) do update set got = excluded.got where public.chats.got < excluded.got;
  return public.purse(me) || jsonb_build_object('state', 'active', 'now', now(), 'owner', public.is_owner(),
    'unread', (select count(*) from public.messages q left join public.chats c on c.player_id = me and c.friend_id = q.sender where q.recipient = me and q.n > coalesce(c.read, 0)),
    'asks', (select count(*) from public.friendships f where me in (f.a, f.b) and f.state = 'pending' and f.asked_by <> me),
    'friends', (select count(*) from public.friendships f where me in (f.a, f.b) and f.state = 'friends'),
    'inbox', coalesce((select jsonb_agg(to_jsonb(i) - 'player_id' order by i.id) from (select * from public.inbox b where b.player_id = me and not b.seen order by b.id desc limit 20) i), '[]'));
end $$;

/* ---------- the owner's own ARC ---------- */
-- The amount is fixed here. The same request pays once, a new press is a new request.
create function public.owner_claim(request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; amount constant bigint := 100000;
begin
  perform public.need_owner();
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  perform public.owner_note('claim', s.uid, jsonb_build_object('arc', amount));
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance + amount), 'owner_grant', jsonb_build_object('claim', amount, 'why', 'Owner claim'));
end $$;
-- As before, with room for any amount and safe against the same request arriving twice at once.
create or replace function public.owner_grant(request uuid, who uuid, arc bigint, gems bigint, why text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; was public.receipts; have numeric; total bigint; res jsonb;
begin
  arc := coalesce(arc, 0); gems := coalesce(gems, 0);
  if request is null or (arc = 0 and gems = 0) or abs(arc) > 1000000000000 or abs(gems) > 1000000000000 then raise exception 'odd amount' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  select * into was from public.receipts r where r.id = request;   -- after the lock, so two copies of one request cannot both pass
  if found then return was.result; end if;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  have := public.num(s -> 'arc') + arc;
  if have < 0 then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  res := jsonb_build_object('id', request, 'kind', 'owner_grant', 'who', who, 'arc', arc, 'gems', gems);
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_grant', res);
  if arc <> 0 then
    update public.docs d set data = s || jsonb_build_object('arc', have) || public.save_at(s) where d.path = 'saves/' || who;
    perform public.book('owner_grant', 'ARC', case when arc > 0 then 'system' else 'player:' || who end, case when arc > 0 then 'player:' || who else 'system' end, abs(arc), request, null, left(why, 100));
  end if;
  total := public.add_gems(who, gems, 'owner_grant', left(coalesce(why, ''), 100));
  perform public.owner_note('grant', who, jsonb_build_object('arc', arc, 'gems', gems, 'why', left(why, 100)));
  perform public.tell(who, 'grant', jsonb_build_object('arc', arc, 'gems', gems, 'why', left(coalesce(why, ''), 100)));
  return res || jsonb_build_object('arc_now', floor(have), 'gems_now', total);
end $$;

/* ---------- Gift Center ---------- */
create table public.owner_gifts (
  id uuid primary key, at timestamptz not null default now(), recipient uuid not null references auth.users (id) on delete cascade,
  gave jsonb not null, message text not null default '', inbox bigint   -- inbox: the notice, which knows if it was seen
);
create index owner_gifts_at on public.owner_gifts (at desc);
create index owner_gifts_recipient on public.owner_gifts (recipient, at desc);
-- Packs wait under Friends, Gifts, like packs from friends. batch says which owner gift they belong to.
alter table public.gifts add column batch uuid references public.owner_gifts (id) on delete set null;
create index gifts_batch on public.gifts (batch) where batch is not null;
alter table public.gifts drop constraint gifts_check;   -- the owner may give a pack to the owner. gift_send still needs a friend

-- gift: {"arc": 0, "gems": 0, "xp": 0, "premium": false, "items": ["w:long"], "packs": {"5": 2}}. All of it arrives, or nothing.
create function public.owner_gift(request uuid, who uuid, gift jsonb, message text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; own jsonb; was public.receipts; res jsonb; gave jsonb; note bigint;
  arc bigint; gems bigint; xp bigint; prem boolean; items text[]; packs jsonb; n integer; words text := left(trim(regexp_replace(coalesce(message, ''), '[[:cntrl:]]+', ' ', 'g')), 140);
begin
  if request is null then raise exception 'no request id' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  select * into was from public.receipts r where r.id = request;
  if found then return was.result; end if;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  begin
    arc := coalesce((gift ->> 'arc')::bigint, 0); gems := coalesce((gift ->> 'gems')::bigint, 0); xp := coalesce((gift ->> 'xp')::bigint, 0); prem := coalesce((gift ->> 'premium')::boolean, false);
    select coalesce(array_agg(distinct x), '{}') into items from jsonb_array_elements_text(coalesce(gift -> 'items', '[]')) x;
    select coalesce(jsonb_object_agg(e.key, e.value::integer), '{}'), coalesce(sum(e.value::integer), 0) into packs, n from jsonb_each_text(coalesce(gift -> 'packs', '{}')) e where e.value::integer <> 0;
  exception when others then raise exception 'odd amount' using errcode = 'P0001'; end;
  if least(arc, gems, xp) < 0 or greatest(arc, gems) > 1000000000000 or xp > 100000000 or n > 50 or cardinality(items) > 200
    or exists (select 1 from jsonb_each_text(packs) e where e.value::integer < 0 or not exists (select 1 from public.pack_prices p where p.rarity::text = e.key)) then raise exception 'odd amount' using errcode = 'P0001'; end if;
  if arc + gems + xp + n + cardinality(items) = 0 and not prem then raise exception 'empty gift' using errcode = 'P0001'; end if;
  if exists (select 1 from unnest(items) x where not exists (select 1 from public.catalog c where c.item = x)) then raise exception 'no such item' using errcode = 'P0001'; end if;
  own := case when jsonb_typeof(s -> 'own') = 'array' then s -> 'own' else '[]'::jsonb end;
  if own ?| items or (prem and exists (select 1 from public.pass_owners p where p.player_id = who)) then raise exception 'they have it' using errcode = 'P0001'; end if;

  gave := jsonb_build_object('arc', arc, 'gems', gems, 'xp', xp, 'premium', prem, 'items', to_jsonb(items), 'packs', packs);
  res := jsonb_build_object('id', request, 'kind', 'owner_gift', 'who', who, 'gave', gave);
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_gift', res);
  update public.docs d set data = s || jsonb_build_object('arc', public.num(s -> 'arc') + arc, 'xp', public.num(s -> 'xp') + xp, 'own', own || to_jsonb(items)) || case when prem then '{"prem":true}'::jsonb else '{}'::jsonb end || public.save_at(s) where d.path = 'saves/' || who;
  if prem then insert into public.pass_owners (player_id) values (who); end if;
  perform public.book('owner_grant', 'ARC', 'system', 'player:' || who, arc, request, null, 'Gift');
  perform public.add_gems(who, gems, 'owner_grant', 'Gift');
  insert into public.inbox (player_id, kind, data) values (who, 'gift_owner', gave || jsonb_build_object('message', words)) returning id into note;
  insert into public.owner_gifts (id, recipient, gave, message, inbox) values (request, who, gave, words, note);
  -- The price is what gift_open pays out when the player already owns everything in such a pack.
  insert into public.gifts (id, sender, recipient, what, ref, price, message, batch)
    select gen_random_uuid(), me, who, 'pack', p.rarity::text, p.price, words, request from jsonb_each_text(packs) e join public.pack_prices p on p.rarity::text = e.key cross join generate_series(1, e.value::integer);
  perform public.owner_note('gift', who, gave || jsonb_build_object('message', words));
  return res;
end $$;
create function public.owner_gift_log(who uuid default null, page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return jsonb_build_object('total', (select count(*) from public.owner_gifts g where owner_gift_log.who is null or g.recipient = owner_gift_log.who),
    'rows', coalesce((select jsonb_agg(to_jsonb(g) - 'inbox' || jsonb_build_object('name', public.name_of(g.recipient), 'seen', coalesce((select i.seen from public.inbox i where i.id = g.inbox), false),
        'opened', (select count(*) from public.gifts q where q.batch = g.id and q.opened_at is not null)) order by g.at desc)
      from (select * from public.owner_gifts q where owner_gift_log.who is null or q.recipient = owner_gift_log.who order by q.at desc limit 20 offset greatest(0, page) * 20) g), '[]'));
end $$;

/* ---------- rankings without the owner ---------- */
-- A leaderboard row of the owner is never stored, whoever tries to write it. The save and the statistics are not touched.
create function public.skip_owner_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.site_owner o where new.path = 'players/' || o.user_id) then return null; end if;
  return new;
end $$;
create trigger skip_owner_row before insert or update on public.docs for each row when (new.path like 'players/%') execute function public.skip_owner_row();
create function public.drop_owner_row() returns trigger
language plpgsql security definer set search_path = '' as $$
begin delete from public.docs d where d.path = 'players/' || new.user_id; return null; end $$;
create trigger drop_owner_row after insert or update on public.site_owner for each row execute function public.drop_owner_row();
delete from public.docs d using public.site_owner o where d.path = 'players/' || o.user_id;
-- World rank by XP: the owner does not take a place, and has none.
create or replace function public.xp_rank(xp numeric) returns bigint
language sql stable set search_path = '' as $$ select count(*) + 1 from public.docs d where d.parent = 'saves' and jsonb_typeof(d.data -> 'xp') = 'number' and (d.data ->> 'xp')::numeric > xp
  and not exists (select 1 from public.site_owner o where d.path = 'saves/' || o.user_id) $$;
create or replace function public.card(viewer uuid, who uuid, whole boolean) returns jsonb
language plpgsql stable set search_path = '' as $$
declare s jsonb := public.save_of(who); p public.profiles; r jsonb; xp numeric := case when jsonb_typeof(s -> 'xp') = 'number' then (s ->> 'xp')::numeric else 0 end; pr public.presence;
begin
  select * into p from public.profiles q where q.id = who;
  if p.id is null then return null; end if;
  r := jsonb_build_object('id', who, 'code', p.code, 'username', p.username, 'name', public.name_of(who), 'av', left(coalesce(s ->> 'av', ''), 8), 'title', left(coalesce(s ->> 'title', ''), 40),
    'owner', exists (select 1 from public.site_owner o where o.user_id = who), 'relation', case when viewer = who then 'self' else coalesce(
      (select case when f.state = 'friends' then 'friends' when f.asked_by = viewer then 'asked' else 'asks' end from public.friendships f where f.a = least(viewer, who) and f.b = greatest(viewer, who)), 'none') end);
  if public.may_see(viewer, who, 'looks') then r := r || jsonb_build_object('wear', coalesce(s -> 'wear', '{}')); end if;
  if public.may_see(viewer, who, 'stats') then
    r := r || jsonb_build_object('level', public.level_of(xp), 'stats', public.game_stats(who) || jsonb_build_object('xp', xp, 'rank', case when not (r -> 'owner')::boolean then public.xp_rank(xp) end));
    if whole then r := r || jsonb_build_object('best', (select jsonb_object_agg(b.game, b.score) from (select g.game, max(g.score) score from public.game_runs g where g.player_id = who and g.score > 0 group by 1) b)); end if;
  end if;
  if public.may_see(viewer, who, 'seen') then
    select * into pr from public.presence q where q.player_id = who;
    r := r || jsonb_build_object('online', coalesce(pr.seen_at > now() - interval '100 seconds', false), 'playing', case when pr.seen_at > now() - interval '100 seconds' then pr.playing else '' end, 'last', pr.seen_at);
  end if;
  if whole then
    r := r || jsonb_build_object('bio', p.bio);
    if public.may_see(viewer, who, 'joined') then r := r || jsonb_build_object('joined', p.created_at); end if;
    if public.may_see(viewer, who, 'ach') then r := r || jsonb_build_object('ach', coalesce((select jsonb_agg(c.name order by c.at desc) from public.achievement_claims c where c.player_id = who and c.name <> '*'), '[]')); end if;
    r := r || jsonb_build_object('blocked', exists (select 1 from public.blocks k where k.blocker = viewer and k.blocked = who));
    if viewer = who then r := r || jsonb_build_object('privacy', '{"stats":"everyone","looks":"everyone","ach":"everyone","joined":"everyone","seen":"friends","ask":"everyone"}'::jsonb || p.privacy); end if;
  end if;
  return r;
end $$;

/* ---------- access ---------- */
alter table public.owner_gifts enable row level security;
revoke all on public.owner_gifts from public, anon, authenticated;
revoke execute on function public.purse(uuid), public.skip_owner_row(), public.drop_owner_row(), public.owner_claim(uuid), public.owner_gift(uuid, uuid, jsonb, text), public.owner_gift_log(uuid, integer) from public, anon, authenticated;
grant execute on function public.owner_claim(uuid), public.owner_gift(uuid, uuid, jsonb, text), public.owner_gift_log(uuid, integer) to authenticated;
