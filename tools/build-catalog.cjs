// Checks the cosmetics list and writes what the server does not have yet into the newest catalog migration (file, below).
// Once that migration is applied, point file to a new one.
// node tools/build-catalog.cjs          write it
// node tools/build-catalog.cjs --check  only check that it is up to date
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), file = path.join(root, 'supabase/migrations/20261227060000_face_items.sql');
for (const f of ['kit', 'hair', 'tops', 'legs', 'outfits', 'head', 'makeup', 'beards', 'earrings', 'back', 'scenes', 'pets', 'emperor', 'catalog']) require(path.join(root, 'cosmetics', f + '.js'));
const C = globalThis.Cosmetics, RAR = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'ARCADIUM'], q = s => "'" + String(s).replace(/'/g, "''") + "'", bad = [];

// Rules every item must meet.
const real = C.items.filter(i => !['skin', 'iris', 'lip'].includes(i.slot) && !/^no(hat|eyes|back|aura|pet|makeup|beard|ear)$/.test(i.id)), table = {}, seen = new Map();
for (const i of real) {
  (table[i.slot] = table[i.slot] || [0, 0, 0, 0, 0, 0])[i.r]++;
  if (!i.name || !i.color || !(i.r >= 0 && i.r < 6)) bad.push(i.id + ' is missing a name, colour or rarity');
  const art = C.hero({ body: C.bodyFor(i) || 'male', [i.slot]: i.id }).replace(/k[0-9a-z]+(?=["#)])/g, 'ID');
  if (/NaN|undefined|\[object/.test(art)) bad.push(i.id + ' draws a broken shape');
  // Two items that differ only in colour have the same drawing once colours are removed.
  const shape = i.slot + art.replace(/#[0-9a-f]{3,8}\b/gi, 'COL'); if (seen.has(shape)) bad.push(i.id + ' is a recolour of ' + seen.get(shape)); seen.set(shape, i.id);
}
const names = real.map(i => i.slot + i.name); names.forEach((n, k) => names.indexOf(n) < k && bad.push('Two items are called ' + n));
// Owned items are stored by id alone, so an id may be used only once in the whole game.
const ids = [...C.items, ...C.extras, ...C.vehicles.CARS, ...C.vehicles.BIKES].map(C.key); ids.forEach((k, n) => ids.indexOf(k) < n && bad.push('Two items share the id ' + k));
for (const [s, r] of Object.entries(table)) r.forEach((n, k) => n < 5 && bad.push(s + ' has only ' + n + ' ' + RAR[k]));
if (Object.keys(table).length != 14) bad.push('Expected 14 categories');
for (const i of real) if (!(i.price === 0 || i.price > 0 || i.bp || i.prem || i.market || i.royal)) bad.push(i.id + ' cannot be obtained');
// The Emperor outfit has no source at all: the server gives it to the owner's account.
const royal = [...C.items, ...C.extras].filter(i => i.royal); for (const i of royal) if (i.bp || i.prem || i.market || i.gems || i.pack || i.cost || i.price > 0 || i.set) bad.push(i.id + ' belongs to the owner and must not have a source');
// The seven premium outfits have one source. Clothing moves only from Epic up.
const only = [...C.items, ...C.extras].filter(i => C.EXCLUSIVE.includes(i.set)), wearable = ['hair', 'hc', 'top', 'hat', 'eyes', 'pants', 'shoes', 'back', 'makeup', 'beard', 'ear'];
for (const i of only) if (!i.prem || i.bp || i.pack || i.market || i.gems || i.cost || i.price !== -1) bad.push(i.id + ' must come from the premium pass only');
for (const s of C.EXCLUSIVE) for (const slot of ['top', 'pants', 'shoes']) if (!only.some(i => i.set == s && i.slot == slot)) bad.push(C.SETS[s][0] + ' has no ' + slot);
for (const i of real) if (i.r < 3 && wearable.includes(i.slot) && C.moving(i)) bad.push(i.id + ' moves but is below Epic');
for (const i of real) if (i.r > 3 && ['makeup', 'beard', 'ear'].includes(i.slot) && !C.moving(i)) bad.push(i.id + ' is Legendary or above but does not move');
for (const i of real) if (i.r == 5 && wearable.includes(i.slot) && !C.moving(i)) bad.push(i.id + ' is ARCADIUM but does not move');
if (!C.tracks.premium[C.LEVELS] || !C.tracks.free[C.LEVELS]) bad.push('The last pass level has no reward');
const full = r => real.filter(i => i.full && !i.royal && i.r == r).length; for (const r of [3, 4, 5]) if (full(r) != 10) bad.push('Expected 10 full ' + RAR[r] + ' outfits, found ' + full(r));

const { CARS, BIKES } = C.vehicles, shop = [...C.items, ...CARS, ...BIKES].filter(i => i.price > 0).map(i => `  (${q(C.key(i))}, ${i.price}, 'shop', null)`);
for (const i of [...C.items, ...C.extras]) if (i.market) shop.push(`  (${q(C.key(i))}, ${i.cost}, ${q(i.market)}, ${i.market == 'market' ? C.WEIGHT[i.r] : 'null'})`);
const gems = C.items.filter(i => i.gems).map(i => `  (${q(C.key(i))}, ${i.gems})`);
// Games: the score that pays in full (par) and the daily challenge goal, read from the page.
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), HARD = Object.fromEntries(page.match(/const HARD=\{(.+?)\}/)[1].split(',').map(x => x.split(':'))), rows = [...page.matchAll(/^\['(\w+)',.*?,(\d+),'</gm)].map(m => [m[1], +m[2]]);
// Same order as the list G in the page, which decides the game of the day.
const games = [['carhw', 2000], ['motohw', 2000], ...rows, ['draw', 300]].map(([g, p], n) => `  (${q(g)}, ${p}, ${HARD[g] || 'null'}, ${n + 1})`); if (games.length != 20) bad.push('Expected 20 games, found ' + games.length);
// The later games live in games/list.js. Their migration is written by hand, this checks that it says the same.
globalThis.Games = {}; require(path.join(root, 'games/list.js')); const MORE = Games.MORE, wanted = MORE.map((g, n) => `  ('${g.id}', ${g.par}, ${g.goal || 'null'}, ${n + 22})`), rules = fs.readFileSync(path.join(root, 'supabase/migrations/20270106010000_new_games.sql'), 'utf8'); for (const r of wanted) if (!rules.includes(r)) bad.push('The server does not have this game rule:' + r);
// Packs: every rarity has every category, nothing from the pass, and opening and selling always costs ARC.
C.PACKS.forEach((p, r) => { if (p.sell >= p.price) bad.push(RAR[r] + ' pack sells for too much'); for (const c of C.PCATS.slice(1)) if (!C.items.some(i => i.pack && i.r == r && C.packCat(i) == c)) bad.push('No ' + RAR[r] + ' ' + c + ' items for a pack'); }); for (const i of C.items) if (i.pack && (i.bp || i.prem || i.price === 0 || C.EXCLUSIVE.includes(i.set))) bad.push(i.id + ' must not be in a pack');
const packs = C.items.filter(i => i.pack).map(i => `  (${q(i.id)}, ${q(C.packCat(i))}, ${i.r})`), pass = Object.entries(C.tracks).flatMap(([t, all]) => Object.entries(all).map(([l, i]) => `  (${q(t)}, ${l}, ${q(C.key(i))})`));
// Only rows no earlier migration has. shortcut: an item removed from the game stays on the server, add a delete by hand if that ever happens.
const dir = path.dirname(file), before = fs.readdirSync(dir).filter(n => n < path.basename(file)).map(n => fs.readFileSync(path.join(dir, n), 'utf8')).join('\n'), fresh = l => l.filter(r => !before.includes(r));
const add = (name, cols, id, rows) => (rows = fresh(rows)).length ? `insert into public.${name} (${[id, ...cols].join(', ')}) values\n${rows.join(',\n')}\non conflict (${id}) do update set ${cols.map(c => c + ' = excluded.' + c).join(', ')};\n\n` : '';
const data = add('shop_items', ['price', 'kind', 'weight'], 'item', shop) + add('gem_items', ['gems'], 'item', gems) + add('pack_items', ['category', 'rarity'], 'item', packs);
for (const [what, rows] of [['premium-only items', only.map(i => `  (${q(C.key(i))})`)], ['games', games], ['pack prices', C.PACKS.map((p, r) => `  (${r}, ${p.price}, ${p.sell})`)], ['pass rewards', pass]]) if (fresh(rows).length) bad.push('The list of ' + what + ' changed. Write that migration by hand');

console.table(Object.fromEntries(Object.entries(table).map(([s, r]) => [s, Object.fromEntries(r.map((n, k) => [RAR[k], n]))])));
console.log(real.length + ' cosmetics, ' + real.filter(C.moving).length + ' with moving parts, ' + only.length + ' premium-only, ' + gems.length + ' for gems, ' + packs.length + ' in packs, ' + pass.length + ' pass items, ' + Object.keys(C.SETS).length + ' collections');
if (bad.length) { console.error('PROBLEMS:\n' + bad.join('\n')); process.exit(1); }
// The catalogue, achievements and bundles of the secure economy. Same rule: point these at a new migration once they are applied.
const put = (name, mark, body) => { const f = path.join(dir, name), sql = fs.readFileSync(f, 'utf8'), a = `-- ${mark} START (made by tools/build-catalog.cjs)\n`, b = `-- ${mark} END`, i = sql.indexOf(a), j = sql.indexOf(b); if (i < 0 || j < 0) throw new Error(mark + ' markers not found'); const next = sql.slice(0, i + a.length) + body + sql.slice(j); if (next == sql) return; if (process.argv[2] == '--check') { console.error(mark + ' list is OUT OF DATE. Run: node tools/build-catalog.cjs'); process.exitCode = 1; } else { fs.writeFileSync(f, next); console.log(mark + ' list written.'); } };
const worth = i => i.price > 0 ? i.price : i.cost || C.PRICE[i.r];
put('20261228010000_secure_economy.sql', 'CATALOG', 'insert into public.catalog (item, name, slot, rarity, value, bound) values\n' + [...real.filter(i => !i.royal).map(i => [C.key(i), i.name, i.slot, i.r, worth(i), !!(i.bp || i.prem)]), ...C.extras.filter(i => !i.royal).map(i => [C.key(i), i.name, i.kind, i.r, worth(i), !!(i.bp || i.prem)]), ...CARS.map(i => [i.id, i.name, 'car', 2, i.price, false]), ...BIKES.map(i => [i.id, i.name, 'bike', 2, i.price, false])].filter(r => r[4] > 0 && !C.items.some(i => i.price === 0 && C.key(i) == r[0])).map(([k, n, s, r, v, b]) => `  (${q(k)}, ${q(n)}, ${q(s)}, ${r}, ${v}, ${b})`).join(',\n') + ';\n');
put('20270106050000_emperor.sql', 'ROYAL', 'insert into public.catalog (item, name, slot, rarity, value, bound, owner_only) values\n' + royal.map(i => `  (${q(C.key(i))}, ${q(i.name)}, ${q(i.slot || i.kind)}, ${i.r}, ${worth(i)}, true, true)`).join(',\n') + '\non conflict (item) do update set bound = true, owner_only = true;\n');
const names2 = [...[...page.match(/const perGame=`([\s\S]+?)`/)[1].split('\n'), ...MORE.map(g => g.ach)].flatMap(l => { const p = l.split('|'); return [p[1], p[4], p[7], p[9]]; }), ...page.match(/const site=`([\s\S]+?)`;/)[1].split('\n').map(l => l.split(',')[3])];
if (new Set(names2).size != names2.length || names2.some(n => !n)) throw new Error('Achievement names must be unique');
put('20270106010000_new_games.sql', 'ACHIEVEMENTS', 'insert into public.achievements (name) values ' + names2.map(n => `(${q(n)})`).join(', ') + ' on conflict do nothing;\ndelete from public.achievements where name not in (' + names2.map(q).join(', ') + ');\n');
// Who can wear what. A whole category by its slot, single items by their id.
put('20270103010000_items_by_body.sql', 'BODY', ['female', 'male'].map(b => { const l = real.filter(i => C.bodyFor(i) == b), one = l.filter(i => i.body).map(i => q(C.key(i))); return `update public.catalog set body = ${q(b)} where slot in (${[...new Set(l.filter(i => !i.body).map(i => q(i.slot)))].join(', ')})${one.length ? ` or item in (${one.join(', ')})` : ''};\n`; }).join(''));
// Collections that can be given as one gift, 10% cheaper than their pieces.
put('20261228030000_trades_gifts.sql', 'BUNDLES', 'insert into public.bundles (id, name, items, price) values\n' + Object.entries(C.SETS).filter(([k]) => !C.EXCLUSIVE.includes(k)).map(([k, s]) => { const l = real.filter(i => i.set == k && !i.bp && !i.prem); return `  (${q(k)}, ${q(s[0])}, array[${l.map(i => q(C.key(i))).join(', ')}], ${Math.round(l.reduce((a, i) => a + worth(i), 0) * .009) * 100})`; }).join(',\n') + ';\n');
const [a, b] = ['-- CATALOG START (made by tools/build-catalog.cjs)\n', '-- CATALOG END'], sql = fs.readFileSync(file, 'utf8'), at = sql.indexOf(a), end = sql.indexOf(b); if (at < 0 || end < 0) throw new Error('Catalog markers not found');
const next = sql.slice(0, at + a.length) + data + sql.slice(end);
if (next == sql) console.log('Server list is up to date.'); else if (process.argv[2] == '--check') { console.error('Server list is OUT OF DATE. Run: node tools/build-catalog.cjs'); process.exit(1); } else { fs.writeFileSync(file, next); console.log('Server list written.'); }
