-- Makeup, beards and earrings. Apply only after the page that can draw them is published: an older page does not know these items.

-- CATALOG START (made by tools/build-catalog.cjs)
insert into public.shop_items (item, price, kind, weight) values
  ('w:mk_rosy', 300, 'shop', null),
  ('w:mk_berry', 300, 'shop', null),
  ('w:mk_wing', 300, 'shop', null),
  ('w:mk_freckle', 300, 'shop', null),
  ('w:mk_peach', 300, 'shop', null),
  ('w:mk_red', 750, 'shop', null),
  ('w:mk_smoky', 750, 'shop', null),
  ('w:mk_double', 750, 'shop', null),
  ('w:mk_sunkiss', 750, 'shop', null),
  ('w:mk_dots', 750, 'shop', null),
  ('w:mk_hearts', 1500, 'shop', null),
  ('w:mk_tropic', 1500, 'shop', null),
  ('w:mk_petal', 1500, 'shop', null),
  ('w:mk_starry', 1500, 'shop', null),
  ('w:mk_gems', 1500, 'shop', null),
  ('w:mk_butterfly', 3500, 'shop', null),
  ('w:mk_leaf', 3500, 'shop', null),
  ('w:mk_ice', 3500, 'shop', null),
  ('w:mk_neon', 3500, 'shop', null),
  ('w:mk_mermaid', 3500, 'shop', null),
  ('w:bd_shadow', 300, 'shop', null),
  ('w:bd_tash', 300, 'shop', null),
  ('w:bd_goatee', 300, 'shop', null),
  ('w:bd_soul', 300, 'shop', null),
  ('w:bd_strap', 300, 'shop', null),
  ('w:bd_full', 750, 'shop', null),
  ('w:bd_handle', 750, 'shop', null),
  ('w:bd_dyke', 750, 'shop', null),
  ('w:bd_chops', 750, 'shop', null),
  ('w:bd_shoe', 750, 'shop', null),
  ('w:bd_viking', 1500, 'shop', null),
  ('w:bd_fork', 1500, 'shop', null),
  ('w:bd_lumber', 1500, 'shop', null),
  ('w:bd_beads', 1500, 'shop', null),
  ('w:bd_curl', 1500, 'shop', null),
  ('w:bd_wizard', 3500, 'shop', null),
  ('w:bd_garden', 3500, 'shop', null),
  ('w:bd_jolly', 3500, 'shop', null),
  ('w:bd_octo', 3500, 'shop', null),
  ('w:bd_frost', 3500, 'shop', null),
  ('w:er_stud', 300, 'shop', null),
  ('w:er_hoop', 300, 'shop', null),
  ('w:er_pearl', 300, 'shop', null),
  ('w:er_bar', 300, 'shop', null),
  ('w:er_smile', 300, 'shop', null),
  ('w:er_bighoop', 750, 'shop', null),
  ('w:er_drop', 750, 'shop', null),
  ('w:er_feather', 750, 'shop', null),
  ('w:er_cherry', 750, 'shop', null),
  ('w:er_cuff', 750, 'shop', null),
  ('w:er_moon', 1500, 'shop', null),
  ('w:er_dice', 1500, 'shop', null),
  ('w:er_bolt', 1500, 'shop', null),
  ('w:er_tape', 1500, 'shop', null),
  ('w:er_bunny', 1500, 'shop', null),
  ('w:er_chandelier', 3500, 'shop', null),
  ('w:er_sword', 3500, 'shop', null),
  ('w:er_ufo', 3500, 'shop', null),
  ('w:er_glass', 3500, 'shop', null),
  ('w:er_lantern', 3500, 'shop', null),
  ('w:mk_phoenix', 8000, 'legend_moving', null),
  ('w:mk_moon', 8000, 'legend_moving', null),
  ('w:mk_sakura', 8000, 'legend_moving', null),
  ('w:mk_glass', 8000, 'legend_moving', null),
  ('w:mk_tears', 8000, 'legend_moving', null),
  ('w:mk_galaxy', 25000, 'arcadium', null),
  ('w:mk_koi', 25000, 'arcadium', null),
  ('w:mk_doll', 25000, 'arcadium', null),
  ('w:mk_aurora', 25000, 'arcadium', null),
  ('w:mk_prism', 25000, 'arcadium', null),
  ('w:bd_inferno', 8000, 'legend_moving', null),
  ('w:bd_storm', 8000, 'legend_moving', null),
  ('w:bd_gold', 8000, 'legend_moving', null),
  ('w:bd_dragon', 8000, 'legend_moving', null),
  ('w:bd_autumn', 8000, 'legend_moving', null),
  ('w:bd_nebula', 25000, 'arcadium', null),
  ('w:bd_clock', 25000, 'arcadium', null),
  ('w:bd_tide', 25000, 'arcadium', null),
  ('w:bd_arcade', 25000, 'arcadium', null),
  ('w:bd_rune', 25000, 'arcadium', null),
  ('w:er_phoenix', 8000, 'legend_moving', null),
  ('w:er_jelly', 8000, 'legend_moving', null),
  ('w:er_cascade', 8000, 'legend_moving', null),
  ('w:er_chime', 8000, 'legend_moving', null),
  ('w:er_dancer', 8000, 'legend_moving', null),
  ('w:er_solar', 25000, 'arcadium', null),
  ('w:er_dragon', 25000, 'arcadium', null),
  ('w:er_cabinet', 25000, 'arcadium', null),
  ('w:er_globe', 25000, 'arcadium', null),
  ('w:er_portal', 25000, 'arcadium', null)
on conflict (item) do update set price = excluded.price, kind = excluded.kind, weight = excluded.weight;

insert into public.gem_items (item, gems) values
  ('w:mk_phoenix', 300),
  ('w:mk_moon', 300),
  ('w:mk_sakura', 300),
  ('w:mk_glass', 300),
  ('w:mk_tears', 300),
  ('w:bd_inferno', 300),
  ('w:bd_storm', 300),
  ('w:bd_gold', 300),
  ('w:bd_dragon', 300),
  ('w:bd_autumn', 300),
  ('w:er_phoenix', 300),
  ('w:er_jelly', 300),
  ('w:er_cascade', 300),
  ('w:er_chime', 300),
  ('w:er_dancer', 300)
on conflict (item) do update set gems = excluded.gems;

insert into public.pack_items (item, category, rarity) values
  ('mk_rosy', 'Makeup', 0),
  ('mk_berry', 'Makeup', 0),
  ('mk_wing', 'Makeup', 0),
  ('mk_freckle', 'Makeup', 0),
  ('mk_peach', 'Makeup', 0),
  ('mk_red', 'Makeup', 1),
  ('mk_smoky', 'Makeup', 1),
  ('mk_double', 'Makeup', 1),
  ('mk_sunkiss', 'Makeup', 1),
  ('mk_dots', 'Makeup', 1),
  ('mk_hearts', 'Makeup', 2),
  ('mk_tropic', 'Makeup', 2),
  ('mk_petal', 'Makeup', 2),
  ('mk_starry', 'Makeup', 2),
  ('mk_gems', 'Makeup', 2),
  ('mk_butterfly', 'Makeup', 3),
  ('mk_leaf', 'Makeup', 3),
  ('mk_ice', 'Makeup', 3),
  ('mk_neon', 'Makeup', 3),
  ('mk_mermaid', 'Makeup', 3),
  ('mk_phoenix', 'Makeup', 4),
  ('mk_moon', 'Makeup', 4),
  ('mk_sakura', 'Makeup', 4),
  ('mk_glass', 'Makeup', 4),
  ('mk_tears', 'Makeup', 4),
  ('mk_galaxy', 'Makeup', 5),
  ('mk_koi', 'Makeup', 5),
  ('mk_doll', 'Makeup', 5),
  ('mk_aurora', 'Makeup', 5),
  ('mk_prism', 'Makeup', 5),
  ('bd_shadow', 'Beards', 0),
  ('bd_tash', 'Beards', 0),
  ('bd_goatee', 'Beards', 0),
  ('bd_soul', 'Beards', 0),
  ('bd_strap', 'Beards', 0),
  ('bd_full', 'Beards', 1),
  ('bd_handle', 'Beards', 1),
  ('bd_dyke', 'Beards', 1),
  ('bd_chops', 'Beards', 1),
  ('bd_shoe', 'Beards', 1),
  ('bd_viking', 'Beards', 2),
  ('bd_fork', 'Beards', 2),
  ('bd_lumber', 'Beards', 2),
  ('bd_beads', 'Beards', 2),
  ('bd_curl', 'Beards', 2),
  ('bd_wizard', 'Beards', 3),
  ('bd_garden', 'Beards', 3),
  ('bd_jolly', 'Beards', 3),
  ('bd_octo', 'Beards', 3),
  ('bd_frost', 'Beards', 3),
  ('bd_inferno', 'Beards', 4),
  ('bd_storm', 'Beards', 4),
  ('bd_gold', 'Beards', 4),
  ('bd_dragon', 'Beards', 4),
  ('bd_autumn', 'Beards', 4),
  ('bd_nebula', 'Beards', 5),
  ('bd_clock', 'Beards', 5),
  ('bd_tide', 'Beards', 5),
  ('bd_arcade', 'Beards', 5),
  ('bd_rune', 'Beards', 5),
  ('er_stud', 'Accessories', 0),
  ('er_hoop', 'Accessories', 0),
  ('er_pearl', 'Accessories', 0),
  ('er_bar', 'Accessories', 0),
  ('er_smile', 'Accessories', 0),
  ('er_bighoop', 'Accessories', 1),
  ('er_drop', 'Accessories', 1),
  ('er_feather', 'Accessories', 1),
  ('er_cherry', 'Accessories', 1),
  ('er_cuff', 'Accessories', 1),
  ('er_moon', 'Accessories', 2),
  ('er_dice', 'Accessories', 2),
  ('er_bolt', 'Accessories', 2),
  ('er_tape', 'Accessories', 2),
  ('er_bunny', 'Accessories', 2),
  ('er_chandelier', 'Accessories', 3),
  ('er_sword', 'Accessories', 3),
  ('er_ufo', 'Accessories', 3),
  ('er_glass', 'Accessories', 3),
  ('er_lantern', 'Accessories', 3),
  ('er_phoenix', 'Accessories', 4),
  ('er_jelly', 'Accessories', 4),
  ('er_cascade', 'Accessories', 4),
  ('er_chime', 'Accessories', 4),
  ('er_dancer', 'Accessories', 4),
  ('er_solar', 'Accessories', 5),
  ('er_dragon', 'Accessories', 5),
  ('er_cabinet', 'Accessories', 5),
  ('er_globe', 'Accessories', 5),
  ('er_portal', 'Accessories', 5)
on conflict (item) do update set category = excluded.category, rarity = excluded.rarity;

-- CATALOG END

-- Internal: the pack category this character cannot wear. Random rewards leave it out. Same rule as fits() in cosmetics/shop.js.
create function public.other_body(save jsonb) returns text
language sql immutable set search_path = '' as $$ select case when save -> 'wear' ->> 'body' = 'female' then 'Beards' else 'Makeup' end $$;
revoke execute on function public.other_body(jsonb) from public, anon, authenticated;

-- Same as before, except that an All pack skips the category of the other body.
create or replace function public.open_pack(request uuid, pack text, rarity integer, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost bigint; won text;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if pack is null or not exists (select 1 from public.pack_items p where p.rarity = open_pack.rarity and (pack = 'All' or p.category = pack)) then raise exception 'unknown pack' using errcode = 'P0001'; end if;
  -- An opened pack must be kept or sold before the next one.
  if s.save -> 'pend' ->> 'id' is not null then raise exception 'pack waiting' using errcode = 'P0001'; end if;
  cost := public.shop_price((select p.price from public.pack_prices p where p.rarity = open_pack.rarity), free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  -- Every item the player does not own yet is equally likely. gen_random_uuid is cryptographically random.
  select p.item into won from public.pack_items p
    where p.rarity = open_pack.rarity and case when pack = 'All' then p.category <> public.other_body(s.save) else p.category = pack end and not s.own ? ('w:' || p.item)
    order by gen_random_uuid() limit 1;
  if won is null then raise exception 'nothing left' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb('w:' || won), 'pend', jsonb_build_object('id', request, 'item', won, 'cat', pack, 'paid', cost > 0)),
    'pack', jsonb_build_object('item', won, 'cat', pack, 'rarity', rarity, 'price', cost));
end $$;

-- Same as before, except that the day 7 cosmetic skips it too.
create or replace function public.claim_login(request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; today date := public.utc_day(now()); n integer; r public.login_rewards; x integer := public.reward_x(now()); thing text; extra integer := 0;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  n := public.login_step(s.uid, today);
  insert into public.login_claims (player_id, day, step) values (s.uid, today, n) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  select * into r from public.login_rewards q where q.step = n;
  if r.cosmetic then
    -- A random Epic the player does not own. Only things sold for ARC are in this list, so never a pass or exclusive item.
    select i.item into thing from public.shop_items i where i.price = 3500 and i.item like 'w:%' and not s.own ? i.item
      and not exists (select 1 from public.pack_items p where 'w:' || p.item = i.item and p.category = public.other_body(s.save)) order by gen_random_uuid() limit 1;
    if thing is null then extra := 40; end if;
  end if;
  -- The fixed rule for weekends: ARC and gems are doubled once, the cosmetic is not.
  return public.give(request, s, 'login', r.arc * x, 0, (r.gems + extra) * x, case when thing is null then '[]'::jsonb else jsonb_build_array(thing) end, jsonb_build_object('why', 'Day ' || n, 'x', x, 'step', n));
end $$;
