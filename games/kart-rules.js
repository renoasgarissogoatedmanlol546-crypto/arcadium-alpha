/* Kart Clash, the part without pictures: the three tracks and how a kart drives, drifts, jumps and bumps. The pictures are in games/kart.js.
   A track is a closed road with a middle, a width and a height at every meter, and one shortcut. A kart drives freely on the ground (x, z, yaw);
   the road only tells it how far it has come (s), how far from the middle it is (off) and what is under its wheels. */
window.Kart = (() => {
  'use strict';
  const { clamp, lerp } = GameKit, TAU = Math.PI * 2, GATES = 8, LAPS = 3, R0 = .95, wrap = a => a - TAU * Math.round(a / TAU);
  /* road: [x, z, height, half width] through which the middle runs. cut: the shortcut, from and to as parts of a lap.
     pads and rows of item boxes: [part of a lap, sideways]. ramps: [part, sideways, half width, length, height]. movers cross the road. ice: [from, to]. */
  const TRACKS = [
    { id: 'bay', n: 'Sunset Bay', verge: 3.2, floor: 'ground', road: [[0, -44, 3, 7], [0, 0, 3, 7], [0, 48, 3, 7], [12, 94, 3.4, 6.5], [47, 114, 4.4, 6.5], [81, 96, 5.6, 6.5], [83, 54, 6.4, 6.5], [62, 22, 5.6, 6.5], [70, -12, 4, 6.5], [106, -26, 2.6, 6.5], [124, -62, 2, 6.5], [98, -98, 2, 6.5], [54, -98, 2.4, 6.5], [18, -106, 2.8, 6.5], [-2, -82, 3, 7]],
      cut: { from: .535, to: .835, w: 3.4, mid: [[74, -42, 3.2], [71, -74, 2.5]], slow: .62, ramps: [[.42, 0, 2.4, 6, 1.5]] }, pads: [[.1, 0], [.375, 3], [.62, -3], [.9, 0]], rows: [.16, .45, .7], ramps: [[.955, -3.6, 2.2, 7, 1.5]], movers: [['ball', .27, 4.6, 1.1], ['crab', .565, 4.8, 1.5], ['crab', .84, 4.8, 1.2]] },
    { id: 'peak', n: 'Frostpeak Pass', verge: 2.8, floor: 'ground', road: [[0, 0, 2, 7], [0, 44, 3, 7], [-15, 86, 6, 6.5], [-54, 102, 10, 6.5], [-92, 84, 14, 6.5], [-100, 44, 17, 6.5], [-74, 14, 18, 6.5], [-72, -22, 16.5, 6.5], [-104, -48, 13, 6.5], [-104, -90, 9, 6.5], [-64, -112, 6, 6.5], [-24, -96, 4, 6.5], [-3, -52, 2.4, 7]],
      cut: { from: .365, to: .605, w: 3.4, mid: [[-108, 22, 17.4], [-110, -14, 15.4]], slow: .92, ramps: [[.36, 0, 2.6, 6, 1.7]] }, pads: [[.05, 0], [.33, -2.6], [.72, 2.6]], rows: [.13, .4, .68], ramps: [[.9, 3.4, 2.2, 7, 1.5]], ice: [[.2, .27], [.76, .83]], movers: [['snow', .3, 4.4, 1], ['snow', .56, 4.4, 1.3], ['penguin', .87, 4.8, 1.2]], cave: [.21, .285] },
    { id: 'neon', n: 'Neon Skyway', verge: .5, floor: 'none', road: [[0, 0, 0, 7.5], [0, 52, 0, 7.5], [20, 94, 1, 7], [62, 102, 4, 7], [90, 70, 7.4, 7], [66, 34, 9.4, 7], [24, 16, 10, 7], [-24, -4, 10, 7], [-66, -22, 8.6, 7], [-90, -58, 5, 7], [-66, -98, 2, 7], [-26, -100, .4, 7], [-3, -54, 0, 7.5]],
      cut: { from: .165, to: .4, w: 3.2, mid: [[46, 86, 3.6], [58, 60, 7]], slow: .84, ramps: [[.42, 0, 2.4, 6, 1.4]] }, pads: [[.08, 0], [.36, 0], [.6, -3], [.86, 0]], rows: [.13, .44, .74], ramps: [[.93, 3.8, 2.4, 7, 1.5]], movers: [['drone', .29, 5, 1.2], ['drone', .53, 5, 1.5], ['drone', .68, 5, 1.1]] },
  ];
  const spline = (P, i, t, closed) => { const n = P.length, q = j => P[closed ? (j + n) % n : clamp(j, 0, n - 1)], [a, b, c, d] = [q(i - 1), q(i), q(i + 1), q(i + 2)]; return a.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)); };
  // points at every meter, with direction (tx, tz) and right (rx, rz)
  function line(P, closed) {
    const fine = []; for (let i = 0; i < P.length - (closed ? 0 : 1); i++) for (let k = 0; k < 40; k++) fine.push(spline(P, i, k / 40, closed)); fine.push(closed ? [...fine[0]] : [...P[P.length - 1]]);
    const at = [0]; for (let i = 1; i < fine.length; i++) at.push(at[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1])); const len = at[at.length - 1], n = Math.round(len), out = []; let j = 0;
    for (let i = 0; i < n + (closed ? 0 : 1); i++) { const s = i / n * len; while (j < at.length - 2 && at[j + 1] < s) j++; const t = (s - at[j]) / (at[j + 1] - at[j] || 1), v = fine[j].map((a, k) => lerp(a, fine[j + 1][k], t)); out.push({ x: v[0], z: v[1], y: v[2], w: v[3], s }); }
    const m = out.length; out.forEach((p, i) => { const a = out[closed ? (i - 1 + m) % m : Math.max(0, i - 1)], b = out[closed ? (i + 1) % m : Math.min(m - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; p.rx = -p.tz; p.rz = p.tx; });
    out.forEach((p, i) => { const b = out[closed ? (i + 4) % m : Math.min(m - 1, i + 4)], a = out[closed ? (i - 4 + m) % m : Math.max(0, i - 4)]; p.bend = -wrap(Math.atan2(b.tx, b.tz) - Math.atan2(a.tx, a.tz)) / 8; }); // plus is a bend to the right
    return { p: out, len, closed };
  }
  const made = new Map;
  function track(n) {
    if (made.has(n)) return made.get(n); const D = TRACKS[n], main = line(D.road, true), L = main.len, q = f => main.p[Math.round(f * main.p.length) % main.p.length], C = D.cut, a = q(C.from), b = q(C.to), T = { ...D, n, name: D.n, L, ways: [main] };
    // the shortcut leaves along the road and comes back along it
    const cut = line([[a.x, a.z, a.y, C.w], [a.x + a.tx * 9 + (C.mid[0][0] - a.x) * .08, a.z + a.tz * 9 + (C.mid[0][1] - a.z) * .08, a.y, C.w], ...C.mid.map(m => [...m, C.w]), [b.x - b.tx * 9 + (C.mid[1][0] - b.x) * .08, b.z - b.tz * 9 + (C.mid[1][1] - b.z) * .08, b.y, C.w], [b.x, b.z, b.y, C.w]], false); cut.from = a.s; cut.to = b.s; T.ways.push(cut);
    // where the two roads lie on each other they have the same height
    const N = main.p.length; cut.p.forEach((p, i) => { const e = Math.min(i, cut.p.length - 1 - i); if (e > 45) return; const c = Math.round((i < 45 ? a.s : b.s) / L * N); let d = 1e9, m; for (let j = c - 50; j <= c + 50; j++) { const k = main.p[(j + N) % N], l = Math.hypot(k.x - p.x, k.z - p.z); if (l < d) { d = l; m = k; } } const t = clamp((d - m.w + 2) / 12, 0, 1); p.y = lerp(m.y, p.y, t * t * (3 - 2 * t)); });
    const ramp = (W, len) => ([f, x, w, l, h]) => ({ W, s: f * len, x, w, l, h }); T.ramps = [...D.ramps.map(ramp(0, L)), ...C.ramps.map(ramp(1, cut.len))]; T.pads = D.pads.map(([f, x]) => ({ W: 0, s: f * L, x })); if (!C.ramps.length) T.pads.push({ W: 1, s: cut.len * .35, x: 0 });
    T.boxes = D.rows.flatMap((f, r) => [-4.2, -1.4, 1.4, 4.2].map((x, i) => ({ id: r * 4 + i, W: 0, s: f * L, x }))); T.boxes.push({ id: 12, W: 1, s: cut.len * .7, x: 0 }); T.movers = D.movers.map(([k, f, far, v], i) => ({ k, W: 0, s: f * L, far, v, t0: i * 2.1, r: k == 'snow' || k == 'ball' ? 1.35 : 1 })); T.ice = (D.ice || []).map(r => r.map(f => f * L)); T.cave = D.cave?.map(f => f * L);
    for (const e of [...T.pads, ...T.boxes]) Object.assign(e, spot(T, e.W, e.s, e.x)); for (const e of T.movers) mover(T, e, 0); made.set(n, T); return T;
  }
  const point = (W, s) => { const n = W.p.length, f = W.closed ? ((s / W.len * n) % n + n) % n : clamp(s / W.len * (n - 1), 0, n - 1.001), i = f | 0, a = W.p[i], b = W.p[(i + 1) % n], t = f - i; return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), y: lerp(a.y, b.y, t), tx: a.tx, tz: a.tz, rx: a.rx, rz: a.rz, w: a.w, bend: a.bend }; };
  const spot = (T, W, s, off) => { const q = point(T.ways[W], s); return { x: q.x + q.rx * off, z: q.z + q.rz * off, y: q.y, yaw: Math.atan2(q.tx, q.tz) }; };
  const mover = (T, m, time) => { m.off = Math.sin(time * m.v + m.t0) * m.far; return Object.assign(m, spot(T, m.W, m.s, m.off)); };
  // how far along the whole lap a place on a way is
  const along = (T, W, s) => W ? lerp(T.ways[1].from, T.ways[1].to, clamp(s / T.ways[1].len, 0, 1)) : s;

  // the closest place on one way, looked for around where the kart was
  function near(W, i, x, z, span) {
    const n = W.p.length; let best = 1e9, k = i; for (let j = i - span; j <= i + span; j++) { const c = W.closed ? (j + n) % n : clamp(j, 0, n - 1), q = W.p[c], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d < best) { best = d; k = c; } }
    const q = W.p[k], dx = x - q.x, dz = z - q.z, on = dx * q.tx + dz * q.tz, step = W.len / (W.closed ? n : n - 1), other = W.p[W.closed ? (k + (on > 0 ? 1 : -1) + n) % n : clamp(k + (on > 0 ? 1 : -1), 0, n - 1)], t = clamp(Math.abs(on) / step, 0, 1); return { i: k, s: q.s + on, off: dx * q.rx + dz * q.rz, y: lerp(q.y, other.y, t), w: q.w, tx: q.tx, tz: q.tz, rx: q.rx, rz: q.rz, end: !W.closed && (k == 0 && on < -.5 || k == n - 1 && on > .5) };
  }
  function locate(T, k) {
    const cut = T.ways[1], cn = cut.p.length, mn = T.ways[0].p.length, mi = s => Math.round(s / T.L * mn) % mn; let q = near(T.ways[k.W], k.i, k.x, k.z, 7), W = k.W;
    const beyond = q => Math.abs(q.off) - q.w + (q.end ? 9 : 0), other = !k.W && (Math.abs(q.s - cut.from) < 45 || Math.abs(q.s - cut.to) < 45) ? [1, near(cut, Math.abs(q.s - cut.from) < 45 ? 14 : cn - 15, k.x, k.z, 42)] : k.W && (q.i < 45 || q.i > cn - 46) ? [0, near(T.ways[0], q.i < 45 ? mi(cut.from + 12) : mi(cut.to - 12), k.x, k.z, 40)] : null;
    if (other && beyond(other[1]) < beyond(q) - .4) [W, q] = other; k.W = W; k.i = q.i; k.q = q; k.s = q.s; k.off = q.off; return q;
  }
  function floor(T, k) { let y = k.q.y; for (const r of T.ramps) if (r.W == k.W) { const d = k.s - r.s; if (d > 0 && d < r.l && Math.abs(k.off - r.x) < r.w) y += r.h * d / r.l; } return y; }

  const kart = (o = {}) => ({ W: 0, i: 0, x: 0, z: 0, y: 0, vy: 0, yaw: 0, dir: 0, v: 0, st: 0, drift: 0, charge: 0, boost: 0, spin: 0, shield: 0, air: 0, gate: 0, prog: 0, top: 24, item: null, end: 0, ...o });
  // puts a kart somewhere on the road, pointing forward
  function place(T, k, s, off = 0, W = 0) { const n = T.ways[W].p.length, p = spot(T, W, s, off); Object.assign(k, { W, i: clamp(Math.round(s / T.ways[W].len * n), 0, 1e9) % n, x: p.x, z: p.z, y: p.y, yaw: p.yaw, dir: p.yaw, vy: 0, v: 0, st: 0, drift: 0, charge: 0, boost: 0, spin: 0, air: 0 }); locate(T, k); k.gy = k.y = floor(T, k); k.last = along(T, k.W, k.s); return k; }
  const LEVEL = [.55, 1.25, 2.1], level = c => c > LEVEL[2] ? 3 : c > LEVEL[1] ? 2 : c > LEVEL[0] ? 1 : 0;

  /* one small step of one kart. go: { gas, brake, steer (-1 to 1, plus is right), drift }. Returns what happened, for sounds and sparks. */
  function step(T, k, dt, go) {
    let did = null, { gas, brake, steer, drift } = go; const q0 = k.q, off = Math.abs(k.off) > q0.w, ice = !k.W && T.ice.some(([a, b]) => k.s > a && k.s < b), rough = k.boost > 0 ? 1 : off ? .5 : k.W ? T.cut.slow : 1, top = k.top * (k.boost > 0 ? 1.34 : rough);
    k.boost = Math.max(0, k.boost - dt); k.shield = Math.max(0, k.shield - dt); if (k.spin > 0) { k.spin -= dt; gas = 0; steer = 0; drift = false; k.drift = 0; } k.st += (steer - k.st) * Math.min(1, dt * 11);
    const ground = k.air <= .02; if (drift && !k.drift && Math.abs(k.st) > .3 && k.v > 12 && ground) { k.drift = Math.sign(k.st); k.charge = 0; k.vy = 2.6; k.air = .03; did = 'hop'; }
    if (k.drift && (!drift || k.v < 8)) { const l = drift ? 0 : level(k.charge); if (l) { k.boost = Math.max(k.boost, [0, .7, 1.25, 1.9][l]); did = 'turbo'; } k.drift = 0; k.charge = 0; }
    if (k.drift && ground) k.charge += dt * (k.drift * k.st > -.2 ? 1 : .45);
    const rate = k.drift ? k.drift * (1.08 + .82 * k.drift * k.st) : k.st * 1.95 * clamp(k.v / 7, -1, 1) * (1 - .2 * clamp(k.v / 30, 0, 1)); k.yaw -= rate * dt * (ground ? 1 : .55);
    const slip = wrap(k.yaw - k.dir); if (ground) k.dir += slip * (1 - Math.exp(-(ice ? 1.9 : k.drift ? 3.5 : 9) * dt));
    if (gas) { if (k.v < top) k.v = Math.min(top, k.v + (k.boost > 0 ? 34 : 17 * (1.12 - k.v / top)) * dt); } else if (!brake) k.v *= Math.exp(-(k.spin > 0 ? 2.2 : .55) * dt); if (k.v > top) k.v += (top - k.v) * (1 - Math.exp(-2.4 * dt)); if (brake && k.spin <= 0) k.v = Math.max(-7, k.v - (k.v > 0 ? 34 : 12) * dt); if (ground) k.v *= 1 - Math.min(.5, Math.abs(Math.sin(slip)) * (k.drift ? .1 : .4) * dt);
    k.x += Math.sin(k.dir) * k.v * dt; k.z += Math.cos(k.dir) * k.v * dt; let q = locate(T, k); const far = q.w + (k.W ? .6 : T.verge) - R0, over = Math.abs(k.off) - far;
    if (over > 0) { const e = Math.sign(k.off); k.x -= q.rx * e * over; k.z -= q.rz * e * over; k.off -= e * over; const t = Math.atan2(q.tx, q.tz) + (Math.cos(wrap(k.dir - Math.atan2(q.tx, q.tz))) * k.v < 0 ? Math.PI * (k.v < 0 ? 0 : 1) : 0), a = wrap(k.dir - t), into = (Math.sin(k.dir) * q.rx + Math.cos(k.dir) * q.rz) * e * k.v; if (into > 0) { if (into > 5) did = 'wall'; k.v *= 1 - Math.min(.55, Math.abs(Math.sin(a)) * .8); k.dir = t; k.yaw = t + wrap(k.yaw - t) * .5; if (into > 7) k.drift = 0; } }
    // height: the ground carries, ramps throw
    const gy = floor(T, k); k.vy -= 27 * dt; k.y += k.vy * dt; if (k.y <= gy) { if (k.fly > .38) { did = 'land'; if (k.spin <= 0) k.boost = Math.max(k.boost, .55); } k.fly = 0; k.y = gy; k.vy = clamp((gy - k.gy) / dt, -9, 9); } else if (k.y > gy + .12) k.fly = (k.fly || 0) + dt; k.air = Math.max(0, k.y - gy); k.gy = gy;
    for (const p of T.pads) if (p.W == k.W && Math.abs(k.s - p.s) < 2.2 && Math.abs(k.off - p.x) < 2 && k.air < .6) { if (k.boost < .9) did = 'pad'; k.boost = Math.max(k.boost, 1); }
    // how far in the race: only small steps count, so nobody can jump ahead
    const a = along(T, k.W, k.s); let d = a - k.last; d -= T.L * Math.round(d / T.L); k.last = a; if (Math.abs(d) < 12) k.prog += d; while (k.gate < GATES * 9 && k.prog >= (k.gate + 1) * T.L / GATES) k.gate++;
    k.wrong = (Math.sin(k.yaw) * q.tx + Math.cos(k.yaw) * q.tz) < -.35; return did;
  }
  const hurt = (k, t = 1.1) => { if (k.shield > 0) { k.shield = 0; return 'saved'; } if (k.spin > 0 || k.safe > 0) return; k.spin = t; k.safe = t + 1.6; k.boost = 0; k.drift = 0; return 'spin'; };
  // two karts touch: both are pushed apart and share their speed. hold: the other one is somewhere else, only a moves.
  function bump(a, b, hold) {
    const dx = a.x - b.x, dz = a.z - b.z, l = Math.hypot(dx, dz); if (l >= R0 * 2 || l < .001 || Math.abs(a.y - b.y) > 1.3) return 0; const nx = dx / l, nz = dz / l, p = R0 * 2 - l, va = [Math.sin(a.dir) * a.v, Math.cos(a.dir) * a.v], vb = [Math.sin(b.dir) * b.v, Math.cos(b.dir) * b.v], vn = (va[0] - vb[0]) * nx + (va[1] - vb[1]) * nz;
    a.x += nx * p * (hold ? 1 : .5); a.z += nz * p * (hold ? 1 : .5); if (!hold) { b.x -= nx * p * .5; b.z -= nz * p * .5; } if (vn >= 0) return 0; const j = -vn * (hold ? .9 : .75);
    const put = (k, v, n) => { v[0] += nx * n; v[1] += nz * n; const f = [Math.sin(k.dir), Math.cos(k.dir)], on = v[0] * f[0] + v[1] * f[1], side = v[0] * f[1] - v[1] * f[0]; k.v = on; if (Math.abs(on) > 3) k.dir += clamp(Math.atan2(side, Math.abs(on)), -.35, .35) * Math.sign(on); }; put(a, va, j); if (!hold) put(b, vb, -j); return -vn;
  }
  // what a good driver would do now. mind: 0 to 1, how good. things: what lies on the road.
  function drive(T, k, mind, time, things = []) {
    const W = T.ways[k.W], look = 7 + Math.max(0, k.v) * .5, q = point(W, k.s + look), left = k.W ? W.len - k.s : 1e9; let bend = 0; for (let d = 6; d < 34; d += 4) { const b = point(W, k.s + d).bend; if (Math.abs(b) > Math.abs(bend)) bend = b; }
    const room = q.w - 1.8; let to = clamp((k.lane || 0) * (1 - Math.min(1, Math.abs(bend) * 18)) + clamp(bend * 90, -1, 1) * room * (.35 + mind * .4), -room, room); let p = q; if (left < look) { const s = T.ways[1].to + look - left; p = point(T.ways[0], s); }
    let onto = false; if (k.cut && !k.W) { const d = T.ways[1].from - k.s; if (d < 22 && d > -34) { const c = point(T.ways[1], Math.max(0, look - d)); if (d < look) { p = c; to = 0; onto = true; } } }
    if (mind > .25 && !onto) for (const m of [...T.movers.map(m => ({ W: m.W, s: m.s, off: Math.sin((time + Math.max(0, m.s - k.s) / Math.max(8, k.v)) * m.v + m.t0) * m.far, r: m.r })), ...things]) { const d = m.s - k.s; if (m.W == k.W && d > 1 && d < 26 && Math.abs(m.off - to) < m.r + 1.6) to = clamp(m.off + (to < m.off || m.off > room - 1 ? -1 : 1) * (m.r + 1.8), -room, room); }
    const x = p.x + p.rx * to, z = p.z + p.rz * to, a = wrap(Math.atan2(x - k.x, z - k.z) - k.yaw), turn = clamp(-a * 2.7, -1, 1), sharp = Math.abs(bend) > .036; const slide = k.drift ? !onto && Math.abs(bend) > .014 && Math.sign(bend) == k.drift && Math.abs(k.off) < room + .6 && Math.abs(a) < .75 : sharp && mind > .45 && k.v > 15 && Math.sign(turn) == Math.sign(bend) && Math.abs(turn) > .3 && !k.W && !onto;
    return { gas: Math.abs(a) < 1.3 || k.v < 9, brake: Math.abs(a) > .95 && k.v > 14, steer: turn, drift: slide };
  }
  return { TRACKS, GATES, LAPS, R0, LEVEL, level, wrap, track, point, spot, mover, along, near, locate, floor, kart, place, step, hurt, bump, drive };
})();
