// Checks what can be wrong in the games without anyone seeing it: tracks that run into themselves, jumps nobody can make, puzzles without a solution. Run: node tools/test-games.cjs
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), box = { console, Math, performance }; box.window = box.self = box; vm.createContext(box); vm.runInContext(read('lib/three.min.js'), box); box.THREE = box.THREE || box.window.THREE;
box.Games = {}; box.GameKit = { clamp, lerp: (a, b, t) => a + (b - a) * t, rnd: (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), any: l => l[0], sfx: {}, tune() { }, secs: String, shuffle: l => [...l] }; box.Stage3 = { V: (x, y, z) => new box.THREE.Vector3(x, y, z), dice: seed => { let a = seed >>> 0; return () => { a = a + 0x6d2b79f5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; } };
const load = id => { vm.runInContext(read(`games/${id}.js`), box); return box.Games[id == 'words' ? 'word' : id].check; };

{
  const { CUPS, build, roll, plan } = load('marbles');
  for (const c of CUPS) {
    const T = build(c.laps), p = T.p; let near = 99, where = '';
    for (let i = 0; i < p.length; i += 2) for (let j = i + 24; j < p.length; j += 2) { const a = p[i].p, b = p[j].p, flat = Math.hypot(a.x - b.x, a.z - b.z), up = Math.abs(a.y - b.y), side = p[i].loop || p[j].loop ? 3.6 : 4; if (flat < side && up < 3.4) { const k = Math.max(flat / side, up / 3.4); if (k < near) { near = k; where = `${(i / 4).toFixed()} m and ${(j / 4).toFixed()} m, ${flat.toFixed(1)} apart, ${up.toFixed(1)} in height`; } } }
    const run = careful => { const m = { s: 3, x: 0, h: 0, v: 0, vx: 0, vh: 0, push: 0, lost: 0 }; let t = 0, falls = 0, top = 0, high = 0; while (m.s < T.goal && t < 200) { t += 1 / 120; if (roll(m, T, 1 / 120, careful ? plan(m, T, t) : 0, t) == 'fell') falls++; top = Math.max(top, m.v); high = Math.max(high, m.h); assert(Number.isFinite(m.s + m.x + m.h), 'numbers stay numbers'); } return { t: +t.toFixed(1), falls, top: +top.toFixed(1), high: +high.toFixed(1) }; }, good = run(true), idle = run(false);
    console.log(c.n, Math.round(T.len) + ' m', 'careful', JSON.stringify(good), 'no steering', JSON.stringify(idle), near < 99 ? 'CLOSE: ' + where : '');
    assert(p.every(q => q.loop || q.k.x * q.u.x + q.k.z * q.u.z > -.004), c.n + ': bends lean inward'); assert(good.high < 2, 'marbles stay on the track');
    let worst = 0; for (let k = 0; k < 60; k++) { const die = box.Stage3.dice(k + 1), m = { s: 3, x: 0, h: 0, v: 0, vx: 0, vh: 0, push: 0, lost: 0 }; let t = 0, st = 0; while (m.s < T.goal && t < 200) { t += 1 / 120; if (die() < .02) st = die() * 2 - 1; roll(m, T, 1 / 120, st, t); } worst = Math.max(worst, t); } console.log('  slowest of 60 clumsy marbles', worst.toFixed(1) + ' s'); assert(worst < 120, c.n + ' leaves a clumsy marble stuck');
    if (process.argv[2] != 'look') { assert(near == 99, c.n + ' runs into itself at ' + where); assert(good.t < c.par && !good.falls, c.n + ' can be finished well'); assert(idle.t < 200, c.n + ' never leaves a marble stuck'); }
  }
}
{
  const { deal, flow, SIZES } = load('pipes'); let easy = 0, n = 0;
  for (let seed = 1; seed <= 400; seed++) for (const [w, h] of SIZES) { const B = deal(box.Stage3.dice(seed), w, h), full = m => flow({ ...B, m }).every(v => v >= 0); assert(full(B.want), 'every puzzle has a solution: ' + seed); assert(B.m.every((v, i) => [0, 1, 2, 3].some(k => ((v << k | v >> 4 - k) & 15) == B.want[i])), 'and turning reaches it'); n++; if (full(B.m)) easy++; }
  console.log('Pipe Connect', n, 'puzzles can be solved,', easy, 'already solved'); assert(!easy);
}
{
  const { ALL, choose, right } = load('words'), sorted = new Map; box.check = 1;
  for (const [w, c] of ALL) { assert(/^[A-Z]{4,11}$/.test(w), w); const k = [...w].sort().join(''); assert(!sorted.has(k), w + ' has the same letters as ' + sorted.get(k)); sorted.set(k, w); assert(right(w, w) && !right(w, w.slice(1) + w[0])); }
  for (let i = 0; i < 300; i++) for (const [n, lo, hi, up] of [[5, 4, 6], [5, 5, 7], [5, 6, 9], [5, 8, 11], [10, 5, 9, true]]) { const l = choose(box.Stage3.dice(i), n, lo, hi, up); assert(l.length == n && new Set(l.map(q => q[0])).size == n); } console.log('Word Scramble', ALL.length, 'words, no two with the same letters');
}
{
  const { WATERS, choose } = load('fishing'), die = box.Stage3.dice(7); for (const far of [0, 1]) { const n = [0, 0, 0, 0, 0]; for (let i = 0; i < 20000; i++) n[choose(die, i % 3, far)[1]]++; console.log('Fishing Frenzy', far ? 'far cast ' : 'near cast', n.map(v => (v / 200).toFixed(1) + '%').join(' ')); assert(n.every((v, i) => v && (i < 2 || v < n[i - 1])), 'rarer fish bite less often'); } assert(WATERS.every(w => [0, 1, 2, 3, 4].every(r => w.fish.some(f => f[1] == r))));
}
{
  vm.runInContext(read('games/kart-rules.js'), box); const K = box.window.Kart, look = process.argv[2] == 'look';
  K.TRACKS.forEach((D, n) => {
    const T = K.track(n), M = T.ways[0], C = T.ways[1], bad = []; let bend = 0, close = 99; for (const p of M.p) bend = Math.max(bend, Math.abs(p.bend)); if (1 / bend < 11) bad.push('a bend is too tight: ' + (1 / bend).toFixed(1));
    for (let i = 0; i < M.p.length; i += 3) for (let j = i + 45; j < M.p.length - Math.max(0, 45 - i); j += 3) { const a = M.p[i], b = M.p[j]; if (Math.abs(a.y - b.y) < 5.5) close = Math.min(close, Math.hypot(a.x - b.x, a.z - b.z) - a.w - b.w - T.verge * 2); } if (close < 1) bad.push('the road runs into itself: ' + close.toFixed(1));
    for (const W of T.ways) for (let i = 1; i < W.p.length; i++) if (Math.abs(W.p[i].y - W.p[i - 1].y) > .3) { bad.push('too steep'); break; }
    let inside = 0; C.p.forEach((p, i) => { if (i > 30 && i < C.p.length - 30) for (const q of M.p) if (Math.abs(p.y - q.y) < 3 && Math.hypot(p.x - q.x, p.z - q.z) < q.w + p.w) inside++; }); if (inside) bad.push('the shortcut lies on the road'); const saves = C.to - C.from - C.len / T.cut.slow; if (saves < 4) bad.push('the shortcut saves nothing: ' + saves.toFixed(1));
    const lap = (mind, cut) => { const k = K.place(T, K.kart({ cut, lane: 0 }), 0); let t = 0, wall = 0, turbo = 0, air = 0, fell = 0, cuts = 0; while (k.gate < K.GATES * 2 && t < 200) { t += 1 / 60; for (const m of T.movers) K.mover(T, m, t); const d = K.step(T, k, 1 / 60, K.drive(T, k, mind, t)); if (d == 'wall') wall++; if (d == 'turbo') turbo++; air = Math.max(air, k.air); if (k.W) cuts++; assert(Number.isFinite(k.x + k.z + k.y + k.v + k.yaw), 'numbers stay numbers'); } return { t: +(t / 2).toFixed(1), wall, turbo, air: +air.toFixed(1), cuts }; };
    const good = lap(1), slow = lap(.3), short = lap(1, true); console.log(D.n, Math.round(T.L) + ' m', 'tightest', (1 / bend).toFixed(1), 'apart', close.toFixed(1), 'shortcut saves', saves.toFixed(1), 'lap', JSON.stringify(good), JSON.stringify(slow), 'by the shortcut', JSON.stringify(short)); if (short.cuts < 30) bad.push('nobody can take the shortcut'); if (good.t > 45 || slow.t > 60 || short.t > 45) bad.push('a lap takes too long');
    // a player who only holds the gas and steers at random is never stuck for good, and wild driving never leaves the road
    let worst = 0; for (let r = 0; r < 12; r++) { const die = box.Stage3.dice(r + 5), k = K.place(T, K.kart(), 20 * r); let st = 0, t = 0; for (; t < 40; t += 1 / 60) { if (die() < .03) st = die() * 2 - 1; K.step(T, k, 1 / 60, { gas: true, steer: st, drift: die() < .3 }); worst = Math.max(worst, Math.abs(k.off) - k.q.w - T.verge); } } if (worst > .2) bad.push('a kart left the road by ' + worst.toFixed(1));
    const still = K.place(T, K.kart(), 5); for (let i = 0; i < 300; i++) K.step(T, still, 1 / 60, { brake: true, steer: 0 }); if (still.gate || still.prog > 1) bad.push('driving backwards counts'); if (look) console.log('  ', bad.join('; ') || 'fine'); else assert(!bad.length, D.n + ': ' + bad.join('; '));
  });
}

{
  // Games are downloaded on demand: each file a game needs must exist, and no game file may be left out.
  const kit = read('games/kit.js'), files = Object.keys(vm.runInNewContext('(' + kit.slice(kit.indexOf('{', kit.indexOf('Games.FILES =')), kit.indexOf('};', kit.indexOf('Games.FILES =')) + 1) + ')')).map(f => f.split('?')[0]);
  const rest = ['kit.js', 'list.js', 'next.js', 'preview.js']; assert.deepEqual([...files].sort(), fs.readdirSync(path.join(root, 'games')).filter(f => f.endsWith('.js') && !rest.includes(f)).sort());
}
