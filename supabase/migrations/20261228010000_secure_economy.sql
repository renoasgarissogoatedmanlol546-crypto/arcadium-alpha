-- Makes the server the only place that can change ARC, XP, items and the pass, and writes every movement of currency down.
-- Before this, the page saved the whole player save, balance included. Now the page may still save its own things
-- (settings, best scores, what is worn), and guard_docs() puts the protected parts back to what the server last wrote.
-- Needs all earlier migrations. Existing balances and items are kept.

/* ---------- the catalogue: every item that is not free ---------- */
create table public.catalog (
  item text primary key,                -- same key as in the save: 'w:' + id, or the plain id
  name text not null, slot text not null,
  rarity integer not null check (rarity between 0 and 5),
  value bigint not null,                -- what it is worth in ARC. Used to spot unfair trades
  bound boolean not null default false, -- pass rewards: claim_pass() gives a missing one back, so trading them would copy them
  enabled boolean not null default true,-- off: not in the shop, market or packs. Events can still sell it
  changed boolean not null default false-- edited by the owner, so the page must be told
);
-- CATALOG START (made by tools/build-catalog.cjs)
insert into public.catalog (item, name, slot, rarity, value, bound) values
  ('w:spiky', 'Spiky', 'hair', 0, 300, false),
  ('w:long', 'Long and straight', 'hair', 0, 300, false),
  ('w:buzz', 'Buzz cut', 'hair', 0, 300, false),
  ('w:bob', 'Classic bob', 'hair', 0, 300, false),
  ('w:mohawk', 'Mohawk', 'hair', 1, 750, false),
  ('w:ponytail', 'High ponytail', 'hair', 1, 750, false),
  ('w:afro', 'Big afro', 'hair', 1, 750, false),
  ('w:sidepart', 'Side sweep', 'hair', 1, 750, false),
  ('w:pigtails', 'Pigtails', 'hair', 1, 750, false),
  ('w:braids', 'Twin braids', 'hair', 2, 1500, false),
  ('w:dreads', 'Locs with rings', 'hair', 2, 1500, false),
  ('w:topknot', 'Undercut top knot', 'hair', 2, 1500, false),
  ('w:wolf', 'Wolf cut', 'hair', 2, 1500, false),
  ('w:curls', 'Ringlet cloud', 'hair', 2, 1500, false),
  ('w:comettail', 'Comet sweep', 'hair', 3, 3500, false),
  ('w:drill', 'Royal ringlets', 'hair', 3, 3500, false),
  ('w:bubble', 'Bubble tail', 'hair', 3, 3500, false),
  ('w:crownbraid', 'Garden crown braid', 'hair', 3, 3500, false),
  ('w:spacebuns', 'Orbit buns', 'hair', 3, 3500, false),
  ('w:phoenix', 'Phoenix crest', 'hair', 4, 8000, false),
  ('w:tidal', 'Tidal mane', 'hair', 4, 8000, false),
  ('w:ronin', 'Ronin tail', 'hair', 4, 8000, true),
  ('w:lionmane', 'Lion mane', 'hair', 4, 8000, false),
  ('w:glacier', 'Glacier spikes', 'hair', 4, 8000, false),
  ('w:gorgon', 'Gorgon serpents', 'hair', 5, 25000, false),
  ('w:livingflame', 'Living flame', 'hair', 5, 25000, true),
  ('w:zerog', 'Zero gravity', 'hair', 5, 25000, false),
  ('w:constell', 'Constellation braid', 'hair', 5, 25000, false),
  ('w:glitchcut', 'Glitch cut', 'hair', 5, 25000, false),
  ('w:pink', 'Neon pink', 'hc', 0, 300, false),
  ('w:blue', 'Electric blue', 'hc', 0, 300, false),
  ('w:cocoa', 'Cocoa ombré', 'hc', 1, 750, false),
  ('w:silver', 'Silver streaks', 'hc', 1, 750, false),
  ('w:cherrydip', 'Cherry dip', 'hc', 1, 750, false),
  ('w:split', 'Split decision', 'hc', 1, 750, false),
  ('w:mintroots', 'Mint roots', 'hc', 1, 750, false),
  ('w:flame', 'Flame hair', 'hc', 2, 1500, true),
  ('w:sunsetmelt', 'Sunset melt', 'hc', 2, 1500, false),
  ('w:lagoon', 'Lagoon scales', 'hc', 2, 1500, false),
  ('w:tiger', 'Tiger streaks', 'hc', 2, 1500, false),
  ('w:peppermint', 'Peppermint twist', 'hc', 2, 1500, false),
  ('w:aurora', 'Aurora drift', 'hc', 3, 3500, false),
  ('w:opal', 'Opal shimmer', 'hc', 3, 3500, false),
  ('w:lava', 'Lava cracks', 'hc', 3, 3500, false),
  ('w:leopard', 'Leopard print', 'hc', 3, 3500, false),
  ('w:circuit', 'Circuit glow', 'hc', 3, 3500, false),
  ('w:moltengold', 'Molten gold', 'hc', 4, 8000, false),
  ('w:galaxy', 'Galaxy dust', 'hc', 4, 8000, false),
  ('w:prism', 'Prism shift', 'hc', 4, 8000, true),
  ('w:frostfire', 'Frostfire', 'hc', 4, 8000, false),
  ('w:koi', 'Koi pond', 'hc', 4, 8000, false),
  ('w:singweave', 'Singularity weave', 'hc', 5, 25000, false),
  ('w:signal', 'Signal glitch', 'hc', 5, 25000, false),
  ('w:ink', 'Living ink', 'hc', 5, 25000, false),
  ('w:corona', 'Solar corona', 'hc', 5, 25000, false),
  ('w:source', 'Source code', 'hc', 5, 25000, false),
  ('w:hoodie', 'Everyday hoodie', 'top', 0, 300, false),
  ('w:stripes', 'Sailor stripe tee', 'top', 0, 300, false),
  ('w:zip', 'Zip hoodie', 'top', 0, 300, false),
  ('w:tank', 'Court tank', 'top', 0, 300, false),
  ('w:jacket', 'Leather biker jacket', 'top', 1, 750, false),
  ('w:racer', 'Racing suit', 'top', 1, 750, false),
  ('w:armor', 'Gold plate armor', 'top', 1, 750, false),
  ('w:jersey', 'Number 7 jersey', 'top', 1, 750, false),
  ('w:varsity', 'Varsity jacket', 'top', 1, 750, false),
  ('w:neon', 'Neon grid suit', 'top', 2, 1500, true),
  ('w:tux', 'Midnight tuxedo', 'top', 2, 1500, false),
  ('w:denim', 'Patchwork denim', 'top', 2, 1500, false),
  ('w:kimono', 'Blossom kimono', 'top', 2, 1500, false),
  ('w:utility', 'Field utility vest', 'top', 2, 1500, false),
  ('w:diamond', 'Diamond armor', 'top', 3, 3500, true),
  ('w:nova', 'Supernova hoodie', 'top', 3, 3500, false),
  ('w:c_od_top', 'Overdrive hoodie', 'top', 3, 3500, false),
  ('w:parka', 'Frostbound parka', 'top', 3, 3500, true),
  ('w:cabinet', 'Retro cabinet hoodie', 'top', 3, 3500, true),
  ('w:void', 'Void armor', 'top', 4, 8000, true),
  ('w:c_lc_top', 'Liquid Chrome hoodie', 'top', 4, 8000, false),
  ('w:c_ec_top', 'Eclipse hoodie', 'top', 4, 8000, false),
  ('w:ember', 'Emberforge plate', 'top', 4, 8000, true),
  ('w:courtcoat', 'Royal court coat', 'top', 4, 8000, false),
  ('w:c_cc_top', 'Cosmic Collapse hoodie', 'top', 5, 25000, true),
  ('w:leviathan', 'Leviathan tide', 'top', 5, 25000, true),
  ('w:stormhood', 'Stormcaller hoodie', 'top', 5, 25000, true),
  ('w:clockheart', 'Clockwork heart', 'top', 5, 25000, true),
  ('w:dragonplate', 'Dragonlord plate', 'top', 5, 25000, true),
  ('w:livingcanvas', 'Living canvas', 'top', 5, 25000, false),
  ('w:p_black', 'Black chinos', 'pants', 0, 300, false),
  ('w:p_jogger', 'Cozy joggers', 'pants', 0, 300, false),
  ('w:p_board', 'Wave board shorts', 'pants', 0, 300, false),
  ('w:p_pajama', 'Plaid pajamas', 'pants', 0, 300, false),
  ('w:p_cargo', 'Cargo pants', 'pants', 1, 750, false),
  ('w:p_track', 'Track pants', 'pants', 1, 750, false),
  ('w:p_ripped', 'Ripped denim', 'pants', 1, 750, false),
  ('w:p_kilt', 'Highland kilt', 'pants', 1, 750, false),
  ('w:p_bell', 'Bell bottoms', 'pants', 1, 750, false),
  ('w:p_camo', 'Forest camo', 'pants', 2, 1500, false),
  ('w:p_hakama', 'Ronin hakama', 'pants', 2, 1500, false),
  ('w:p_moto', 'Armored moto pants', 'pants', 2, 1500, false),
  ('w:p_strap', 'Strapped techwear', 'pants', 2, 1500, false),
  ('w:p_splatter', 'Splatter painter', 'pants', 2, 1500, true),
  ('w:p_circuit', 'Circuit pants', 'pants', 3, 3500, false),
  ('w:c_od_pants', 'Overdrive pants', 'pants', 3, 3500, false),
  ('w:p_ignite', 'Ignition pants', 'pants', 3, 3500, false),
  ('w:p_scale', 'Dragonscale leggings', 'pants', 3, 3500, true),
  ('w:p_cabinet', 'Retro cabinet joggers', 'pants', 3, 3500, true),
  ('w:p_gold', 'Gilded greaves', 'pants', 4, 8000, false),
  ('w:c_lc_pants', 'Liquid Chrome pants', 'pants', 4, 8000, false),
  ('w:c_ec_pants', 'Eclipse pants', 'pants', 4, 8000, false),
  ('w:p_tide', 'Leviathan tide pants', 'pants', 4, 8000, true),
  ('w:p_ember', 'Emberforge greaves', 'pants', 4, 8000, true),
  ('w:p_court', 'Royal court breeches', 'pants', 4, 8000, false),
  ('w:p_nebula', 'Nebula walkers', 'pants', 5, 25000, false),
  ('w:c_cc_pants', 'Cosmic Collapse pants', 'pants', 5, 25000, true),
  ('w:p_storm', 'Stormcaller cargos', 'pants', 5, 25000, true),
  ('w:p_clock', 'Clockwork greaves', 'pants', 5, 25000, true),
  ('w:p_phantom', 'Phantom wisps', 'pants', 5, 25000, false),
  ('w:s_boots', 'Trail boots', 'shoes', 0, 300, false),
  ('w:s_slip', 'Checker slip-ons', 'shoes', 0, 300, false),
  ('w:s_slides', 'Socks and slides', 'shoes', 0, 300, false),
  ('w:s_runner', 'Road runners', 'shoes', 0, 300, false),
  ('w:s_high', 'Red high-tops', 'shoes', 1, 750, false),
  ('w:s_loafer', 'Penny loafers', 'shoes', 1, 750, false),
  ('w:s_rain', 'Puddle boots', 'shoes', 1, 750, false),
  ('w:s_clog', 'Garden clogs', 'shoes', 1, 750, false),
  ('w:s_cleats', 'Striker cleats', 'shoes', 1, 750, false),
  ('w:s_skates', 'Roller skates', 'shoes', 2, 1500, false),
  ('w:s_platform', 'Platform stompers', 'shoes', 2, 1500, false),
  ('w:s_combat', 'Combat boots', 'shoes', 2, 1500, false),
  ('w:s_bunny', 'Bunny slippers', 'shoes', 2, 1500, true),
  ('w:s_geta', 'Wooden geta', 'shoes', 2, 1500, false),
  ('w:s_rocket', 'Rocket boots', 'shoes', 3, 3500, false),
  ('w:c_od_shoes', 'Overdrive shoes', 'shoes', 3, 3500, false),
  ('w:s_light', 'Light-up soles', 'shoes', 3, 3500, true),
  ('w:s_frost', 'Frostbound boots', 'shoes', 3, 3500, false),
  ('w:s_cabinet', 'Retro cabinet high-tops', 'shoes', 3, 3500, true),
  ('w:s_wing', 'Winged sandals', 'shoes', 4, 8000, false),
  ('w:c_lc_shoes', 'Liquid Chrome shoes', 'shoes', 4, 8000, false),
  ('w:c_ec_shoes', 'Eclipse shoes', 'shoes', 4, 8000, false),
  ('w:s_ember', 'Emberforge sabatons', 'shoes', 4, 8000, true),
  ('w:s_tide', 'Abyss walkers', 'shoes', 5, 25000, true),
  ('w:s_court', 'Royal court heels', 'shoes', 4, 8000, false),
  ('w:s_hover', 'Singularity hovers', 'shoes', 5, 25000, false),
  ('w:c_cc_shoes', 'Cosmic Collapse shoes', 'shoes', 5, 25000, true),
  ('w:s_storm', 'Stormcaller treads', 'shoes', 5, 25000, true),
  ('w:s_clock', 'Clockwork striders', 'shoes', 5, 25000, true),
  ('w:s_dragon', 'Dragonlord claws', 'shoes', 5, 25000, true),
  ('w:e_ronin', 'Crimson lamellar', 'top', 3, 3500, false),
  ('w:e_jazz', 'Gilded jazz age', 'top', 3, 3500, false),
  ('w:e_honey', 'Honeycomb keeper', 'top', 3, 3500, false),
  ('w:e_vinyl', 'Turntable tracksuit', 'top', 3, 3500, true),
  ('w:e_crane', 'Thousand-crane paper coat', 'top', 3, 3500, false),
  ('w:e_chem', 'Volatile chemist', 'top', 3, 3500, false),
  ('w:e_charro', 'Gran charro', 'top', 3, 3500, false),
  ('w:e_diver', 'Brass deep diver', 'top', 3, 3500, false),
  ('w:e_poncho', 'Northern lights poncho', 'top', 3, 3500, false),
  ('w:e_chess', 'Checkmate knight', 'top', 3, 3500, false),
  ('w:l_peacock', 'Peacock sovereign', 'top', 4, 8000, false),
  ('w:l_glass', 'Stained cathedral', 'top', 4, 8000, false),
  ('w:l_tiger', 'White tiger warlord', 'top', 4, 8000, false),
  ('w:l_sand', 'Keeper of the hourglass', 'top', 4, 8000, false),
  ('w:l_kitsune', 'Lantern festival kimono', 'top', 4, 8000, false),
  ('w:l_carousel', 'Carousel grandeur', 'top', 4, 8000, false),
  ('w:l_koi', 'Koi emperor robe', 'top', 4, 8000, false),
  ('w:l_maestro', 'Maestro of strings', 'top', 4, 8000, false),
  ('w:l_garden', 'Living greenhouse', 'top', 4, 8000, true),
  ('w:l_corsair', 'Moonlit corsair', 'top', 4, 8000, false),
  ('w:a_library', 'The infinite library', 'top', 5, 25000, false),
  ('w:a_city', 'The city that never sleeps', 'top', 5, 25000, false),
  ('w:a_sun', 'Solar monarch', 'top', 5, 25000, false),
  ('w:a_moth', 'Lunar moth regent', 'top', 5, 25000, false),
  ('w:a_theatre', 'The grand theatre', 'top', 5, 25000, false),
  ('w:a_geode', 'Heart of the mountain', 'top', 5, 25000, false),
  ('w:a_seasons', 'Sovereign of four seasons', 'top', 5, 25000, false),
  ('w:a_titan', 'Titan frame zero', 'top', 5, 25000, false),
  ('w:a_porcelain', 'Golden seam dynasty', 'top', 5, 25000, false),
  ('w:a_cards', 'Monarch of the royal deck', 'top', 5, 25000, false),
  ('w:beanie', 'Rolled beanie', 'hat', 0, 300, false),
  ('w:cap', 'Street cap', 'hat', 0, 300, false),
  ('w:ears', 'Cat ears', 'hat', 0, 300, false),
  ('w:party', 'Party hat', 'hat', 0, 300, false),
  ('w:bucket', 'Sunday bucket hat', 'hat', 0, 300, false),
  ('w:phones', 'Studio headphones', 'hat', 1, 750, false),
  ('w:crown', 'Gold crown', 'hat', 1, 750, false),
  ('w:horns', 'Ram horns', 'hat', 1, 750, false),
  ('w:tophat', 'Gentleman top hat', 'hat', 1, 750, false),
  ('w:viking', 'Viking helm', 'hat', 1, 750, false),
  ('w:pirate', 'Pirate captain hat', 'hat', 2, 1500, false),
  ('w:chef', 'Head chef toque', 'hat', 2, 1500, false),
  ('w:jester', 'Jester bells', 'hat', 2, 1500, false),
  ('w:sombrero', 'Fiesta sombrero', 'hat', 2, 1500, false),
  ('w:antenna', 'Alien antennae', 'hat', 2, 1500, false),
  ('w:halo', 'Seraph halo', 'hat', 3, 3500, true),
  ('w:wizard', 'Enchanted wizard hat', 'hat', 3, 3500, false),
  ('w:shark', 'Shark bite hood', 'hat', 3, 3500, false),
  ('w:c_od_hat', 'Overdrive headpiece', 'hat', 3, 3500, false),
  ('w:kitsune', 'Kitsune festival mask', 'hat', 3, 3500, true),
  ('w:ruby', 'Ruby crown', 'hat', 4, 8000, true),
  ('w:c_lc_hat', 'Liquid Chrome headpiece', 'hat', 4, 8000, false),
  ('w:c_ec_hat', 'Eclipse headpiece', 'hat', 4, 8000, false),
  ('w:astro', 'Moonwalker helmet', 'hat', 4, 8000, false),
  ('w:pharaoh', 'Pharaoh nemes', 'hat', 4, 8000, true),
  ('w:c_cc_hat', 'Cosmic Collapse headpiece', 'hat', 5, 25000, true),
  ('w:stormcrown', 'Stormcaller crown', 'hat', 5, 25000, true),
  ('w:oracle', 'Oracle of the third eye', 'hat', 5, 25000, false),
  ('w:cabhelm', 'Arcade cabinet helm', 'hat', 5, 25000, true),
  ('w:dragonlord', 'Dragonlord helm', 'hat', 5, 25000, true),
  ('w:glasses', 'Square readers', 'eyes', 0, 300, false),
  ('w:shades', 'Black shades', 'eyes', 0, 300, false),
  ('w:roundwire', 'Round wire frames', 'eyes', 0, 300, false),
  ('w:halfmoon', 'Half-moon readers', 'eyes', 0, 300, false),
  ('w:taped', 'Taped specs', 'eyes', 0, 300, false),
  ('w:visor', 'Cyber visor', 'eyes', 1, 750, false),
  ('w:aviator', 'Mirror aviators', 'eyes', 1, 750, false),
  ('w:cateye', 'Cat-eye frames', 'eyes', 1, 750, false),
  ('w:goggles', 'Swim goggles', 'eyes', 1, 750, false),
  ('w:pixel', 'Deal-with-it pixels', 'eyes', 1, 750, false),
  ('w:heart', 'Heartbreakers', 'eyes', 2, 1500, true),
  ('w:superstar', 'Superstar frames', 'eyes', 2, 1500, false),
  ('w:monocle', 'Duke’s monocle', 'eyes', 2, 1500, false),
  ('w:steamgog', 'Clockwork goggles', 'eyes', 2, 1500, true),
  ('w:threed', 'Red-blue 3D glasses', 'eyes', 2, 1500, false),
  ('w:c_od_eyes', 'Overdrive eyewear', 'eyes', 3, 3500, false),
  ('w:hudlens', 'Heads-up display', 'eyes', 3, 3500, false),
  ('w:equalizer', 'Equalizer shades', 'eyes', 3, 3500, true),
  ('w:patch', 'Captain’s patch', 'eyes', 3, 3500, false),
  ('w:frostlens', 'Frost lenses', 'eyes', 3, 3500, false),
  ('w:c_lc_eyes', 'Liquid Chrome eyewear', 'eyes', 4, 8000, false),
  ('w:c_ec_eyes', 'Eclipse eyewear', 'eyes', 4, 8000, false),
  ('w:kaleido', 'Kaleidoscope lenses', 'eyes', 4, 8000, false),
  ('w:scanner', 'Scanner visor', 'eyes', 4, 8000, true),
  ('w:mariposa', 'Butterfly masquerade', 'eyes', 4, 8000, false),
  ('w:c_cc_eyes', 'Cosmic Collapse eyewear', 'eyes', 5, 25000, true),
  ('w:hypno', 'Hypnotist spirals', 'eyes', 5, 25000, false),
  ('w:portal', 'Portal lenses', 'eyes', 5, 25000, false),
  ('w:dragoneye', 'Dragon sight', 'eyes', 5, 25000, true),
  ('w:broadcast', 'Broadcast visor', 'eyes', 5, 25000, false),
  ('w:mk_rosy', 'Rosy cheeks', 'makeup', 0, 300, false),
  ('w:mk_berry', 'Berry gloss', 'makeup', 0, 300, false),
  ('w:mk_wing', 'Everyday wing', 'makeup', 0, 300, false),
  ('w:mk_freckle', 'Sunny freckles', 'makeup', 0, 300, false),
  ('w:mk_peach', 'Peach lids', 'makeup', 0, 300, false),
  ('w:mk_red', 'Red carpet', 'makeup', 1, 750, false),
  ('w:mk_smoky', 'Smoky eyes', 'makeup', 1, 750, false),
  ('w:mk_double', 'Double wing', 'makeup', 1, 750, false),
  ('w:mk_sunkiss', 'Sun-kissed', 'makeup', 1, 750, false),
  ('w:mk_dots', 'Three dot liner', 'makeup', 1, 750, false),
  ('w:mk_hearts', 'Heart stamps', 'makeup', 2, 1500, false),
  ('w:mk_tropic', 'Tropical cut crease', 'makeup', 2, 1500, false),
  ('w:mk_petal', 'Petal corners', 'makeup', 2, 1500, false),
  ('w:mk_starry', 'Star freckles', 'makeup', 2, 1500, false),
  ('w:mk_gems', 'Crystal under-eye', 'makeup', 2, 1500, false),
  ('w:mk_butterfly', 'Butterfly lids', 'makeup', 3, 3500, false),
  ('w:mk_leaf', 'Gold leaf', 'makeup', 3, 3500, false),
  ('w:mk_ice', 'Ice queen', 'makeup', 3, 3500, false),
  ('w:mk_neon', 'Neon liner', 'makeup', 3, 3500, false),
  ('w:mk_mermaid', 'Mermaid scales', 'makeup', 3, 3500, false),
  ('w:mk_phoenix', 'Phoenix gaze', 'makeup', 4, 8000, false),
  ('w:mk_moon', 'Moon priestess', 'makeup', 4, 8000, false),
  ('w:mk_sakura', 'Sakura season', 'makeup', 4, 8000, false),
  ('w:mk_glass', 'Cathedral glass', 'makeup', 4, 8000, false),
  ('w:mk_tears', 'Celestial tears', 'makeup', 4, 8000, false),
  ('w:mk_galaxy', 'Galaxy veil', 'makeup', 5, 25000, false),
  ('w:mk_koi', 'Koi waltz', 'makeup', 5, 25000, false),
  ('w:mk_doll', 'Clockwork doll', 'makeup', 5, 25000, false),
  ('w:mk_aurora', 'Aurora fae', 'makeup', 5, 25000, false),
  ('w:mk_prism', 'Prism empress', 'makeup', 5, 25000, false),
  ('w:bd_shadow', 'Five o’clock shadow', 'beard', 0, 300, false),
  ('w:bd_tash', 'Classic moustache', 'beard', 0, 300, false),
  ('w:bd_goatee', 'Goatee', 'beard', 0, 300, false),
  ('w:bd_soul', 'Soul patch', 'beard', 0, 300, false),
  ('w:bd_strap', 'Chin strap', 'beard', 0, 300, false),
  ('w:bd_full', 'Full beard', 'beard', 1, 750, false),
  ('w:bd_handle', 'Handlebar', 'beard', 1, 750, false),
  ('w:bd_dyke', 'Musketeer', 'beard', 1, 750, false),
  ('w:bd_chops', 'Mutton chops', 'beard', 1, 750, false),
  ('w:bd_shoe', 'Horseshoe', 'beard', 1, 750, false),
  ('w:bd_viking', 'Viking braid', 'beard', 2, 1500, false),
  ('w:bd_fork', 'Forked beard', 'beard', 2, 1500, false),
  ('w:bd_lumber', 'Lumberjack', 'beard', 2, 1500, false),
  ('w:bd_beads', 'Beaded locs', 'beard', 2, 1500, false),
  ('w:bd_curl', 'King of Assur', 'beard', 2, 1500, false),
  ('w:bd_wizard', 'Archmage beard', 'beard', 3, 3500, false),
  ('w:bd_garden', 'Garden beard', 'beard', 3, 3500, false),
  ('w:bd_jolly', 'Jolly lights', 'beard', 3, 3500, false),
  ('w:bd_octo', 'Captain’s tentacles', 'beard', 3, 3500, false),
  ('w:bd_frost', 'Frozen beard', 'beard', 3, 3500, false),
  ('w:bd_inferno', 'Inferno beard', 'beard', 4, 8000, false),
  ('w:bd_storm', 'Thunderhead', 'beard', 4, 8000, false),
  ('w:bd_gold', 'Molten gold', 'beard', 4, 8000, false),
  ('w:bd_dragon', 'Jade dragon whiskers', 'beard', 4, 8000, false),
  ('w:bd_autumn', 'Autumn hollow', 'beard', 4, 8000, false),
  ('w:bd_nebula', 'Nebula beard', 'beard', 5, 25000, false),
  ('w:bd_clock', 'Horologist’s beard', 'beard', 5, 25000, false),
  ('w:bd_tide', 'Kraken tide', 'beard', 5, 25000, false),
  ('w:bd_arcade', 'High score beard', 'beard', 5, 25000, false),
  ('w:bd_rune', 'Allfather’s runes', 'beard', 5, 25000, false),
  ('w:er_stud', 'Silver studs', 'ear', 0, 300, false),
  ('w:er_hoop', 'Little hoops', 'ear', 0, 300, false),
  ('w:er_pearl', 'Pearl studs', 'ear', 0, 300, false),
  ('w:er_bar', 'Drop bars', 'ear', 0, 300, false),
  ('w:er_smile', 'Smiley buttons', 'ear', 0, 300, false),
  ('w:er_bighoop', 'Statement hoops', 'ear', 1, 750, false),
  ('w:er_drop', 'Teardrops', 'ear', 1, 750, false),
  ('w:er_feather', 'Dream feathers', 'ear', 1, 750, false),
  ('w:er_cherry', 'Cherries', 'ear', 1, 750, false),
  ('w:er_cuff', 'Cuff and chain', 'ear', 1, 750, false),
  ('w:er_moon', 'Crescent charms', 'ear', 2, 1500, false),
  ('w:er_dice', 'Lucky dice', 'ear', 2, 1500, false),
  ('w:er_bolt', 'Lightning strikes', 'ear', 2, 1500, false),
  ('w:er_tape', 'Mini mixtapes', 'ear', 2, 1500, false),
  ('w:er_bunny', 'Moon rabbits', 'ear', 2, 1500, false),
  ('w:er_chandelier', 'Chandeliers', 'ear', 3, 3500, false),
  ('w:er_sword', 'Tiny claymores', 'ear', 3, 3500, false),
  ('w:er_ufo', 'Abduction', 'ear', 3, 3500, false),
  ('w:er_glass', 'Hourglasses', 'ear', 3, 3500, false),
  ('w:er_lantern', 'Paper lanterns', 'ear', 3, 3500, false),
  ('w:er_phoenix', 'Phoenix plumes', 'ear', 4, 8000, false),
  ('w:er_jelly', 'Jellyfish lamps', 'ear', 4, 8000, false),
  ('w:er_cascade', 'Diamond cascade', 'ear', 4, 8000, false),
  ('w:er_chime', 'Wind chimes', 'ear', 4, 8000, false),
  ('w:er_dancer', 'Music box dancers', 'ear', 4, 8000, false),
  ('w:er_solar', 'Pocket solar system', 'ear', 5, 25000, false),
  ('w:er_dragon', 'Coiled dragons', 'ear', 5, 25000, false),
  ('w:er_cabinet', 'Playable cabinets', 'ear', 5, 25000, false),
  ('w:er_globe', 'Snow globes', 'ear', 5, 25000, false),
  ('w:er_portal', 'Paired portals', 'ear', 5, 25000, false),
  ('w:schoolbag', 'School backpack', 'back', 0, 300, false),
  ('w:satchel', 'Messenger satchel', 'back', 0, 300, false),
  ('w:scarf', 'Wind scarf', 'back', 0, 300, false),
  ('w:blueprint', 'Blueprint tube', 'back', 0, 300, false),
  ('w:bedroll', 'Camp bedroll', 'back', 0, 300, false),
  ('w:cape', 'Hero cape', 'back', 1, 750, false),
  ('w:wings', 'Dove wings', 'back', 1, 750, false),
  ('w:guitar', 'Road guitar', 'back', 1, 750, false),
  ('w:katanas', 'Twin katanas', 'back', 1, 750, false),
  ('w:kite', 'Dragon kite', 'back', 1, 750, true),
  ('w:jetpack', 'Twin jetpack', 'back', 2, 1500, false),
  ('w:bee', 'Bumble wings', 'back', 2, 1500, false),
  ('w:shell', 'Turtle shell', 'back', 2, 1500, false),
  ('w:boombox', 'Boombox rig', 'back', 2, 1500, false),
  ('w:monarch', 'Monarch wings', 'back', 2, 1500, false),
  ('w:fire', 'Fire wings', 'back', 3, 3500, true),
  ('w:royal', 'Royal ermine cape', 'back', 3, 3500, true),
  ('w:mecharms', 'Mechanic arms', 'back', 3, 3500, false),
  ('w:lanterns', 'Spirit lanterns', 'back', 3, 3500, false),
  ('w:frostwings', 'Frostbound wings', 'back', 3, 3500, false),
  ('w:dragon', 'Dragon wings', 'back', 4, 8000, true),
  ('w:cosmic', 'Cosmic wings', 'back', 4, 8000, true),
  ('w:peacock', 'Peacock fan', 'back', 4, 8000, false),
  ('w:reactor', 'Arc reactor pack', 'back', 4, 8000, false),
  ('w:banner', 'Royal court banners', 'back', 4, 8000, false),
  ('w:blackhole', 'Pocket black hole', 'back', 5, 25000, false),
  ('w:clockwings', 'Clockwork wings', 'back', 5, 25000, true),
  ('w:stormwings', 'Stormcaller wings', 'back', 5, 25000, true),
  ('w:aquarium', 'Leviathan aquarium', 'back', 5, 25000, true),
  ('w:blades', 'Halo of blades', 'back', 5, 25000, true),
  ('w:sunset', 'Beach sunset', 'bg', 0, 300, false),
  ('w:meadow', 'Morning meadow', 'bg', 0, 300, false),
  ('w:bedroom', 'Cozy bedroom', 'bg', 0, 300, false),
  ('w:beach', 'Palm beach', 'bg', 0, 300, false),
  ('w:city', 'Neon city', 'bg', 1, 750, false),
  ('w:space', 'Milky galaxy', 'bg', 1, 750, false),
  ('w:dunes', 'Desert dunes', 'bg', 1, 750, false),
  ('w:village', 'Snowy village', 'bg', 1, 750, false),
  ('w:library', 'Old library', 'bg', 1, 750, false),
  ('w:arcadebg', 'Retro arcade', 'bg', 2, 1500, true),
  ('w:volcano', 'Smoking volcano', 'bg', 2, 1500, false),
  ('w:reef', 'Coral reef', 'bg', 2, 1500, false),
  ('w:shrine', 'Blossom shrine', 'bg', 2, 1500, false),
  ('w:carnival', 'Carnival night', 'bg', 2, 1500, false),
  ('w:royalhall', 'Royal court hall', 'bg', 3, 3500, false),
  ('w:alley', 'Rainy cyber alley', 'bg', 3, 3500, true),
  ('w:auroramt', 'Aurora summit', 'bg', 3, 3500, false),
  ('w:forge', 'Ember forge', 'bg', 3, 3500, true),
  ('w:clocktower', 'Clock tower', 'bg', 3, 3500, true),
  ('w:skyisles', 'Sky islands', 'bg', 4, 8000, true),
  ('w:highway', 'Neon highway', 'bg', 4, 8000, false),
  ('w:stormspire', 'Storm spire', 'bg', 4, 8000, true),
  ('w:moonbase', 'Moon base', 'bg', 4, 8000, false),
  ('w:dragonlair', 'Dragon lair', 'bg', 4, 8000, true),
  ('w:arcadium', 'ARCADIUM Singularity', 'bg', 5, 25000, false),
  ('w:inmachine', 'Inside the machine', 'bg', 5, 25000, true),
  ('w:horizon', 'Event horizon', 'bg', 5, 25000, false),
  ('w:abyss', 'Leviathan deep', 'bg', 5, 25000, true),
  ('w:clockverse', 'Clockwork cosmos', 'bg', 5, 25000, true),
  ('w:dust', 'Pixel dust', 'aura', 0, 300, false),
  ('w:softglow', 'Soft glow', 'aura', 0, 300, false),
  ('w:breeze', 'Soft breeze', 'aura', 0, 300, false),
  ('w:confetti', 'Pocket confetti', 'aura', 0, 300, false),
  ('w:fireflies', 'Fireflies', 'aura', 0, 300, false),
  ('w:planes', 'Paper planes', 'aura', 1, 750, false),
  ('w:plumes', 'Drifting feathers', 'aura', 1, 750, false),
  ('w:rainshower', 'Rain shower', 'aura', 1, 750, false),
  ('w:smokering', 'Smoke rings', 'aura', 1, 750, false),
  ('w:starstep', 'Star steps', 'aura', 1, 750, false),
  ('w:runes', 'Rune circle', 'aura', 2, 1500, false),
  ('w:bats', 'Bat swarm', 'aura', 2, 1500, false),
  ('w:skylanterns', 'Floating lanterns', 'aura', 2, 1500, true),
  ('w:powerups', 'Power-up pop', 'aura', 2, 1500, false),
  ('w:coghalo', 'Cog halo', 'aura', 2, 1500, true),
  ('w:sparkle', 'Sparkle burst', 'aura', 3, 3500, false),
  ('w:bubbles', 'Bubble stream', 'aura', 3, 3500, false),
  ('w:hearts', 'Heart shower', 'aura', 3, 3500, false),
  ('w:snow', 'Snowfall', 'aura', 3, 3500, false),
  ('w:flames', 'Inferno', 'aura', 3, 3500, true),
  ('w:orbit', 'Planet orbit', 'aura', 3, 3500, false),
  ('w:sakura', 'Sakura storm', 'aura', 3, 3500, false),
  ('w:music', 'Melody trail', 'aura', 3, 3500, false),
  ('w:leaves', 'Autumn gust', 'aura', 3, 3500, false),
  ('w:lightning', 'Storm charge', 'aura', 4, 8000, true),
  ('w:matrix', 'Code rain', 'aura', 4, 8000, false),
  ('w:rainbow', 'Rainbow portal', 'aura', 4, 8000, false),
  ('w:stars', 'Supernova', 'aura', 4, 8000, false),
  ('w:cash', 'Money rain', 'aura', 4, 8000, false),
  ('w:butterfly', 'Butterfly garden', 'aura', 4, 8000, false),
  ('w:comet', 'Comet shower', 'aura', 4, 8000, false),
  ('w:gravwell', 'Gravity well', 'aura', 5, 25000, false),
  ('w:rebirth', 'Phoenix rebirth', 'aura', 5, 25000, true),
  ('w:waterdragon', 'Leviathan coil', 'aura', 5, 25000, true),
  ('w:totality', 'Total eclipse', 'aura', 5, 25000, false),
  ('w:bossfight', 'Boss battle', 'aura', 5, 25000, true),
  ('w:chick', 'Sunny chick', 'pet', 0, 300, false),
  ('w:hamster', 'Cheeky hamster', 'pet', 0, 300, false),
  ('w:snail', 'Slow snail', 'pet', 0, 300, false),
  ('w:turtle', 'Pocket turtle', 'pet', 0, 300, false),
  ('w:bowlfish', 'Bowl buddy', 'pet', 0, 300, false),
  ('w:cat', 'Kitten', 'pet', 1, 750, false),
  ('w:dog', 'Puppy', 'pet', 1, 750, false),
  ('w:frog', 'Frog pal', 'pet', 1, 750, false),
  ('w:bunny', 'Clover bunny', 'pet', 1, 750, true),
  ('w:hedgehog', 'Berry hedgehog', 'pet', 1, 750, false),
  ('w:panda', 'Bamboo panda', 'pet', 2, 1500, false),
  ('w:owl', 'Night owl', 'pet', 2, 1500, false),
  ('w:penguin', 'Party penguin', 'pet', 2, 1500, false),
  ('w:axolotl', 'Bubble axolotl', 'pet', 2, 1500, true),
  ('w:robot', 'Pocket bot', 'pet', 2, 1500, true),
  ('w:ghost', 'Friendly ghost', 'pet', 3, 3500, false),
  ('w:drone', 'UFO scout', 'pet', 3, 3500, false),
  ('w:octo', 'Pocket octopus', 'pet', 3, 3500, true),
  ('w:fox', 'Ember fox', 'pet', 3, 3500, true),
  ('w:slime', 'Glitch slime', 'pet', 3, 3500, true),
  ('w:unicorn', 'Moonlit unicorn', 'pet', 4, 8000, false),
  ('w:babydragon', 'Baby dragon', 'pet', 4, 8000, true),
  ('w:trex', 'Mini T-Rex', 'pet', 4, 8000, false),
  ('w:phoenixchick', 'Phoenix chick', 'pet', 4, 8000, true),
  ('w:kitsunespirit', 'Nine-tail spirit', 'pet', 4, 8000, false),
  ('w:starwhale', 'Star whale', 'pet', 5, 25000, false),
  ('w:clockfly', 'Clockwork dragonfly', 'pet', 5, 25000, true),
  ('w:minicab', 'Living cabinet', 'pet', 5, 25000, true),
  ('w:stormling', 'Storm cloudling', 'pet', 5, 25000, true),
  ('w:hydra', 'Pocket hydra', 'pet', 5, 25000, true),
  ('🦁', 'Lion avatar', 'av', 1, 750, false),
  ('👑', 'Crown avatar', 'av', 3, 3500, false),
  ('Road Runner', 'Title: Road Runner', 'title', 2, 1500, false),
  ('Arcade Legend', 'Title: Arcade Legend', 'title', 4, 8000, false),
  ('Season Pioneer', 'Title: Season Pioneer', 'title', 0, 300, true),
  ('🎮', 'Gamepad avatar', 'av', 1, 750, true),
  ('Token Hunter', 'Title: Token Hunter', 'title', 1, 750, true),
  ('Centurion', 'Title: Centurion', 'title', 3, 3500, true),
  ('🏆', 'Trophy avatar', 'av', 3, 3500, true),
  ('Grandmaster', 'Title: Grandmaster', 'title', 4, 8000, true),
  ('Premium Pilot', 'Title: Premium Pilot', 'title', 2, 1500, true),
  ('⚡', 'Thunder avatar', 'av', 3, 3500, true),
  ('💎', 'Diamond avatar', 'av', 4, 8000, true),
  ('Eye of the Storm', 'Title: Eye of the Storm', 'title', 4, 8000, true),
  ('ARCADIUM Elite', 'Title: ARCADIUM Elite', 'title', 5, 25000, true),
  ('coupe', 'Street Coupe', 'car', 2, 400, false),
  ('muscle', 'Muscle V8', 'car', 2, 1200, false),
  ('sport', 'Neon Supercar', 'car', 2, 3500, false),
  ('chiron', 'Bugatti Chiron', 'car', 2, 10000, false),
  ('b1', 'Street Fighter', 'bike', 2, 800, false),
  ('b2', 'Sport R', 'bike', 2, 2500, false),
  ('b3', 'Hyperbike X', 'bike', 2, 7000, false);
-- CATALOG END

create table public.settings (key text primary key, value jsonb not null);   -- public, everyone may read
insert into public.settings values ('premium_price', '50000'), ('premium_on', 'true'), ('weekend_x', '2');

/* ---------- the owner ---------- */
-- One row. email_hash is filled in by hand on the server (see SOCIAL.md), so no address is in the code.
create table public.site_owner (one boolean primary key default true check (one), email_hash text, user_id uuid unique references auth.users (id) on delete set null);
insert into public.site_owner (one) values (true);
-- The account that proves it owns the address becomes the owner, once. Nothing else about the account changes.
create function public.find_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null and coalesce(new.email, '') <> '' then
    update public.site_owner o set user_id = new.id
      where o.user_id is null and o.email_hash = encode(sha256(convert_to(lower(trim(new.email)), 'UTF8')), 'hex');
  end if;
  return new;
end $$;
create trigger find_owner after insert or update of email, email_confirmed_at on auth.users for each row execute function public.find_owner();
create function public.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.site_owner o where o.user_id = (select auth.uid()))
$$;
-- The older rules ask this function. There is one admin now: the owner.
create or replace function public.is_arcadium_admin() returns boolean
language sql stable security definer set search_path = '' as $$ select public.is_owner() $$;

/* ---------- who may do anything at all ---------- */
create table public.player_status (
  player_id uuid primary key references auth.users (id) on delete cascade,
  state text not null default 'active' check (state in ('active', 'suspended', 'banned')),
  until timestamptz, reason text not null default '',
  can_chat boolean not null default true, can_trade boolean not null default true, can_gift boolean not null default true,
  updated_at timestamptz not null default now()
);
create function public.standing(who uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce((select case when p.state = 'suspended' and p.until <= now() then 'active' else p.state end from public.player_status p where p.player_id = who), 'active')
$$;
-- Every action starts here: signed in, on a session that was not signed out elsewhere, not banned, and allowed to do this.
create function public.need_player(perm text default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid(); sid text := auth.jwt() ->> 'session_id';
begin
  if who is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if sid is not null and not exists (select 1 from auth.sessions s where s.id::text = sid) then raise exception 'signed out' using errcode = '42501'; end if;
  if public.standing(who) <> 'active' then raise exception 'account suspended' using errcode = '42501'; end if;
  if perm is not null and exists (select 1 from public.player_status p where p.player_id = who and not case perm when 'chat' then p.can_chat when 'trade' then p.can_trade else p.can_gift end)
    then raise exception 'not allowed for you' using errcode = '42501'; end if;
  return who;
end $$;
create function public.need_owner() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_owner() then raise exception 'not allowed' using errcode = '42501'; end if;
  return public.need_player();
end $$;

/* ---------- the books ---------- */
create table public.treasury (one boolean primary key default true check (one), arc bigint not null default 0 check (arc >= 0));
insert into public.treasury (one) values (true);
create table public.ledger (
  id uuid primary key default gen_random_uuid(),
  n bigint generated always as identity unique,
  at timestamptz not null default now(),
  currency text not null check (currency in ('ARC', 'GEMS')),
  kind text not null,
  source text not null, dest text not null,   -- 'player:<id>', 'treasury', or 'system' (rewards come from it, removed currency goes to it)
  amount bigint not null check (amount > 0),
  request uuid, item text, note text,
  check (source <> dest)
);
create unique index ledger_once on public.ledger (request, currency, kind) where request is not null;   -- a repeated request can never be booked twice
create index ledger_source on public.ledger (source, n desc);
create index ledger_dest on public.ledger (dest, n desc);
create index ledger_at on public.ledger (at);
create function public.ledger_is_final() returns trigger language plpgsql set search_path = '' as $$
begin raise exception 'the ledger cannot be changed' using errcode = '42501'; end $$;
create trigger ledger_is_final before update or delete on public.ledger for each row execute function public.ledger_is_final();
-- Real money is kept apart from ARC. No payment provider is connected, so this stays empty until one is.
create table public.payments (
  id uuid primary key default gen_random_uuid(), at timestamptz not null default now(), player_id uuid references auth.users (id) on delete set null,
  provider text not null, provider_ref text not null, cents bigint not null check (cents > 0), money text not null, arc_bought bigint not null default 0 check (arc_bought >= 0),
  unique (provider, provider_ref)
);

-- Internal: one movement. The treasury changes in the same transaction as the player.
create function public.book(kind text, currency text, source text, dest text, amount bigint, request uuid default null, item text default null, note text default null) returns void
language plpgsql set search_path = '' as $$
begin
  if amount = 0 then return; end if;
  insert into public.ledger (kind, currency, source, dest, amount, request, item, note) values (kind, currency, source, dest, amount, request, item, note);
  if currency = 'ARC' and dest = 'treasury' then update public.treasury t set arc = t.arc + amount; end if;
  if currency = 'ARC' and source = 'treasury' then update public.treasury t set arc = t.arc - amount; end if;
end $$;
-- What everybody already has, so the books add up from the first day.
insert into public.ledger (kind, currency, source, dest, amount)
  select 'opening', 'ARC', 'system', 'player:' || substr(d.path, 7), floor((d.data ->> 'arc')::numeric)::bigint
  from public.docs d where d.parent = 'saves' and jsonb_typeof(d.data -> 'arc') = 'number' and (d.data ->> 'arc')::numeric >= 1;
insert into public.ledger (kind, currency, source, dest, amount)
  select 'opening', 'GEMS', 'system', 'player:' || w.player_id, w.gems from public.wallets w where w.gems > 0;

/* ---------- the save ---------- */
create function public.guard_docs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid := public.need_player(); had jsonb; own jsonb; k text;
  safe constant text[] := array['arc', 'own', 'xp', 'earned', 'prem', 'cl', 'bp', 'pend'];
begin
  if tg_op = 'UPDATE' and new.path <> old.path then raise exception 'path cannot change' using errcode = '42501'; end if;
  if jsonb_typeof(new.data) is distinct from 'object' or octet_length(new.data::text) > 400000 then raise exception 'odd save' using errcode = '22023'; end if;
  select d.data into had from public.docs d where d.path = 'saves/' || who;
  had := coalesce(had, '{}');
  own := case when jsonb_typeof(had -> 'own') = 'array' then had -> 'own' else '[]'::jsonb end;

  if new.path = 'saves/' || who then
    -- A pack that was kept is taken off the list by the page. Everything else in the list comes from the server.
    if new.data -> 'pend' = '{}'::jsonb then had := had || '{"pend":{}}'; end if;
    new.data := (new.data - safe) || jsonb_build_object('arc', 0, 'own', own, 'xp', 0, 'earned', 0, 'prem', false, 'cl', '[]'::jsonb, 'bp', 0, 'pend', '{}'::jsonb)
      || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(had) e where e.key = any (safe)), '{}');
    -- Nothing that is not owned can be worn.
    if jsonb_typeof(new.data -> 'wear') = 'object' then
      new.data := jsonb_set(new.data, '{wear}', coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(new.data -> 'wear') e
        where jsonb_typeof(e.value) = 'string' and not exists (select 1 from public.catalog c where c.item = 'w:' || (e.value #>> '{}') and not own ? c.item)), '{}'));
    end if;
    foreach k in array array['title', 'av', 'car', 'bike'] loop
      if exists (select 1 from public.catalog c where c.item = new.data ->> k and not own ? c.item)
        then new.data := new.data || jsonb_build_object(k, case k when 'title' then '' when 'av' then '🙂' when 'car' then 'starter' else 'b0' end); end if;
    end loop;
  elsif new.path = 'players/' || who then
    -- The leaderboard row: the balance, code and look are the real ones.
    new.data := jsonb_build_object('name', left(coalesce(had ->> 'name', 'Player'), 16), 'av', left(coalesce(had ->> 'av', ''), 8), 'code', public.friend_code(who),
      'total', new.data -> 'total', 'best', new.data -> 'best', 'money', coalesce(had -> 'arc', '0'), 'wear', coalesce(had -> 'wear', '{}'));
  end if;
  return new;
end $$;
-- Only for writes from the page. The functions below run as the database owner and pass.
create trigger guard_docs before insert or update on public.docs for each row when (current_user in ('authenticated', 'anon')) execute function public.guard_docs();
-- Its job is done by guard_docs now, and it would undo items the owner grants.
drop trigger guard_exclusives on public.docs;
drop function public.guard_exclusives();
-- Deleting a save would have reset the protected parts, so the page may only delete its leaderboard row.
drop policy docs_delete on public.docs;
create policy docs_delete on public.docs for delete to authenticated using (path = 'players/' || (select auth.uid()) or (parent in ('matches', 'announce') and (select public.is_owner())));

/* ---------- every purchase and reward goes through these two ---------- */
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
    answer := r.result;
    return;
  end if;
  if save is null then raise exception 'no save' using errcode = 'P0001'; end if;
  balance := case when jsonb_typeof(save -> 'arc') = 'number' then (save ->> 'arc')::numeric else 0 end;
  own := case when jsonb_typeof(save -> 'own') = 'array' then save -> 'own' else '[]'::jsonb end;
end $$;
-- Internal: a new time for a save the server changed, always later than the old one.
create function public.save_at(save jsonb) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('at', greatest(case when jsonb_typeof(save -> 'at') = 'number' then (save ->> 'at')::numeric else 0 end + 1, floor(extract(epoch from now()) * 1000)))
$$;
-- The change of balance is booked here, so a purchase, its item, the treasury and the ledger succeed or fail together.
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
  return answer;
end $$;
create or replace function public.add_gems(uid uuid, n bigint, kind text, why text) returns bigint
language plpgsql set search_path = '' as $$
declare now_has bigint;
begin
  insert into public.wallets (player_id) values (uid) on conflict (player_id) do nothing;
  if n <> 0 then
    update public.wallets w set gems = w.gems + n, updated_at = now() where w.player_id = uid and w.gems + n >= 0;
    if not found then raise exception 'not enough gems' using errcode = 'P0001'; end if;
    insert into public.transactions (player_id, currency, amount, transaction_type, description) values (uid, 'GEMS', n, kind, why);
    perform public.book(kind, 'GEMS', case when n > 0 then 'system' else 'player:' || uid end, case when n > 0 then 'player:' || uid else 'system' end, abs(n), null, null, why);
  end if;
  select w.gems into now_has from public.wallets w where w.player_id = uid;
  return now_has;
end $$;

/* ---------- market, packs and pass: respect the owner's settings ---------- */
create or replace function public.market_next(tier text) returns text
language sql set search_path = '' as $$
  select i.item from public.shop_items i join public.catalog c on c.item = i.item and c.enabled
    left join (select unnest(m.items) item, max(m.slot) last from (select * from public.market_refreshes order by slot desc limit 4500) m group by 1) h on h.item = i.item
  where i.kind = tier order by h.last nulls first, random() limit 1
$$;
create or replace function public.market_roll(s bigint) returns text[]
language plpgsql set search_path = '' as $$
declare picks text[]; one text; roll double precision := random();
begin
  select array_agg(p.item) into picks from (
    select i.item from public.shop_items i join public.catalog c on c.item = i.item and c.enabled
    where i.kind = 'market' and i.item not in (select unnest(r.items) from (select m.items from public.market_refreshes m where m.slot < s order by m.slot desc limit 2) r)
    order by -ln(1 - random()) / i.weight limit 6) p;
  if roll < 0.20 then one := public.market_next(case when roll < 0.10 then 'legend_moving' else 'legend' end); if one is not null then picks := one || picks; end if; end if;
  if random() < 0.01 then one := public.market_next('arcadium'); if one is not null then picks := one || picks; end if; end if;
  insert into public.market_refreshes (slot, items) values (s, coalesce(picks, '{}'));
  return coalesce(picks, '{}');
end $$;
-- What a pack can hold for this player. pack: a category, or All, which leaves out what the character cannot wear.
create function public.pack_pick(save jsonb, pack text, rarity integer) returns text
language sql volatile set search_path = '' as $$
  select p.item from public.pack_items p join public.catalog c on c.item = 'w:' || p.item and c.enabled
  where p.rarity = pack_pick.rarity and case when pack = 'All' then p.category <> public.other_body(save) else p.category = pack end
    and not case when jsonb_typeof(save -> 'own') = 'array' then save -> 'own' else '[]'::jsonb end ? ('w:' || p.item)
  order by gen_random_uuid() limit 1
$$;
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
  won := public.pack_pick(s.save, pack, rarity);
  if won is null then raise exception 'nothing left' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb('w:' || won), 'pend', jsonb_build_object('id', request, 'item', won, 'cat', pack, 'paid', cost > 0)),
    'pack', jsonb_build_object('item', won, 'cat', pack, 'rarity', rarity, 'price', cost));
end $$;
create or replace function public.sell_pack(request uuid, pack uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; opened public.receipts; paid bigint; thing text;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into opened from public.receipts r where r.id = pack and r.player_id = s.uid and r.kind = 'pack' for update;
  thing := 'w:' || (opened.result ->> 'item');
  -- The item must still be there: it could have been traded away or taken back.
  if opened.id is null or opened.sold or s.save -> 'pend' ->> 'id' is distinct from pack::text or not s.own ? thing then raise exception 'nothing to sell' using errcode = 'P0001'; end if;
  -- Never more than was paid, whatever the prices are now.
  paid := case when (opened.result ->> 'price')::bigint > 0 then least((opened.result ->> 'price')::bigint - 1,
    coalesce((opened.result ->> 'sell')::bigint, (select p.sell from public.pack_prices p where p.rarity = (opened.result ->> 'rarity')::integer))) else 0 end;
  update public.receipts r set sold = true where r.id = pack;
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance + paid, 'own', s.own - thing, 'pend', '{}'::jsonb),
    'sell', jsonb_build_object('pack', pack, 'item', thing, 'arc', paid));
end $$;
create or replace function public.buy_premium(request uuid, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if exists (select 1 from public.pass_owners p where p.player_id = s.uid) then raise exception 'already premium' using errcode = 'P0001'; end if;
  if (select x.value from public.settings x where x.key = 'premium_on') <> 'true' then raise exception 'not for sale' using errcode = 'P0001'; end if;
  cost := public.shop_price((select (x.value #>> '{}')::bigint from public.settings x where x.key = 'premium_price'), free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  insert into public.pass_owners (player_id) values (s.uid);
  -- Level and earlier claims are left alone, so every premium reward up to the current level opens at once.
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - cost, 'prem', true), 'premium', jsonb_build_object('price', cost));
end $$;

/* ---------- achievements ---------- */
-- shortcut: whether an achievement is really done is known only to the page (best scores, fashion, favourites), so a cheater can claim early.
-- What that can pay is fixed: 25 ARC per name, once, and the big prize needs every game finished on the server. Move the scores to the server to close this.
create table public.achievements (name text primary key);
-- ACHIEVEMENTS START (made by tools/build-catalog.cjs)
insert into public.achievements (name) values ('First bite'), ('Long boi'), ('Venom'), ('Ouroboros'), ('Chip away'), ('Demolition'), ('Hard hat'), ('Wrecking ball'), ('Pew pew'), ('Belt cleaner'), ('Ace pilot'), ('Last starfighter'), ('Look both ways'), ('Untouchable'), ('Rush hour'), ('Gridlock ghost'), ('Sharp eye'), ('Art critic'), ('Quick read'), ('Mind reader'), ('Flashback'), ('Elephant mind'), ('Sharp recall'), ('Total recall'), ('Bonk'), ('Mole patrol'), ('Quick mallet'), ('Whack legend'), ('Awake'), ('Lightning nerves'), ('Twitch'), ('Precognition'), ('Stalemate'), ('Three in a row'), ('Outsmarted'), ('Unbeatable you'), ('Liftoff'), ('Sky captain'), ('Headwind'), ('Storm rider'), ('Warm-up jog'), ('Marathon'), ('Sprinter'), ('Blur'), ('On target'), ('Sharpshooter'), ('Steady hand'), ('Needle eye'), ('True colors'), ('Chromatic'), ('Focused'), ('Unfoolable'), ('Safe step'), ('Bomb squad'), ('Defuser'), ('Nerves of steel'), ('In order'), ('Slick slider'), ('Shuffle master'), ('Grand unscrambler'), ('Spelled out'), ('Wordsmith'), ('Lexicon'), ('Human dictionary'), ('Repeat after me'), ('Total echo'), ('Good ear'), ('Perfect pitch'), ('Full board'), ('Connected'), ('Strategist'), ('Grandmaster'), ('Learner permit'), ('Road legend'), ('Daredevil'), ('Death wish'), ('Kickstart'), ('Iron rider'), ('Lane splitter'), ('Ghost rider'), ('First serve'), ('Table titan'), ('Spin doctor'), ('Paddle master'), ('First steps'), ('Arcade regular'), ('Score hunter'), ('Rising star'), ('Grand tour'), ('One more run'), ('Regular'), ('Challenger'), ('Daily devotee'), ('Hot streak'), ('Winner''s circle'), ('Gentle start'), ('Into the fire'), ('Every setting'), ('Contender'), ('Plus one'), ('Squad'), ('Public figure'), ('Picking favorites'), ('New wheels'), ('Royalty'), ('Angelic'), ('Knighted'), ('Spacefarer'), ('Punk''s not dead'), ('Cyborg'), ('Head to toe'), ('Two wheels'), ('Full garage'), ('Collector'), ('Entitled'), ('Pocket change'), ('Saver'), ('Pass holder'), ('Pass veteran');
-- ACHIEVEMENTS END
create table public.achievement_claims (player_id uuid not null references auth.users (id) on delete cascade, name text not null, at timestamptz not null default now(), primary key (player_id, name));
-- Already paid by the old page.
insert into public.achievement_claims (player_id, name)
  select u.id, a.name from public.docs d join auth.users u on d.path = 'saves/' || u.id cross join lateral jsonb_array_elements_text(case when jsonb_typeof(d.data -> 'ach') = 'array' then d.data -> 'ach' else '[]' end) x (name)
  join public.achievements a on a.name = x.name on conflict do nothing;
insert into public.achievement_claims (player_id, name)
  select u.id, '*' from public.docs d join auth.users u on d.path = 'saves/' || u.id where d.data -> 'st' ->> 'prize' = '1' on conflict do nothing;
create function public.claim_achievements(request uuid, names text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; fresh text[]; prize boolean := false; pays bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  with put as (insert into public.achievement_claims (player_id, name) select s.uid, a.name from public.achievements a where a.name = any (names) on conflict do nothing returning name)
  select coalesce(array_agg(p.name), '{}') into fresh from put p;
  if (select count(*) from public.achievement_claims c join public.achievements a using (name) where c.player_id = s.uid) >= (select count(*) from public.achievements)
    and (select count(distinct g.game) from public.game_runs g where g.player_id = s.uid and g.counted) >= (select count(*) from public.game_rules) then
    insert into public.achievement_claims (player_id, name) values (s.uid, '*') on conflict do nothing;
    prize := found;
  end if;
  pays := 25 * cardinality(fresh) + case when prize then 25000 else 0 end;
  if pays = 0 then raise exception 'nothing to claim' using errcode = 'P0001'; end if;
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance + pays,
      'earned', pays + case when jsonb_typeof(s.save -> 'earned') = 'number' then (s.save ->> 'earned')::numeric else 0 end),
    'achievement', jsonb_build_object('arc', pays, 'names', to_jsonb(fresh), 'prize', prize));
end $$;

/* ---------- access ---------- */
do $$ declare t text; begin
  foreach t in array array['catalog', 'settings', 'site_owner', 'player_status', 'treasury', 'ledger', 'payments', 'achievements', 'achievement_claims'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  -- Left over from the project template. Not reachable through the API, but nobody needs it.
  for t in select c.relname from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' loop
    execute format('revoke truncate, references, trigger on public.%I from anon, authenticated', t);
  end loop;
end $$;
grant select on public.catalog, public.settings, public.player_status, public.achievement_claims to authenticated;
create policy catalog_read on public.catalog for select to authenticated using (true);
create policy settings_read on public.settings for select to authenticated using (true);
create policy player_status_read on public.player_status for select to authenticated using (player_id = (select auth.uid()));
create policy achievement_claims_read on public.achievement_claims for select to authenticated using (player_id = (select auth.uid()));

revoke execute on function public.find_owner(), public.standing(uuid), public.need_player(text), public.need_owner(), public.ledger_is_final(), public.guard_docs(), public.save_at(jsonb),
  public.book(text, text, text, text, bigint, uuid, text, text), public.pack_pick(jsonb, text, integer) from public, anon, authenticated;
revoke execute on function public.is_owner(), public.claim_achievements(uuid, text[]) from public, anon;
grant execute on function public.is_owner(), public.claim_achievements(uuid, text[]) to authenticated;
