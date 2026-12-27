/* Where every item comes from: prices, collections, the market, the gem exchange and the Arcadium Pass.
   The server has a copy of these lists. After any change here run: node tools/build-catalog.cjs */
Object.assign(Cosmetics, (() => {
  const { items } = Cosmetics, PRICE = [300, 750, 1500, 3500, 8000, 25000], WEIGHT = [40, 30, 20, 10];
  const PREMIUM = 50000, LEVELS = 200;
  /* One pack per rarity: price and sell-back. Cheaper than buying one item of that rarity, because the item is a surprise. */
  const PACKS = [[250, 50], [600, 120], [1200, 240], [2800, 560], [6400, 1280], [25000, 5000]].map(([price, sell]) => ({ price, sell }));
  const SETS = {
    cc: ['Cosmic Collapse', 'Wear a galaxy as it falls inward.'], dragon: ['Dragon Lord', 'Scales, claws and a full hoard.'], clock: ['Clock Work', 'Wound by hand, never late.'], tide: ['Leviathan Tide', 'Something large swims in the lining.'],
    storm: ['Storm Caller', 'Bring your own weather.'], ember: ['Ember Forge', 'Still warm from the anvil.'], arcade: ['Retro Arcade', 'One more coin. Always one more.'],
    od: ['Overdrive', 'Hazard stripes that never stop running.'], lc: ['Liquid Chrome', 'Metal that forgot how to be solid.'], ec: ['Eclipse', 'The minute the sun goes out.'], frost: ['Frostbound', 'Cut from ice that does not melt.'], royal: ['Royal Court', 'Velvet, gold and bad manners.']
  };
  /* These seven outfits come from the premium Arcadium Pass and nowhere else. The build tool and the server both enforce it. */
  const EXCLUSIVE = ['cc', 'dragon', 'clock', 'tide', 'storm', 'ember', 'arcade'];

  const extras = [
    ['\u{1F981}', 'Lion avatar', 1, 'av'], ['\u{1F451}', 'Crown avatar', 3, 'av'], ['Road Runner', 'Title: Road Runner', 2, 'title'], ['Arcade Legend', 'Title: Arcade Legend', 4, 'title'],
    ['Season Pioneer', 'Title: Season Pioneer', 0, 'title'], ['\u{1F3AE}', 'Gamepad avatar', 1, 'av'], ['Token Hunter', 'Title: Token Hunter', 1, 'title'], ['Centurion', 'Title: Centurion', 3, 'title'], ['\u{1F3C6}', 'Trophy avatar', 3, 'av'], ['Grandmaster', 'Title: Grandmaster', 4, 'title'],
    ['Premium Pilot', 'Title: Premium Pilot', 2, 'title'], ['\u26A1', 'Thunder avatar', 3, 'av'], ['\u{1F48E}', 'Diamond avatar', 4, 'av'], ['Eye of the Storm', 'Title: Eye of the Storm', 4, 'title'], ['ARCADIUM Elite', 'Title: ARCADIUM Elite', 5, 'title'], [Cosmetics.ROYAL.title, 'Title: ' + Cosmetics.ROYAL.title, 5, 'title', 1]
  ].map(([id, name, r, kind, royal]) => ({ id, name, r, kind, ...royal && { royal } }));

  /* The Arcadium Pass: level, then item. Wearables start with w: like in the save. Every level also pays ARC on both tracks.
     Premium is built as seven chapters, one exclusive outfit each, in rising rarity. The outfit's main piece is the milestone. */
  const key = i => i.slot ? 'w:' + i.id : i.id;
  const PASS = {
    free: `2 Season Pioneer|4 w:bunny|7 w:flame|10 w:kite|14 w:s_bunny|18 w:neon|22 \u{1F3AE}|26 w:p_splatter|31 w:heart|37 w:halo|42 Token Hunter|48 w:skylanterns|50 w:e_vinyl|56 w:robot|62 w:fire|70 w:diamond|80 w:royal|90 \u{1F3C6}|100 Centurion|115 w:ruby|130 w:void|150 w:l_garden|175 Grandmaster|200 w:cosmic`,
    premium: `1 w:equalizer|2 w:slime|4 w:p_cabinet|6 w:s_light|8 w:s_cabinet|10 w:arcadebg|12 w:parka|14 w:minicab|16 Premium Pilot|18 w:bossfight|20 w:cabhelm|22 w:inmachine|25 w:cabinet
|28 w:kitsune|30 \u26A1|32 w:forge|34 w:fox|36 w:p_ember|38 w:flames|40 w:s_ember|43 w:alley|45 w:phoenixchick|47 w:ronin|50 w:ember|55 w:rebirth
|58 w:stormspire|60 w:p_storm|63 w:scanner|65 w:s_storm|68 w:lightning|70 w:stormcrown|75 w:stormhood|78 w:stormling|80 Eye of the Storm|82 w:pharaoh|85 w:stormwings
|88 w:axolotl|90 w:p_tide|93 w:octo|95 w:s_tide|98 \u{1F48E}|100 w:leviathan|104 w:waterdragon|108 w:aquarium|112 w:abyss
|115 w:steamgog|117 w:coghalo|120 w:p_clock|122 w:clocktower|125 w:clockheart|128 w:s_clock|132 w:clockwings|135 w:clockfly|140 w:clockverse
|142 w:skyisles|144 w:babydragon|146 w:p_scale|148 w:dragonlair|150 w:dragonplate|154 w:s_dragon|158 w:dragon|162 w:hydra|166 w:dragoneye|170 w:dragonlord
|173 w:prism|176 w:blades|180 w:c_cc_shoes|184 w:livingflame|188 w:c_cc_pants|192 w:c_cc_eyes|195 ARCADIUM Elite|197 w:c_cc_hat|200 w:c_cc_top`
  };
  const byKey = new Map([...items, ...extras].map(i => [key(i), i])), tracks = { free: {}, premium: {} };
  for (const t in PASS) for (const row of PASS[t].split('|')) { const [, l, k] = row.trim().match(/^(\d+) (.+)$/), i = byKey.get(k); if (!i || tracks[t][l] || i.bp || i.prem || l > LEVELS) throw new Error('Arcadium Pass row "' + row.trim() + '" is wrong'); tracks[t][l] = i; i[t == 'free' ? 'bp' : 'prem'] = +l; }
  const passArc = (t, l) => t == 'free' ? (l % 50 == 0 ? l * 20 : l % 10 == 0 ? l * 10 : 40 + l) : l % 50 == 0 ? l * 40 : l % 10 == 0 ? 500 + l * 10 : l % 5 == 0 ? 250 + l * 3 : 100 + l;

  /* These are drawn without motion, so animated Epics stay special and the market has Legendaries of both kinds. */
  const STILL = new Set('comettail bubble crownbraid aurora opal diamond parka c_od_top e_chem c_od_pants p_circuit p_scale c_od_shoes s_light s_frost halo shark c_od_hat c_od_eyes patch frostlens royal lanterns frostwings lionmane glacier p_gold astro p_court s_court'.split(' '));
  for (const i of items) if (STILL.has(i.id)) i.still = 1;

  /* Common to Epic: always in the shop, or only on the market. Legendary: market and gem exchange. ARCADIUM: 1% of market refreshes.
     Every wearable here is also in the pack of its rarity. Pass rewards never are. */
  for (const i of [...items, ...extras]) {
    if (i.price === 0) continue; if (i.col) i.set = i.col; i.price = -1; if (i.bp || i.prem || i.royal) continue; if (EXCLUSIVE.includes(i.set)) throw new Error(i.id + ' is exclusive but not on the premium pass');
    i.cost = PRICE[i.r]; if (i.slot) i.pack = 1;
    if (i.r == 5) i.market = 'arcadium';
    else if (i.r == 4) { i.market = i.slot && Cosmetics.moving(i) ? 'legend_moving' : 'legend'; if (i.slot) i.gems = i.market == 'legend' ? 200 : 300; }
    else if (i.kind || i.lim || i.col || i.full) i.market = 'market';
    else { i.price = i.cost; delete i.cost; }
  }

  const vehicles = {
    CARS: [['starter', 'Rusty Hatch', 0, 4.2, 1.5, '#8fa0b8'], ['coupe', 'Street Coupe', 400, 6, 2.5, '#3ee6b0'], ['muscle', 'Muscle V8', 1200, 7.5, 3.3, '#ffa42e'], ['sport', 'Neon Supercar', 3500, 9.5, 4.5, '#ff3d68'], ['chiron', 'Bugatti Chiron', 10000, 15, 7, '#1f5bff']].map(([id, name, price, top, acc, color], shape) => ({ id, name, price, top, acc, color, shape, kind: 'car' })),
    BIKES: [['b0', 'City 125', 0, 4.6, 2, '#8fa0b8'], ['b1', 'Street Fighter', 800, 7, 3.2, '#3ee6b0'], ['b2', 'Sport R', 2500, 9.5, 4.6, '#ff3d68'], ['b3', 'Hyperbike X', 7000, 13.5, 6.8, '#7b4dff']].map(([id, name, price, top, acc, color], shape) => ({ id, name, price, top, acc, color, shape, bike: 1, kind: 'bike' }))
  };

  /* The categories inside each rarity's pack. */
  const packCat = i => ({ hair: 'Hair', hc: 'Hair', top: 'Outfits', pants: 'Gear', shoes: 'Gear', hat: 'Gear', eyes: 'Gear', makeup: 'Makeup', beard: 'Beards' }[i.slot] || 'Accessories'), PCATS = ['All', 'Hair', 'Outfits', 'Gear', 'Makeup', 'Beards', 'Accessories'];
  return { PRICE, WEIGHT, PACKS, PREMIUM, LEVELS, SETS, EXCLUSIVE, extras, vehicles, byKey, key, tracks, passArc, packCat, PCATS };
})());
