-- Trading cosmetics between friends, and gifts.
-- Items change hands only inside trade_final() and gift_open(). Both lock the saves first, so an item can never be in two places.

-- An item can be traded when it is worn on the character and is not a pass reward.
create table public.trades (
  id uuid primary key default gen_random_uuid(), a uuid not null references auth.users (id) on delete cascade, b uuid not null references auth.users (id) on delete cascade,   -- a asked
  state text not null default 'asked' check (state in ('asked', 'open', 'done', 'declined', 'cancelled', 'expired')),
  a_items text[] not null default '{}', b_items text[] not null default '{}',
  a_ok boolean not null default false, b_ok boolean not null default false,          -- step 1: happy with both sides
  a_final boolean not null default false, b_final boolean not null default false,    -- step 2: final confirmation
  v integer not null default 0,        -- goes up with every change of the offers, so nobody confirms something they have not seen
  flags text[] not null default '{}',  -- why it looks suspicious, for the owner
  created_at timestamptz not null default now(), changed_at timestamptz not null default now(), check (a <> b)
);
create unique index trades_one_open on public.trades (least(a, b), greatest(a, b)) where state in ('asked', 'open');
create index trades_a on public.trades (a, changed_at desc);
create index trades_b on public.trades (b, changed_at desc);

create function public.trade_view(t public.trades, me uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', t.id, 'state', t.state, 'v', t.v, 'asked', t.a = me, 'at', t.changed_at, 'with', x.them, 'name', public.name_of(x.them), 'username', (select p.username from public.profiles p where p.id = x.them), 'wear', public.save_of(x.them) -> 'wear',
    'mine', to_jsonb(case when t.a = me then t.a_items else t.b_items end), 'theirs', to_jsonb(case when t.a = me then t.b_items else t.a_items end),
    'ok', case when t.a = me then t.a_ok else t.b_ok end, 'their_ok', case when t.a = me then t.b_ok else t.a_ok end,
    'final', case when t.a = me then t.a_final else t.b_final end, 'their_final', case when t.a = me then t.b_final else t.a_final end)
  from (select case when t.a = me then t.b else t.a end them) x
$$;
-- Internal: lock a trade of this player that is still going.
create function public.trade_lock(trade uuid, me uuid, wanted text) returns public.trades
language plpgsql set search_path = '' as $$
declare t public.trades;
begin
  select * into t from public.trades q where q.id = trade and me in (q.a, q.b) for update;
  if not found then raise exception 'no such trade' using errcode = 'P0001'; end if;
  if t.state <> wanted then raise exception 'trade is over' using errcode = 'P0001'; end if;
  if not public.are_friends(t.a, t.b) then raise exception 'friends only' using errcode = 'P0001'; end if;
  return t;
end $$;
create function public.trade_ping(t public.trades, me uuid, kind text) returns void
language sql set search_path = '' as $$ select public.tell(case when t.a = me then t.b else t.a end, kind, jsonb_build_object('trade', t.id, 'from', me, 'name', public.name_of(me))) $$;

create function public.trade_ask(who uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('trade'); t public.trades;
begin
  if not public.are_friends(me, who) or public.blocked_between(me, who) then raise exception 'friends only' using errcode = 'P0001'; end if;
  if public.standing(who) <> 'active' or exists (select 1 from public.player_status p where p.player_id = who and not p.can_trade) then raise exception 'cannot trade' using errcode = 'P0001'; end if;
  update public.trades q set state = 'expired' where me in (q.a, q.b) and q.state in ('asked', 'open') and q.changed_at < now() - interval '1 day';
  if (select count(*) from public.trades q where q.a = me and q.created_at > now() - interval '1 hour') >= 20 then raise exception 'slow down' using errcode = 'P0001'; end if;
  insert into public.trades (a, b) values (me, who) returning * into t;
  perform public.trade_ping(t, me, 'trade_ask');
  return public.trade_view(t, me);
exception when unique_violation then raise exception 'already trading' using errcode = 'P0001';
end $$;
create function public.trade_answer(trade uuid, yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('trade'); t public.trades := public.trade_lock(trade, me, 'asked');
begin
  if t.b <> me then raise exception 'not yours to answer' using errcode = 'P0001'; end if;
  update public.trades q set state = case when yes then 'open' else 'declined' end, changed_at = now() where q.id = trade returning * into t;
  perform public.trade_ping(t, me, case when yes then 'trade_open' else 'trade_no' end);
  return public.trade_view(t, me);
end $$;
create function public.trade_cancel(trade uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); t public.trades;
begin
  update public.trades q set state = 'cancelled', changed_at = now() where q.id = trade and me in (q.a, q.b) and q.state in ('asked', 'open') returning * into t;
  if not found then raise exception 'trade is over' using errcode = 'P0001'; end if;
  perform public.trade_ping(t, me, 'trade_no');
  return true;
end $$;
-- Which of these items cannot be given by this player? null: all fine.
create function public.trade_problem(save jsonb, own_other jsonb, items text[]) returns text
language sql stable set search_path = '' as $$
  select case when not coalesce(save -> 'own', '[]') ? i.x then 'not owned: ' || i.x when c.item is null or c.bound or i.x not like 'w:%' then 'cannot be traded: ' || i.x
      when save -> 'pend' ->> 'item' = substr(i.x, 3) then 'keep the pack first: ' || i.x when own_other ? i.x then 'they own it: ' || i.x end
  from unnest(items) i (x) left join public.catalog c on c.item = i.x
  where not coalesce(save -> 'own', '[]') ? i.x or c.item is null or c.bound or i.x not like 'w:%' or save -> 'pend' ->> 'item' = substr(i.x, 3) or own_other ? i.x limit 1
$$;
create function public.trade_offer(trade uuid, items text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('trade'); t public.trades := public.trade_lock(trade, me, 'open'); list text[] := (select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(items, '{}')) x where x is not null); why text;
begin
  if cardinality(list) > 12 then raise exception 'too many' using errcode = 'P0001'; end if;
  why := public.trade_problem(public.save_of(me), coalesce(public.save_of(case when t.a = me then t.b else t.a end) -> 'own', '[]'), list);
  if why is not null then raise exception '%', why using errcode = 'P0001'; end if;
  -- Any change takes back every confirmation.
  update public.trades q set a_items = case when q.a = me then list else q.a_items end, b_items = case when q.b = me then list else q.b_items end,
    a_ok = false, b_ok = false, a_final = false, b_final = false, v = q.v + 1, changed_at = now() where q.id = trade returning * into t;
  perform public.trade_ping(t, me, 'trade_change');
  return public.trade_view(t, me);
end $$;
create function public.trade_ok(trade uuid, v integer, yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('trade'); t public.trades := public.trade_lock(trade, me, 'open');
begin
  if t.v <> v then raise exception 'offer changed' using errcode = 'P0001'; end if;
  if yes and cardinality(t.a_items) + cardinality(t.b_items) = 0 then raise exception 'empty trade' using errcode = 'P0001'; end if;
  update public.trades q set a_ok = case when q.a = me then yes else q.a_ok end, b_ok = case when q.b = me then yes else q.b_ok end, a_final = false, b_final = false, changed_at = now() where q.id = trade returning * into t;
  perform public.trade_ping(t, me, 'trade_change');
  return public.trade_view(t, me);
end $$;
-- Internal: take items out of a save and put others in. What was given away is also taken off.
create function public.swap_items(who uuid, save jsonb, gone text[], fresh text[]) returns void
language sql set search_path = '' as $$
  update public.docs d set data = save || jsonb_build_object('own', (coalesce(save -> 'own', '[]') - gone) || to_jsonb(fresh),
      'wear', coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(case when jsonb_typeof(save -> 'wear') = 'object' then save -> 'wear' else '{}' end) e where not ('w:' || (e.value #>> '{}')) = any (gone)), '{}')) || public.save_at(save)
  where d.path = 'saves/' || who
$$;
create function public.trade_final(trade uuid, v integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('trade'); t public.trades := public.trade_lock(trade, me, 'open'); them uuid := case when t.a = me then t.b else t.a end; sa jsonb; sb jsonb; why text; va bigint; vb bigint; notes text[] := '{}';
begin
  if t.v <> v then raise exception 'offer changed' using errcode = 'P0001'; end if;
  if not (t.a_ok and t.b_ok) then raise exception 'not accepted yet' using errcode = 'P0001'; end if;
  if public.standing(them) <> 'active' or public.blocked_between(me, them) or exists (select 1 from public.player_status p where p.player_id = them and not p.can_trade) then raise exception 'cannot trade' using errcode = 'P0001'; end if;
  update public.trades q set a_final = q.a_final or q.a = me, b_final = q.b_final or q.b = me, changed_at = now() where q.id = trade returning * into t;
  if t.a_final and t.b_final then
    -- Always in the same order, so two trades at once wait for each other instead of locking up.
    perform 1 from public.docs d where d.path in ('saves/' || t.a, 'saves/' || t.b) order by d.path for update;
    sa := public.save_of(t.a); sb := public.save_of(t.b);
    -- Checked again now: an item may have been traded elsewhere since it was offered.
    why := coalesce(public.trade_problem(sa, coalesce(sb -> 'own', '[]'), t.a_items), public.trade_problem(sb, coalesce(sa -> 'own', '[]'), t.b_items));
    if why is not null then
      update public.trades q set a_ok = false, b_ok = false, a_final = false, b_final = false, v = q.v + 1 where q.id = trade returning * into t;
      perform public.trade_ping(t, me, 'trade_change');
      return public.trade_view(t, me) || jsonb_build_object('problem', why);
    end if;
    perform public.swap_items(t.a, sa, t.a_items, t.b_items);
    perform public.swap_items(t.b, sb, t.b_items, t.a_items);
    select coalesce(sum(c.value), 0) into va from public.catalog c where c.item = any (t.a_items);
    select coalesce(sum(c.value), 0) into vb from public.catalog c where c.item = any (t.b_items);
    if abs(va - vb) >= 8000 and greatest(va, vb) > 5 * least(va, vb) then notes := notes || 'one-sided'::text; end if;
    if (select count(*) from public.trades q where q.state = 'done' and q.changed_at > now() - interval '1 day' and (q.a in (t.a, t.b) or q.b in (t.a, t.b))) >= 10 then notes := notes || 'many trades'::text; end if;
    if greatest(va, vb) >= 8000 and exists (select 1 from public.profiles p where p.id in (t.a, t.b) and p.created_at > now() - interval '2 days') then notes := notes || 'new account'::text; end if;
    if exists (select 1 from public.trades q where q.state = 'done' and q.changed_at > now() - interval '7 days' and (q.a_items && (t.a_items || t.b_items) or q.b_items && (t.a_items || t.b_items)) and t.a in (q.a, q.b) and t.b in (q.a, q.b)) then notes := notes || 'back and forth'::text; end if;
    update public.trades q set state = 'done', flags = notes, changed_at = now() where q.id = trade returning * into t;
  end if;
  perform public.trade_ping(t, me, case when t.state = 'done' then 'trade_done' else 'trade_change' end);
  return public.trade_view(t, me);
end $$;
create function public.trades_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  update public.trades q set state = 'expired' where me in (q.a, q.b) and q.state in ('asked', 'open') and q.changed_at < now() - interval '1 day';
  return jsonb_build_object(
    'open', coalesce((select jsonb_agg(public.trade_view(t, me) order by t.changed_at desc) from public.trades t where me in (t.a, t.b) and t.state in ('asked', 'open')), '[]'),
    'past', coalesce((select jsonb_agg(public.trade_view(t, me) order by t.changed_at desc) from (select * from public.trades q where me in (q.a, q.b) and q.state not in ('asked', 'open') order by q.changed_at desc limit 40) t), '[]'));
end $$;

/* ---------- gifts ---------- */
create table public.bundles (id text primary key, name text not null, items text[] not null, price bigint not null check (price > 0));
-- BUNDLES START (made by tools/build-catalog.cjs)
insert into public.bundles (id, name, items, price) values
  ('od', 'Overdrive', array['w:c_od_top', 'w:c_od_pants', 'w:c_od_shoes', 'w:c_od_hat', 'w:c_od_eyes'], 15800),
  ('lc', 'Liquid Chrome', array['w:c_lc_top', 'w:c_lc_pants', 'w:c_lc_shoes', 'w:c_lc_hat', 'w:c_lc_eyes'], 36000),
  ('ec', 'Eclipse', array['w:c_ec_top', 'w:c_ec_pants', 'w:c_ec_shoes', 'w:c_ec_hat', 'w:c_ec_eyes', 'w:totality'], 58500),
  ('frost', 'Frostbound', array['w:s_frost', 'w:frostlens', 'w:frostwings', 'w:snow'], 12600),
  ('royal', 'Royal Court', array['w:courtcoat', 'w:p_court', 'w:s_court', 'w:banner', 'w:royalhall'], 32000);
-- BUNDLES END
create table public.gifts (
  id uuid primary key, sender uuid not null references auth.users (id) on delete cascade, recipient uuid not null references auth.users (id) on delete cascade,
  what text not null check (what in ('item', 'pack', 'bundle', 'premium')), ref text not null, price bigint not null, message text not null default '',
  at timestamptz not null default now(), opened_at timestamptz, got jsonb, check (sender <> recipient)
);
create index gifts_recipient on public.gifts (recipient, at desc);
create index gifts_sender on public.gifts (sender, at desc);

-- What an item costs right now. Used for buying and for gifts, so the two can never differ. Replaced by the events migration.
create function public.sale_price(thing text) returns bigint
language plpgsql set search_path = '' as $$
declare i public.shop_items;
begin
  select s.* into i from public.shop_items s join public.catalog c on c.item = s.item and c.enabled where s.item = thing;
  if not found then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if i.kind <> 'shop' and not thing = any (public.market_now()) then raise exception 'not in the market now' using errcode = 'P0001'; end if;
  return i.price;
end $$;
create or replace function public.buy_item(request uuid, item text, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if s.own ? item then raise exception 'already owned' using errcode = 'P0001'; end if;
  cost := public.shop_price(public.sale_price(item), free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb(item)), 'buy', jsonb_build_object('item', item, 'price', cost));
end $$;

-- what and ref: 'item' + item key, 'pack' + rarity, 'bundle' + bundle id, 'premium' + ''.
create function public.gift_send(request uuid, who uuid, what text, ref text, message text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost bigint; theirs jsonb; bundle public.bundles;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  perform public.need_player('gift');
  if not public.are_friends(s.uid, who) or public.blocked_between(s.uid, who) then raise exception 'friends only' using errcode = 'P0001'; end if;
  if (select count(*) from public.gifts g where g.sender = s.uid and g.at > now() - interval '1 day') >= 20 then raise exception 'slow down' using errcode = 'P0001'; end if;
  theirs := coalesce(public.save_of(who) -> 'own', '[]');
  if what = 'item' then
    if ref not like 'w:%' or exists (select 1 from public.catalog c where c.item = ref and c.bound) then raise exception 'cannot be gifted' using errcode = 'P0001'; end if;
    cost := public.sale_price(ref);
    if theirs ? ref or exists (select 1 from public.gifts g where g.recipient = who and g.opened_at is null and g.what = 'item' and g.ref = gift_send.ref) then raise exception 'they own it' using errcode = 'P0001'; end if;
  elsif what = 'pack' then
    select p.price into cost from public.pack_prices p where p.rarity::text = ref;
  elsif what = 'bundle' then
    select * into bundle from public.bundles b where b.id = ref; cost := bundle.price;
    if exists (select 1 from unnest(bundle.items) x where theirs ? x) then raise exception 'they own part of it' using errcode = 'P0001'; end if;
    if exists (select 1 from public.catalog c where c.item = any (bundle.items) and (c.bound or not c.enabled)) then raise exception 'not for sale' using errcode = 'P0001'; end if;
  elsif what = 'premium' then
    if (select x.value from public.settings x where x.key = 'premium_on') <> 'true' then raise exception 'not for sale' using errcode = 'P0001'; end if;
    select (x.value #>> '{}')::bigint into cost from public.settings x where x.key = 'premium_price';
    if exists (select 1 from public.pass_owners p where p.player_id = who) or exists (select 1 from public.gifts g where g.recipient = who and g.opened_at is null and g.what = 'premium') then raise exception 'they own it' using errcode = 'P0001'; end if;
  end if;
  if cost is null then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  insert into public.gifts (id, sender, recipient, what, ref, price, message) values (request, s.uid, who, what, ref, cost, left(trim(regexp_replace(coalesce(message, ''), '[[:cntrl:]]+', ' ', 'g')), 140));
  perform public.tell(who, 'gift', jsonb_build_object('gift', request, 'from', s.uid, 'name', public.name_of(s.uid)));
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - cost), 'gift', jsonb_build_object('what', what, 'item', ref, 'price', cost, 'to', who));
end $$;
-- Opening gives the gift, once. What the player got in the meantime is paid out in ARC at the price of the gift.
create function public.gift_open(request uuid, gift uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; g public.gifts; items text[] := '{}'; list text[]; back bigint := 0; prem boolean := false; res jsonb;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into g from public.gifts q where q.id = gift and q.recipient = s.uid for update;
  if not found then raise exception 'no such gift' using errcode = 'P0001'; end if;
  if g.opened_at is not null then raise exception 'already opened' using errcode = 'P0001'; end if;
  if g.what = 'premium' then
    insert into public.pass_owners (player_id) values (s.uid) on conflict do nothing; prem := found;
    if not prem then back := g.price; end if;
  elsif g.what = 'pack' then
    list := array['w:' || public.pack_pick(s.save, 'All', g.ref::integer)];
    if list[1] is null then back := g.price; else items := list; end if;
  else
    list := case when g.what = 'item' then array[g.ref] else (select b.items from public.bundles b where b.id = g.ref) end;
    select coalesce(array_agg(x), '{}') into items from unnest(list) x where not s.own ? x;
    back := g.price * (cardinality(list) - cardinality(items)) / greatest(1, cardinality(list));
  end if;
  res := jsonb_build_object('gift', gift, 'what', g.what, 'items', to_jsonb(items), 'arc', back, 'premium', prem, 'why', 'Gift');
  update public.gifts q set opened_at = now(), got = res where q.id = gift;
  if g.sender is not null then perform public.tell(g.sender, 'gift_opened', jsonb_build_object('gift', gift, 'from', s.uid, 'name', public.name_of(s.uid))); end if;
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance + back, 'own', s.own || to_jsonb(items)) || case when prem then '{"prem":true}'::jsonb else '{}'::jsonb end, 'gift_open', res);
end $$;
create function public.gifts_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object(
    -- What is inside stays a surprise until it is opened.
    'got', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'from', g.sender, 'name', public.name_of(g.sender), 'message', g.message, 'at', g.at, 'opened', g.opened_at, 'got', g.got, 'what', case when g.opened_at is null then null else g.what end) order by g.opened_at is not null, g.at desc)
      from (select * from public.gifts q where q.recipient = me order by q.opened_at is not null, q.at desc limit 60) g), '[]'),
    'sent', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'to', g.recipient, 'name', public.name_of(g.recipient), 'what', g.what, 'ref', g.ref, 'price', g.price, 'message', g.message, 'at', g.at, 'opened', g.opened_at) order by g.at desc)
      from (select * from public.gifts q where q.sender = me order by q.at desc limit 60) g), '[]'),
    'bundles', coalesce((select jsonb_agg(to_jsonb(b) order by b.price) from public.bundles b), '[]'));
end $$;

/* ---------- access ---------- */
do $$ declare t text; begin
  foreach t in array array['trades', 'bundles', 'gifts'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;
revoke execute on function public.trade_view(public.trades, uuid), public.trade_lock(uuid, uuid, text), public.trade_ping(public.trades, uuid, text), public.trade_problem(jsonb, jsonb, text[]), public.swap_items(uuid, jsonb, text[], text[]), public.sale_price(text) from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['trade_ask(uuid)', 'trade_answer(uuid, boolean)', 'trade_cancel(uuid)', 'trade_offer(uuid, text[])', 'trade_ok(uuid, integer, boolean)', 'trade_final(uuid, integer)', 'trades_state()', 'gift_send(uuid, uuid, text, text, text)', 'gift_open(uuid, uuid)', 'gifts_state()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
