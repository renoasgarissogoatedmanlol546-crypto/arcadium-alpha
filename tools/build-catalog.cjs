// Checks the cosmetics list and writes the server's copy of it into the shop migration.
// node tools/build-catalog.cjs          write it
// node tools/build-catalog.cjs --check  only check that it is up to date
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), file = path.join(root, 'supabase/migrations/20261226230000_server_shop.sql');
for (const f of ['kit', 'hair', 'tops', 'legs', 'head', 'back', 'scenes', 'pets', 'catalog']) require(path.join(root, 'cosmetics', f + '.js'));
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
for (const i of real) if (!(i.price === 0 || i.price > 0 || i.bp || i.prem || i.lim || i.pack)) bad.push(i.id + ' cannot be obtained');

const shop = [], { CARS, BIKES } = C.vehicles, row = (k, price, kind, seq = 'null', weight = 'null') => shop.push(`  (${q(k)}, ${price}, ${q(kind)}, ${seq}, ${weight})`);
for (const i of [...C.items, ...CARS, ...BIKES]) if (i.price > 0) row(C.key(i), i.price, 'shop');
C.pool.forEach((i, n) => row(C.key(i), i.cost, 'market', n + 1, C.WEIGHT[i.r]));
C.items.filter(i => C.daily.includes(i.col)).forEach(i => row(C.key(i), i.cost, 'set' + C.daily.indexOf(i.col)));
row('w:arcadium', C.PRICE[5], 'roll');
const packs = C.items.filter(i => i.pack).map(i => `  (${q(i.id)}, ${q(C.packCat(i))})`), pass = Object.entries(C.tracks).flatMap(([t, all]) => Object.entries(all).map(([l, i]) => `  (${q(t)}, ${l}, ${q(C.key(i))})`));
const data = `insert into public.shop_items (item, price, kind, seq, weight) values\n${shop.join(',\n')};\n\ninsert into public.pack_items (item, category) values\n${packs.join(',\n')};\n\ninsert into public.pass_rewards (track, level, item) values\n${pass.join(',\n')};\n`;

console.table(Object.fromEntries(Object.entries(table).map(([s, r]) => [s, Object.fromEntries(r.map((n, k) => [RAR[k], n]))])));
console.log(real.length + ' cosmetics, ' + real.filter(i => /class="ca /.test(C.hero({ [i.slot]: i.id }).length ? i.draw.toString() : '') || /\bA\(/.test(i.draw.toString())).length + ' with moving parts, ' + packs.length + ' in packs, ' + pass.length + ' pass items, ' + Object.keys(C.SETS).length + ' collections');
if (bad.length) { console.error('PROBLEMS:\n' + bad.join('\n')); process.exit(1); }
const [a, b] = ['-- CATALOG START (made by tools/build-catalog.cjs)\n', '-- CATALOG END'], sql = fs.readFileSync(file, 'utf8'), at = sql.indexOf(a), end = sql.indexOf(b); if (at < 0 || end < 0) throw new Error('Catalog markers not found');
const next = sql.slice(0, at + a.length) + data + sql.slice(end);
if (next == sql) console.log('Server list is up to date.'); else if (process.argv[2] == '--check') { console.error('Server list is OUT OF DATE. Run: node tools/build-catalog.cjs'); process.exit(1); } else { fs.writeFileSync(file, next); console.log('Server list written.'); }
