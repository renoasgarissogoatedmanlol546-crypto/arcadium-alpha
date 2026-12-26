// Checks the cosmetics list and writes the server's copy of it into the shop migration.
// node tools/build-catalog.cjs          write it
// node tools/build-catalog.cjs --check  only check that it is up to date
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), file = path.join(root, 'supabase/migrations/20261226230000_server_shop.sql');
for (const f of ['kit', 'hair', 'tops', 'legs', 'outfits', 'head', 'back', 'scenes', 'pets', 'catalog']) require(path.join(root, 'cosmetics', f + '.js'));
const C = globalThis.Cosmetics, RAR = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'ARCADIUM'], q = s => "'" + String(s).replace(/'/g, "''") + "'", bad = [];

// Rules every item must meet.
const real = C.items.filter(i => i.slot != 'skin' && !/^no(hat|eyes|back|aura|pet)$/.test(i.id)), table = {}, seen = new Map();
for (const i of real) {
  (table[i.slot] = table[i.slot] || [0, 0, 0, 0, 0, 0])[i.r]++;
  if (!i.name || !i.color || !(i.r >= 0 && i.r < 6)) bad.push(i.id + ' is missing a name, colour or rarity');
  const art = C.hero({ [i.slot]: i.id }).replace(/k[0-9a-z]+(?=["#)])/g, 'ID');
  if (/NaN|undefined|\[object/.test(art)) bad.push(i.id + ' draws a broken shape');
  // Two items that differ only in colour have the same drawing once colours are removed.
  const shape = i.slot + art.replace(/#[0-9a-f]{3,8}\b/gi, 'COL'); if (seen.has(shape)) bad.push(i.id + ' is a recolour of ' + seen.get(shape)); seen.set(shape, i.id);
}
const names = real.map(i => i.slot + i.name); names.forEach((n, k) => names.indexOf(n) < k && bad.push('Two items are called ' + n));
// Owned items are stored by id alone, so an id may be used only once in the whole game.
const ids = [...C.items, ...C.extras, ...C.vehicles.CARS, ...C.vehicles.BIKES].map(C.key); ids.forEach((k, n) => ids.indexOf(k) < n && bad.push('Two items share the id ' + k));
for (const [s, r] of Object.entries(table)) r.forEach((n, k) => n < 5 && bad.push(s + ' has only ' + n + ' ' + RAR[k]));
if (Object.keys(table).length != 11) bad.push('Expected 11 categories');
for (const i of real) if (!(i.price === 0 || i.price > 0 || i.bp || i.prem || i.market)) bad.push(i.id + ' cannot be obtained');
// The seven premium outfits have one source. Clothing moves only from Epic up.
const only = [...C.items, ...C.extras].filter(i => C.EXCLUSIVE.includes(i.set)), wearable = ['hair', 'hc', 'top', 'hat', 'eyes', 'pants', 'shoes', 'back'];
for (const i of only) if (!i.prem || i.bp || i.pack || i.market || i.gems || i.cost || i.price !== -1) bad.push(i.id + ' must come from the premium pass only');
for (const s of C.EXCLUSIVE) for (const slot of ['top', 'pants', 'shoes']) if (!only.some(i => i.set == s && i.slot == slot)) bad.push(C.SETS[s][0] + ' has no ' + slot);
for (const i of real) if (i.r < 3 && wearable.includes(i.slot) && C.moving(i)) bad.push(i.id + ' moves but is below Epic');
for (const i of real) if (i.r == 5 && wearable.includes(i.slot) && !C.moving(i)) bad.push(i.id + ' is ARCADIUM but does not move');
if (!C.tracks.premium[C.LEVELS] || !C.tracks.free[C.LEVELS]) bad.push('The last pass level has no reward');
const full = r => real.filter(i => i.full && i.r == r).length; for (const r of [3, 4, 5]) if (full(r) != 10) bad.push('Expected 10 full ' + RAR[r] + ' outfits, found ' + full(r));

const { CARS, BIKES } = C.vehicles, shop = [...C.items, ...CARS, ...BIKES].filter(i => i.price > 0).map(i => `  (${q(C.key(i))}, ${i.price}, 'shop', null)`);
for (const i of [...C.items, ...C.extras]) if (i.market) shop.push(`  (${q(C.key(i))}, ${i.cost}, ${q(i.market)}, ${i.market == 'market' ? C.WEIGHT[i.r] : 'null'})`);
const gems = C.items.filter(i => i.gems).map(i => `  (${q(C.key(i))}, ${i.gems})`);
// Games: the score that pays in full (par) and the daily challenge goal, read from the page.
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), HARD = Object.fromEntries(page.match(/const HARD=\{(.+?)\}/)[1].split(',').map(x => x.split(':'))), rows = [...page.matchAll(/^\['(\w+)',.*?,(\d+),'</gm)].map(m => [m[1], +m[2]]);
// Same order as the list G in the page, which decides the game of the day.
const games = [['carhw', 2000], ['motohw', 2000], ...rows, ['draw', 300]].map(([g, p], n) => `  (${q(g)}, ${p}, ${HARD[g] || 'null'}, ${n + 1})`); if (games.length != 20) bad.push('Expected 20 games, found ' + games.length);
// Packs: every rarity has every category, nothing from the pass, and opening and selling always costs ARC.
C.PACKS.forEach((p, r) => { if (p.sell >= p.price) bad.push(RAR[r] + ' pack sells for too much'); for (const c of C.PCATS.slice(1)) if (!C.items.some(i => i.pack && i.r == r && C.packCat(i) == c)) bad.push('No ' + RAR[r] + ' ' + c + ' items for a pack'); }); for (const i of C.items) if (i.pack && (i.bp || i.prem || i.price === 0 || C.EXCLUSIVE.includes(i.set))) bad.push(i.id + ' must not be in a pack');
const packs = C.items.filter(i => i.pack).map(i => `  (${q(i.id)}, ${q(C.packCat(i))}, ${i.r})`), pass = Object.entries(C.tracks).flatMap(([t, all]) => Object.entries(all).map(([l, i]) => `  (${q(t)}, ${l}, ${q(C.key(i))})`));
const data = `insert into public.shop_items (item, price, kind, weight) values\n${shop.join(',\n')};\n\ninsert into public.gem_items (item, gems) values\n${gems.join(',\n')};\n\ninsert into public.exclusive_items (item) values\n${only.map(i => `  (${q(C.key(i))})`).join(',\n')};\n\ninsert into public.game_rules (game, par, goal, seq) values\n${games.join(',\n')};\n\ninsert into public.pack_prices (rarity, price, sell) values\n${C.PACKS.map((p, r) => `  (${r}, ${p.price}, ${p.sell})`).join(',\n')};\n\ninsert into public.pack_items (item, category, rarity) values\n${packs.join(',\n')};\n\ninsert into public.pass_rewards (track, level, item) values\n${pass.join(',\n')};\n`;

console.table(Object.fromEntries(Object.entries(table).map(([s, r]) => [s, Object.fromEntries(r.map((n, k) => [RAR[k], n]))])));
console.log(real.length + ' cosmetics, ' + real.filter(C.moving).length + ' with moving parts, ' + only.length + ' premium-only, ' + gems.length + ' for gems, ' + packs.length + ' in packs, ' + pass.length + ' pass items, ' + Object.keys(C.SETS).length + ' collections');
if (bad.length) { console.error('PROBLEMS:\n' + bad.join('\n')); process.exit(1); }
const [a, b] = ['-- CATALOG START (made by tools/build-catalog.cjs)\n', '-- CATALOG END'], sql = fs.readFileSync(file, 'utf8'), at = sql.indexOf(a), end = sql.indexOf(b); if (at < 0 || end < 0) throw new Error('Catalog markers not found');
const next = sql.slice(0, at + a.length) + data + sql.slice(end);
if (next == sql) console.log('Server list is up to date.'); else if (process.argv[2] == '--check') { console.error('Server list is OUT OF DATE. Run: node tools/build-catalog.cjs'); process.exit(1); } else { fs.writeFileSync(file, next); console.log('Server list written.'); }
