/* Bowling: ten frames on a lit lane. The ball and the pins move in metres with real sizes and weights: pins are pushed, tip, fall on each other and slide into the pit.
   Drag sideways to choose where to stand, pull back for power and aim, let go to throw. Letting go in the red is a step over the line: a foul. */
(() => {
  'use strict';
  const { clamp, lerp, rnd, any, sfx, tune } = GameKit, { V } = Stage3, hyp = Math.hypot;
  const LANE = 1.05, HEAD = -18.3, GAP = .3048, BR = .1085, PR = .0605, PH = .38, MB = 6.4, MP = 1.55, EDGE = LANE / 2, SPOTS = []; for (let r = 0; r < 4; r++) for (let i = 0; i <= r; i++) SPOTS.push([(i - r / 2) * GAP, HEAD - r * GAP * .866]);

  /* rolls: pins per throw. Returns what a score sheet shows. The server counts the same way (duel_score in the migration). */
  function sheet(rolls) {
    const frames = []; let i = 0, total = 0, open = true;
    for (let f = 0; f < 10; f++) { const a = rolls[i], b = rolls[i + 1], c = rolls[i + 2], last = f == 9; let own, need, step; if (a === undefined) { frames.push({ rolls: [], total: null }); open = false; continue; }
      if (last) { const third = a == 10 || (b !== undefined && a + b == 10); own = rolls.slice(i, i + (third ? 3 : 2)); need = third ? 3 : 2; step = own.length; } else if (a == 10) { own = [10]; need = 3; step = 1; } else { own = rolls.slice(i, i + 2); need = a + b == 10 ? 3 : 2; step = 2; }
      const have = rolls.slice(i, i + need); if (have.length == need && open) total += have.reduce((x, y) => x + y, 0); else open = false; frames.push({ rolls: own, total: open ? total : null }); i += step; }
    return { frames, total, done: frames[9].total !== null };
  }
  const marks = (f, last) => f.rolls.map((n, i) => n == 10 && (i == 0 || last && (f.rolls[i - 1] == 10 || f.rolls[i - 2] + f.rolls[i - 1] == 10)) ? 'X' : i && f.rolls[i - 1] + n == 10 && !(last && i == 2 && f.rolls[0] + f.rolls[1] == 10) && f.rolls[i - 1] != 10 ? '/' : n || '–');
  Games.bowlingSheet = sheet;

  Games.bowling = a => {
    a.steady = true; const style = Stage3.look('bowling', 'ball'), hall = Stage3.look('bowling', 'alley'), A = [['#ff4fa3', '#3ee6ff', '#140a2e'], ['#ffb54d', '#ff6a3d', '#1d0f0a'], ['#59ffc8', '#7a6bff', '#04131c']][hall];
    const s = Stage3.open(a, { label: 'Bowling lane', sky: ['#04030c', A[2], '#05030d'], fog: [A[2], 14, 40], fov: 46, exposure: 1.05, tint: A[0], sun: { color: '#fff4e0', power: 1.5, at: [1.5, 7, HEAD + 6], area: 5 }, fill: { sky: '#cfd4ff', ground: '#5a3a30', power: .55 }, bloom: .55 }), { g, scene, W, H, tall } = s;

    /* ---------- the alley ---------- */
    const wood = s.tex(512, 2048, (x, w, h) => { for (let i = 0; i < 13; i++) { const X = i * w / 13, tone = [203, 160, 104].map(v => v + rnd(-13, 13) | 0); x.fillStyle = `rgb(${tone})`; x.fillRect(X, 0, w / 13 + 1, h); for (let j = 0; j < 70; j++) { x.strokeStyle = `rgba(90,52,20,${rnd(.03, .13)})`; x.lineWidth = rnd(.5, 2); const u = X + rnd(w / 13), v = rnd(h); x.beginPath(); x.moveTo(u, v); x.bezierCurveTo(u + rnd(-3, 3), v + 60, u + rnd(-3, 3), v + 130, u, v + rnd(150, 300)); x.stroke(); } x.fillStyle = '#4a280f70'; x.fillRect(X, 0, 1.6, h); }
      x.fillStyle = '#4a2512'; [[6, .79], [5, .775], [4, .76]].forEach(([k, v]) => [-1, 1].forEach(e => { const X = w / 2 + e * (7 - k) * w / 8.6, Y = v * h; x.beginPath(); x.moveTo(X, Y - 34); x.lineTo(X + 9, Y); x.lineTo(X - 9, Y); x.fill(); })); x.beginPath(); x.moveTo(w / 2, .745 * h - 34); x.lineTo(w / 2 + 9, .745 * h); x.lineTo(w / 2 - 9, .745 * h); x.fill(); });
    const lane = s.mat('#ffffff', { map: wood, rough: .16, metal: .08, envMapIntensity: .8 }), dark = s.mat('#15121f', { rough: .35, metal: .5 }), trim = s.mat('#2b2442', { rough: .4, metal: .3 }), LEN = 20.4;
    const strip = X => { const e = s.mesh(new THREE.PlaneGeometry(LANE, LEN), lane, X, 0, -LEN / 2 + .1, { cast: false }); e.rotation.x = -Math.PI / 2; for (const k of [-1, 1]) { const c = s.mesh(new THREE.CylinderGeometry(.12, .12, LEN, 14, 1, true, 0, Math.PI), dark, X + k * (EDGE + .13), 0, -LEN / 2 + .1, { cast: false }); c.rotation.set(-Math.PI / 2, 0, 0); c.rotation.order = 'XYZ'; c.material.side = THREE.DoubleSide; s.box(.09, .06, LEN, trim, X + k * (EDGE + .3), 0, -LEN / 2 + .1, { cast: false }); } };
    [-3.6, -1.8, 0, 1.8, 3.6].forEach(strip); const run = s.mesh(new THREE.PlaneGeometry(13, 7), s.mat('#b98a55', { map: wood, rough: .2, metal: .05 }), 0, -.004, 3.6, { cast: false }); run.rotation.x = -Math.PI / 2; s.box(9.4, .012, .05, s.mat('#1a1020', { rough: .3 }), 0, .004, .1, { cast: false });
    // light lines along the gutters
    const neon = [A[0], A[1]].map(c => s.mat(c, { glow: true, emissiveIntensity: 2.2 })), lines = []; for (const X of [-4.5, -2.7, -.9, .9, 2.7, 4.5]) lines.push(s.box(.03, .03, LEN, neon[Math.abs(X) < 1 ? 0 : 1], X, .05, -LEN / 2, { cast: false, receive: false }));
    // the wall over the pins, painted once
    const art = s.tex(1024, 256, (x, w, h) => { const q = x.createLinearGradient(0, 0, w, h); q.addColorStop(0, A[2]); q.addColorStop(.5, A[0]); q.addColorStop(1, A[1]); x.fillStyle = q; x.fillRect(0, 0, w, h); x.fillStyle = '#0a0618a0'; x.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { x.strokeStyle = any([A[0], A[1], '#ffffff']); x.globalAlpha = rnd(.15, .6); x.lineWidth = rnd(2, 7); x.beginPath(); const X = rnd(w), Y = rnd(h), r = rnd(14, 90); x.arc(X, Y, r, rnd(6), rnd(6)); x.stroke(); } x.globalAlpha = 1; x.font = '110px Bungee, Sora, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.shadowColor = A[0]; x.shadowBlur = 34; x.fillStyle = '#fff'; x.fillText('ARCADIUM', w / 2, h / 2 + 6); x.fillText('ARCADIUM', w / 2, h / 2 + 6); });
    s.box(10.6, 1.6, .2, s.mat('#ffffff', { map: art, rough: .5, glow: '#ffffff', emissiveMap: art, emissiveIntensity: .75 }), 0, 1.65, HEAD + .55); s.box(10.6, 2.9, .3, dark, 0, .5, HEAD - 2.3); for (const X of [-4.5, -2.7, -.9, .9, 2.7, 4.5]) s.box(.1, 1, 2.5, trim, X, .4, HEAD - .75);
    const roof = s.mesh(new THREE.PlaneGeometry(14, 28), s.mat('#0d0a18', { rough: .9 }), 0, 3.6, -8, { cast: false }); roof.rotation.x = Math.PI / 2; for (let i = 0; i < 7; i++) for (const X of [-2.6, 2.6]) { s.box(.9, .05, .16, s.mat('#fff1d6', { glow: true, emissiveIntensity: 1.8 }), X, 3.52, 1 - i * 3.1, { cast: false }); s.shine(1.6, '#ffe2b0', X, 3.45, 1 - i * 3.1, .22); } for (const X of [-6.2, 6.2]) { const e = s.box(.2, 4, 28, s.mat('#1b1430', { rough: .7 }), X, 1.8, -8); for (let i = 0; i < 6; i++) { const r = s.hoop(.55, .035, neon[i % 2], X * .982, 1.9, -1 - i * 3.3, { cast: false, receive: false }); r.rotation.y = Math.PI / 2; lines.push(r); } }
    // the ball rack beside the approach
    const PAINT = [['#ff2f8e', '#3a0a4a', '#ffd0f0'], ['#1a1550', '#7a5cff', '#c8f0ff'], ['#2a0a06', '#ff5a1f', '#ffd34d'], ['#0c5a4a', '#5dffcf', '#ffffff']], paint = n => s.tex(512, 256, (x, w, h) => { const [p, q, r] = PAINT[n]; x.fillStyle = p; x.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { x.strokeStyle = any([q, q, r]); x.globalAlpha = rnd(.08, .5); x.lineWidth = rnd(2, 18); const X = rnd(w), Y = rnd(h); x.beginPath(); x.moveTo(X, Y); x.bezierCurveTo(X + rnd(-90, 90), Y + rnd(-60, 60), X + rnd(-90, 90), Y + rnd(-60, 60), X + rnd(-140, 140), Y + rnd(-90, 90)); x.stroke(); } x.globalAlpha = 1; x.fillStyle = '#07040d'; [[250, 70], [272, 70], [261, 96]].forEach(([X, Y]) => { x.beginPath(); x.arc(X, Y, 7, 0, 7); x.fill(); }); });
    const skin = PAINT.map((_, n) => s.mat('#ffffff', { map: paint(n), rough: .07, metal: .15, envMapIntensity: 1.5 })); s.box(.5, .12, 1.7, dark, 1.75, .42, .9); s.box(.3, .4, 1.4, trim, 1.75, .2, .9); [0, 1, 2, 3].forEach(i => { const b = s.ball(BR, skin[(i + style + 1) % 4], 1.75, .585, .3 + i * .36); b.rotation.set(rnd(6), rnd(6), 0); });
    const ball = s.ball(BR, skin[style], 0, BR, 0, { fine: 40 }), glowBall = s.shine(.7, PAINT[style][1], 0, BR, 0, .22), tail = s.trail(PAINT[style][2], .1, 30);
    // pins: one turned shape, a red neck band
    const PIN = [[0, 0], [.026, 0], [.03, .006], [.036, .03], [.0525, .085], [.0605, .1143], [.0595, .135], [.05, .185], [.034, .235], [.0245, .262], [.0225, .285], [.026, .315], [.0322, .343], [.031, .362], [.02, .377], [0, .381]], pinTex = s.tex(16, 256, (x, w, h) => { x.fillStyle = '#fdfaf2'; x.fillRect(0, 0, w, h); x.fillStyle = '#d3182f'; x.fillRect(0, h * .24, w, 9); x.fillRect(0, h * .31, w, 9); }), pinMat = s.mat('#ffffff', { map: pinTex, rough: .16, envMapIntensity: .9 });
    const pins = SPOTS.map(([X, Z]) => { const e = s.lathe(PIN, pinMat, X, 0, Z); e.rotation.order = 'YXZ'; return { e, hx: X, hz: Z }; }); for (const X of [-3.6, -1.8, 1.8, 3.6]) SPOTS.forEach(([x, z]) => s.lathe(PIN, pinMat, X + x, 0, z, { fine: 12, cast: false }));
    const gate = s.box(LANE + .5, .5, .14, s.mat('#2d2348', { rough: .3, metal: .6 }), 0, 1.1, HEAD + .45), stripe = s.box(LANE + .5, .05, .15, neon[1], 0, .9, HEAD + .455, { cast: false });

    /* ---------- state ---------- */
    const bowlers = a.two ? [{ name: 'Player 1', rolls: [] }, { name: 'Player 2', rolls: [] }] : [{ name: 'You', rolls: a.duel?.detail?.rolls?.slice() || [] }]; if (a.duel && bowlers[0].rolls.length) a.score(Games.bowlingSheet(bowlers[0].rolls).frames.reduce((n, q) => q.total ?? n, 0)); /* back after a lost connection */ let who = 0, phase = 'aim', X0 = 0, aim = 0, spin = 0, power = 0, hold = 0, t = 0, standing = 10, foul = false, turn2 = 0, seen = false, cheer = 0, cam = 0, streak = 0, best = 0; const b = { x: 0, z: 0, y: BR, vx: 0, vz: 0, wx: 0, gutter: 0 }, roll = Stage3.hum('lowpass', 240), me = () => bowlers[who];
    const reset = () => { for (const p of pins) { Object.assign(p, { x: p.hx, z: p.hz, y: 0, vx: 0, vz: 0, vy: 0, tilt: 0, vt: 0, dir: 0, spin: 0, vs: 0, down: false, gone: false, hit: false }); p.e.visible = true; } standing = 10; };
    const ready = () => { phase = 'aim'; Object.assign(b, { x: X0 = clamp(X0, -.4, .4), z: -.25, y: BR, vx: 0, vz: 0, wx: 0, gutter: 0 }); power = hold = aim = 0; foul = seen = false; tail.clear(); ball.visible = glowBall.visible = true; cam = 0; }; reset();
    { const f = frameOf(me().rolls); if (f.second) reset(); }
    // which throw of the frame comes next
    function frameOf(rolls) { const f = sheet(rolls).frames.findIndex((k, i) => i < 9 ? k.rolls.length < 2 && k.rolls[0] != 10 : true), r = sheet(rolls).frames[f].rolls; return { f, r, second: r.length > 0 }; }
    function throwBall(p, an) { if (phase != 'aim') return; foul = p > 1; const v = 5.4 + Math.min(1, p) * 4.4, wob = [.0015, .003, .005, .008][a.d]; phase = 'roll'; t = 0; const ang = an + rnd(-wob, wob); b.x = X0; b.vz = -Math.cos(ang) * v; b.vx = Math.sin(ang) * v; b.wx = spin * 1.05; note(150, .12, 'sine', .5, 0, 1.4); if (foul) { sfx.bad(); s.say('FOUL: over the line', V(0, .6, -1), '#ff5d73', 20); } }

    /* ---------- physics, in small steps ---------- */
    const clack = v => { if (clack.t > performance.now()) return; clack.t = performance.now() + 28; const k = clamp(v / 5, .15, 1); note(rnd(900, 1500), .05, 'triangle', .7, 0, k * 1.3); note(rnd(420, 620), .07, 'square', .5, 0, k * .5); };
    function push(p, nx, nz, j) { p.vx += nx * j / MP; p.vz += nz * j / MP; const v = j / MP; if (v > .22) { const d = Math.atan2(nx, nz); p.dir = p.tilt < .15 ? d : p.dir; p.vt += v * rnd(2.6, 3.8); p.vy += v * rnd(.05, .22); p.vs += rnd(-1, 1) * v * 4; } p.hit = true; clack(v); }
    function step(dt) {
      if (phase == 'roll' && ball.visible) {
        // oil first, grip in the last third: that is where a curve bites
        if (!b.gutter) { const grip = clamp((-b.z - 9) / 6, .08, 1); b.vx += b.wx * grip * 1.15 * dt; } b.vz *= 1 - .035 * dt; b.x += b.vx * dt; b.z += b.vz * dt;
        if (!b.gutter && Math.abs(b.x) > EDGE && b.z > HEAD - 1.2) { b.gutter = Math.sign(b.x); note(120, .3, 'sine', .5, 0, 1.4); s.shake(.03); if (b.z > HEAD + .3) s.say('Gutter', V(b.x, .5, b.z), '#9fb0ff', 18); }
        if (b.gutter) { b.x = lerp(b.x, b.gutter * (EDGE + .13), 1 - Math.exp(-14 * dt)); b.vx = 0; b.y = lerp(b.y, BR - .1, 1 - Math.exp(-14 * dt)); }
        if (!b.gutter) for (const p of pins) { if (p.gone) continue; const lean = Math.sin(p.tilt) * .2, px = p.x + Math.sin(p.dir) * lean, pz = p.z + Math.cos(p.dir) * lean, dx = px - b.x, dz = pz - b.z, d = hyp(dx, dz), min = BR + PR; if (d >= min || p.y > .25) continue; const nx = dx / (d || 1), nz = dz / (d || 1), rel = (b.vx - p.vx) * nx + (b.vz - p.vz) * nz; p.x += nx * (min - d); p.z += nz * (min - d); if (rel <= 0) continue; const j = 1.62 * rel / (1 / MB + 1 / MP); b.vx -= nx * j / MB; b.vz -= nz * j / MB; push(p, nx, nz, j); if (!seen) { seen = true; boom(.3); s.shake(.05 + rel * .012); s.burst(V(b.x, .15, b.z), { n: 26, color: ['#fff', PAINT[style][2], A[1]], speed: 3.4, size: .05, life: .6 }); } }
        if (b.z < HEAD - 2.05) { ball.visible = glowBall.visible = false; note(70, .3, 'sine', .5, 0, 1.6); }
      }
      for (const p of pins) {
        if (p.gone) continue; const sp = hyp(p.vx, p.vz);
        if (p.tilt || p.vt || sp) {
          p.x += p.vx * dt; p.z += p.vz * dt; const drag = Math.exp(-(p.tilt > 1.2 ? 1.5 : 3.2) * dt); p.vx *= drag; p.vz *= drag; if (hyp(p.vx, p.vz) < .02) p.vx = p.vz = 0;
          p.vy -= 9.8 * dt; p.y += p.vy * dt; if (p.y < 0) { p.y = 0; p.vy = p.vy < -.8 ? -p.vy * .3 : 0; }
          // an upside-down pendulum: under about 9 degrees it rocks back, beyond that it falls
          if (p.tilt < 1.5) { p.vt += (Math.sin(p.tilt) * 26 - (p.tilt < .17 ? 7.5 * Math.min(1, p.tilt * 30) : 0)) * dt; if (p.tilt < .17) p.vt *= Math.exp(-1.6 * dt); p.tilt += p.vt * dt; if (p.tilt <= 0) { p.tilt = 0; p.vt = p.vt < -.25 ? -p.vt * .4 : 0; if (p.vt) p.dir += Math.PI; } if (p.tilt >= 1.5) { p.tilt = 1.5; p.vt = 0; clack(1.4); p.vs += rnd(-3, 3); } }
          p.spin += p.vs * dt; if (p.tilt > 1.2) p.dir += p.vs * dt * .5; p.vs *= Math.exp(-2.2 * dt);
          if (p.tilt > .5 && !p.down) p.down = true;
          if (Math.abs(p.x) > EDGE + .27) { p.x = Math.sign(p.x) * (EDGE + .27); if (Math.abs(p.vx) > 1) clack(p.vx); p.vx *= -.45; } if (p.z < HEAD - 1.95) { p.y -= 2.4 * dt; if (p.y < -.6 || p.z < HEAD - 2.12) { p.gone = p.down = true; } }
          // a falling pin is as long as it is: its body can hit the others
          const len = Math.sin(p.tilt) * PH, ux = Math.sin(p.dir), uz = Math.cos(p.dir);
          for (const o of pins) { if (o == p || o.gone || o.tilt > 1.2 && p.tilt > 1.2) continue; const k = clamp((o.x - p.x) * ux + (o.z - p.z) * uz, 0, len), cx = p.x + ux * k, cz = p.z + uz * k, dx = o.x - cx, dz = o.z - cz, d = hyp(dx, dz), min = PR * (k > .2 ? 1.55 : 2) * .98; if (d >= min || Math.abs(o.y - p.y) > .3) continue; const nx = dx / (d || 1), nz = dz / (d || 1), swing = p.tilt < 1.45 ? p.vt * k * .55 * Math.max(0, nx * ux + nz * uz) : 0, rel = (p.vx - o.vx) * nx + (p.vz - o.vz) * nz + swing; const fix = (min - d) * .5; o.x += nx * fix; o.z += nz * fix; p.x -= nx * fix; p.z -= nz * fix; if (rel <= .04) continue; const j = .85 * rel * MP; p.vx -= nx * j / MP; p.vz -= nz * j / MP; push(o, nx, nz, j); }
        }
      }
    }
    function count() {
      const m = me(), before = pins.filter(p => !p.was).length, left = pins.filter(p => !p.down && p.tilt < .3).length, { second, f, r } = frameOf(m.rolls); let hit = foul ? 0 : standing - left; m.rolls.push(hit); const sh = sheet(m.rolls), strike = !foul && hit == 10 && standing == 10, spare = !foul && !strike && left == 0; standing = foul ? standing : left;
      const at = V(0, .9, HEAD + 1.5); if (strike) { streak++; cheer = 2.4; s.say(['STRIKE!', 'DOUBLE!', 'TURKEY!', 'FOUR IN A ROW!', 'ON FIRE!'][Math.min(4, streak - 1)], at, '#ffd34d', 34); tune([523, 659, 784, 1047, 1319, 1568], 'triangle', .07); g.flash(A[0], .3); for (let i = 0; i < 4; i++) s.burst(V(rnd(-1, 1), .4, HEAD + .8), { n: 60, color: [A[0], A[1], '#ffd34d', '#fff'], speed: 6, size: .07, life: 1.5, dir: [0, 3, 1] }); } else { streak = 0; if (spare) { cheer = 1.6; s.say('SPARE!', at, '#59ffc8', 30); tune([523, 784, 1047], 'triangle', .08); s.burst(V(0, .4, HEAD + .8), { n: 60, color: [A[1], '#fff'], speed: 5, size: .06, life: 1.2, dir: [0, 2, 1] }); } else if (hit) { s.say(hit + (hit == 1 ? ' pin' : ' pins'), at, '#fff', 22); sfx.coin(); } else if (!foul) note(180, .3, 'triangle', .6); }
      if (who == 0 || !a.two) a.score(sheet(bowlers[0].rolls).frames.reduce((n, q) => q.total ?? n, 0)); a.duel?.tell({ rolls: bowlers[0].rolls }, sh.done);
      const nx = sh.done ? null : frameOf(m.rolls), over = !nx || !nx.second || nx.f != f; phase = 'clear'; t = 0; turn2 = 0; clearAll = over || left == 0; if (over) swap = a.two;
      if (bowlers.every(k => sheet(k.rolls).done)) { finished = true; }
    }
    let clearAll = false, swap = false, finished = false;
    const kick = (dx, dy) => { const p = (dy - 14) / (tall ? 200 : 150); if (p < .12) return; throwBall(p, aim); };
    const drag = Stage3.pull(a, s, { free: () => phase == 'aim', fire: kick }); let wasX = null;
    const CURVE = tall ? [[34, H - 34], [W - 34, H - 34]] : [[W / 2 - 150, H - 28], [W / 2 + 150, H - 28]]; g.c.addEventListener('pointerdown', () => { CURVE.forEach(([X, Y], i) => { if (phase == 'aim' && hyp(g.p.x - X, g.p.y - Y) < 28) { spin = clamp(spin + (i ? .25 : -.25), -1, 1); beep(500 + spin * 200); drag.drop(); } }); });
    a.onKey = k => { if (phase != 'aim') return; if (k == 'q') spin = clamp(spin - .25, -1, 1); if (k == 'e') spin = clamp(spin + .25, -1, 1); };
    a.bot = dt => { if (phase == 'aim' && (a.bt = (a.bt || 0) + dt) > .9) { a.bt = 0; const l = pins.filter(p => !p.down); X0 = .13; spin = 0; const tx = l.length == 10 ? .045 : l.reduce((n, p) => n + p.x, 0) / l.length; if (l.length < 10) X0 = tx * .4; throwBall(.86, Math.atan2(tx - X0 + rnd(-.03, .03), 18)); } };

    a.loop(dt => {
      t += dt; cheer = Math.max(0, cheer - dt);
      if (phase == 'aim') {
        const q = drag.get(), k = a.keys;
        if (q) { if (q.dy < 14) { X0 = clamp(X0 + (q.dx - (wasX ?? q.dx)) * .0045, -.42, .42); wasX = q.dx; aim = power = 0; drag.zero = q.dx; } else { power = clamp((q.dy - 14) / (tall ? 200 : 150), 0, 1.12); aim = clamp(-(q.dx - (drag.zero || 0)) * .0006, -.07, .07); } } else { wasX = null; if (!k[' '] && !hold) power = 0; }
        if (!q) { const v = (k.d ? 1 : 0) - (k.a ? 1 : 0); X0 = clamp(X0 + v * dt * .55, -.42, .42); aim = clamp(aim + ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * dt * .05, -.07, .07); if (k[' ']) { hold += dt; power = Math.min(1.12, hold * .8); } else if (hold) { const p = power; hold = 0; if (p > .1) throwBall(p, aim); } }
        b.x = X0;
      }
      if (phase == 'roll' || phase == 'fall') for (let i = 0; i < 4; i++) step(dt / 4);
      if (phase == 'roll' && (!ball.visible || t > 9)) { phase = 'fall'; t = 0; }
      if (phase == 'fall') { const calmNow = pins.every(p => p.gone || !p.vx && !p.vz && (p.tilt == 0 || p.tilt >= 1.5)); if (t > (calmNow ? .55 : 2.6)) count(); }
      if (phase == 'clear') { // the gate comes down, sweeps, and the pins that stand are set again
        if (t > 1.5 && !turn2) { turn2 = 1; note(90, .5, 'sawtooth', 1.3, 0, .5); if (clearAll) { reset(); pins.forEach(p => p.rise = 1); } else pins.forEach(p => { if (p.down) { p.gone = true; } else { p.x = p.hx; p.z = p.hz; p.tilt = p.vt = 0; p.rise = 1; } }); if (swap) { who = 1 - who; swap = false; } }
        if (t > 2.5) { if (finished) { phase = 'end'; const T2 = bowlers.map(k => sheet(k.rolls).total); if (a.two) return a.finish(T2[0] == T2[1] ? 'A draw, ' + T2[0] + ' each' : 'Player ' + (T2[0] > T2[1] ? 1 : 2) + ' wins ' + Math.max(...T2) + '–' + Math.min(...T2), .6); return a.finish(T2[0] >= 200 ? 'All that thunder! ' + T2[0] : 'Final score ' + T2[0], .6); } ready(); if (a.two && !me().rolls.length || a.two && clearAll) g.say(me().name, W / 2, H * .4, '#fff', 24); }
      }
      roll.level(phase == 'roll' && ball.visible ? clamp(-b.vz / 9, 0, 1) * (b.gutter ? .6 : 1) : 0, 1 + -b.z / 30); if (a.duel?.over) a.finish('Time is up');
    });
    s.quit = () => roll.stop(); a.onPause = v => v && roll.level(0);

    /* ---------- pictures ---------- */
    const UP = V(1, 0, 0), q1 = new THREE.Quaternion(), ax = V(), line = Array.from({ length: 9 }, () => s.mesh(new THREE.CircleGeometry(.028, 14), s.mat('#ffffff', { glow: true, transparent: true, opacity: .8 }), 0, .006, 0, { cast: false, receive: false })); line.forEach(e => e.rotation.x = -Math.PI / 2);
    s.draw((dt, time) => {
      const v = hyp(b.vx, b.vz); ball.position.set(b.x, b.y, b.z); if (phase == 'aim') ball.position.y = b.y + Math.sin(time * 2) * .002; if (v && dt) { ax.set(-b.vz, 0, b.vx).normalize().negate(); q1.setFromAxisAngle(ax.set(b.vz, 0, -b.vx).normalize(), v * dt / BR); ball.quaternion.premultiply(q1); } glowBall.position.copy(ball.position); if (phase == 'roll' && ball.visible && dt) tail.push(ball.position);
      for (const p of pins) { p.e.visible = !p.gone; if (p.rise > 0) p.rise = Math.max(0, p.rise - dt * 1.4); const lift = p.rise > 0 ? p.rise * .9 : 0; p.e.position.set(p.x, p.y + lift + Math.sin(p.tilt) * .03, p.z); p.e.rotation.set(p.tilt, p.dir, 0); }
      const g0 = phase == 'clear' ? Math.sin(clamp(t / 2.4, 0, 1) * Math.PI) : 0; gate.position.y = 1.1 - g0 * .82; stripe.position.y = gate.position.y - .2;
      line.forEach((e, i) => { e.visible = phase == 'aim'; const d = .8 + i * .62; e.position.set(X0 + Math.tan(aim) * d + (i > 4 ? spin * (i - 4) ** 2 * .006 : 0), .008, -.25 - d); e.material.opacity = .85 - i * .08; }); neon[0].emissiveIntensity = 2 + Math.sin(time * 2) * .3 + (cheer > 0 ? 2 + Math.sin(time * 22) * 2 : 0); neon[1].emissiveIntensity = 2 + Math.cos(time * 1.7) * .3 + (cheer > 0 ? 2 + Math.cos(time * 22) * 2 : 0);
      // behind the ball, then along with it, then close to the pins
      const wide = tall ? 1.35 : 1; if (phase == 'aim') s.aim([X0 * .5, .95 * wide, 2.15 * wide], [X0 * .25 + aim * 4, .1, -5], 6); else if (phase == 'roll' && b.z > HEAD + 4.5) s.aim([b.x * .5, .85, b.z + 2.3 * wide], [b.x * .4, .1, b.z - 4], 7); else s.aim([cheer > 0 ? Math.sin(time * .7) * .5 : .35, 1.05 * wide, HEAD + 2.7 * wide], [0, .12, HEAD - .45], 4);
      s.sun.target.position.set(0, 0, HEAD * .5); if (phase == 'aim') { s.sun.position.set(1.2, 5, 1); s.sun.target.position.set(0, 0, -1.5); } else if (b.z > HEAD + 5) { s.sun.position.set(b.x + 1.2, 5, b.z + 2); s.sun.target.position.set(b.x, 0, b.z); } else { s.sun.position.set(1.4, 5, HEAD + 3); s.sun.target.position.set(0, 0, HEAD - .4); }
    }, () => {
      const m = me(), sh = sheet(m.rolls), now = sh.done ? 9 : frameOf(m.rolls).f, cw = (W - 20) / 10.9, x = g.x, y0 = 8; g.box(8, y0, W - 16, a.two ? 66 : 42, '#0a0618d0', 10);
      bowlers.forEach((bw, row) => { const q = sheet(bw.rolls), Y = y0 + row * 30; q.frames.forEach((f, i) => { const X = 12 + i * cw, wide = i == 9 ? cw * 1.7 : cw, on = i == now && bw == m; if (on) g.box(X, Y + 3, wide - 3, a.two ? 28 : 36, A[0] + '55', 6); if (!a.two) g.text(i + 1, X + 8, Y + 11, 8, '#ffffff80'); marks(f, i == 9).forEach((k, j, l) => g.text(k, X + wide - 9 - (l.length - 1 - j) * (tall ? 10 : 13), Y + (a.two ? 10 : 12), tall ? 9 : 12, k == 'X' ? '#ffd34d' : k == '/' ? '#59ffc8' : '#fff')); if (f.total !== null) g.text(f.total, X + wide / 2 - 1, Y + (a.two ? 23 : 30), tall ? 10 : 14, '#fff'); }); }); if (a.two) g.text(m.name, W / 2, y0 + 78, 13, '#ffd34d');
      if (phase == 'aim') { const bx = W - 22, by = H * .34, bh = H * .4; g.box(bx - 2, by - 2, 14, bh + 4, '#0a0618b0', 8); g.box(bx, by, 10, bh * .1, '#ff3355', 5); const k = clamp(power / 1.12, 0, 1); g.box(bx, by + bh * (1 - k), 10, bh * k, power > 1 ? '#ff3355' : g.fade(0, by + bh, 0, by, '#3ee6b0', '#ffd34d', '#ff8a3d'), 5); g.text('Power', bx + 4, by - 11, 9, '#fff', 'center');
        CURVE.forEach(([X, Y], i) => { g.circle(X, Y, 19, '#0a0618b0'); x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.beginPath(); x.arc(X + (i ? -8 : 8), Y + 5, 13, i ? -1.35 : Math.PI + .1, i ? -.1 : Math.PI + 1.35); x.stroke(); g.poly('#fff', X + (i ? 5 : -5) - 5, Y + 3, X + (i ? 5 : -5) + 5, Y + 3, X + (i ? 5 : -5), Y + 10); }); g.text('Curve ' + (spin ? Math.abs(spin * 4) + (spin < 0 ? ' left' : ' right') : 'off'), W / 2, H - 14, 11, '#fff', 'center', '#0a0618'); if (!m.rolls.length) g.text(tall ? 'Slide to move, pull down, let go' : 'Slide to move, pull back to aim, let go', W / 2, H - 36, 13, '#ffd34d', 'center', '#0a0618'); }
      a.duel?.draw(g, W, H);
    }); s.aim([0, .95, 2.15], [0, .1, -5], 99);
  };
})();
