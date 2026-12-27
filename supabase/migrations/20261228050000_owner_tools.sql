-- The Owner Dashboard. Every function starts with need_owner(), so for anyone else it does nothing but refuse. Every change is written to owner_log.

create table public.owner_log (id bigint generated always as identity primary key, at timestamptz not null default now(), action text not null, target uuid, detail jsonb not null default '{}');
alter table public.owner_log enable row level security;
revoke all on public.owner_log from public, anon, authenticated;
create function public.owner_note(action text, target uuid, detail jsonb) returns void
language sql set search_path = '' as $$ insert into public.owner_log (action, target, detail) values (action, target, detail) $$;
create function public.num(j jsonb) returns numeric language sql immutable set search_path = '' as $$ select case when jsonb_typeof(j) = 'number' then (j #>> '{}')::numeric else 0 end $$;

/* ---------- numbers ---------- */
create function public.owner_overview(days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d0 date := public.utc_day(now()) - (least(greatest(days, 7), 180) - 1); today date := public.utc_day(now()); held numeric; ledger_held numeric;
begin
  perform public.need_owner();
  select coalesce(sum(floor(public.num(d.data -> 'arc'))), 0) into held from public.docs d where d.parent = 'saves';
  select coalesce(sum(case when l.dest like 'player:%' then l.amount else 0 end) - sum(case when l.source like 'player:%' then l.amount else 0 end), 0) into ledger_held from public.ledger l where l.currency = 'ARC';
  return jsonb_build_object(
    'players', (select count(*) from public.profiles), 'emails', (select count(*) from auth.users u where u.email_confirmed_at is not null),
    'online', (select count(*) from public.presence p where p.seen_at > now() - interval '100 seconds'), 'playing', (select count(*) from public.presence p where p.seen_at > now() - interval '100 seconds' and p.playing <> ''),
    'dau', (select count(*) from public.activity a where a.day = today), 'wau', (select count(distinct a.player_id) from public.activity a where a.day > today - 7), 'mau', (select count(distinct a.player_id) from public.activity a where a.day > today - 30),
    'arc_held', held, 'treasury', (select t.arc from public.treasury t), 'arc_total', held + (select t.arc from public.treasury t), 'books_ok', held = ledger_held,
    'arc_spent', (select coalesce(sum(l.amount), 0) from public.ledger l where l.currency = 'ARC' and l.dest = 'treasury'),
    'arc_earned', (select coalesce(sum(l.amount), 0) from public.ledger l where l.currency = 'ARC' and l.source = 'system' and l.kind not in ('opening', 'owner_grant')),
    'arc_granted', (select coalesce(sum(case when l.source = 'system' then l.amount else -l.amount end), 0) from public.ledger l where l.currency = 'ARC' and l.kind = 'owner_grant'),
    'arc_opening', (select coalesce(sum(l.amount), 0) from public.ledger l where l.currency = 'ARC' and l.kind = 'opening'),
    'gems', (select coalesce(sum(w.gems), 0) from public.wallets w), 'gems_spent', (select coalesce(sum(l.amount), 0) from public.ledger l where l.currency = 'GEMS' and l.source like 'player:%' and l.kind <> 'owner_grant'),
    'arc_bought', (select coalesce(sum(p.arc_bought), 0) from public.payments p), 'revenue', coalesce((select jsonb_object_agg(x.money, x.c) from (select p.money, sum(p.cents) c from public.payments p group by 1) x), '{}'),
    'reports', (select count(*) from public.reports r where r.state = 'open'), 'flagged', (select count(*) from public.trades t where cardinality(t.flags) > 0), 'premium', (select count(*) from public.pass_owners),
    'daily', (select jsonb_agg(jsonb_build_object('day', g.d::date, 'active', (select count(*) from public.activity a where a.day = g.d::date), 'new', (select count(*) from public.profiles p where public.utc_day(p.created_at) = g.d::date),
        'games', (select count(*) from public.game_runs r where r.finished_at >= g.d and r.finished_at < g.d + interval '1 day'),
        'spent', (select coalesce(sum(l.amount), 0) from public.ledger l where l.currency = 'ARC' and l.dest = 'treasury' and l.at >= g.d and l.at < g.d + interval '1 day'),
        'earned', (select coalesce(sum(l.amount), 0) from public.ledger l where l.currency = 'ARC' and l.source = 'system' and l.kind not in ('opening', 'owner_grant') and l.at >= g.d and l.at < g.d + interval '1 day')) order by g.d)
      from generate_series(d0::timestamp at time zone 'UTC', today::timestamp at time zone 'UTC', interval '1 day') g (d)),
    'games', coalesce((select jsonb_agg(x) from (select r.game, count(*) n, count(distinct r.player_id) players from public.game_runs r where r.finished_at >= d0 group by 1 order by 2 desc limit 21) x), '[]'),
    'cosmetics', coalesce((select jsonb_agg(x) from (select l.item, c.name, count(*) n, sum(l.amount) arc from public.ledger l left join public.catalog c on c.item = l.item where l.kind = 'buy' and l.at >= d0 group by 1, 2 order by 3 desc, 4 desc limit 10) x), '[]'),
    'packs', coalesce((select jsonb_agg(x) from (select (r.result ->> 'rarity')::integer rarity, r.result ->> 'cat' cat, count(*) n from public.receipts r where r.kind = 'pack' and r.created_at >= d0 group by 1, 2 order by 3 desc limit 10) x), '[]'),
    'spending', coalesce((select jsonb_agg(x) from (select l.kind, count(*) n, sum(l.amount) arc from public.ledger l where l.currency = 'ARC' and l.dest = 'treasury' and l.at >= d0 group by 1 order by 3 desc) x), '[]'),
    -- Of the players who joined long enough ago, how many were here again on or after that day.
    'retention', (select jsonb_agg(jsonb_build_object('day', k.n, 'of', x.o, 'back', x.b) order by k.n) from (values (1), (7), (30)) k (n) cross join lateral (
      select count(*) o, count(*) filter (where exists (select 1 from public.activity a where a.player_id = p.id and a.day >= public.utc_day(p.created_at) + k.n)) b from public.profiles p where public.utc_day(p.created_at) <= today - k.n) x));
end $$;

/* ---------- players ---------- */
create function public.owner_players(q text default '', show text default 'all', sort text default 'seen', page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return (with x as (
      select p.id, p.username, p.code, p.created_at, d.data, pr.seen_at, coalesce(w.gems, 0) gems, public.standing(p.id) state, u.email_confirmed_at is not null email
      from public.profiles p join auth.users u on u.id = p.id left join public.docs d on d.path = 'saves/' || p.id left join public.presence pr on pr.player_id = p.id left join public.wallets w on w.player_id = p.id
      where (coalesce(q, '') = '' or p.id::text = lower(trim(q)) or p.code = upper(trim(q)) or position(lower(trim(q)) in lower(coalesce(p.username, ''))) > 0 or position(lower(trim(q)) in lower(coalesce(d.data ->> 'name', ''))) > 0)),
    y as (select * from x where case show when 'online' then x.seen_at > now() - interval '100 seconds' when 'barred' then x.state <> 'active' when 'email' then x.email else true end)
    select jsonb_build_object('total', (select count(*) from y), 'rows', coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'username', z.username, 'code', z.code, 'name', coalesce(z.data ->> 'name', 'Player'), 'wear', z.data -> 'wear', 'joined', z.created_at, 'seen', z.seen_at,
        'level', public.level_of(public.num(z.data -> 'xp')), 'arc', floor(public.num(z.data -> 'arc')), 'gems', z.gems, 'state', z.state, 'email', z.email)), '[]'))
    from (select * from y order by case when sort = 'arc' then public.num(y.data -> 'arc') when sort = 'level' then public.num(y.data -> 'xp') when sort = 'joined' then extract(epoch from y.created_at) else extract(epoch from coalesce(y.seen_at, 'epoch')) end desc, y.id limit 25 offset greatest(0, page) * 25) z);
end $$;
create function public.owner_player(who uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb := public.save_of(who);
begin
  if not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  return public.card(me, who, true) || jsonb_build_object('arc', floor(public.num(s -> 'arc')), 'gems', coalesce((select w.gems from public.wallets w where w.player_id = who), 0), 'own', coalesce(s -> 'own', '[]'), 'premium', exists (select 1 from public.pass_owners p where p.player_id = who),
    'status', (select to_jsonb(p) - 'player_id' from public.player_status p where p.player_id = who), 'standing', public.standing(who),
    'days', coalesce((select jsonb_agg(a.day order by a.day desc) from (select * from public.activity q where q.player_id = who order by q.day desc limit 30) a), '[]'),
    'friends', (select count(*) from public.friendships f where who in (f.a, f.b) and f.state = 'friends'),
    'reports', coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('by', public.name_of(r.reporter)) order by r.at desc) from (select * from public.reports q where q.target = who order by q.at desc limit 20) r), '[]'),
    'trades', coalesce((select jsonb_agg(public.trade_view(t, who) || jsonb_build_object('flags', t.flags) order by t.changed_at desc) from (select * from public.trades q where who in (q.a, q.b) and q.state = 'done' order by q.changed_at desc limit 20) t), '[]'),
    'log', coalesce((select jsonb_agg(to_jsonb(l) order by l.id desc) from (select * from public.owner_log q where q.target = who order by q.id desc limit 20) l), '[]'));
end $$;
create function public.owner_status(who uuid, state text, until timestamptz, reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner();
begin
  if who = me then raise exception 'that is you' using errcode = 'P0001'; end if;
  if state = 'suspended' and (until is null or until <= now()) then raise exception 'odd date' using errcode = 'P0001'; end if;
  insert into public.player_status (player_id, state, until, reason) values (who, owner_status.state, case when owner_status.state = 'suspended' then owner_status.until end, left(coalesce(owner_status.reason, ''), 200))
    on conflict (player_id) do update set state = excluded.state, until = excluded.until, reason = excluded.reason, updated_at = now();
  if state <> 'active' then
    delete from public.docs d where d.path = 'players/' || who;      -- off the leaderboard
    update public.trades t set state = 'cancelled' where who in (t.a, t.b) and t.state in ('asked', 'open');
  end if;
  perform public.owner_note(state, who, jsonb_build_object('until', until, 'reason', reason));
  return true;
end $$;
create function public.owner_perms(who uuid, chat boolean, trade boolean, gift boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_owner();
  insert into public.player_status (player_id, can_chat, can_trade, can_gift) values (who, chat, trade, gift) on conflict (player_id) do update set can_chat = excluded.can_chat, can_trade = excluded.can_trade, can_gift = excluded.can_gift, updated_at = now();
  perform public.owner_note('permissions', who, jsonb_build_object('chat', chat, 'trade', trade, 'gift', gift));
  return true;
end $$;
-- Give or take currency. Taking more than there is, is refused.
create function public.owner_grant(request uuid, who uuid, arc bigint, gems bigint, why text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; was public.receipts; have numeric; total bigint; res jsonb;
begin
  select * into was from public.receipts r where r.id = request;
  if found then return was.result; end if;
  arc := coalesce(arc, 0); gems := coalesce(gems, 0);
  if request is null or (arc = 0 and gems = 0) or abs(arc) > 100000000 or abs(gems) > 1000000 then raise exception 'odd amount' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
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
create function public.owner_item(who uuid, item text, give boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s jsonb;
begin
  perform public.need_owner();
  if not exists (select 1 from public.catalog c where c.item = owner_item.item) then raise exception 'no such item' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  if (coalesce(s -> 'own', '[]') ? item) = give then raise exception '%', case when give then 'already owned' else 'not owned' end using errcode = 'P0001'; end if;
  perform public.swap_items(who, s, case when give then '{}'::text[] else array[item] end, case when give then array[item] else '{}'::text[] end);
  perform public.owner_note(case when give then 'item given' else 'item taken' end, who, jsonb_build_object('item', item));
  perform public.tell(who, 'item', jsonb_build_object('item', item, 'give', give));
  return true;
end $$;

/* ---------- reports, trades and the books ---------- */
create function public.owner_reports(show text default 'open') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return coalesce((select jsonb_agg(to_jsonb(r) || jsonb_build_object('by', public.name_of(r.reporter), 'about', public.name_of(r.target), 'standing', public.standing(r.target), 'times', (select count(*) from public.reports k where k.target = r.target)) order by r.at desc)
    from (select * from public.reports q where show = 'all' or q.state = show order by q.at desc limit 100) r), '[]');
end $$;
create function public.owner_report(report uuid, state text, answer text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r public.reports;
begin
  perform public.need_owner();
  update public.reports q set state = owner_report.state, answer = left(coalesce(owner_report.answer, ''), 200), closed_at = case when owner_report.state = 'open' then null else now() end where q.id = report returning * into r;
  if not found then raise exception 'no such report' using errcode = 'P0001'; end if;
  perform public.owner_note('report ' || state, r.target, jsonb_build_object('report', report));
  if state <> 'open' and r.reporter is not null then perform public.tell(r.reporter, 'report', jsonb_build_object('state', state, 'answer', r.answer)); end if;
  return true;
end $$;
create function public.owner_trades(flagged boolean default true) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'at', t.changed_at, 'a', t.a, 'b', t.b, 'a_name', public.name_of(t.a), 'b_name', public.name_of(t.b), 'a_items', t.a_items, 'b_items', t.b_items, 'flags', t.flags,
      'a_value', (select coalesce(sum(c.value), 0) from public.catalog c where c.item = any (t.a_items)), 'b_value', (select coalesce(sum(c.value), 0) from public.catalog c where c.item = any (t.b_items))) order by t.changed_at desc)
    from (select * from public.trades q where q.state = 'done' and (not flagged or cardinality(q.flags) > 0) order by q.changed_at desc limit 60) t), '[]');
end $$;
create function public.owner_ledger(who text default '', kind text default '', currency text default '', page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare pid uuid;
begin
  perform public.need_owner();
  if coalesce(who, '') <> '' then pid := public.find_player(who); if pid is null then return jsonb_build_object('total', 0, 'rows', '[]'::jsonb); end if; end if;
  return (with x as (select l.* from public.ledger l where (pid is null or 'player:' || pid in (l.source, l.dest)) and (coalesce(owner_ledger.kind, '') = '' or l.kind = owner_ledger.kind) and (coalesce(owner_ledger.currency, '') = '' or l.currency = owner_ledger.currency))
    select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce(jsonb_agg(to_jsonb(z) || jsonb_build_object('player', z.p, 'name', public.name_of(z.p), 'item_name', (select c.name from public.catalog c where c.item in (z.item, 'w:' || z.item) limit 1)) order by z.n desc), '[]'))
    from (select x.*, substr(case when x.source like 'player:%' then x.source else x.dest end, 8)::uuid p from x order by x.n desc limit 40 offset greatest(0, page) * 40) z);
end $$;
create function public.owner_history(page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return coalesce((select jsonb_agg(to_jsonb(l) || jsonb_build_object('name', case when l.target is not null then public.name_of(l.target) end) order by l.id desc) from (select * from public.owner_log q order by q.id desc limit 50 offset greatest(0, page) * 50) l), '[]');
end $$;

/* ---------- content ---------- */
create function public.owner_content() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return jsonb_build_object('settings', (select jsonb_object_agg(s.key, s.value) from public.settings s), 'packs', (select jsonb_agg(to_jsonb(p) || jsonb_build_object('items', (select count(*) from public.pack_items i join public.catalog c on c.item = 'w:' || i.item and c.enabled where i.rarity = p.rarity)) order by p.rarity) from public.pack_prices p),
    'login', (select jsonb_agg(to_jsonb(r) order by r.step) from public.login_rewards r), 'weekly', (select jsonb_agg(to_jsonb(w) order by array_position(array['easy', 'medium', 'hard', 'special'], w.tier), w.id) from public.weekly_challenges w),
    'items', (select jsonb_agg(to_jsonb(c) || jsonb_build_object('price', i.price, 'kind', i.kind, 'gems', g.gems) order by c.slot, c.rarity, c.name) from public.catalog c left join public.shop_items i on i.item = c.item left join public.gem_items g on g.item = c.item),
    'premium', (select count(*) from public.pass_owners), 'claims', (select count(*) from public.pass_claims),
    'events', coalesce((select jsonb_agg(to_jsonb(e) || jsonb_build_object('challenges', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('claims', (select count(*) from public.event_claims k where k.challenge = c.id)) order by c.n) from public.event_challenges c where c.event = e.id), '[]')) order by e.starts_at desc) from public.events e), '[]'));
end $$;
create function public.owner_item_edit(item text, enabled boolean, rarity integer, price bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_owner();
  if rarity not between 0 and 5 or price not between 1 and 100000000 then raise exception 'odd amount' using errcode = 'P0001'; end if;
  update public.catalog c set enabled = owner_item_edit.enabled, rarity = owner_item_edit.rarity, value = coalesce(price, c.value), changed = true where c.item = owner_item_edit.item;
  if not found then raise exception 'no such item' using errcode = 'P0001'; end if;
  if price is not null then update public.shop_items i set price = owner_item_edit.price where i.item = owner_item_edit.item; end if;
  update public.pack_items p set rarity = owner_item_edit.rarity where 'w:' || p.item = owner_item_edit.item;
  perform public.owner_note('item changed', null, jsonb_build_object('item', item, 'on', enabled, 'rarity', rarity, 'price', price));
  return true;
end $$;
create function public.owner_set(what text, id text, v jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_owner();
  if what = 'setting' then
    if not (case id when 'premium_price' then (v #>> '{}')::bigint between 1 and 100000000 when 'premium_on' then jsonb_typeof(v) = 'boolean' when 'weekend_x' then (v #>> '{}')::integer between 1 and 5 else false end) then raise exception 'odd amount' using errcode = 'P0001'; end if;
    update public.settings s set value = v where s.key = id;
  elsif what = 'pack' then update public.pack_prices p set price = (v ->> 'price')::bigint, sell = (v ->> 'sell')::bigint where p.rarity::text = id;
  elsif what = 'login' then
    if (v ->> 'arc')::integer not between 0 and 100000 or (v ->> 'gems')::integer not between 0 and 1000 then raise exception 'odd amount' using errcode = 'P0001'; end if;
    update public.login_rewards r set arc = (v ->> 'arc')::integer, gems = (v ->> 'gems')::integer, cosmetic = (v ->> 'cosmetic')::boolean where r.step::text = id;
  elsif what = 'weekly' then
    if (v ->> 'goal')::integer not between 1 and 100000 or (v ->> 'arc')::integer not between 0 and 100000 or (v ->> 'gems')::integer not between 0 and 1000 or (v ->> 'xp')::integer not between 0 and 20000 then raise exception 'odd amount' using errcode = 'P0001'; end if;
    update public.weekly_challenges w set title = left(v ->> 'title', 60), detail = left(v ->> 'detail', 140), goal = (v ->> 'goal')::integer, arc = (v ->> 'arc')::integer, gems = (v ->> 'gems')::integer, xp = (v ->> 'xp')::integer where w.id = owner_set.id;
  else raise exception 'unknown setting' using errcode = 'P0001'; end if;
  if not found then raise exception 'unknown setting' using errcode = 'P0001'; end if;
  perform public.owner_note(what || ' changed', null, jsonb_build_object('id', id, 'to', v));
  return true;
exception when check_violation or not_null_violation or invalid_text_representation or numeric_value_out_of_range then raise exception 'odd amount' using errcode = 'P0001';
end $$;
create function public.owner_announce(words text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare k text := to_char(now(), 'YYYYMMDDHH24MISSMS');
begin
  perform public.need_owner();
  if char_length(trim(coalesce(words, ''))) not between 1 and 140 then raise exception 'odd message' using errcode = 'P0001'; end if;
  insert into public.docs (path, data) values ('announce/' || k, jsonb_build_object('id', k, 'text', trim(words), 'at', floor(extract(epoch from now()) * 1000)));
  perform public.owner_note('announcement', null, jsonb_build_object('text', words));
  return true;
end $$;
-- Creates the event, or replaces the one with this id. Challenges keep their id, so claims are not lost by an edit.
create function public.owner_event_save(e jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid := coalesce(nullif(e ->> 'id', '')::uuid, gen_random_uuid()); x jsonb; keep uuid[] := '{}'; n integer := 0; ch uuid;
begin
  perform public.need_owner();
  if exists (select 1 from jsonb_array_elements(coalesce(e -> 'items', '[]')) i left join public.catalog c on c.item = i ->> 'item' where c.item is null or c.bound or c.item not like 'w:%' or (i ->> 'price')::bigint not between 1 and 100000000) then raise exception 'odd items' using errcode = 'P0001'; end if;
  if jsonb_typeof(e -> 'pack') = 'object' and (coalesce(jsonb_array_length(e -> 'pack' -> 'items'), 0) < 1 or char_length(coalesce(e -> 'pack' ->> 'name', '')) not between 1 and 30 or (e -> 'pack' ->> 'price')::bigint not between 10 and 100000000
    or exists (select 1 from jsonb_array_elements_text(e -> 'pack' -> 'items') i (x) left join public.catalog c on c.item = i.x where c.item is null or c.bound or c.item not like 'w:%')) then raise exception 'odd pack' using errcode = 'P0001'; end if;
  insert into public.events (id, name, starts_at, ends_at) values (k, e ->> 'name', (e ->> 'starts_at')::timestamptz, (e ->> 'ends_at')::timestamptz) on conflict (id) do nothing;
  update public.events v set name = trim(e ->> 'name'), blurb = coalesce(e ->> 'blurb', ''), say = coalesce(e ->> 'say', ''), look = left(coalesce(e ->> 'look', 'gold'), 20), banner = nullif(e ->> 'banner', ''), art = nullif(e ->> 'art', ''),
    starts_at = (e ->> 'starts_at')::timestamptz, ends_at = (e ->> 'ends_at')::timestamptz, live = coalesce((e ->> 'live')::boolean, false), arc_x = coalesce((e ->> 'arc_x')::numeric, 1), xp_x = coalesce((e ->> 'xp_x')::numeric, 1),
    items = coalesce(e -> 'items', '[]'), pack = case when jsonb_typeof(e -> 'pack') = 'object' then e -> 'pack' end, updated_at = now() where v.id = k;
  for x in select * from jsonb_array_elements(coalesce(e -> 'challenges', '[]')) loop
    n := n + 1; ch := coalesce(nullif(x ->> 'id', '')::uuid, gen_random_uuid()); keep := keep || ch;
    if n > 12 or not (x ->> 'metric' in ('runs', 'modes', 'wins', 'arc', 'days', 'par', 'hard', 'daily', 'streak') or (x ->> 'metric' like 'game:%' and exists (select 1 from public.game_rules g where g.game = substr(x ->> 'metric', 6))))
      or (nullif(x ->> 'item', '') is not null and not exists (select 1 from public.catalog c where c.item = x ->> 'item' and not c.bound)) then raise exception 'odd challenge' using errcode = 'P0001'; end if;
    insert into public.event_challenges (id, event, n, title, metric, goal, arc, gems, xp, item) values (ch, k, n, trim(x ->> 'title'), x ->> 'metric', (x ->> 'goal')::integer, coalesce((x ->> 'arc')::integer, 0), coalesce((x ->> 'gems')::integer, 0), coalesce((x ->> 'xp')::integer, 0), nullif(x ->> 'item', ''))
      on conflict (id) do update set n = excluded.n, title = excluded.title, metric = excluded.metric, goal = excluded.goal, arc = excluded.arc, gems = excluded.gems, xp = excluded.xp, item = excluded.item where public.event_challenges.event = k;
  end loop;
  delete from public.event_challenges c where c.event = k and not c.id = any (keep);
  perform public.owner_note('event saved', null, jsonb_build_object('event', k, 'name', e ->> 'name', 'live', e -> 'live'));
  return k;
exception when check_violation or not_null_violation or invalid_text_representation or invalid_datetime_format or numeric_value_out_of_range then raise exception 'odd event' using errcode = 'P0001';
end $$;
create function public.owner_event_live(event uuid, live boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_owner(); update public.events e set live = owner_event_live.live, updated_at = now() where e.id = event;
  if not found then raise exception 'no such event' using errcode = 'P0001'; end if;
  perform public.owner_note(case when live then 'event on' else 'event off' end, null, jsonb_build_object('event', event)); return true;
end $$;
create function public.owner_event_delete(event uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare was text;
begin
  perform public.need_owner(); delete from public.events e where e.id = event returning e.name into was;
  if not found then raise exception 'no such event' using errcode = 'P0001'; end if;
  perform public.owner_note('event deleted', null, jsonb_build_object('name', was)); return true;
end $$;

revoke execute on function public.owner_note(text, uuid, jsonb), public.num(jsonb) from public, anon, authenticated;
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'owner\_%' and p.proname <> 'owner_note' loop
    execute 'revoke execute on function ' || f || ' from public, anon'; execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;
