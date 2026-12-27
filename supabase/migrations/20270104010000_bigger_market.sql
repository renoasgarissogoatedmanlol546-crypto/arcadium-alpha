-- The market shows 15 cosmetics at a time and can be bought as a whole. The chances of a Legendary (20%) and an ARCADIUM item (1%) per refresh are the same as before.

-- Internal: cosmetics from the regular catalogue, Common to Epic, that were not in the last two markets.
create function public.market_regular(s bigint, n integer) returns text[]
language sql volatile set search_path = '' as $$
  select coalesce(array_agg(p.item), '{}') from (
    select i.item from public.shop_items i join public.catalog c on c.item = i.item and c.enabled
    where i.kind = 'shop' and i.item like 'w:%' and c.rarity < 4 and i.item not in (select unnest(r.items) from (select m.items from public.market_refreshes m where m.slot < s order by m.slot desc limit 2) r)
    order by -ln(1 - random()) / (array[40, 30, 20, 10])[c.rarity + 1] limit n) p
$$;
create or replace function public.market_roll(s bigint) returns text[]
language plpgsql set search_path = '' as $$
declare picks text[]; one text; roll double precision := random();
begin
  -- Six that only the market and packs have, and regular ones up to 15.
  select coalesce(array_agg(p.item), '{}') into picks from (
    select i.item from public.shop_items i join public.catalog c on c.item = i.item and c.enabled
    where i.kind = 'market' and i.item not in (select unnest(r.items) from (select m.items from public.market_refreshes m where m.slot < s order by m.slot desc limit 2) r)
    order by -ln(1 - random()) / i.weight limit 6) p;
  picks := picks || public.market_regular(s, 15 - cardinality(picks));
  if roll < 0.20 then one := public.market_next(case when roll < 0.10 then 'legend_moving' else 'legend' end); if one is not null then picks := one || picks; end if; end if;
  if random() < 0.01 then one := public.market_next('arcadium'); if one is not null then picks := one || picks; end if; end if;
  insert into public.market_refreshes (slot, items) values (s, picks);
  return picks;
end $$;
revoke execute on function public.market_regular(bigint, integer), public.market_roll(bigint) from public, anon, authenticated;

-- The market that is open now grows at once, instead of at the next refresh.
update public.market_refreshes m set items = m.items || public.market_regular(m.slot, 9) where m.slot = floor(extract(epoch from now()) / 21600) and cardinality(m.items) < 15;

-- Everything in the market the player does not own yet, in one purchase: all of it or nothing.
-- cost: the total the player agreed to. If the market or a price has changed since, nothing is bought.
create function public.buy_market(request uuid, cost bigint, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; things text[]; total bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select array_agg(c.item), sum(public.sale_price(c.item)) into things, total from unnest(public.market_now()) m (item) join public.catalog c on c.item = m.item and c.enabled where not s.own ? c.item;
  if things is null then raise exception 'already owned' using errcode = 'P0001'; end if;
  if total is distinct from cost then raise exception 'offer changed' using errcode = 'P0001'; end if;
  total := public.shop_price(total, free);
  if s.balance < total then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - total, 'own', s.own || to_jsonb(things)), 'buy_all', jsonb_build_object('items', to_jsonb(things), 'price', total, 'why', cardinality(things) || ' market items'));
end $$;
revoke execute on function public.buy_market(uuid, bigint, boolean) from public, anon;
grant execute on function public.buy_market(uuid, bigint, boolean) to authenticated;
