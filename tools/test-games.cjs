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
  // Highway Rush and Moto Rush: what the cars and motorcycles promise on a dry and a wet road.
  vm.runInContext(read('games/highway-rules.js'), box); const { spec, car, bike, impact, slideOn, H, G, EDGE, CARS, BIKES } = box.Highway;
  const cat = read('cosmetics/catalog.js'), shop = k => { const i = cat.indexOf(k + ': [[') + k.length + 2; return vm.runInNewContext('(' + cat.slice(i, cat.indexOf('}))', i) + 3) + ')'); }, seen = new Set, fine = k => Object.values(k).concat(k.load, k.spin, k.slip).every(v => typeof v != 'number' || Number.isFinite(v));
  for (const [moto, list, make, specs] of [[false, shop('CARS'), car, CARS], [true, shop('BIKES'), bike, BIKES]]) for (const ride of list) {
    assert(specs[ride.id], ride.name + ' has its own handling'); const v = spec(ride, moto), top = ride.top * 28 / 3.6, say = [ride.name], put = (u, x = 1.75) => make(v, x, u), go = (k, t, c, wet = 0, each) => { for (let i = 0; i < t / H; i++) { k.step(typeof c == 'function' ? c(k) : c, wet); each?.(k); assert(fine(k), ride.name + ' keeps real numbers'); } return k; };
    let k = put(0), t = 0; while (k.u * 3.6 < 100 && t < 30) { k.step({ gas: 1 }, 0); t += H; } say.push('0-100 ' + t.toFixed(1) + ' s'); assert(t > 2.5 && t < 11, ride.name + ' accelerates like its class');
    k = go(put(top * .9), 20, { gas: 1 }); say.push('top ' + Math.round(k.u * 3.6) + ' km/h'); assert(Math.abs(k.u / top - 1) < .03, ride.name + ' reaches the speed the shop shows'); assert(Math.abs(k.x - 1.75) < .05, 'and goes straight without steering'); const fast = k.u; go(k, 6, { gas: 1, boost: true }); assert(k.u > fast * 1.08 && k.u < top * 1.33, 'nitro is faster, and limited'); const gears = k.e.gear; go(k, 2, {}); assert(k.u < fast * 1.3 && gears > 1, 'it slows down by itself and has gears');
    k = put(top * .45); const roll = k.u; go(k, 1, { gas: 1 }); assert(k.u > roll + 1, ride.name + ' pulls away at once in a rolling start');
    const still = go(put(0), 4, {}); assert(still.u < .1 && Math.abs(still.Z) < .02 && Math.abs(still.load.reduce((a, b) => a + b) - v.m * G) < v.m * G * .03, ride.name + ' stands still on its springs');
    const stop = wet => { const q = put(100 / 3.6); let front = 0, n = 0; while (q.u > .3 && n++ < 3000) { q.step({ brake: 1 }, wet); const L = q.load, f = moto ? L[0] : L[0] + L[1]; if (n == 90) front = f / L.reduce((a, b) => a + b); } return [q.z, front]; }, [dry, nose] = stop(0), [rain] = stop(1); say.push('stops from 100 in ' + dry.toFixed() + ' m, wet ' + rain.toFixed() + ' m'); assert(dry > 30 && dry < 62 && rain > dry * 1.02 && rain < dry * 1.5, ride.name + ' stops later on a wet road'); assert(nose > v.b / v.base + .05, 'weight moves to the front under braking');
    const change = (u, wet) => { const q = put(u, -1.75); let lean = 0, counter = 0, over = 0, when = 0, ay = 0, n = 0; go(q, 5, k => ({ gas: .5, steer: clamp((1.75 - k.x - k.vx * (moto ? .45 : .12)) * 2 / v.side, -1, 1) }), wet, k => { n++; ay = Math.max(ay, Math.abs(k.ay)); lean = Math.max(lean, Math.abs(k.lean || 0)); if (n * H < .4) counter = Math.min(counter, k.steer); over = Math.max(over, k.x - 1.75); if (!when && k.x > 1.25) when = n * H; }); return { lean: lean * 57.3, counter, over, when, ay: ay / G, end: q.x }; };
    for (const u of [14, top * .6, top]) { const a = change(u, 0), b = change(u, 1); if (u == top) say.push('lane change ' + a.when.toFixed(1) + ' s, wet ' + b.when.toFixed(1) + ' s'); for (const q of [a, b]) assert(q.when && q.when < 2.4 && q.over < 1.3 && Math.abs(q.end - 1.75) < .35, ride.name + ' settles in the next lane: ' + JSON.stringify(q)); assert(a.ay < v.mu * 1.5 && b.ay < a.ay * 1.02, 'never more grip on water'); if (moto) assert(a.counter < -.002 && a.lean > 15 && a.lean < v.lean * 1.1 && b.lean < a.lean, ride.name + ' steers the other way to lean, leans less in the wet'); }
    // no steering while it rolls at any angle: it comes back up by itself and stays on the road
    const wild = go(put(top, 0), 20, k => ({ gas: 1, boost: true, steer: Math.sin(k.z * .01) > 0 ? 1 : -1 }), 1); assert(Math.abs(wild.x) <= EDGE && Math.abs(wild.Z) < .15, 'wild steering stays between the barriers'); const into = put(top, EDGE - 1.5), before = into.u; go(into, .5, { steer: 1 }); assert(into.u <= before + .01, 'the barrier never adds speed');
    const sig = [dry, rain, t].map(n => n.toFixed(2)).join(); assert(!seen.has(sig), ride.name + ' is not a copy'); seen.add(sig); console.log(say.join(', '));
  }
  // crashes: momentum stays, energy only gets less, from every side and with every mass
  const die = box.Stage3.dice(9), energy = (...l) => l.reduce((s, q) => s + q.m * (q.vx ** 2 + q.vz ** 2) / 2, 0), sum = (k, ...l) => l.reduce((s, q) => s + q.m * q[k], 0);
  for (let i = 0; i < 3000; i++) { const one = () => ({ x: die() * 3, z: die() * 5, vx: die() * 20 - 10, vz: die() * 130, m: 200 + die() * 12000, w: 1 + die() * 1.5, len: 2 + die() * 9 }), a = one(), b = one(), e = energy(a, b), px = sum('vx', a, b), pz = sum('vz', a, b); impact(a, b); assert(energy(a, b) <= e * 1.000001, 'a crash adds no energy'); assert(Math.abs(sum('vx', a, b) - px) < 1e-3 * (1 + Math.abs(px)) && Math.abs(sum('vz', a, b) - pz) < 1e-3 * (1 + Math.abs(pz)), 'momentum stays'); let was = energy(a, b); for (let n = 0; n < 200; n++) { slideOn(a, H); slideOn(b, H); const now = energy(a, b); assert(now <= was + 1e-6); was = now; } }
}
{
  // The run does not depend on the frame rate, and nothing drives through a car at the highest speed.
  box.S = {}; box.boom = box.whoosh = box.drive = () => { }; const quiet = new Proxy({}, { get: () => () => { } }), key = k => a => a.keys[k]; Object.assign(box.GameKit, { left: key('a'), right: key('d'), up: key('w'), down: key('s'), any: l => l[box.Math.random() * l.length | 0] });
  const cat = read('cosmetics/catalog.js'), shop = k => { const i = cat.indexOf(k + ': [[') + k.length + 2; return vm.runInNewContext('(' + cat.slice(i, cat.indexOf('}))', i) + 3) + ')'); }; box.Cosmetics = { vehicles: { CARS: shop('CARS'), BIKES: shop('BIKES') } }; box.GameKit.sfx = quiet; const real = Math.random;
  const run = (moto, id, fps, time, each) => { box.Math.random = box.Stage3.dice(4); box.S[moto ? 'bike' : 'car'] = id; const a = { d: 1, keys: { w: true }, sc: 0, score(n) { this.sc = n; }, finish() { this.over = true; } }, s = box.Highway.rules(a, moto, {}, { weather: 'clear' }); for (let i = 0; i < time * fps && !a.over; i++) { each?.(s, a, i / fps); s.step(1 / fps); } return { a, s }; };
  try {
    for (const moto of [false, true]) { const L = [30, 60, 144, 240].map(fps => { const { a, s } = run(moto, moto ? 'b2' : 'sport', fps, 6, (s, a, t) => { s.cars.length = 0; a.keys.d = t > 1.99 && t < 2.99; }); return [s.me.z, s.me.x]; }); console.log(moto ? 'Moto Rush' : 'Highway Rush', '6 s at 30, 60, 144 and 240 pictures a second:', L.map(l => l.map(n => n.toFixed(2)).join('/')).join(' ')); for (const l of L) assert(Math.abs(l[0] - L[1][0]) < 2.5 && Math.abs(l[1] - L[1][1]) < .05, 'the same drive at every frame rate'); }
    for (const [moto, id] of [[false, 'chiron'], [true, 'b3']]) { const { a, s } = run(moto, id, 10, 20, s => { s.me.u = Math.max(s.me.u, 125); s.cars.length = Math.min(s.cars.length, 1); if (s.cars[0]) { s.cars[0].x = s.me.x; s.cars[0].to = s.me.x / 7; } }); assert(a.over && s.wreck, 'at 450 km/h and 10 pictures a second the car ahead is still hit'); }
  } finally { box.Math.random = real; }
}

{
  // The engine you hear must be the engine that drives: same red line, idle and gears. And its sound must never clip or break.
  const P = {}, rules = box.Highway, drive = new Function('document', read('sound/engine.js') + ';return drive')({ currentScript: { src: 'engine.js' } }), sr = 24000;
  vm.runInNewContext(read('sound/engine-worklet.js'), { sampleRate: sr, AudioWorkletProcessor: class { constructor() { this.port = {}; } }, registerProcessor: (n, c) => P.c = c });
  for (const [id, v] of Object.entries({ ...rules.CARS, ...rules.BIKES })) {
    const e = drive.engineOf({ id }); for (const k of ['red', 'idle', 'gears']) assert.deepEqual([...[e[k]].flat()], [...[v[k]].flat()], id + ': ' + k + ' differs between sound/engine.js and highway-rules.js');
    const p = new P.c({ processorOptions: e }); let peak = 0, sum = 0; for (let n = 0; n < 190; n++) { const out = [0, 1].map(() => [new Float32Array(128), new Float32Array(128)]); p.process([], out, { rpm: [n < 90 ? e.red : e.idle], load: [n < 90 ? 1 : .06], speed: [1], skid: [0], wet: [1], gain: [.8] }); for (const o of out) for (const x of o[0]) { assert(Number.isFinite(x), id + ': broken sound'); peak = Math.max(peak, Math.abs(x)); sum += x * x; } }
    assert(peak < 1 && sum > .1, id + ': too loud or silent, ' + peak);
    // starter motor, a gear change and the loudest backfire on top of full throttle
    p.port.onmessage({ data: { key: .1 } }); let bang = 0; for (let n = 0; n < 150; n++) { if (n == 60) { p.port.onmessage({ data: { shift: 1 } }); p.port.onmessage({ data: { bang: 1.7 } }); } const out = [0, 1].map(() => [new Float32Array(128), new Float32Array(128)]); p.process([], out, { rpm: [e.red * 1.03], load: [n < 30 ? .06 : 1], speed: [1], skid: [0], wet: [0], gain: [.8] }); for (const x of out[0][0]) { assert(Number.isFinite(x), id + ': broken sound'); bang = Math.max(bang, Math.abs(x)); } } assert(bang < 1.2, id + ': backfire too loud, ' + bang);
  }
  // backfire follows the gas pedal, and only where the vehicle has it. The echo depends on the walls
  {
    let time = 0; const ac = { currentTime: 0, audioWorklet: { addModule: () => Promise.reject() } }, d = new Function('document', 'audio', 'ac', 'performance', 'S', read('sound/engine.js') + ';return drive')({ currentScript: { src: 'engine.js' } }, () => { }, ac, { now: () => time }, { vol: 100 });
    const bangs = id => { let n = 0; for (let i = 0; i < 4800; i++) { time += 16; const gas = i % 120 < 80; d({ id, top: 32, acc: 17 }, 0, 20, 32, gas, 0, { rev: .9, load: gas ? 1 : .05, gear: 2, skid: 0 }); n += d.flames().length; } return n; }, l = ['starter', 'chiron', 'sport'].map(bangs);
    console.log('backfires in 40 times off the gas: sedan, Chiron, Aventador', l.join(' ')); assert(!l[0] && l[1] && l[2] > l[1] * 1.3, 'each vehicle backfires in its own way: ' + l);
    const T = ['tile', 'concrete', 'old', 'rock'].map(walls => d.ring({ w: 17.35, h: 6.9, walls })); assert(T.every((t, i) => t > .5 && t < 4 && (!i || t < T[i - 1])) && d.ring({ w: 30, h: 12, walls: 'tile' }) > T[0], 'hard walls and a large tunnel ring longer'); console.log('tunnels ring for', T.map(t => t.toFixed(1) + ' s').join(' '));
  }
}
{
  // Games are downloaded on demand: each file a game needs must exist, and no game file may be left out.
  const kit = read('games/kit.js'), files = Object.keys(vm.runInNewContext('(' + kit.slice(kit.indexOf('{', kit.indexOf('Games.FILES =')), kit.indexOf('};', kit.indexOf('Games.FILES =')) + 1) + ')')).map(f => f.split('?')[0]);
  // a setting that is missing from the save list in index.html is gone after a reload
  const saved = read('index.html').match(/const KEY='recess\.v1',base=\{.*/)[0], used = new Set([...read('settings.js').matchAll(/\bS\.(\w+) = /g), ...read('settings.js').matchAll(/\['(vol\w+)'/g)].map(m => m[1])); for (const s of used) assert(saved.includes(s + ':'), 'the setting ' + s + ' is not saved');
  // the effects of the highway games: every graphics level has a value for each, and what a player saved wrongly is ignored
  const fx = {}; vm.runInNewContext(read('settings.js').match(/const RX = \[[\s\S]*?\nconst rx = .*/)[0].replace(/const (RX_SET|RX|rx) =/g, '$1 =').replace(', RX_SET =', '; RX_SET ='), Object.assign(fx, { GFX: {}, S: { gfx: 'low', rx: { ao: 3, sky: 9, water: 'x' } } })); for (const g of ['verylow', 'low', 'medium', 'high', 'ultra']) assert(fx.RX_SET[g].length == fx.RX.length && Object.values(fx.rx(g)).every(v => v >= 0 && v <= 3)); assert(fx.rx().ao == 3 && fx.rx().sky == 1 && fx.rx().water == 1 && fx.rx('low').blur == 0, 'effects: by hand or from the level'); fx.S.rx = {}; fx.S.drive = 'junk'; assert.equal(fx.rx().sky, 1, 'an unknown level counts as Auto'); fx.S.drive = 'ultra'; assert.equal(fx.rx().sky, 3, 'the driving games have their own level'); delete fx.S.drive;
  // the map of a lamp: a square of 20 cm, its edge distance is 0 at the edge and 4 cm or more (255) in the middle, and a lamp of many triangles is not split further
  const mod = read('games/highway-models.js'), lamps = new Function("const { hypot, abs, min, max } = Math, clamp = (v, a, b) => min(b, max(a, v)), SIZE = { position: 3, normal: 3, tint: 3, pbr: 4 };" + mod.slice(mod.indexOf('  function lamps('), mod.indexOf('  const SIZE = ')) + 'return lamps')();
  const lamp = { position: new Float32Array([0, 0, 0, .2, 0, 0, .2, .2, 0, 0, .2, 0]), normal: new Int16Array(12), tint: new Uint8Array(12), pbr: new Uint8Array(16).fill(Math.round(3 / 16 * 255)), index: new Uint16Array([0, 1, 2, 0, 2, 3]) }, map = lamps(lamp, 3), near = (x, y) => { let best = 9, d; for (const i of map.index) { const r = Math.hypot(map.position[i * 3] - x, map.position[i * 3 + 1] - y); if (r < best) { best = r; d = map.tint[i * 3 + 2]; } } return d; };
  assert(near(.1, .1) == 255 && near(.1, 0) == 0 && near(0, 0) == 0 && map.index.length / 3 <= 900, 'map of a lamp');
  const rest = ['kit.js', 'list.js', 'next.js', 'preview.js']; assert.deepEqual([...files].sort(), fs.readdirSync(path.join(root, 'games')).filter(f => f.endsWith('.js') && !rest.includes(f)).sort());
}
