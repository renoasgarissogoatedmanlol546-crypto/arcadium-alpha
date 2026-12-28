-- ARC only, Gems only, or the player's choice, for every item that is for sale. And weekend prices in the ARC Market.
-- Existing prices stay as they are: everything that was for ARC still is, and Legendaries keep both.
alter table public.catalog add column arc_on boolean not null default true, add column gems_on boolean not null default true;
insert into public.settings values ('weekend_off', '25');   -- percent off in the ARC Market on Saturday and Sunday (UTC). 0 switches it off

create function public.weekend_off() returns integer
language sql stable set search_path = '' as $$
  select case when extract(isodow from now() at time zone 'UTC') >= 6 then coalesce((select (s.value #>> '{}')::integer from public.settings s where s.key = 'weekend_off'), 0) else 0 end
$$;
-- Every price goes through here, so what is shown, charged, gifted and added up can never differ. Rounded up, never free.
create function public.weekend_price(price bigint) returns bigint
language sql stable set search_path = '' as $$ select greatest(1, ceil(price * (100 - public.weekend_off()) / 100.0))::bigint $$;

create or replace function public.sale_price(thing text) returns bigint
language plpgsql set search_path = '' as $$
declare i public.shop_items; pays boolean; special bigint; shown boolean := thing = any (public.market_now());
begin
  select min((x ->> 'price')::bigint) into special from public.events_now() e cross join lateral jsonb_array_elements(e.items) x join public.catalog c on c.item = thing and not c.bound where x ->> 'item' = thing;
  select c.arc_on into pays from public.catalog c where c.item = thing and c.enabled;
  if pays then select s.* into i from public.shop_items s where s.item = thing; end if;
  if special is not null then return case when i.item is not null and shown and public.weekend_off() > 0 then least(special, public.weekend_price(i.price)) else special end; end if;
  if i.item is null then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if i.kind <> 'shop' and not shown then raise exception 'not in the market now' using errcode = 'P0001'; end if;
  return case when shown then public.weekend_price(i.price) else i.price end;
end $$;

-- Legendaries are always in the Gem Exchange. Anything else can be paid with Gems whenever it could be bought with ARC.
create function public.gem_price(thing text) returns bigint
language plpgsql set search_path = '' as $$
declare cost bigint; always boolean; shown boolean := thing = any (public.market_now());
begin
  select g.gems, c.rarity = 4 or exists (select 1 from public.shop_items s where s.item = thing and s.kind = 'shop') or exists (select 1 from public.events_now() e cross join lateral jsonb_array_elements(e.items) x where x ->> 'item' = thing)
    into cost, always from public.gem_items g join public.catalog c on c.item = g.item and c.enabled and c.gems_on and not c.bound where g.item = thing;
  if cost is null then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if not always and not shown then raise exception 'not in the market now' using errcode = 'P0001'; end if;
  return case when shown then public.weekend_price(cost) else cost end;
end $$;

-- cost: the price the player confirmed. If the weekend, an event or the owner changed it in the meantime, nothing is charged.
drop function public.buy_item(uuid, text, boolean);
create function public.buy_item(request uuid, item text, free boolean default false, cost bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; due bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if s.own ? item then raise exception 'already owned' using errcode = 'P0001'; end if;
  due := public.sale_price(item);
  if cost is not null and cost <> due then raise exception 'offer changed' using errcode = 'P0001'; end if;
  due := public.shop_price(due, free);
  if s.balance < due then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - due, 'own', s.own || to_jsonb(item)), 'buy', jsonb_build_object('item', item, 'price', due));
end $$;
drop function public.buy_gems(uuid, text);
create function public.buy_gems(request uuid, item text, cost bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; due bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if s.own ? buy_gems.item then raise exception 'already owned' using errcode = 'P0001'; end if;
  due := public.gem_price(buy_gems.item);
  if cost is not null and cost <> due then raise exception 'offer changed' using errcode = 'P0001'; end if;
  return public.give(request, s, 'gems', 0, 0, -due, to_jsonb(array[buy_gems.item]), jsonb_build_object('why', buy_gems.item));
end $$;
-- Buy all pays in ARC, so it takes what is sold for ARC.
create or replace function public.buy_market(request uuid, cost bigint, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; things text[]; total bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select array_agg(c.item), sum(public.sale_price(c.item)) into things, total from unnest(public.market_now()) m (item) join public.catalog c on c.item = m.item and c.enabled and c.arc_on where not s.own ? c.item;
  if things is null then raise exception 'already owned' using errcode = 'P0001'; end if;
  if total is distinct from cost then raise exception 'offer changed' using errcode = 'P0001'; end if;
  total := public.shop_price(total, free);
  if s.balance < total then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - total, 'own', s.own || to_jsonb(things)), 'buy_all', jsonb_build_object('items', to_jsonb(things), 'price', total, 'why', cardinality(things) || ' market items'));
end $$;

-- gems: null leaves the Gem price as it is. An item that is not sold at all (pass, event, free) takes no price.
drop function public.owner_item_edit(text, boolean, integer, bigint);
create function public.owner_item_edit(item text, enabled boolean, rarity integer, price bigint, gems integer default null, arc_on boolean default true, gems_on boolean default true) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_owner();
  if rarity not between 0 and 5 or price not between 1 and 100000000 or gems not between 1 and 1000000 then raise exception 'odd amount' using errcode = 'P0001'; end if;
  if (price is not null or gems is not null) and not exists (select 1 from public.shop_items i where i.item = owner_item_edit.item) then raise exception 'not for sale' using errcode = 'P0001'; end if;
  update public.catalog c set enabled = owner_item_edit.enabled, rarity = owner_item_edit.rarity, value = coalesce(price, c.value), arc_on = owner_item_edit.arc_on, gems_on = owner_item_edit.gems_on, changed = true where c.item = owner_item_edit.item;
  if not found then raise exception 'no such item' using errcode = 'P0001'; end if;
  if price is not null then update public.shop_items i set price = owner_item_edit.price where i.item = owner_item_edit.item; end if;
  if gems is not null then insert into public.gem_items values (owner_item_edit.item, owner_item_edit.gems) on conflict on constraint gem_items_pkey do update set gems = excluded.gems; end if;
  update public.pack_items p set rarity = owner_item_edit.rarity where 'w:' || p.item = owner_item_edit.item;
  perform public.owner_note('item changed', null, jsonb_build_object('item', item, 'on', enabled, 'rarity', rarity, 'price', price, 'gems', gems, 'arc_on', arc_on, 'gems_on', gems_on));
  return true;
end $$;

-- The older functions, with one line changed each.
do $do$
declare f record; was text; now_ text;
begin
  for f in select * from (values
    ('public.owner_set(text, text, jsonb)', $a$when 'weekend_x' then (v #>> '{}')::integer between 1 and 5$a$, $b$when 'weekend_x' then (v #>> '{}')::integer between 1 and 5 when 'weekend_off' then (v #>> '{}')::integer between 0 and 90$b$),
    ('public.rewards_state()', $a$'on', c.enabled, 'price'$a$, $b$'on', c.enabled, 'arc', c.arc_on, 'gem', c.gems_on, 'price'$b$),
    -- What nobody could pay for does not take a place in the market.
    ('public.market_regular(bigint, integer)', $a$c.rarity < 4 and$a$, $b$c.rarity < 4 and (c.arc_on or c.gems_on and exists (select 1 from public.gem_items g where g.item = c.item)) and$b$),
    ('public.market_next(text)', 'where i.kind = tier', 'where i.kind = tier and (c.arc_on or c.gems_on and exists (select 1 from public.gem_items g where g.item = c.item))'),
    ('public.market_roll(bigint)', $a$where i.kind = 'market' and$a$, $b$where i.kind = 'market' and (c.arc_on or c.gems_on and exists (select 1 from public.gem_items g where g.item = c.item)) and$b$)
  ) x (name, a, b) loop
    was := pg_get_functiondef(f.name::regprocedure); now_ := replace(was, f.a, f.b);
    if was = now_ then raise exception '% has changed, write this migration again', f.name; end if;
    execute now_;
  end loop;
end $do$;

revoke execute on function public.weekend_off(), public.weekend_price(bigint), public.gem_price(text), public.buy_item(uuid, text, boolean, bigint), public.buy_gems(uuid, text, bigint), public.owner_item_edit(text, boolean, integer, bigint, integer, boolean, boolean) from public, anon, authenticated;
grant execute on function public.buy_item(uuid, text, boolean, bigint), public.buy_gems(uuid, text, bigint), public.owner_item_edit(text, boolean, integer, bigint, integer, boolean, boolean) to authenticated;
