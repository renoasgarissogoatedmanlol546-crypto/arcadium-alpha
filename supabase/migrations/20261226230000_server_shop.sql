-- Purchases, packs and Battle Pass claims are decided here, not in the browser.
-- Every function locks the player's save, checks it, changes it and records a receipt in one transaction.
-- request is an id the browser makes once per click. Repeating it returns the first result and changes nothing.

create table public.shop_items (
  item text primary key,        -- 'w:' + id for things you wear, the plain id for the rest
  price integer not null check (price > 0),
  kind text not null,           -- shop: always sold. market: daily draw. set0-2: collection of the day. roll: 1% of days
  seq integer,
  weight integer
);
create table public.pack_items (item text primary key, category text not null);
create table public.pass_rewards (
  track text not null check (track in ('free', 'premium')),
  level integer not null check (level between 1 and 1000),
  item text not null,
  primary key (track, level)
);
create table public.receipts (
  id uuid primary key,
  player_id uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  result jsonb not null,
  sold boolean not null default false,
  created_at timestamptz not null default now()
);
create index receipts_player on public.receipts (player_id, created_at desc);
create table public.pass_owners (
  player_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
create table public.pass_claims (
  player_id uuid not null references auth.users (id) on delete cascade,
  track text not null,
  level integer not null,
  created_at timestamptz not null default now(),
  primary key (player_id, track, level)
);

-- CATALOG START (made by tools/build-catalog.cjs)
insert into public.shop_items (item, price, kind, seq, weight) values
  ('w:spiky', 300, 'shop', null, null),
  ('w:long', 300, 'shop', null, null),
  ('w:buzz', 300, 'shop', null, null),
  ('w:bob', 300, 'shop', null, null),
  ('w:mohawk', 750, 'shop', null, null),
  ('w:ponytail', 750, 'shop', null, null),
  ('w:afro', 750, 'shop', null, null),
  ('w:sidepart', 750, 'shop', null, null),
  ('w:pigtails', 750, 'shop', null, null),
  ('w:braids', 1500, 'shop', null, null),
  ('w:dreads', 1500, 'shop', null, null),
  ('w:topknot', 1500, 'shop', null, null),
  ('w:wolf', 1500, 'shop', null, null),
  ('w:curls', 1500, 'shop', null, null),
  ('w:comettail', 3500, 'shop', null, null),
  ('w:drill', 3500, 'shop', null, null),
  ('w:bubble', 3500, 'shop', null, null),
  ('w:crownbraid', 3500, 'shop', null, null),
  ('w:spacebuns', 3500, 'shop', null, null),
  ('w:phoenix', 8000, 'shop', null, null),
  ('w:tidal', 8000, 'shop', null, null),
  ('w:lionmane', 8000, 'shop', null, null),
  ('w:glacier', 8000, 'shop', null, null),
  ('w:pink', 300, 'shop', null, null),
  ('w:blue', 300, 'shop', null, null),
  ('w:cocoa', 750, 'shop', null, null),
  ('w:silver', 750, 'shop', null, null),
  ('w:cherrydip', 750, 'shop', null, null),
  ('w:split', 750, 'shop', null, null),
  ('w:mintroots', 750, 'shop', null, null),
  ('w:sunsetmelt', 1500, 'shop', null, null),
  ('w:lagoon', 1500, 'shop', null, null),
  ('w:tiger', 1500, 'shop', null, null),
  ('w:peppermint', 1500, 'shop', null, null),
  ('w:aurora', 3500, 'shop', null, null),
  ('w:opal', 3500, 'shop', null, null),
  ('w:lava', 3500, 'shop', null, null),
  ('w:leopard', 3500, 'shop', null, null),
  ('w:circuit', 3500, 'shop', null, null),
  ('w:moltengold', 8000, 'shop', null, null),
  ('w:galaxy', 8000, 'shop', null, null),
  ('w:frostfire', 8000, 'shop', null, null),
  ('w:koi', 8000, 'shop', null, null),
  ('w:hoodie', 300, 'shop', null, null),
  ('w:stripes', 300, 'shop', null, null),
  ('w:zip', 300, 'shop', null, null),
  ('w:tank', 300, 'shop', null, null),
  ('w:jacket', 750, 'shop', null, null),
  ('w:racer', 750, 'shop', null, null),
  ('w:armor', 750, 'shop', null, null),
  ('w:jersey', 750, 'shop', null, null),
  ('w:varsity', 750, 'shop', null, null),
  ('w:tux', 1500, 'shop', null, null),
  ('w:denim', 1500, 'shop', null, null),
  ('w:kimono', 1500, 'shop', null, null),
  ('w:utility', 1500, 'shop', null, null),
  ('w:nova', 3500, 'shop', null, null),
  ('w:cabinet', 3500, 'shop', null, null),
  ('w:ember', 8000, 'shop', null, null),
  ('w:courtcoat', 8000, 'shop', null, null),
  ('w:p_black', 300, 'shop', null, null),
  ('w:p_jogger', 300, 'shop', null, null),
  ('w:p_board', 300, 'shop', null, null),
  ('w:p_pajama', 300, 'shop', null, null),
  ('w:p_cargo', 750, 'shop', null, null),
  ('w:p_track', 750, 'shop', null, null),
  ('w:p_ripped', 750, 'shop', null, null),
  ('w:p_kilt', 750, 'shop', null, null),
  ('w:p_bell', 750, 'shop', null, null),
  ('w:p_camo', 1500, 'shop', null, null),
  ('w:p_hakama', 1500, 'shop', null, null),
  ('w:p_moto', 1500, 'shop', null, null),
  ('w:p_strap', 1500, 'shop', null, null),
  ('w:p_circuit', 3500, 'shop', null, null),
  ('w:p_ignite', 3500, 'shop', null, null),
  ('w:p_cabinet', 3500, 'shop', null, null),
  ('w:p_gold', 8000, 'shop', null, null),
  ('w:p_tide', 8000, 'shop', null, null),
  ('w:p_court', 8000, 'shop', null, null),
  ('w:s_boots', 300, 'shop', null, null),
  ('w:s_slip', 300, 'shop', null, null),
  ('w:s_slides', 300, 'shop', null, null),
  ('w:s_runner', 300, 'shop', null, null),
  ('w:s_high', 750, 'shop', null, null),
  ('w:s_loafer', 750, 'shop', null, null),
  ('w:s_rain', 750, 'shop', null, null),
  ('w:s_clog', 750, 'shop', null, null),
  ('w:s_cleats', 750, 'shop', null, null),
  ('w:s_skates', 1500, 'shop', null, null),
  ('w:s_platform', 1500, 'shop', null, null),
  ('w:s_combat', 1500, 'shop', null, null),
  ('w:s_geta', 1500, 'shop', null, null),
  ('w:s_rocket', 3500, 'shop', null, null),
  ('w:s_frost', 3500, 'shop', null, null),
  ('w:s_cabinet', 3500, 'shop', null, null),
  ('w:s_wing', 8000, 'shop', null, null),
  ('w:s_ember', 8000, 'shop', null, null),
  ('w:s_court', 8000, 'shop', null, null),
  ('w:beanie', 300, 'shop', null, null),
  ('w:cap', 300, 'shop', null, null),
  ('w:ears', 300, 'shop', null, null),
  ('w:party', 300, 'shop', null, null),
  ('w:bucket', 300, 'shop', null, null),
  ('w:phones', 750, 'shop', null, null),
  ('w:crown', 750, 'shop', null, null),
  ('w:horns', 750, 'shop', null, null),
  ('w:tophat', 750, 'shop', null, null),
  ('w:viking', 750, 'shop', null, null),
  ('w:pirate', 1500, 'shop', null, null),
  ('w:chef', 1500, 'shop', null, null),
  ('w:jester', 1500, 'shop', null, null),
  ('w:sombrero', 1500, 'shop', null, null),
  ('w:antenna', 1500, 'shop', null, null),
  ('w:wizard', 3500, 'shop', null, null),
  ('w:shark', 3500, 'shop', null, null),
  ('w:astro', 8000, 'shop', null, null),
  ('w:glasses', 300, 'shop', null, null),
  ('w:shades', 300, 'shop', null, null),
  ('w:roundwire', 300, 'shop', null, null),
  ('w:halfmoon', 300, 'shop', null, null),
  ('w:taped', 300, 'shop', null, null),
  ('w:visor', 750, 'shop', null, null),
  ('w:aviator', 750, 'shop', null, null),
  ('w:cateye', 750, 'shop', null, null),
  ('w:goggles', 750, 'shop', null, null),
  ('w:pixel', 750, 'shop', null, null),
  ('w:superstar', 1500, 'shop', null, null),
  ('w:monocle', 1500, 'shop', null, null),
  ('w:steamgog', 1500, 'shop', null, null),
  ('w:threed', 1500, 'shop', null, null),
  ('w:hudlens', 3500, 'shop', null, null),
  ('w:patch', 3500, 'shop', null, null),
  ('w:frostlens', 3500, 'shop', null, null),
  ('w:kaleido', 8000, 'shop', null, null),
  ('w:mariposa', 8000, 'shop', null, null),
  ('w:schoolbag', 300, 'shop', null, null),
  ('w:satchel', 300, 'shop', null, null),
  ('w:scarf', 300, 'shop', null, null),
  ('w:blueprint', 300, 'shop', null, null),
  ('w:bedroll', 300, 'shop', null, null),
  ('w:cape', 750, 'shop', null, null),
  ('w:wings', 750, 'shop', null, null),
  ('w:guitar', 750, 'shop', null, null),
  ('w:katanas', 750, 'shop', null, null),
  ('w:jetpack', 1500, 'shop', null, null),
  ('w:bee', 1500, 'shop', null, null),
  ('w:shell', 1500, 'shop', null, null),
  ('w:boombox', 1500, 'shop', null, null),
  ('w:monarch', 1500, 'shop', null, null),
  ('w:mecharms', 3500, 'shop', null, null),
  ('w:lanterns', 3500, 'shop', null, null),
  ('w:frostwings', 3500, 'shop', null, null),
  ('w:peacock', 8000, 'shop', null, null),
  ('w:reactor', 8000, 'shop', null, null),
  ('w:banner', 8000, 'shop', null, null),
  ('w:sunset', 300, 'shop', null, null),
  ('w:meadow', 300, 'shop', null, null),
  ('w:bedroom', 300, 'shop', null, null),
  ('w:beach', 300, 'shop', null, null),
  ('w:city', 750, 'shop', null, null),
  ('w:space', 750, 'shop', null, null),
  ('w:dunes', 750, 'shop', null, null),
  ('w:village', 750, 'shop', null, null),
  ('w:library', 750, 'shop', null, null),
  ('w:volcano', 1500, 'shop', null, null),
  ('w:reef', 1500, 'shop', null, null),
  ('w:shrine', 1500, 'shop', null, null),
  ('w:carnival', 1500, 'shop', null, null),
  ('w:royalhall', 3500, 'shop', null, null),
  ('w:auroramt', 3500, 'shop', null, null),
  ('w:forge', 3500, 'shop', null, null),
  ('w:clocktower', 3500, 'shop', null, null),
  ('w:highway', 8000, 'shop', null, null),
  ('w:stormspire', 8000, 'shop', null, null),
  ('w:moonbase', 8000, 'shop', null, null),
  ('w:dragonlair', 8000, 'shop', null, null),
  ('w:dust', 300, 'shop', null, null),
  ('w:softglow', 300, 'shop', null, null),
  ('w:breeze', 300, 'shop', null, null),
  ('w:confetti', 300, 'shop', null, null),
  ('w:fireflies', 300, 'shop', null, null),
  ('w:planes', 750, 'shop', null, null),
  ('w:plumes', 750, 'shop', null, null),
  ('w:rainshower', 750, 'shop', null, null),
  ('w:smokering', 750, 'shop', null, null),
  ('w:starstep', 750, 'shop', null, null),
  ('w:runes', 1500, 'shop', null, null),
  ('w:bats', 1500, 'shop', null, null),
  ('w:powerups', 1500, 'shop', null, null),
  ('w:coghalo', 1500, 'shop', null, null),
  ('w:sparkle', 3500, 'shop', null, null),
  ('w:bubbles', 3500, 'shop', null, null),
  ('w:hearts', 3500, 'shop', null, null),
  ('w:snow', 3500, 'shop', null, null),
  ('w:flames', 3500, 'shop', null, null),
  ('w:orbit', 3500, 'shop', null, null),
  ('w:lightning', 8000, 'shop', null, null),
  ('w:matrix', 8000, 'shop', null, null),
  ('w:rainbow', 8000, 'shop', null, null),
  ('w:stars', 8000, 'shop', null, null),
  ('w:chick', 300, 'shop', null, null),
  ('w:hamster', 300, 'shop', null, null),
  ('w:snail', 300, 'shop', null, null),
  ('w:turtle', 300, 'shop', null, null),
  ('w:bowlfish', 300, 'shop', null, null),
  ('w:cat', 750, 'shop', null, null),
  ('w:dog', 750, 'shop', null, null),
  ('w:frog', 750, 'shop', null, null),
  ('w:hedgehog', 750, 'shop', null, null),
  ('w:axolotl', 1500, 'shop', null, null),
  ('w:ghost', 3500, 'shop', null, null),
  ('w:drone', 3500, 'shop', null, null),
  ('w:unicorn', 8000, 'shop', null, null),
  ('w:babydragon', 8000, 'shop', null, null),
  ('w:kitsunespirit', 8000, 'shop', null, null),
  ('coupe', 400, 'shop', null, null),
  ('muscle', 1200, 'shop', null, null),
  ('sport', 3500, 'shop', null, null),
  ('chiron', 10000, 'shop', null, null),
  ('b1', 800, 'shop', null, null),
  ('b2', 2500, 'shop', null, null),
  ('b3', 7000, 'shop', null, null),
  ('w:sakura', 3500, 'market', 1, 8),
  ('w:music', 3500, 'market', 2, 8),
  ('w:leaves', 3500, 'market', 3, 8),
  ('w:cash', 8000, 'market', 4, 2),
  ('w:butterfly', 8000, 'market', 5, 2),
  ('w:comet', 8000, 'market', 6, 2),
  ('w:panda', 1500, 'market', 7, 20),
  ('w:owl', 1500, 'market', 8, 20),
  ('w:penguin', 1500, 'market', 9, 20),
  ('w:octo', 3500, 'market', 10, 8),
  ('w:fox', 3500, 'market', 11, 8),
  ('w:trex', 8000, 'market', 12, 2),
  ('🦁', 750, 'market', 13, 30),
  ('👑', 3500, 'market', 14, 8),
  ('Road Runner', 1500, 'market', 15, 20),
  ('Arcade Legend', 8000, 'market', 16, 2),
  ('w:c_od_top', 3500, 'set0', null, null),
  ('w:c_lc_top', 8000, 'set1', null, null),
  ('w:c_ec_top', 8000, 'set2', null, null),
  ('w:c_od_pants', 3500, 'set0', null, null),
  ('w:c_lc_pants', 8000, 'set1', null, null),
  ('w:c_ec_pants', 8000, 'set2', null, null),
  ('w:c_od_shoes', 3500, 'set0', null, null),
  ('w:c_lc_shoes', 8000, 'set1', null, null),
  ('w:c_ec_shoes', 8000, 'set2', null, null),
  ('w:c_od_hat', 3500, 'set0', null, null),
  ('w:c_lc_hat', 8000, 'set1', null, null),
  ('w:c_ec_hat', 8000, 'set2', null, null),
  ('w:c_od_eyes', 3500, 'set0', null, null),
  ('w:c_lc_eyes', 8000, 'set1', null, null),
  ('w:c_ec_eyes', 8000, 'set2', null, null),
  ('w:arcadium', 25000, 'roll', null, null);

insert into public.pack_items (item, category) values
  ('gorgon', 'Hair'),
  ('zerog', 'Hair'),
  ('constell', 'Hair'),
  ('glitchcut', 'Hair'),
  ('singweave', 'Hair'),
  ('signal', 'Hair'),
  ('ink', 'Hair'),
  ('corona', 'Hair'),
  ('source', 'Hair'),
  ('c_cc_top', 'Hoodies'),
  ('leviathan', 'Shirts'),
  ('clockheart', 'Shirts'),
  ('livingcanvas', 'Shirts'),
  ('p_nebula', 'Pants'),
  ('c_cc_pants', 'Pants'),
  ('p_clock', 'Pants'),
  ('p_phantom', 'Pants'),
  ('s_hover', 'Shoes'),
  ('c_cc_shoes', 'Shoes'),
  ('s_clock', 'Shoes'),
  ('s_dragon', 'Shoes'),
  ('c_cc_hat', 'Headwear'),
  ('oracle', 'Headwear'),
  ('cabhelm', 'Headwear'),
  ('dragonlord', 'Headwear'),
  ('c_cc_eyes', 'Eyewear'),
  ('hypno', 'Eyewear'),
  ('portal', 'Eyewear'),
  ('broadcast', 'Eyewear'),
  ('blackhole', 'Accessories'),
  ('clockwings', 'Accessories'),
  ('aquarium', 'Accessories'),
  ('arcadium', 'Backgrounds'),
  ('inmachine', 'Backgrounds'),
  ('horizon', 'Backgrounds'),
  ('clockverse', 'Backgrounds'),
  ('gravwell', 'Accessories'),
  ('waterdragon', 'Accessories'),
  ('totality', 'Accessories'),
  ('bossfight', 'Accessories'),
  ('starwhale', 'Accessories'),
  ('clockfly', 'Accessories'),
  ('minicab', 'Accessories'),
  ('hydra', 'Accessories');

insert into public.pass_rewards (track, level, item) values
  ('free', 3, 'Season Pioneer'),
  ('free', 5, 'w:bunny'),
  ('free', 10, 'w:flame'),
  ('free', 15, 'w:kite'),
  ('free', 20, 'w:s_bunny'),
  ('free', 25, 'w:neon'),
  ('free', 30, '🎮'),
  ('free', 35, 'w:p_splatter'),
  ('free', 45, 'w:heart'),
  ('free', 50, 'w:halo'),
  ('free', 55, 'Token Hunter'),
  ('free', 60, 'w:arcadebg'),
  ('free', 75, 'w:skylanterns'),
  ('free', 90, 'w:robot'),
  ('free', 100, 'w:fire'),
  ('free', 150, 'Centurion'),
  ('free', 175, 'w:diamond'),
  ('free', 250, 'w:royal'),
  ('free', 300, '🏆'),
  ('free', 400, 'w:ruby'),
  ('free', 500, 'Grandmaster'),
  ('free', 600, 'w:dragon'),
  ('free', 800, 'w:void'),
  ('free', 1000, 'w:cosmic'),
  ('premium', 1, 'w:equalizer'),
  ('premium', 3, 'Premium Pilot'),
  ('premium', 5, 'w:s_light'),
  ('premium', 10, 'w:parka'),
  ('premium', 15, 'w:slime'),
  ('premium', 20, 'w:p_scale'),
  ('premium', 25, 'w:kitsune'),
  ('premium', 30, '⚡'),
  ('premium', 40, 'w:alley'),
  ('premium', 50, 'w:blades'),
  ('premium', 60, 'w:ronin'),
  ('premium', 75, 'w:scanner'),
  ('premium', 90, 'w:phoenixchick'),
  ('premium', 100, 'w:stormhood'),
  ('premium', 110, '💎'),
  ('premium', 125, 'w:pharaoh'),
  ('premium', 150, 'w:prism'),
  ('premium', 175, 'w:skyisles'),
  ('premium', 200, 'w:p_storm'),
  ('premium', 250, 'w:s_storm'),
  ('premium', 300, 'w:stormwings'),
  ('premium', 325, 'Eye of the Storm'),
  ('premium', 350, 'w:rebirth'),
  ('premium', 400, 'w:stormcrown'),
  ('premium', 500, 'w:stormling'),
  ('premium', 600, 'w:livingflame'),
  ('premium', 750, 'w:abyss'),
  ('premium', 800, 'ARCADIUM Elite'),
  ('premium', 1000, 'w:dragoneye');
-- CATALOG END

-- Players may read the lists and their own records. Only the functions below write.
alter table public.shop_items enable row level security;
alter table public.pack_items enable row level security;
alter table public.pass_rewards enable row level security;
alter table public.receipts enable row level security;
alter table public.pass_owners enable row level security;
alter table public.pass_claims enable row level security;
revoke all on public.shop_items, public.pack_items, public.pass_rewards, public.receipts, public.pass_owners, public.pass_claims from anon, authenticated;
grant select on public.shop_items, public.pack_items, public.pass_rewards, public.receipts, public.pass_owners, public.pass_claims to authenticated;
create policy shop_items_read on public.shop_items for select to authenticated using (true);
create policy pack_items_read on public.pack_items for select to authenticated using (true);
create policy pass_rewards_read on public.pass_rewards for select to authenticated using (true);
create policy receipts_read on public.receipts for select to authenticated using (player_id = (select auth.uid()));
create policy pass_owners_read on public.pass_owners for select to authenticated using (player_id = (select auth.uid()));
create policy pass_claims_read on public.pass_claims for select to authenticated using (player_id = (select auth.uid()));

-- Internal: lock the save and look for an earlier answer to the same request.
create function public.shop_begin(request uuid, out uid uuid, out save jsonb, out balance numeric, out own jsonb, out answer jsonb)
language plpgsql set search_path = '' as $$
declare r public.receipts;
begin
  uid := auth.uid();
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if request is null then raise exception 'no request id' using errcode = 'P0001'; end if;
  select d.data into save from public.docs d where d.path = 'saves/' || uid for update;
  select * into r from public.receipts x where x.id = request;
  if found then
    if r.player_id <> uid then raise exception 'not your request' using errcode = '42501'; end if;
    answer := r.result;
    return;
  end if;
  if save is null then raise exception 'no save' using errcode = 'P0001'; end if;
  balance := case when jsonb_typeof(save -> 'arc') = 'number' then (save ->> 'arc')::numeric else 0 end;
  own := case when jsonb_typeof(save -> 'own') = 'array' then save -> 'own' else '[]'::jsonb end;
end $$;

-- Internal: write the changed save and the receipt.
create function public.shop_finish(request uuid, uid uuid, save jsonb, patch jsonb, kind text, result jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare
  answer jsonb := result || jsonb_build_object('id', request, 'kind', kind);
  was numeric := case when jsonb_typeof(save -> 'at') = 'number' then (save ->> 'at')::numeric else 0 end;
begin
  insert into public.receipts (id, player_id, kind, result) values (request, uid, kind, answer);
  update public.docs d set data = save || patch || jsonb_build_object('at', greatest(was + 1, floor(extract(epoch from now()) * 1000)))
    where d.path = 'saves/' || uid;
  return answer;
end $$;

-- Internal: free is the owner's test mode.
create function public.shop_price(price bigint, free boolean) returns bigint
language plpgsql set search_path = '' as $$
begin
  if not coalesce(free, false) then return price; end if;
  if not public.is_arcadium_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
  return 0;
end $$;

-- Same list as Cosmetics.market() in cosmetics/catalog.js.
create function public.market_items(day bigint) returns text[]
language plpgsql stable set search_path = '' as $$
declare
  x bigint := day * 7919 % 2147483646 + 1;
  names text[]; weights integer[]; picked text[] := '{}';
  t double precision; k integer;
begin
  if (day * 48271 % 2147483647) * 16807 % 2147483647 / 2147483647::double precision < 0.01 then
    select array_agg(s.item) into picked from public.shop_items s where s.kind = 'roll';
  end if;
  select array_agg(s.item order by s.seq), array_agg(s.weight order by s.seq) into names, weights from public.shop_items s where s.kind = 'market';
  for n in 1..3 loop x := x * 16807 % 2147483647; end loop;
  for n in 1..6 loop
    x := x * 16807 % 2147483647;
    t := x / 2147483647::double precision * (select sum(w) from unnest(weights) w);
    k := 1;
    loop
      t := t - weights[k];
      exit when t <= 0;
      k := k + 1;
    end loop;
    picked := picked || names[k];
    names := names[:k - 1] || names[k + 1:];
    weights := weights[:k - 1] || weights[k + 1:];
  end loop;
  return picked || (select array_agg(s.item) from public.shop_items s where s.kind = 'set' || day % 3);
end $$;

-- Same numbers as passArc() and level() in the game.
create function public.pass_arc(track text, l integer) returns integer
language sql immutable set search_path = '' as $$
  select case
    when track = 'free' then case when l % 100 = 0 then l * 10 when l % 10 = 0 then l * 4 else 10 + l / 5 end
    when l % 100 = 0 then l * 15 when l % 10 = 0 then 250 + l * 3 when l % 5 = 0 then 120 + l else 25 + l / 4 end
$$;
create function public.pass_level(save jsonb) returns integer
language sql immutable set search_path = '' as $$
  select least(1000, case when xp < 1625 then 1 + floor(sqrt(xp / 65)) else 6 + floor((xp - 1625) / 650) end)::integer
  from (select greatest(0, case when jsonb_typeof(save -> 'xp') = 'number' then (save ->> 'xp')::numeric else 0 end) xp) s
$$;

-- What happened to an earlier request? null: it never arrived, so nothing was charged.
create function public.find_receipt(request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.result from public.receipts r where r.id = request and r.player_id = auth.uid()
$$;

create function public.buy_item(request uuid, item text, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; thing public.shop_items; cost bigint; today bigint := floor(extract(epoch from now()) / 86400);
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into thing from public.shop_items i where i.item = buy_item.item;
  if not found then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if s.own ? thing.item then raise exception 'already owned' using errcode = 'P0001'; end if;
  -- The market day follows the player's clock, so accept the days it can be somewhere on Earth.
  if thing.kind <> 'shop' and not exists (select 1 from generate_series(today - 1, today + 2) d where thing.item = any (public.market_items(d))) then
    raise exception 'not in the market today' using errcode = 'P0001';
  end if;
  cost := public.shop_price(thing.price, free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb(thing.item)),
    'buy', jsonb_build_object('item', thing.item, 'price', cost));
end $$;

create function public.open_pack(request uuid, pack text, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost bigint; won text;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if pack is null or (pack <> 'All' and not exists (select 1 from public.pack_items p where p.category = pack)) then raise exception 'unknown pack' using errcode = 'P0001'; end if;
  -- An opened pack must be kept or sold before the next one.
  if s.save -> 'pend' ->> 'id' is not null then raise exception 'pack waiting' using errcode = 'P0001'; end if;
  cost := public.shop_price(25000, free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  -- Every item the player does not own yet is equally likely. gen_random_uuid is cryptographically random.
  select p.item into won from public.pack_items p
    where (pack = 'All' or p.category = pack) and not s.own ? ('w:' || p.item)
    order by gen_random_uuid() limit 1;
  if won is null then raise exception 'nothing left' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb('w:' || won), 'pend', jsonb_build_object('id', request, 'item', won, 'cat', pack, 'paid', cost > 0)),
    'pack', jsonb_build_object('item', won, 'cat', pack, 'price', cost));
end $$;

-- Sell the item from the pack that was just opened. Each pack can be sold once.
create function public.sell_pack(request uuid, pack uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; opened public.receipts; paid bigint; thing text;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into opened from public.receipts r where r.id = pack and r.player_id = s.uid and r.kind = 'pack' for update;
  if not found or opened.sold or s.save -> 'pend' ->> 'id' is distinct from pack::text then raise exception 'nothing to sell' using errcode = 'P0001'; end if;
  thing := 'w:' || (opened.result ->> 'item');
  paid := case when (opened.result ->> 'price')::bigint > 0 then 5000 else 0 end;
  update public.receipts r set sold = true where r.id = pack;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance + paid, 'own', s.own - thing, 'pend', '{}'::jsonb),
    'sell', jsonb_build_object('pack', pack, 'item', thing, 'arc', paid));
end $$;

create function public.buy_premium(request uuid, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if exists (select 1 from public.pass_owners p where p.player_id = s.uid) then raise exception 'already premium' using errcode = 'P0001'; end if;
  cost := public.shop_price(10000, free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  insert into public.pass_owners (player_id) values (s.uid);
  -- Level and earlier claims are left alone, so every premium reward up to the current level opens at once.
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - cost, 'prem', true), 'premium', jsonb_build_object('price', cost));
end $$;

-- One reward (track and lvl), or everything that is ready when lvl is null.
create function public.claim_pass(request uuid, track text default 'all', lvl integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; reached integer; premium boolean; old_level integer; fresh jsonb; gain bigint; things jsonb;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if track is null or track not in ('free', 'premium', 'all') then raise exception 'unknown track' using errcode = 'P0001'; end if;
  reached := public.pass_level(s.save);
  premium := exists (select 1 from public.pass_owners p where p.player_id = s.uid);
  if track = 'premium' and not premium then raise exception 'premium needed' using errcode = 'P0001'; end if;
  if lvl is not null and (lvl < 1 or lvl > reached) then raise exception 'level not reached' using errcode = 'P0001'; end if;
  -- Levels claimed before the two-track pass were paid then. New items on those levels can still be claimed.
  old_level := case when jsonb_typeof(s.save -> 'bp') = 'number' then least(1000, (s.save ->> 'bp')::numeric)::integer else 0 end;

  with wanted as (
    select t.track, g.level from (values ('free'), ('premium')) t (track), generate_series(coalesce(lvl, 1), coalesce(lvl, reached)) g (level)
    where claim_pass.track in ('all', t.track) and (t.track = 'free' or premium)
  ), done as (
    insert into public.pass_claims (player_id, track, level) select s.uid, w.track, w.level from wanted w
    on conflict do nothing returning pass_claims.track, pass_claims.level
  )
  select coalesce(jsonb_agg(left(d.track, 1) || d.level order by d.level, d.track), '[]'::jsonb),
    coalesce(sum(case when d.track = 'free' and d.level <= old_level then 0 else public.pass_arc(d.track, d.level) end), 0)
    into fresh, gain from done d;

  -- Includes items claimed earlier that are missing from the save, so a lost item comes back.
  select coalesce(jsonb_agg(r.item order by r.level), '[]'::jsonb) into things from public.pass_rewards r
    where claim_pass.track in ('all', r.track) and (r.track = 'free' or premium)
      and r.level between coalesce(lvl, 1) and coalesce(lvl, reached) and not s.own ? r.item;

  if fresh = '[]'::jsonb and things = '[]'::jsonb then raise exception 'nothing to claim' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance + gain, 'own', s.own || things, 'prem', premium,
      'earned', gain + case when jsonb_typeof(s.save -> 'earned') = 'number' then (s.save ->> 'earned')::numeric else 0 end,
      'cl', case when jsonb_typeof(s.save -> 'cl') = 'array' then s.save -> 'cl' else '[]'::jsonb end || fresh),
    'claim', jsonb_build_object('arc', gain, 'items', things, 'claims', fresh));
end $$;

-- What the player really owns, in case a save lost it.
create function public.pass_state() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'premium', exists (select 1 from public.pass_owners p where p.player_id = auth.uid()),
    'claims', coalesce((select jsonb_agg(left(c.track, 1) || c.level order by c.level) from public.pass_claims c where c.player_id = auth.uid()), '[]'::jsonb))
$$;

revoke execute on function public.shop_begin(uuid), public.shop_finish(uuid, uuid, jsonb, jsonb, text, jsonb), public.shop_price(bigint, boolean),
  public.market_items(bigint), public.pass_arc(text, integer), public.pass_level(jsonb) from public, anon, authenticated;
revoke execute on function public.find_receipt(uuid), public.buy_item(uuid, text, boolean), public.open_pack(uuid, text, boolean), public.sell_pack(uuid, uuid),
  public.buy_premium(uuid, boolean), public.claim_pass(uuid, text, integer), public.pass_state() from public, anon;
grant execute on function public.find_receipt(uuid), public.buy_item(uuid, text, boolean), public.open_pack(uuid, text, boolean), public.sell_pack(uuid, uuid),
  public.buy_premium(uuid, boolean), public.claim_pass(uuid, text, integer), public.pass_state() to authenticated;
