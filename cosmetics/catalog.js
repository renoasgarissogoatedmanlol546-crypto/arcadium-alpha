/* Prices, collections, the daily market and the Battle Pass rewards.
   The server has a copy of this list. After any change here run: node tools/build-catalog.cjs */
Object.assign(Cosmetics, (() => {
  const { items } = Cosmetics, PRICE = [300, 750, 1500, 3500, 8000, 25000], WEIGHT = [40, 30, 20, 8, 2];
  const PACK = 25000, PREMIUM = 10000, SELL = 5000, LEVELS = 1000;
  const SETS = {
    od: ['Overdrive', 'Hazard stripes that never stop running.'], lc: ['Liquid Chrome', 'Metal that forgot how to be solid.'], ec: ['Eclipse', 'The minute the sun goes out.'], cc: ['Cosmic Collapse', 'Wear a galaxy as it falls inward.'],
    frost: ['Frostbound', 'Cut from ice that does not melt.'], arcade: ['Retro Arcade', 'One more coin. Always one more.'], storm: ['Stormcaller', 'Bring your own weather.'], clock: ['Clockwork', 'Wound by hand, never late.'],
    ember: ['Emberforge', 'Still warm from the anvil.'], royal: ['Royal Court', 'Velvet, gold and bad manners.'], tide: ['Leviathan Tide', 'Something large swims in the lining.'], dragon: ['Dragonlord', 'Scales, claws and a full hoard.']
  };

  /* Where each item comes from: free, shop, market (daily), pack, or a pass track. */
  for (const i of items) {
    if (i.col) i.set = i.col;
    if (i.price === 0) continue;
    if (i.bp || i.prem) i.price = -1;
    else if (i.lim || (i.col && i.r < 5)) { i.lim = 1; i.price = -1; i.cost = PRICE[i.r]; if (i.r == 5) i.pack = 1; }
    else if (i.r == 5) { i.price = -1; i.pack = 1; }
    else i.price = PRICE[i.r];
  }

  const extras = [
    { id: '\u{1F981}', name: 'Lion avatar', r: 1, kind: 'av' }, { id: '\u{1F451}', name: 'Crown avatar', r: 3, kind: 'av' }, { id: 'Road Runner', name: 'Title: Road Runner', r: 2, kind: 'title' }, { id: 'Arcade Legend', name: 'Title: Arcade Legend', r: 4, kind: 'title' },
    { id: 'Season Pioneer', name: 'Title: Season Pioneer', r: 0, kind: 'title', bp: 3 }, { id: '\u{1F3AE}', name: 'Gamepad avatar', r: 1, kind: 'av', bp: 30 }, { id: 'Token Hunter', name: 'Title: Token Hunter', r: 1, kind: 'title', bp: 55 }, { id: 'Centurion', name: 'Title: Centurion', r: 3, kind: 'title', bp: 150 }, { id: '\u{1F3C6}', name: 'Trophy avatar', r: 3, kind: 'av', bp: 300 }, { id: 'Grandmaster', name: 'Title: Grandmaster', r: 4, kind: 'title', bp: 500 },
    { id: 'Premium Pilot', name: 'Title: Premium Pilot', r: 2, kind: 'title', prem: 3 }, { id: '\u26A1', name: 'Thunder avatar', r: 3, kind: 'av', prem: 30 }, { id: '\u{1F48E}', name: 'Diamond avatar', r: 4, kind: 'av', prem: 110 }, { id: 'Eye of the Storm', name: 'Title: Eye of the Storm', r: 4, kind: 'title', prem: 325 }, { id: 'ARCADIUM Elite', name: 'Title: ARCADIUM Elite', r: 5, kind: 'title', prem: 800 }
  ];
  for (const i of extras) i.price = i.bp || i.prem ? -1 : PRICE[i.r];

  const vehicles = {
    CARS: [['starter', 'Rusty Hatch', 0, 4.2, 1.5, '#8fa0b8'], ['coupe', 'Street Coupe', 400, 6, 2.5, '#3ee6b0'], ['muscle', 'Muscle V8', 1200, 7.5, 3.3, '#ffa42e'], ['sport', 'Neon Supercar', 3500, 9.5, 4.5, '#ff3d68'], ['chiron', 'Bugatti Chiron', 10000, 15, 7, '#1f5bff']].map(([id, name, price, top, acc, color], shape) => ({ id, name, price, top, acc, color, shape, kind: 'car' })),
    BIKES: [['b0', 'City 125', 0, 4.6, 2, '#8fa0b8'], ['b1', 'Street Fighter', 800, 7, 3.2, '#3ee6b0'], ['b2', 'Sport R', 2500, 9.5, 4.6, '#ff3d68'], ['b3', 'Hyperbike X', 7000, 13.5, 6.8, '#7b4dff']].map(([id, name, price, top, acc, color], shape) => ({ id, name, price, top, acc, color, shape, bike: 1, kind: 'bike' }))
  };

  /* The daily market. The server works out the same list, so a sale is only accepted on its day. */
  const pool = [...items.filter(i => i.lim && !i.col && i.r < 5), ...extras.filter(i => i.price > 0).map(i => ({ ...i, cost: i.price }))], daily = ['od', 'lc', 'ec'], single = items.find(i => i.id == 'arcadium');
  const arcDay = day => day * 48271 % 2147483647 * 16807 % 2147483647 / 2147483647 < .01;
  const market = day => {
    let x = day * 7919 % 2147483646 + 1; const rnd = () => (x = x * 16807 % 2147483647) / 2147483647; rnd(); rnd(); rnd(); const left = [...pool], out = [];
    while (out.length < 6) { let t = rnd() * left.reduce((a, i) => a + WEIGHT[i.r], 0), k = 0; while ((t -= WEIGHT[left[k].r]) > 0) k++; out.push(...left.splice(k, 1)); }
    return [...(arcDay(day) ? [single] : []), ...out, ...items.filter(i => i.col == daily[day % 3])];
  };

  /* Battle Pass. Both tracks pay out on every level. */
  const key = i => i.slot ? 'w:' + i.id : i.id, tracks = { free: {}, premium: {} };
  for (const i of [...items, ...extras]) { const t = i.bp ? 'free' : i.prem ? 'premium' : 0, l = i.bp || i.prem; if (!t) continue; if (tracks[t][l]) throw new Error('Two ' + t + ' rewards on level ' + l); tracks[t][l] = i; }
  const passArc = (t, l) => t == 'free' ? (l % 100 == 0 ? l * 10 : l % 10 == 0 ? l * 4 : 10 + Math.floor(l / 5)) : l % 100 == 0 ? l * 15 : l % 10 == 0 ? 250 + l * 3 : l % 5 == 0 ? 120 + l : 25 + Math.floor(l / 4);

  /* Which pack an ARCADIUM item is in. */
  const HOODS = ['hoodie', 'zip', 'nova', 'cabinet', 'stormhood', 'c_od_top', 'c_lc_top', 'c_ec_top', 'c_cc_top'], packCat = i => i.slot == 'top' ? (HOODS.includes(i.id) ? 'Hoodies' : 'Shirts') : { hair: 'Hair', hc: 'Hair', pants: 'Pants', hat: 'Headwear', eyes: 'Eyewear', shoes: 'Shoes', back: 'Accessories', aura: 'Accessories', pet: 'Accessories', bg: 'Backgrounds' }[i.slot];
  const PCATS = ['All', 'Hair', 'Shirts', 'Hoodies', 'Pants', 'Headwear', 'Eyewear', 'Shoes', 'Accessories', 'Backgrounds'];
  return { PRICE, WEIGHT, PACK, PREMIUM, SELL, LEVELS, SETS, extras, vehicles, market, daily, pool, arcDay, key, tracks, passArc, packCat, PCATS };
})());
