// Checks the cosmetics list and writes what the server does not have yet into the newest catalog migration (file, below).
// Once that migration is applied, point file to a new one.
// node tools/build-catalog.cjs          write it
// node tools/build-catalog.cjs --check  only check that it is up to date
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), file = path.join(root, 'supabase/migrations/20270129010000_market.sql');
for (const f of ['kit', 'hair', 'new-hair', 'tops', 'legs', 'outfits', 'new-wear', 'head', 'makeup', 'beards', 'earrings', 'new-face', 'back', 'scenes', 'pets', 'new-world', 'xmas', 'emperor', 'catalog']) require(path.join(root, 'cosmetics', f + '.js'));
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
for (const i of real) if (!(i.price === 0 || i.price > 0 || i.bp || i.prem || i.market || i.royal || i.ev)) bad.push(i.id + ' cannot be obtained');
// The Emperor outfit has no source at all: the server gives it to the owner's account.
const royal = [...C.items, ...C.extras].filter(i => i.royal); for (const i of royal) if (i.bp || i.prem || i.market || i.gems || i.pack || i.cost || i.price > 0 || i.set) bad.push(i.id + ' belongs to the owner and must not have a source');
// Event items have no price either: only event quests give them (claim_event), so no shop, pack, market, pass or bundle may hold one.
for (const i of real.filter(i => i.ev)) if (i.bp || i.prem || i.market || i.gems || i.pack || i.cost || i.price > 0) bad.push(i.id + ' belongs to an event and must not have a source');
// The big expansion: exactly 20 new items on every rack, 5 of them ARCADIUM, each with its own line and effect.
const RACKS = { h: 'hairstyles', c: 'hair colors', t: 'shirts', f: 'outfits', p: 'pants', s: 'shoes', k: 'headwear', y: 'eyewear', m: 'makeup', b: 'beards', r: 'earrings', w: 'back accessories', g: 'backgrounds', u: 'auras', z: 'pets' };
for (const [k, name] of Object.entries(RACKS)) { const l = real.filter(i => i.id.startsWith(k + '2_')), top = l.filter(i => i.r == 5); if (l.length != 20 || top.length != 5) bad.push('Expected 20 new ' + name + ' with 5 ARCADIUM, found ' + l.length + ' and ' + top.length); for (const i of top) if (!i.fx || !i.lore) bad.push(i.id + ' has no effect or line for its reveal'); }
// The seven premium outfits have one source. Clothing moves only from Epic up.
const only = [...C.items, ...C.extras].filter(i => C.EXCLUSIVE.includes(i.set)), wearable = ['hair', 'hc', 'top', 'hat', 'eyes', 'pants', 'shoes', 'back', 'makeup', 'beard', 'ear'];
for (const i of only) if (!i.prem || i.bp || i.pack || i.market || i.gems || i.cost || i.price !== -1) bad.push(i.id + ' must come from the premium pass only');
for (const s of C.EXCLUSIVE) for (const slot of ['top', 'pants', 'shoes']) if (!only.some(i => i.set == s && i.slot == slot)) bad.push(C.SETS[s][0] + ' has no ' + slot);
for (const i of real) if (i.r < 3 && wearable.includes(i.slot) && C.moving(i)) bad.push(i.id + ' moves but is below Epic');
for (const i of real) if (i.r > 3 && ['makeup', 'beard', 'ear'].includes(i.slot) && !C.moving(i)) bad.push(i.id + ' is Legendary or above but does not move');
for (const i of real) if (i.r == 5 && wearable.includes(i.slot) && !C.moving(i)) bad.push(i.id + ' is ARCADIUM but does not move');
if (!C.tracks.premium[C.LEVELS] || !C.tracks.free[C.LEVELS]) bad.push('The last pass level has no reward');
const full = r => real.filter(i => i.full && !i.royal && i.r == r).length; for (const r of [3, 4, 5]) if (full(r) < 10) bad.push('Expected at least 10 full ' + RAR[r] + ' outfits, found ' + full(r));

const { CARS, BIKES } = C.vehicles, shop = [...C.items, ...CARS, ...BIKES].filter(i => i.price > 0).map(i => `  (${q(C.key(i))}, ${i.price}, 'shop', null)`);
for (const i of [...C.items, ...C.extras]) if (i.market) shop.push(`  (${q(C.key(i))}, ${i.cost}, ${q(i.market)}, ${i.market == 'market' ? C.WEIGHT[i.r] : 'null'})`);
const forSale = [...C.items, ...C.extras, ...CARS, ...BIKES].filter(i => i.price > 0 || i.market); for (const i of forSale) if (!(i.gems > 0)) bad.push(i.id + ' is for sale and has no price in Gems');
require(path.join(root, 'cosmetics/crops.js')); for (const i of forSale) if (i.slot && !['hc', 'bg', 'aura'].includes(i.slot) && !C.CROPS[i.id]) bad.push(i.id + ' has no measured picture for the shop: node tools/crop-items.cjs');
const gems = forSale.map(i => `  (${q(C.key(i))}, ${i.gems})`);
// Games: the score that pays in full (par) and the daily challenge goal, read from the page.
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), HARD = Object.fromEntries(page.match(/const HARD=\{(.+?)\}/)[1].split(',').map(x => x.split(':'))), rows = [...page.matchAll(/^\['(\w+)',.*?,(\d+),'</gm)].map(m => [m[1], +m[2]]);
// Same order as the list G in the page, which decides the game of the day.
const games = [['carhw', 2000], ['motohw', 2000], ...rows, ['draw', 300]].map(([g, p], n) => `  (${q(g)}, ${p}, ${HARD[g] || 'null'}, ${n + 1})`); if (games.length != 20) bad.push('Expected 20 games, found ' + games.length);
// The later games live in games/list.js. Their migration is written by hand, this checks that it says the same.
globalThis.Games = {}; require(path.join(root, 'games/list.js')); const MORE = Games.MORE, wanted = MORE.map((g, n) => `  ('${g.id}', ${g.par}, ${g.goal || 'null'}, ${n + 22})`), rules = fs.readFileSync(path.join(root, 'supabase/migrations/20270106010000_new_games.sql'), 'utf8'); for (const r of wanted) if (!rules.includes(r)) bad.push('The server does not have this game rule:' + r);
require(path.join(root, 'games/next.js')); const newer = ['20270112010000_arcade_3d', '20270113010000_arcade_3d_two', '20270114010000_kart_clash'].map(f => fs.readFileSync(path.join(root, `supabase/migrations/${f}.sql`), 'utf8')).join(''); Games.NEXT.forEach((g, n) => { const r = `  ('${g.id}', ${g.par}, null, ${n + 38}, ${g.cap}, '${g.cat}')`; if (!newer.includes(r)) bad.push('The server does not have this game rule:' + r); if (!fs.existsSync(path.join(root, 'previews', g.id + '.jpg'))) bad.push('No picture for ' + g.id + ': node tools/record-previews.cjs ' + g.id); });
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
const worth = i => i.price > 0 ? i.price : i.cost || C.PRICE[i.r];
const list = [...real.filter(i => !i.royal).map(i => [C.key(i), i.name, i.slot, i.r, worth(i), !!(i.bp || i.prem || i.ev)]), ...C.extras.filter(i => !i.royal).map(i => [C.key(i), i.name, i.kind, i.r, worth(i), !!(i.bp || i.prem || i.finale)]), ...CARS.map(i => [i.id, i.name, 'car', 2, i.price, false]), ...BIKES.map(i => [i.id, i.name, 'bike', 2, i.price, false])].filter(r => r[4] > 0 && !C.items.some(i => i.price === 0 && C.key(i) == r[0]));
const added = list.filter(([k, n, s, r, v, b]) => !before.includes(`  (${q(k)}, ${q(n)}, ${q(s)}, ${r}, ${v}, ${b})`)), isNew = new Set(added.map(r => r[0])), only1 = (l, f) => l.filter(i => isNew.has(C.key(i)) && f(i)).map(i => q(C.key(i))).join(', ');
const evs = only1(real, i => i.ev), catalog = added.length ? 'insert into public.catalog (item, name, slot, rarity, value, bound) values\n' + added.map(([k, n, s, r, v, b]) => `  (${q(k)}, ${q(n)}, ${q(s)}, ${r}, ${v}, ${b})`).join(',\n') + '\non conflict (item) do update set name = excluded.name, slot = excluded.slot, rarity = excluded.rarity, value = excluded.value, bound = excluded.bound;\n'
  + (evs ? `update public.catalog set event_only = true where item in (${evs});\n` : '')
  // Who can wear what. A trade, a pack and a gift look at this.
  + ['female', 'male'].map(b => { const l = only1(real, i => C.bodyFor(i) == b); return l ? `update public.catalog set body = ${q(b)} where item in (${l});\n` : ''; }).join('') + '\n' : '';
for (const i of royal) if (!before.includes(`  (${q(C.key(i))}, ${q(i.name)}, ${q(i.slot || i.kind)}, ${i.r}, ${worth(i)}, true, true)`)) bad.push('The Emperor list changed. Write that migration by hand');
// Collections that can be given as one gift, 10% cheaper than their pieces. Event items are never for sale, so theirs is not one.
for (const [k, s] of Object.entries(C.SETS)) if (!C.EXCLUSIVE.includes(k) && k != 'xmas') { const l = real.filter(i => i.set == k && !i.bp && !i.prem); if (!before.includes(`  (${q(k)}, ${q(s[0])}, array[${l.map(i => q(C.key(i))).join(', ')}], ${Math.round(l.reduce((a, i) => a + worth(i), 0) * .009) * 100})`)) bad.push('The bundle ' + k + ' changed. Write that migration by hand'); }
if (bad.length) { console.error('PROBLEMS:\n' + bad.join('\n')); process.exit(1); }
// Christmas: every item is the reward of exactly one quest. The event is written once, into the migration that adds quests.
const put = (name, mark, body) => { const f = path.join(dir, name), sql = fs.readFileSync(f, 'utf8'), a = sql.indexOf('\n', sql.indexOf('-- ' + mark + ' START')) + 1, b = sql.indexOf('-- ' + mark + ' END'); if (a < 1 || b < 0) throw new Error(mark + ' markers not found'); const next = sql.slice(0, a) + body + sql.slice(b); if (next == sql) return; if (process.argv[2] == '--check') { console.error(mark + ' list is OUT OF DATE. Run: node tools/build-catalog.cjs'); process.exitCode = 1; } else { fs.writeFileSync(f, next); console.log(mark + ' list written.'); } };
const X = C.XMAS_EVENT, given = X.challenges.flatMap(c => c.items).sort().join(), all = real.filter(i => i.ev == 'xmas').map(C.key).sort().join(); if (given != all) throw new Error('The Christmas quests do not give every Christmas item exactly once');
put('20270109030000_event_quests.sql', 'CHRISTMAS', `with e as (insert into public.events (name, look, blurb, say, starts_at, ends_at, live) values (${[X.name, X.look, X.blurb, X.say].map(q).join(', ')}, now(), now() + interval '${X.days} days', true) returning id)
insert into public.event_challenges (event, n, title, metric, goal, arc, gems, xp, items) select e.id, v.* from e, (values
` + X.challenges.map((c, n) => `  (${n + 1}, ${q(c.title)}, ${q(c.metric)}, ${c.goal}, ${c.arc}, ${c.gems}, ${c.xp}, array[${c.items.map(q).join(', ')}])`).join(',\n') + ') v;\n');
// Achievements: 182 from the start, 37 for single games, 71 across the arcade, and ten hidden ones that only the migration knows.
require(path.join(root, 'achievements/list.js')); const A = globalThis.ACH, AF = '20270109040000_achievements_300.sql', G = games.map(g => g.match(/'(\w+)'/)[1]).concat(MORE.map(g => g.id));
if (G.length == 36) G.splice(G.indexOf('draw') + 1, 0, 'pong');
const rowsA = [...A.site.split('\n').map((l, i) => { const [k, t, , n] = l.split(','); return [n, k, +t, +A.SITE_TIER[i], 25, 0]; }),
  ...[...A.perGame.split('\n'), ...MORE.map(g => g.ach)].flatMap(l => { const [g, n1, , t1, n2, , t2, n3, t3, n4, t4] = l.split('|'); return [[n1, 'b.', t1, 0], [n2, 'b.', t2, 1], [n3, 'h.', t3, 2], [n4, 'x.', t4, 3]].map(([n, k, t, r]) => [n, k + g, +t, r, 25, 0]); })], first = rowsA.length;
rowsA.push(...A.mastery.split('\n').map(l => { const [g, n, k, t, r] = l.split('|'); if (!A.HOW[k] || !G.includes(g)) throw new Error('Mastery row ' + l); return [n, k + '.' + g, +t, +r, ...A.PAY[r]]; }), ...A.rest.split('\n').map(l => { const [k, t, r, n] = l.split('|'); return [n, k, +t, +r, ...A.PAY[r]]; }));
const secret = [...fs.readFileSync(path.join(dir, AF), 'utf8').matchAll(/^  \('((?:[^']|'')+)', '(\w+)', (\d+), (\d), (\d+), (\d+), true, /gm)].map(x => [x[1], x[2], +x[3], +x[4], +x[5], +x[6]]), every = [...rowsA, ...secret];
if (first != 182 || every.length != 300 || secret.length != A.HIDDEN) throw new Error('Expected 182 + 108 + 10 achievements, found ' + first + ' + ' + (rowsA.length - first) + ' + ' + secret.length);
if (new Set(every.map(r => r[0].toLowerCase())).size != 300) throw new Error('Achievement names must be unique'); if (new Set(every.map(r => r[1] + ' ' + r[2])).size != 300) throw new Error('Two achievements ask for the same thing');
if (A.mastery.split('\n').length != G.length) throw new Error('Every game needs one mastery achievement'); const drawn = A.rest.split('\n').map(l => l.split('|')[5]); if (new Set(drawn).size != drawn.length) throw new Error('Two achievements share a drawing');
for (const r of every) if (!(r[2] > 0 && r[3] >= 0 && r[3] < 6)) throw new Error('Achievement ' + r[0] + ' is not filled in correctly'); for (const r of rowsA.slice(0, first)) if (!before.includes(`(${q(r[0])})`)) throw new Error(r[0] + ' is not one of the first 182');
const caps = Object.fromEntries(page.match(/const CAP=\{(.+?)\}/)[1].split(',').map(x => x.split(':'))), cats = Object.fromEntries([...page.matchAll(/^\['(\w+)','[^']*','([^']*)'/gm)].map(x => [x[1], x[2]])); for (const g of MORE) { caps[g.id] = g.cap; cats[g.id] = g.cat; } for (const x of page.matchAll(/\{id:'(\w+)',name:'[^']*',cat:'(\w+)'/g)) cats[x[1]] = x[2];
for (const g of G) if (!caps[g] || !cats[g]) throw new Error(g + ' has no highest score or category');
for (const [n, k, t] of rowsA) { const g = k.split('.')[1], c = +caps[g]; if (/^[bhx]\./.test(k) && t > c) throw new Error(n + ' asks for more than the highest score'); if (/^k\./.test(k) && t > G.filter(x => cats[x] == g).length) throw new Error(n + ' asks for more games than there are'); }
// Limits raised after that migration was published: the old value stays in it, the new one must be in the newer migration.
const RAISED = { word: 350 }; for (const g in RAISED) if (!newer.includes(`update public.game_rules set cap = ${caps[g]} where game = '${g}';`)) throw new Error('The server does not have the new highest score of ' + g);
put(AF, 'ACHIEVEMENTS', 'update public.game_rules r set cap = v.cap, cat = v.cat from (values\n' + G.map(g => `  (${q(g)}, ${RAISED[g] || caps[g]}, ${q(cats[g])})`).join(',\n') + ') v (game, cap, cat) where r.game = v.game;\nalter table public.game_rules alter column cap set not null, alter column cat set not null;\ninsert into public.achievements (name, metric, goal, tier, arc, gems) values\n' + rowsA.map(([n, k, t, r, a, g]) => `  (${q(n)}, ${q(k)}, ${t}, ${r}, ${a}, ${g})`).join(',\n') + '\non conflict (name) do update set metric = excluded.metric, goal = excluded.goal, tier = excluded.tier, arc = excluded.arc, gems = excluded.gems;\n');
const [a, b] = ['-- CATALOG START (made by tools/build-catalog.cjs)\n', '-- CATALOG END'], sql = fs.readFileSync(file, 'utf8'), at = sql.indexOf(a), end = sql.indexOf(b); if (at < 0 || end < 0) throw new Error('Catalog markers not found');
const next = sql.slice(0, at + a.length) + catalog + data + sql.slice(end);
if (next == sql) console.log('Server list is up to date.'); else if (process.argv[2] == '--check') { console.error('Server list is OUT OF DATE. Run: node tools/build-catalog.cjs'); process.exit(1); } else { fs.writeFileSync(file, next); console.log('Server list written.'); }
