-- Purchases, packs and Battle Pass claims are decided here, not in the browser.
-- Every function locks the player's save, checks it, changes it and records a receipt in one transaction.
-- request is an id the browser makes once per click. Repeating it returns the first result and changes nothing.

create table public.shop_items (
  item text primary key,        -- 'w:' + id for things you wear, the plain id for the rest
  price integer not null check (price > 0),
  kind text not null check (kind in ('shop', 'market', 'legend', 'legend_moving', 'arcadium')),   -- shop: always sold. The others only while the market shows them
  weight integer                -- market only: how often it is picked for the six regular places
);
create table public.gem_items (item text primary key, gems integer not null check (gems > 0));
create table public.exclusive_items (item text primary key);   -- premium Battle Pass only, checked by guard_exclusives() below
create table public.market_refreshes (
  slot bigint primary key,      -- six-hour periods since 1970, UTC
  items text[] not null,
  created_at timestamptz not null default now()
);
create table public.game_rules (game text primary key, par integer not null, goal integer, seq integer not null);   -- goal: only games that can be the daily challenge
create table public.pack_prices (rarity integer primary key, price bigint not null, sell bigint not null check (sell >= 0 and sell < price));   -- 0 Common to 5 ARCADIUM
create table public.pack_items (item text primary key, category text not null, rarity integer not null references public.pack_prices);
create table public.pass_rewards (
  track text not null check (track in ('free', 'premium')),
  level integer not null check (level between 1 and 200),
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
insert into public.shop_items (item, price, kind, weight) values
  ('w:spiky', 300, 'shop', null),
  ('w:long', 300, 'shop', null),
  ('w:buzz', 300, 'shop', null),
  ('w:bob', 300, 'shop', null),
  ('w:mohawk', 750, 'shop', null),
  ('w:ponytail', 750, 'shop', null),
  ('w:afro', 750, 'shop', null),
  ('w:sidepart', 750, 'shop', null),
  ('w:pigtails', 750, 'shop', null),
  ('w:braids', 1500, 'shop', null),
  ('w:dreads', 1500, 'shop', null),
  ('w:topknot', 1500, 'shop', null),
  ('w:wolf', 1500, 'shop', null),
  ('w:curls', 1500, 'shop', null),
  ('w:comettail', 3500, 'shop', null),
  ('w:drill', 3500, 'shop', null),
  ('w:bubble', 3500, 'shop', null),
  ('w:crownbraid', 3500, 'shop', null),
  ('w:spacebuns', 3500, 'shop', null),
  ('w:pink', 300, 'shop', null),
  ('w:blue', 300, 'shop', null),
  ('w:cocoa', 750, 'shop', null),
  ('w:silver', 750, 'shop', null),
  ('w:cherrydip', 750, 'shop', null),
  ('w:split', 750, 'shop', null),
  ('w:mintroots', 750, 'shop', null),
  ('w:sunsetmelt', 1500, 'shop', null),
  ('w:lagoon', 1500, 'shop', null),
  ('w:tiger', 1500, 'shop', null),
  ('w:peppermint', 1500, 'shop', null),
  ('w:aurora', 3500, 'shop', null),
  ('w:opal', 3500, 'shop', null),
  ('w:lava', 3500, 'shop', null),
  ('w:leopard', 3500, 'shop', null),
  ('w:circuit', 3500, 'shop', null),
  ('w:hoodie', 300, 'shop', null),
  ('w:stripes', 300, 'shop', null),
  ('w:zip', 300, 'shop', null),
  ('w:tank', 300, 'shop', null),
  ('w:jacket', 750, 'shop', null),
  ('w:racer', 750, 'shop', null),
  ('w:armor', 750, 'shop', null),
  ('w:jersey', 750, 'shop', null),
  ('w:varsity', 750, 'shop', null),
  ('w:tux', 1500, 'shop', null),
  ('w:denim', 1500, 'shop', null),
  ('w:kimono', 1500, 'shop', null),
  ('w:utility', 1500, 'shop', null),
  ('w:nova', 3500, 'shop', null),
  ('w:p_black', 300, 'shop', null),
  ('w:p_jogger', 300, 'shop', null),
  ('w:p_board', 300, 'shop', null),
  ('w:p_pajama', 300, 'shop', null),
  ('w:p_cargo', 750, 'shop', null),
  ('w:p_track', 750, 'shop', null),
  ('w:p_ripped', 750, 'shop', null),
  ('w:p_kilt', 750, 'shop', null),
  ('w:p_bell', 750, 'shop', null),
  ('w:p_camo', 1500, 'shop', null),
  ('w:p_hakama', 1500, 'shop', null),
  ('w:p_moto', 1500, 'shop', null),
  ('w:p_strap', 1500, 'shop', null),
  ('w:p_circuit', 3500, 'shop', null),
  ('w:p_ignite', 3500, 'shop', null),
  ('w:s_boots', 300, 'shop', null),
  ('w:s_slip', 300, 'shop', null),
  ('w:s_slides', 300, 'shop', null),
  ('w:s_runner', 300, 'shop', null),
  ('w:s_high', 750, 'shop', null),
  ('w:s_loafer', 750, 'shop', null),
  ('w:s_rain', 750, 'shop', null),
  ('w:s_clog', 750, 'shop', null),
  ('w:s_cleats', 750, 'shop', null),
  ('w:s_skates', 1500, 'shop', null),
  ('w:s_platform', 1500, 'shop', null),
  ('w:s_combat', 1500, 'shop', null),
  ('w:s_geta', 1500, 'shop', null),
  ('w:s_rocket', 3500, 'shop', null),
  ('w:s_frost', 3500, 'shop', null),
  ('w:beanie', 300, 'shop', null),
  ('w:cap', 300, 'shop', null),
  ('w:ears', 300, 'shop', null),
  ('w:party', 300, 'shop', null),
  ('w:bucket', 300, 'shop', null),
  ('w:phones', 750, 'shop', null),
  ('w:crown', 750, 'shop', null),
  ('w:horns', 750, 'shop', null),
  ('w:tophat', 750, 'shop', null),
  ('w:viking', 750, 'shop', null),
  ('w:pirate', 1500, 'shop', null),
  ('w:chef', 1500, 'shop', null),
  ('w:jester', 1500, 'shop', null),
  ('w:sombrero', 1500, 'shop', null),
  ('w:antenna', 1500, 'shop', null),
  ('w:wizard', 3500, 'shop', null),
  ('w:shark', 3500, 'shop', null),
  ('w:glasses', 300, 'shop', null),
  ('w:shades', 300, 'shop', null),
  ('w:roundwire', 300, 'shop', null),
  ('w:halfmoon', 300, 'shop', null),
  ('w:taped', 300, 'shop', null),
  ('w:visor', 750, 'shop', null),
  ('w:aviator', 750, 'shop', null),
  ('w:cateye', 750, 'shop', null),
  ('w:goggles', 750, 'shop', null),
  ('w:pixel', 750, 'shop', null),
  ('w:superstar', 1500, 'shop', null),
  ('w:monocle', 1500, 'shop', null),
  ('w:threed', 1500, 'shop', null),
  ('w:hudlens', 3500, 'shop', null),
  ('w:patch', 3500, 'shop', null),
  ('w:frostlens', 3500, 'shop', null),
  ('w:schoolbag', 300, 'shop', null),
  ('w:satchel', 300, 'shop', null),
  ('w:scarf', 300, 'shop', null),
  ('w:blueprint', 300, 'shop', null),
  ('w:bedroll', 300, 'shop', null),
  ('w:cape', 750, 'shop', null),
  ('w:wings', 750, 'shop', null),
  ('w:guitar', 750, 'shop', null),
  ('w:katanas', 750, 'shop', null),
  ('w:jetpack', 1500, 'shop', null),
  ('w:bee', 1500, 'shop', null),
  ('w:shell', 1500, 'shop', null),
  ('w:boombox', 1500, 'shop', null),
  ('w:monarch', 1500, 'shop', null),
  ('w:mecharms', 3500, 'shop', null),
  ('w:lanterns', 3500, 'shop', null),
  ('w:frostwings', 3500, 'shop', null),
  ('w:sunset', 300, 'shop', null),
  ('w:meadow', 300, 'shop', null),
  ('w:bedroom', 300, 'shop', null),
  ('w:beach', 300, 'shop', null),
  ('w:city', 750, 'shop', null),
  ('w:space', 750, 'shop', null),
  ('w:dunes', 750, 'shop', null),
  ('w:village', 750, 'shop', null),
  ('w:library', 750, 'shop', null),
  ('w:volcano', 1500, 'shop', null),
  ('w:reef', 1500, 'shop', null),
  ('w:shrine', 1500, 'shop', null),
  ('w:carnival', 1500, 'shop', null),
  ('w:royalhall', 3500, 'shop', null),
  ('w:auroramt', 3500, 'shop', null),
  ('w:dust', 300, 'shop', null),
  ('w:softglow', 300, 'shop', null),
  ('w:breeze', 300, 'shop', null),
  ('w:confetti', 300, 'shop', null),
  ('w:fireflies', 300, 'shop', null),
  ('w:planes', 750, 'shop', null),
  ('w:plumes', 750, 'shop', null),
  ('w:rainshower', 750, 'shop', null),
  ('w:smokering', 750, 'shop', null),
  ('w:starstep', 750, 'shop', null),
  ('w:runes', 1500, 'shop', null),
  ('w:bats', 1500, 'shop', null),
  ('w:powerups', 1500, 'shop', null),
  ('w:sparkle', 3500, 'shop', null),
  ('w:bubbles', 3500, 'shop', null),
  ('w:hearts', 3500, 'shop', null),
  ('w:snow', 3500, 'shop', null),
  ('w:orbit', 3500, 'shop', null),
  ('w:chick', 300, 'shop', null),
  ('w:hamster', 300, 'shop', null),
  ('w:snail', 300, 'shop', null),
  ('w:turtle', 300, 'shop', null),
  ('w:bowlfish', 300, 'shop', null),
  ('w:cat', 750, 'shop', null),
  ('w:dog', 750, 'shop', null),
  ('w:frog', 750, 'shop', null),
  ('w:hedgehog', 750, 'shop', null),
  ('w:ghost', 3500, 'shop', null),
  ('w:drone', 3500, 'shop', null),
  ('coupe', 400, 'shop', null),
  ('muscle', 1200, 'shop', null),
  ('sport', 3500, 'shop', null),
  ('chiron', 10000, 'shop', null),
  ('b1', 800, 'shop', null),
  ('b2', 2500, 'shop', null),
  ('b3', 7000, 'shop', null),
  ('w:phoenix', 8000, 'legend_moving', null),
  ('w:tidal', 8000, 'legend_moving', null),
  ('w:lionmane', 8000, 'legend', null),
  ('w:glacier', 8000, 'legend', null),
  ('w:gorgon', 25000, 'arcadium', null),
  ('w:zerog', 25000, 'arcadium', null),
  ('w:constell', 25000, 'arcadium', null),
  ('w:glitchcut', 25000, 'arcadium', null),
  ('w:moltengold', 8000, 'legend_moving', null),
  ('w:galaxy', 8000, 'legend_moving', null),
  ('w:frostfire', 8000, 'legend_moving', null),
  ('w:koi', 8000, 'legend_moving', null),
  ('w:singweave', 25000, 'arcadium', null),
  ('w:signal', 25000, 'arcadium', null),
  ('w:ink', 25000, 'arcadium', null),
  ('w:corona', 25000, 'arcadium', null),
  ('w:source', 25000, 'arcadium', null),
  ('w:c_od_top', 3500, 'market', 10),
  ('w:c_lc_top', 8000, 'legend_moving', null),
  ('w:c_ec_top', 8000, 'legend_moving', null),
  ('w:courtcoat', 8000, 'legend_moving', null),
  ('w:livingcanvas', 25000, 'arcadium', null),
  ('w:c_od_pants', 3500, 'market', 10),
  ('w:p_gold', 8000, 'legend', null),
  ('w:c_lc_pants', 8000, 'legend_moving', null),
  ('w:c_ec_pants', 8000, 'legend_moving', null),
  ('w:p_court', 8000, 'legend', null),
  ('w:p_nebula', 25000, 'arcadium', null),
  ('w:p_phantom', 25000, 'arcadium', null),
  ('w:c_od_shoes', 3500, 'market', 10),
  ('w:s_wing', 8000, 'legend_moving', null),
  ('w:c_lc_shoes', 8000, 'legend_moving', null),
  ('w:c_ec_shoes', 8000, 'legend_moving', null),
  ('w:s_court', 8000, 'legend', null),
  ('w:s_hover', 25000, 'arcadium', null),
  ('w:e_ronin', 3500, 'market', 10),
  ('w:e_jazz', 3500, 'market', 10),
  ('w:e_honey', 3500, 'market', 10),
  ('w:e_crane', 3500, 'market', 10),
  ('w:e_chem', 3500, 'market', 10),
  ('w:e_charro', 3500, 'market', 10),
  ('w:e_diver', 3500, 'market', 10),
  ('w:e_poncho', 3500, 'market', 10),
  ('w:e_chess', 3500, 'market', 10),
  ('w:l_peacock', 8000, 'legend_moving', null),
  ('w:l_glass', 8000, 'legend_moving', null),
  ('w:l_tiger', 8000, 'legend_moving', null),
  ('w:l_sand', 8000, 'legend_moving', null),
  ('w:l_kitsune', 8000, 'legend_moving', null),
  ('w:l_carousel', 8000, 'legend_moving', null),
  ('w:l_koi', 8000, 'legend_moving', null),
  ('w:l_maestro', 8000, 'legend_moving', null),
  ('w:l_corsair', 8000, 'legend_moving', null),
  ('w:a_library', 25000, 'arcadium', null),
  ('w:a_city', 25000, 'arcadium', null),
  ('w:a_sun', 25000, 'arcadium', null),
  ('w:a_moth', 25000, 'arcadium', null),
  ('w:a_theatre', 25000, 'arcadium', null),
  ('w:a_geode', 25000, 'arcadium', null),
  ('w:a_seasons', 25000, 'arcadium', null),
  ('w:a_titan', 25000, 'arcadium', null),
  ('w:a_porcelain', 25000, 'arcadium', null),
  ('w:a_cards', 25000, 'arcadium', null),
  ('w:c_od_hat', 3500, 'market', 10),
  ('w:c_lc_hat', 8000, 'legend_moving', null),
  ('w:c_ec_hat', 8000, 'legend_moving', null),
  ('w:astro', 8000, 'legend', null),
  ('w:oracle', 25000, 'arcadium', null),
  ('w:c_od_eyes', 3500, 'market', 10),
  ('w:c_lc_eyes', 8000, 'legend_moving', null),
  ('w:c_ec_eyes', 8000, 'legend_moving', null),
  ('w:kaleido', 8000, 'legend_moving', null),
  ('w:mariposa', 8000, 'legend_moving', null),
  ('w:hypno', 25000, 'arcadium', null),
  ('w:portal', 25000, 'arcadium', null),
  ('w:broadcast', 25000, 'arcadium', null),
  ('w:peacock', 8000, 'legend_moving', null),
  ('w:reactor', 8000, 'legend_moving', null),
  ('w:banner', 8000, 'legend_moving', null),
  ('w:blackhole', 25000, 'arcadium', null),
  ('w:highway', 8000, 'legend_moving', null),
  ('w:moonbase', 8000, 'legend_moving', null),
  ('w:arcadium', 25000, 'arcadium', null),
  ('w:horizon', 25000, 'arcadium', null),
  ('w:sakura', 3500, 'market', 10),
  ('w:music', 3500, 'market', 10),
  ('w:leaves', 3500, 'market', 10),
  ('w:matrix', 8000, 'legend_moving', null),
  ('w:rainbow', 8000, 'legend_moving', null),
  ('w:stars', 8000, 'legend_moving', null),
  ('w:cash', 8000, 'legend_moving', null),
  ('w:butterfly', 8000, 'legend_moving', null),
  ('w:comet', 8000, 'legend_moving', null),
  ('w:gravwell', 25000, 'arcadium', null),
  ('w:totality', 25000, 'arcadium', null),
  ('w:panda', 1500, 'market', 20),
  ('w:owl', 1500, 'market', 20),
  ('w:penguin', 1500, 'market', 20),
  ('w:unicorn', 8000, 'legend_moving', null),
  ('w:trex', 8000, 'legend_moving', null),
  ('w:kitsunespirit', 8000, 'legend_moving', null),
  ('w:starwhale', 25000, 'arcadium', null),
  ('🦁', 750, 'market', 30),
  ('👑', 3500, 'market', 10),
  ('Road Runner', 1500, 'market', 20),
  ('Arcade Legend', 8000, 'legend', null);

insert into public.gem_items (item, gems) values
  ('w:phoenix', 300),
  ('w:tidal', 300),
  ('w:lionmane', 200),
  ('w:glacier', 200),
  ('w:moltengold', 300),
  ('w:galaxy', 300),
  ('w:frostfire', 300),
  ('w:koi', 300),
  ('w:c_lc_top', 300),
  ('w:c_ec_top', 300),
  ('w:courtcoat', 300),
  ('w:p_gold', 200),
  ('w:c_lc_pants', 300),
  ('w:c_ec_pants', 300),
  ('w:p_court', 200),
  ('w:s_wing', 300),
  ('w:c_lc_shoes', 300),
  ('w:c_ec_shoes', 300),
  ('w:s_court', 200),
  ('w:l_peacock', 300),
  ('w:l_glass', 300),
  ('w:l_tiger', 300),
  ('w:l_sand', 300),
  ('w:l_kitsune', 300),
  ('w:l_carousel', 300),
  ('w:l_koi', 300),
  ('w:l_maestro', 300),
  ('w:l_corsair', 300),
  ('w:c_lc_hat', 300),
  ('w:c_ec_hat', 300),
  ('w:astro', 200),
  ('w:c_lc_eyes', 300),
  ('w:c_ec_eyes', 300),
  ('w:kaleido', 300),
  ('w:mariposa', 300),
  ('w:peacock', 300),
  ('w:reactor', 300),
  ('w:banner', 300),
  ('w:highway', 300),
  ('w:moonbase', 300),
  ('w:matrix', 300),
  ('w:rainbow', 300),
  ('w:stars', 300),
  ('w:cash', 300),
  ('w:butterfly', 300),
  ('w:comet', 300),
  ('w:unicorn', 300),
  ('w:trex', 300),
  ('w:kitsunespirit', 300);

insert into public.exclusive_items (item) values
  ('w:cabinet'),
  ('w:ember'),
  ('w:c_cc_top'),
  ('w:leviathan'),
  ('w:stormhood'),
  ('w:clockheart'),
  ('w:dragonplate'),
  ('w:p_scale'),
  ('w:p_cabinet'),
  ('w:p_tide'),
  ('w:p_ember'),
  ('w:c_cc_pants'),
  ('w:p_storm'),
  ('w:p_clock'),
  ('w:s_cabinet'),
  ('w:s_ember'),
  ('w:s_tide'),
  ('w:c_cc_shoes'),
  ('w:s_storm'),
  ('w:s_clock'),
  ('w:s_dragon'),
  ('w:c_cc_hat'),
  ('w:stormcrown'),
  ('w:cabhelm'),
  ('w:dragonlord'),
  ('w:steamgog'),
  ('w:c_cc_eyes'),
  ('w:dragoneye'),
  ('w:dragon'),
  ('w:clockwings'),
  ('w:stormwings'),
  ('w:aquarium'),
  ('w:arcadebg'),
  ('w:forge'),
  ('w:clocktower'),
  ('w:stormspire'),
  ('w:dragonlair'),
  ('w:inmachine'),
  ('w:abyss'),
  ('w:clockverse'),
  ('w:coghalo'),
  ('w:flames'),
  ('w:lightning'),
  ('w:rebirth'),
  ('w:waterdragon'),
  ('w:bossfight'),
  ('w:axolotl'),
  ('w:octo'),
  ('w:fox'),
  ('w:slime'),
  ('w:babydragon'),
  ('w:phoenixchick'),
  ('w:clockfly'),
  ('w:minicab'),
  ('w:stormling'),
  ('w:hydra');

insert into public.game_rules (game, par, goal, seq) values
  ('carhw', 2000, 6000, 1),
  ('motohw', 2000, 6000, 2),
  ('snake', 300, 400, 3),
  ('bricks', 400, 400, 4),
  ('blast', 300, 600, 5),
  ('traffic', 250, 500, 6),
  ('memory', 700, 760, 7),
  ('mole', 250, 350, 8),
  ('react', 1500, 1900, 9),
  ('ttt', 100, null, 10),
  ('flap', 100, 250, 11),
  ('runner', 300, 700, 12),
  ('aim', 300, 450, 13),
  ('color', 200, 350, 14),
  ('mines', 700, 850, 15),
  ('slide', 700, 850, 16),
  ('word', 250, null, 17),
  ('echo', 100, 240, 18),
  ('four', 150, null, 19),
  ('draw', 300, 250, 20);

insert into public.pack_prices (rarity, price, sell) values
  (0, 250, 50),
  (1, 600, 120),
  (2, 1200, 240),
  (3, 2800, 560),
  (4, 6400, 1280),
  (5, 25000, 5000);

insert into public.pack_items (item, category, rarity) values
  ('spiky', 'Hair', 0),
  ('long', 'Hair', 0),
  ('buzz', 'Hair', 0),
  ('bob', 'Hair', 0),
  ('mohawk', 'Hair', 1),
  ('ponytail', 'Hair', 1),
  ('afro', 'Hair', 1),
  ('sidepart', 'Hair', 1),
  ('pigtails', 'Hair', 1),
  ('braids', 'Hair', 2),
  ('dreads', 'Hair', 2),
  ('topknot', 'Hair', 2),
  ('wolf', 'Hair', 2),
  ('curls', 'Hair', 2),
  ('comettail', 'Hair', 3),
  ('drill', 'Hair', 3),
  ('bubble', 'Hair', 3),
  ('crownbraid', 'Hair', 3),
  ('spacebuns', 'Hair', 3),
  ('phoenix', 'Hair', 4),
  ('tidal', 'Hair', 4),
  ('lionmane', 'Hair', 4),
  ('glacier', 'Hair', 4),
  ('gorgon', 'Hair', 5),
  ('zerog', 'Hair', 5),
  ('constell', 'Hair', 5),
  ('glitchcut', 'Hair', 5),
  ('pink', 'Hair', 0),
  ('blue', 'Hair', 0),
  ('cocoa', 'Hair', 1),
  ('silver', 'Hair', 1),
  ('cherrydip', 'Hair', 1),
  ('split', 'Hair', 1),
  ('mintroots', 'Hair', 1),
  ('sunsetmelt', 'Hair', 2),
  ('lagoon', 'Hair', 2),
  ('tiger', 'Hair', 2),
  ('peppermint', 'Hair', 2),
  ('aurora', 'Hair', 3),
  ('opal', 'Hair', 3),
  ('lava', 'Hair', 3),
  ('leopard', 'Hair', 3),
  ('circuit', 'Hair', 3),
  ('moltengold', 'Hair', 4),
  ('galaxy', 'Hair', 4),
  ('frostfire', 'Hair', 4),
  ('koi', 'Hair', 4),
  ('singweave', 'Hair', 5),
  ('signal', 'Hair', 5),
  ('ink', 'Hair', 5),
  ('corona', 'Hair', 5),
  ('source', 'Hair', 5),
  ('hoodie', 'Outfits', 0),
  ('stripes', 'Outfits', 0),
  ('zip', 'Outfits', 0),
  ('tank', 'Outfits', 0),
  ('jacket', 'Outfits', 1),
  ('racer', 'Outfits', 1),
  ('armor', 'Outfits', 1),
  ('jersey', 'Outfits', 1),
  ('varsity', 'Outfits', 1),
  ('tux', 'Outfits', 2),
  ('denim', 'Outfits', 2),
  ('kimono', 'Outfits', 2),
  ('utility', 'Outfits', 2),
  ('nova', 'Outfits', 3),
  ('c_od_top', 'Outfits', 3),
  ('c_lc_top', 'Outfits', 4),
  ('c_ec_top', 'Outfits', 4),
  ('courtcoat', 'Outfits', 4),
  ('livingcanvas', 'Outfits', 5),
  ('p_black', 'Gear', 0),
  ('p_jogger', 'Gear', 0),
  ('p_board', 'Gear', 0),
  ('p_pajama', 'Gear', 0),
  ('p_cargo', 'Gear', 1),
  ('p_track', 'Gear', 1),
  ('p_ripped', 'Gear', 1),
  ('p_kilt', 'Gear', 1),
  ('p_bell', 'Gear', 1),
  ('p_camo', 'Gear', 2),
  ('p_hakama', 'Gear', 2),
  ('p_moto', 'Gear', 2),
  ('p_strap', 'Gear', 2),
  ('p_circuit', 'Gear', 3),
  ('c_od_pants', 'Gear', 3),
  ('p_ignite', 'Gear', 3),
  ('p_gold', 'Gear', 4),
  ('c_lc_pants', 'Gear', 4),
  ('c_ec_pants', 'Gear', 4),
  ('p_court', 'Gear', 4),
  ('p_nebula', 'Gear', 5),
  ('p_phantom', 'Gear', 5),
  ('s_boots', 'Gear', 0),
  ('s_slip', 'Gear', 0),
  ('s_slides', 'Gear', 0),
  ('s_runner', 'Gear', 0),
  ('s_high', 'Gear', 1),
  ('s_loafer', 'Gear', 1),
  ('s_rain', 'Gear', 1),
  ('s_clog', 'Gear', 1),
  ('s_cleats', 'Gear', 1),
  ('s_skates', 'Gear', 2),
  ('s_platform', 'Gear', 2),
  ('s_combat', 'Gear', 2),
  ('s_geta', 'Gear', 2),
  ('s_rocket', 'Gear', 3),
  ('c_od_shoes', 'Gear', 3),
  ('s_frost', 'Gear', 3),
  ('s_wing', 'Gear', 4),
  ('c_lc_shoes', 'Gear', 4),
  ('c_ec_shoes', 'Gear', 4),
  ('s_court', 'Gear', 4),
  ('s_hover', 'Gear', 5),
  ('e_ronin', 'Outfits', 3),
  ('e_jazz', 'Outfits', 3),
  ('e_honey', 'Outfits', 3),
  ('e_crane', 'Outfits', 3),
  ('e_chem', 'Outfits', 3),
  ('e_charro', 'Outfits', 3),
  ('e_diver', 'Outfits', 3),
  ('e_poncho', 'Outfits', 3),
  ('e_chess', 'Outfits', 3),
  ('l_peacock', 'Outfits', 4),
  ('l_glass', 'Outfits', 4),
  ('l_tiger', 'Outfits', 4),
  ('l_sand', 'Outfits', 4),
  ('l_kitsune', 'Outfits', 4),
  ('l_carousel', 'Outfits', 4),
  ('l_koi', 'Outfits', 4),
  ('l_maestro', 'Outfits', 4),
  ('l_corsair', 'Outfits', 4),
  ('a_library', 'Outfits', 5),
  ('a_city', 'Outfits', 5),
  ('a_sun', 'Outfits', 5),
  ('a_moth', 'Outfits', 5),
  ('a_theatre', 'Outfits', 5),
  ('a_geode', 'Outfits', 5),
  ('a_seasons', 'Outfits', 5),
  ('a_titan', 'Outfits', 5),
  ('a_porcelain', 'Outfits', 5),
  ('a_cards', 'Outfits', 5),
  ('beanie', 'Gear', 0),
  ('cap', 'Gear', 0),
  ('ears', 'Gear', 0),
  ('party', 'Gear', 0),
  ('bucket', 'Gear', 0),
  ('phones', 'Gear', 1),
  ('crown', 'Gear', 1),
  ('horns', 'Gear', 1),
  ('tophat', 'Gear', 1),
  ('viking', 'Gear', 1),
  ('pirate', 'Gear', 2),
  ('chef', 'Gear', 2),
  ('jester', 'Gear', 2),
  ('sombrero', 'Gear', 2),
  ('antenna', 'Gear', 2),
  ('wizard', 'Gear', 3),
  ('shark', 'Gear', 3),
  ('c_od_hat', 'Gear', 3),
  ('c_lc_hat', 'Gear', 4),
  ('c_ec_hat', 'Gear', 4),
  ('astro', 'Gear', 4),
  ('oracle', 'Gear', 5),
  ('glasses', 'Gear', 0),
  ('shades', 'Gear', 0),
  ('roundwire', 'Gear', 0),
  ('halfmoon', 'Gear', 0),
  ('taped', 'Gear', 0),
  ('visor', 'Gear', 1),
  ('aviator', 'Gear', 1),
  ('cateye', 'Gear', 1),
  ('goggles', 'Gear', 1),
  ('pixel', 'Gear', 1),
  ('superstar', 'Gear', 2),
  ('monocle', 'Gear', 2),
  ('threed', 'Gear', 2),
  ('c_od_eyes', 'Gear', 3),
  ('hudlens', 'Gear', 3),
  ('patch', 'Gear', 3),
  ('frostlens', 'Gear', 3),
  ('c_lc_eyes', 'Gear', 4),
  ('c_ec_eyes', 'Gear', 4),
  ('kaleido', 'Gear', 4),
  ('mariposa', 'Gear', 4),
  ('hypno', 'Gear', 5),
  ('portal', 'Gear', 5),
  ('broadcast', 'Gear', 5),
  ('schoolbag', 'Accessories', 0),
  ('satchel', 'Accessories', 0),
  ('scarf', 'Accessories', 0),
  ('blueprint', 'Accessories', 0),
  ('bedroll', 'Accessories', 0),
  ('cape', 'Accessories', 1),
  ('wings', 'Accessories', 1),
  ('guitar', 'Accessories', 1),
  ('katanas', 'Accessories', 1),
  ('jetpack', 'Accessories', 2),
  ('bee', 'Accessories', 2),
  ('shell', 'Accessories', 2),
  ('boombox', 'Accessories', 2),
  ('monarch', 'Accessories', 2),
  ('mecharms', 'Accessories', 3),
  ('lanterns', 'Accessories', 3),
  ('frostwings', 'Accessories', 3),
  ('peacock', 'Accessories', 4),
  ('reactor', 'Accessories', 4),
  ('banner', 'Accessories', 4),
  ('blackhole', 'Accessories', 5),
  ('sunset', 'Accessories', 0),
  ('meadow', 'Accessories', 0),
  ('bedroom', 'Accessories', 0),
  ('beach', 'Accessories', 0),
  ('city', 'Accessories', 1),
  ('space', 'Accessories', 1),
  ('dunes', 'Accessories', 1),
  ('village', 'Accessories', 1),
  ('library', 'Accessories', 1),
  ('volcano', 'Accessories', 2),
  ('reef', 'Accessories', 2),
  ('shrine', 'Accessories', 2),
  ('carnival', 'Accessories', 2),
  ('royalhall', 'Accessories', 3),
  ('auroramt', 'Accessories', 3),
  ('highway', 'Accessories', 4),
  ('moonbase', 'Accessories', 4),
  ('arcadium', 'Accessories', 5),
  ('horizon', 'Accessories', 5),
  ('dust', 'Accessories', 0),
  ('softglow', 'Accessories', 0),
  ('breeze', 'Accessories', 0),
  ('confetti', 'Accessories', 0),
  ('fireflies', 'Accessories', 0),
  ('planes', 'Accessories', 1),
  ('plumes', 'Accessories', 1),
  ('rainshower', 'Accessories', 1),
  ('smokering', 'Accessories', 1),
  ('starstep', 'Accessories', 1),
  ('runes', 'Accessories', 2),
  ('bats', 'Accessories', 2),
  ('powerups', 'Accessories', 2),
  ('sparkle', 'Accessories', 3),
  ('bubbles', 'Accessories', 3),
  ('hearts', 'Accessories', 3),
  ('snow', 'Accessories', 3),
  ('orbit', 'Accessories', 3),
  ('sakura', 'Accessories', 3),
  ('music', 'Accessories', 3),
  ('leaves', 'Accessories', 3),
  ('matrix', 'Accessories', 4),
  ('rainbow', 'Accessories', 4),
  ('stars', 'Accessories', 4),
  ('cash', 'Accessories', 4),
  ('butterfly', 'Accessories', 4),
  ('comet', 'Accessories', 4),
  ('gravwell', 'Accessories', 5),
  ('totality', 'Accessories', 5),
  ('chick', 'Accessories', 0),
  ('hamster', 'Accessories', 0),
  ('snail', 'Accessories', 0),
  ('turtle', 'Accessories', 0),
  ('bowlfish', 'Accessories', 0),
  ('cat', 'Accessories', 1),
  ('dog', 'Accessories', 1),
  ('frog', 'Accessories', 1),
  ('hedgehog', 'Accessories', 1),
  ('panda', 'Accessories', 2),
  ('owl', 'Accessories', 2),
  ('penguin', 'Accessories', 2),
  ('ghost', 'Accessories', 3),
  ('drone', 'Accessories', 3),
  ('unicorn', 'Accessories', 4),
  ('trex', 'Accessories', 4),
  ('kitsunespirit', 'Accessories', 4),
  ('starwhale', 'Accessories', 5);

insert into public.pass_rewards (track, level, item) values
  ('free', 2, 'Season Pioneer'),
  ('free', 4, 'w:bunny'),
  ('free', 7, 'w:flame'),
  ('free', 10, 'w:kite'),
  ('free', 14, 'w:s_bunny'),
  ('free', 18, 'w:neon'),
  ('free', 22, '🎮'),
  ('free', 26, 'w:p_splatter'),
  ('free', 31, 'w:heart'),
  ('free', 37, 'w:halo'),
  ('free', 42, 'Token Hunter'),
  ('free', 48, 'w:skylanterns'),
  ('free', 50, 'w:e_vinyl'),
  ('free', 56, 'w:robot'),
  ('free', 62, 'w:fire'),
  ('free', 70, 'w:diamond'),
  ('free', 80, 'w:royal'),
  ('free', 90, '🏆'),
  ('free', 100, 'Centurion'),
  ('free', 115, 'w:ruby'),
  ('free', 130, 'w:void'),
  ('free', 150, 'w:l_garden'),
  ('free', 175, 'Grandmaster'),
  ('free', 200, 'w:cosmic'),
  ('premium', 1, 'w:equalizer'),
  ('premium', 2, 'w:slime'),
  ('premium', 4, 'w:p_cabinet'),
  ('premium', 6, 'w:s_light'),
  ('premium', 8, 'w:s_cabinet'),
  ('premium', 10, 'w:arcadebg'),
  ('premium', 12, 'w:parka'),
  ('premium', 14, 'w:minicab'),
  ('premium', 16, 'Premium Pilot'),
  ('premium', 18, 'w:bossfight'),
  ('premium', 20, 'w:cabhelm'),
  ('premium', 22, 'w:inmachine'),
  ('premium', 25, 'w:cabinet'),
  ('premium', 28, 'w:kitsune'),
  ('premium', 30, '⚡'),
  ('premium', 32, 'w:forge'),
  ('premium', 34, 'w:fox'),
  ('premium', 36, 'w:p_ember'),
  ('premium', 38, 'w:flames'),
  ('premium', 40, 'w:s_ember'),
  ('premium', 43, 'w:alley'),
  ('premium', 45, 'w:phoenixchick'),
  ('premium', 47, 'w:ronin'),
  ('premium', 50, 'w:ember'),
  ('premium', 55, 'w:rebirth'),
  ('premium', 58, 'w:stormspire'),
  ('premium', 60, 'w:p_storm'),
  ('premium', 63, 'w:scanner'),
  ('premium', 65, 'w:s_storm'),
  ('premium', 68, 'w:lightning'),
  ('premium', 70, 'w:stormcrown'),
  ('premium', 75, 'w:stormhood'),
  ('premium', 78, 'w:stormling'),
  ('premium', 80, 'Eye of the Storm'),
  ('premium', 82, 'w:pharaoh'),
  ('premium', 85, 'w:stormwings'),
  ('premium', 88, 'w:axolotl'),
  ('premium', 90, 'w:p_tide'),
  ('premium', 93, 'w:octo'),
  ('premium', 95, 'w:s_tide'),
  ('premium', 98, '💎'),
  ('premium', 100, 'w:leviathan'),
  ('premium', 104, 'w:waterdragon'),
  ('premium', 108, 'w:aquarium'),
  ('premium', 112, 'w:abyss'),
  ('premium', 115, 'w:steamgog'),
  ('premium', 117, 'w:coghalo'),
  ('premium', 120, 'w:p_clock'),
  ('premium', 122, 'w:clocktower'),
  ('premium', 125, 'w:clockheart'),
  ('premium', 128, 'w:s_clock'),
  ('premium', 132, 'w:clockwings'),
  ('premium', 135, 'w:clockfly'),
  ('premium', 140, 'w:clockverse'),
  ('premium', 142, 'w:skyisles'),
  ('premium', 144, 'w:babydragon'),
  ('premium', 146, 'w:p_scale'),
  ('premium', 148, 'w:dragonlair'),
  ('premium', 150, 'w:dragonplate'),
  ('premium', 154, 'w:s_dragon'),
  ('premium', 158, 'w:dragon'),
  ('premium', 162, 'w:hydra'),
  ('premium', 166, 'w:dragoneye'),
  ('premium', 170, 'w:dragonlord'),
  ('premium', 173, 'w:prism'),
  ('premium', 176, 'w:blades'),
  ('premium', 180, 'w:c_cc_shoes'),
  ('premium', 184, 'w:livingflame'),
  ('premium', 188, 'w:c_cc_pants'),
  ('premium', 192, 'w:c_cc_eyes'),
  ('premium', 195, 'ARCADIUM Elite'),
  ('premium', 197, 'w:c_cc_hat'),
  ('premium', 200, 'w:c_cc_top');
-- CATALOG END

-- Players may read the lists and their own records. Only the functions below write.
alter table public.shop_items enable row level security;
alter table public.pack_items enable row level security;
alter table public.pack_prices enable row level security;
alter table public.pass_rewards enable row level security;
alter table public.gem_items enable row level security;
alter table public.exclusive_items enable row level security;
alter table public.market_refreshes enable row level security;
alter table public.game_rules enable row level security;
alter table public.receipts enable row level security;
alter table public.pass_owners enable row level security;
alter table public.pass_claims enable row level security;
revoke all on public.shop_items, public.gem_items, public.exclusive_items, public.market_refreshes, public.game_rules, public.pack_items, public.pack_prices, public.pass_rewards, public.receipts, public.pass_owners, public.pass_claims from anon, authenticated;
grant select on public.shop_items, public.gem_items, public.exclusive_items, public.market_refreshes, public.game_rules, public.pack_items, public.pack_prices, public.pass_rewards, public.receipts, public.pass_owners, public.pass_claims to authenticated;
create policy shop_items_read on public.shop_items for select to authenticated using (true);
create policy gem_items_read on public.gem_items for select to authenticated using (true);
create policy exclusive_items_read on public.exclusive_items for select to authenticated using (true);
create policy market_refreshes_read on public.market_refreshes for select to authenticated using (true);
create policy game_rules_read on public.game_rules for select to authenticated using (true);
create policy pack_items_read on public.pack_items for select to authenticated using (true);
create policy pack_prices_read on public.pack_prices for select to authenticated using (true);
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

-- The market. The first request in each six-hour period rolls it, everyone sees the same list, and every list is kept.
-- These chances are separate from packs: 20% one Legendary (half of them animated, so 10% animated), 1% one ARCADIUM.
-- Internal: the item of a tier that has been away longest (history of about three years).
create function public.market_next(tier text) returns text
language sql set search_path = '' as $$
  select i.item from public.shop_items i
    left join (select unnest(m.items) item, max(m.slot) last from (select * from public.market_refreshes order by slot desc limit 4500) m group by 1) h on h.item = i.item
  where i.kind = tier order by h.last nulls first, random() limit 1
$$;
create function public.market_roll(s bigint) returns text[]
language plpgsql set search_path = '' as $$
declare picks text[]; one text; roll double precision := random();
begin
  -- Six regular places. Nothing from the last two refreshes comes back.
  select array_agg(p.item) into picks from (
    select i.item from public.shop_items i
    where i.kind = 'market' and i.item not in (select unnest(r.items) from (select m.items from public.market_refreshes m where m.slot < s order by m.slot desc limit 2) r)
    order by -ln(1 - random()) / i.weight limit 6) p;
  if roll < 0.20 then
    one := public.market_next(case when roll < 0.10 then 'legend_moving' else 'legend' end);
    picks := one || picks;
  end if;
  if random() < 0.01 then
    one := public.market_next('arcadium');
    picks := one || picks;
  end if;
  insert into public.market_refreshes (slot, items) values (s, picks);
  return picks;
end $$;
create function public.market_now() returns text[]
language plpgsql set search_path = '' as $$
declare s bigint := floor(extract(epoch from now()) / 21600); list text[];
begin
  select m.items into list from public.market_refreshes m where m.slot = s;
  if found then return list; end if;
  perform pg_advisory_xact_lock(72031);   -- one request rolls, the others wait and read
  select m.items into list from public.market_refreshes m where m.slot = s;
  if found then return list; end if;
  return public.market_roll(s);
end $$;

-- Same numbers as passArc() and level() in the game.
create function public.pass_arc(track text, l integer) returns integer
language sql immutable set search_path = '' as $$
  select case
    when track = 'free' then case when l % 50 = 0 then l * 20 when l % 10 = 0 then l * 10 else 40 + l end
    when l % 50 = 0 then l * 40 when l % 10 = 0 then 500 + l * 10 when l % 5 = 0 then 250 + l * 3 else 100 + l end
$$;
create function public.pass_level(save jsonb) returns integer
language sql immutable set search_path = '' as $$
  select least(200, case when xp < 585 then 1 + floor(sqrt(xp / 65)) else 4 + floor((xp - 585) / 400) end)::integer
  from (select greatest(0, case when jsonb_typeof(save -> 'xp') = 'number' then (save ->> 'xp')::numeric else 0 end) xp) s
$$;

-- What happened to an earlier request? null: it never arrived, so nothing was charged.
create function public.find_receipt(request uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select r.result from public.receipts r where r.id = request and r.player_id = auth.uid()
$$;

create function public.buy_item(request uuid, item text, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; thing public.shop_items; cost bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into thing from public.shop_items i where i.item = buy_item.item;
  if not found then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if s.own ? thing.item then raise exception 'already owned' using errcode = 'P0001'; end if;
  if thing.kind <> 'shop' and not thing.item = any (public.market_now()) then raise exception 'not in the market now' using errcode = 'P0001'; end if;
  cost := public.shop_price(thing.price, free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb(thing.item)),
    'buy', jsonb_build_object('item', thing.item, 'price', cost));
end $$;

create function public.open_pack(request uuid, pack text, rarity integer, free boolean default false) returns jsonb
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
    where p.rarity = open_pack.rarity and (pack = 'All' or p.category = pack) and not s.own ? ('w:' || p.item)
    order by gen_random_uuid() limit 1;
  if won is null then raise exception 'nothing left' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb('w:' || won), 'pend', jsonb_build_object('id', request, 'item', won, 'cat', pack, 'paid', cost > 0)),
    'pack', jsonb_build_object('item', won, 'cat', pack, 'rarity', rarity, 'price', cost));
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
  paid := case when (opened.result ->> 'price')::bigint > 0 then (select p.sell from public.pack_prices p where p.rarity = (opened.result ->> 'rarity')::integer) else 0 end;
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
  old_level := case when jsonb_typeof(s.save -> 'bp') = 'number' then least(200, (s.save ->> 'bp')::numeric)::integer else 0 end;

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

-- The save itself is written by the player's browser, so a premium-only item typed into it is taken out again.
-- What stays: items the save already had, and items this player claimed from the pass.
create function public.guard_exclusives() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who text := substr(new.path, 7); had jsonb; kept jsonb;
begin
  if jsonb_typeof(new.data -> 'own') is distinct from 'array' then return new; end if;
  -- Read from the table, because the page saves with insert ... on conflict update and an insert has no old row.
  select d.data -> 'own' into had from public.docs d where d.path = new.path;
  if jsonb_typeof(had) is distinct from 'array' then had := '[]'; end if;
  select coalesce(jsonb_agg(o.v order by o.n), '[]') into kept from jsonb_array_elements(new.data -> 'own') with ordinality o (v, n)
    where not exists (select 1 from public.exclusive_items e where e.item = o.v #>> '{}')
      or had @> o.v
      or (o.v = '"w:babydragon"' and had ? 'w:dragon')   -- the old dragon pet was renamed
      or exists (select 1 from public.pass_claims c join public.pass_rewards r on r.track = c.track and r.level = c.level where c.player_id::text = who and r.item = o.v #>> '{}');
  if jsonb_array_length(kept) < jsonb_array_length(new.data -> 'own') then new.data := jsonb_set(new.data, '{own}', kept); end if;
  return new;
end $$;
create trigger guard_exclusives before insert or update on public.docs for each row when (new.path like 'saves/%') execute function public.guard_exclusives();

revoke execute on function public.guard_exclusives(), public.shop_begin(uuid), public.shop_finish(uuid, uuid, jsonb, jsonb, text, jsonb), public.shop_price(bigint, boolean),
  public.market_next(text), public.market_roll(bigint), public.market_now(), public.pass_arc(text, integer), public.pass_level(jsonb) from public, anon, authenticated;
revoke execute on function public.find_receipt(uuid), public.buy_item(uuid, text, boolean), public.open_pack(uuid, text, integer, boolean), public.sell_pack(uuid, uuid),
  public.buy_premium(uuid, boolean), public.claim_pass(uuid, text, integer), public.pass_state() from public, anon;
grant execute on function public.find_receipt(uuid), public.buy_item(uuid, text, boolean), public.open_pack(uuid, text, integer, boolean), public.sell_pack(uuid, uuid),
  public.buy_premium(uuid, boolean), public.claim_pass(uuid, text, integer), public.pass_state() to authenticated;
