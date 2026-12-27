/* Ping Pong: a table in perspective, first to 7 with two points between. Distances: the table is 2 wide and 3.6 long, its top is height 0 and your end is z = 0. */
(() => {
  'use strict';
  const { W, H, TAU, clamp, lerp, rnd, view, left, right, sfx } = GameKit;
  const FAR = 3.6, NET = 1.8, G = 4.4, BALL = .045, MINE = -.08, THEIRS = FAR + .08, F = 435, TILT = .42, SIN = Math.sin(TILT), COS = Math.cos(TILT);
  const at = (X, Y, Z) => { const y = Y - 1.55, z = Z + 1.75, deep = z * COS - y * SIN; return [W / 2 + F * X / deep, 190 - F * (y * COS + z * SIN) / deep, F / deep]; };
  Games.pong = a => {
    const g = view(a, 'Ping Pong table'), x = g.x, reach = [.36, .3, .25, .21][a.d], me = { x: 0, y: .25, vx: 0, swing: 0 }, cpu = { x: 0, y: .25, off: 0, swing: 0, sad: 0 }, SPEED = [1.05, 1.5, 1.85, 2.3][a.d], WOBBLE = [.3, .24, .2, .165][a.d];
    let b, mine = 0, theirs = 0, sc = 0, rally = 0, best = 0, serving = 'me', state = 'serve', wait = 0, played = 0, smash = false, press = false, trail = [], call = '', callT = 0, cheer = 0;
    const say = (t, s = 1.3) => { call = t; callT = s; };
    // sets the speed that lands the ball on (X, Z) after T seconds, raised until it clears the net
    const aim = (X, Z, T) => { for (let i = 0; i < 12; i++) { b.vz = (Z - b.z) / T; b.vx = (X - b.x) / T - .5 * b.curve * T; b.vy = (BALL - b.y) / T + .5 * G * T; const n = (NET - b.z) / b.vz; if (n < 0 || n > T || b.y + b.vy * n - .5 * G * n * n > .26) return; T *= 1.07; } };
    const ready = () => { state = 'serve'; wait = serving == 'me' ? 4 : 1.1; rally = 0; trail = []; b = { x: 0, y: .3, z: serving == 'me' ? .02 : FAR - .02, vx: 0, vy: 0, vz: 0, curve: 0, by: serving, bounces: 0 }; };
    const hit = who => { b.by = who; b.bounces = 0; rally++; best = Math.max(best, rally); note(who == 'me' ? 1150 : 900, .05, 'square', .7, 0, .8); note(420, .05, 'triangle', .6); const [X, Y] = at(b.x, b.y, b.z); g.burst(X, Y, { n: 7, color: '#fff', speed: 100, size: 2 }); };
    const serve = () => { if (state != 'serve') return; state = 'play'; const d = serving == 'me' ? 1 : -1; hit(serving); b.first = true; b.curve = 0; const Z = serving == 'me' ? .75 : FAR - .75, T = .3, X = clamp(b.x + rnd(-.15, .15), -.8, .8); b.vx = (X - b.x) / T; b.vz = (Z - b.z) / T; b.vy = (BALL - b.y) / T + .5 * G * T; b.goal = [clamp(serving == 'me' ? me.vx * .2 + rnd(-.45, .45) : rnd(-.7, .7), -.85, .85), d > 0 ? rnd(2.6, 3.2) : rnd(.45, 1)]; };
    const point = who => { state = 'point'; wait = 1.35; played++; cheer = 1; if (who == 'me') { mine++; a.score(sc += 20); sfx.power(); say(b.smashed ? 'SMASH WINNER!' : rally > 9 ? 'WHAT A RALLY!' : 'YOUR POINT'); if (b.smashed) a.score(sc += 10); cpu.sad = 1.2; g.burst(W / 2, 120, { n: 34, color: ['#ff5d73', '#ffc53d', '#3ee6b0', '#54c8ff'], speed: 230, square: true, glow: false, life: 1.1 }); } else { theirs++; sfx.bad(); say(b.net ? 'NET!' : 'THEIR POINT'); g.shake(4); } serving = (Math.floor(played / (mine >= 6 && theirs >= 6 ? 1 : 2))) % 2 ? 'cpu' : 'me'; };
    const over = () => Math.max(mine, theirs) >= 7 && Math.abs(mine - theirs) > 1;
    g.c.addEventListener('pointerdown', () => { if (a.paused()) return; press = true; if (state == 'serve' && serving == 'me') serve(); }); for (const t of ['pointerup', 'pointercancel']) g.c.addEventListener(t, () => press = false); a.onKey = k => { if ((k == ' ' || k == 'ArrowUp' || k == 'w') && state == 'serve' && serving == 'me') serve(); };
    ready();
    a.loop(dt => {
      if (left(a)) g.p.x -= 520 * dt; if (right(a)) g.p.x += 520 * dt; g.p.x = clamp(g.p.x, -40, W + 40); smash = press || !!(a.keys[' '] || a.keys.w || a.keys.ArrowUp);
      const was = me.x, k = 1 - Math.exp(-22 * dt), scale = at(0, .25, MINE)[2]; me.x = lerp(me.x, clamp((g.p.x - W / 2) / scale, -1.35, 1.35), k); me.vx = lerp(me.vx, (me.x - was) / dt, Math.min(1, dt * 18)); me.swing = Math.max(0, me.swing - dt * 4); cpu.swing = Math.max(0, cpu.swing - dt * 4); cpu.sad -= dt; callT -= dt; cheer = Math.max(0, cheer - dt); me.y = lerp(me.y, b.z < 1.4 && b.by != 'me' ? clamp(b.y, .06, .8) : .25, Math.min(1, dt * 14));
      const coming = state == 'play' && b.vz > 0; let to = 0; if (coming) { const T = Math.max(0, (THEIRS - b.z) / b.vz); to = b.x + b.vx * T + .5 * b.curve * T * T + cpu.off; } cpu.x += clamp(clamp(to, -1.35, 1.35) - cpu.x, -SPEED * dt, SPEED * dt); cpu.y = lerp(cpu.y, coming && b.z > 2.4 ? clamp(b.y, .06, .7) : .25, Math.min(1, dt * 12));
      if (state == 'point') { wait -= dt; if (b.z > -1.5 && b.z < FAR + 1.6) move(dt); if (wait <= 0) { if (over()) { state = 'done'; if (mine > theirs) { a.score(sc += 100); a.end('You win ' + mine + '–' + theirs + '!'); } else a.end('The computer wins ' + theirs + '–' + mine); return; } ready(); } return; }
      if (state == 'serve') { const p = serving == 'me' ? me : cpu; b.x = p.x * .9; b.y = .28 + Math.abs(Math.sin(g.time * 3)) * .08; if ((wait -= dt) <= 0) serve(); return; }
      if (state == 'play') move(dt);
    });
    function move(dt) {
      b.vy -= G * dt; b.vx += b.curve * dt; const zWas = b.z; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; trail.push([b.x, b.y, b.z]); if (trail.length > 16) trail.shift(); const live = state == 'play';
      if (live && (zWas - NET) * (b.z - NET) <= 0 && b.y < .2 && Math.abs(b.x) < 1.08) { b.net = true; b.z = NET - Math.sign(b.vz) * .04; b.vz *= -.12; b.vx *= .2; sfx.hit(); return point(b.by == 'me' ? 'cpu' : 'me'); }
      if (b.y < BALL && b.vy < 0 && Math.abs(b.x) <= 1.02 && b.z >= -.02 && b.z <= FAR + .02) {
        b.y = BALL; b.vy *= -.86; note(700, .04, 'sine', .7, 0, .8); const [X, Y] = at(b.x, 0, b.z); g.ring(X, Y, '#ffffffb0', 16, .3); if (!live) return;
        if (b.first) { b.first = false; aim(b.goal[0], b.goal[1], .62); b.bounces = 0; return; } const side = b.z < NET ? 'me' : 'cpu'; if (side == b.by) return point(b.by == 'me' ? 'cpu' : 'me'); if (++b.bounces > 1) return point(b.by); b.curve *= .4;
      }
      if (!live) return;
      if (b.by == 'cpu' && b.vz < 0 && b.z <= MINE + .04 && b.bounces == 1) {
        const off = b.x - me.x; if (zWas > MINE - .25 && Math.abs(off) < reach + .05) {
          const high = b.y > .3, kill = smash && high, low = smash && !high && b.y < .16; hit('me'); me.swing = 1; b.smashed = kill; b.net = false; a.score(sc += 1); b.z = MINE; const X = clamp(off / reach * .8 + clamp(me.vx, -3, 3) * .16, -.9, .9); b.curve = clamp(me.vx, -3, 3) * -.22;
          if (low && Math.random() < .35) { b.vz = 3; b.vy = .1; b.vx = 0; b.curve = 0; } else aim(X, kill ? rnd(2.7, 3.3) : rnd(2.5, 3.35), (kill ? .42 : smash ? .62 : .76) * Math.max(.72, 1 - rally * .012)); if (kill) { boom(.2); g.shake(6); g.flash('#ffd34d', .22); say('SMASH!', .6); }
          cpu.off = rnd(-1, 1) * WOBBLE * (1 + Math.abs(X - cpu.x) * .45) * (kill ? 1.6 : 1); // far and fast shots are harder to reach
        }
      }
      if (b.by == 'me' && b.vz > 0 && b.z >= THEIRS - .04 && b.bounces == 1 && Math.abs(b.x - cpu.x) < .27) {
        const weak = Math.random() < [.42, .28, .16, .08][a.d]; hit('cpu'); cpu.swing = 1; b.z = THEIRS; b.smashed = false; b.net = false; b.curve = a.d ? rnd(-.5, .5) * a.d * .5 : 0; aim(clamp(rnd(-.85, .85), -.85, .85), weak ? rnd(.9, 1.25) : rnd(.3, .95), weak ? 1.12 : .78 * Math.max(.7, 1 - rally * .012));
      }
      if (b.y < -.9 || b.z < -1.1 || b.z > FAR + 1.2) point(b.bounces ? b.by : b.by == 'me' ? 'cpu' : 'me');
    }
    a.bot = () => { if (state == 'serve') { if (serving == 'me' && wait < 3.2) serve(); return; } press = b.y > .3 && b.z < .5; if (b.vz < 0) { const T = Math.max(0, (MINE - b.z) / b.vz), X = b.x + b.vx * T + Math.sin(g.time * 2.3) * reach * .55; g.p.x += clamp(W / 2 + X * at(0, .25, MINE)[2] - g.p.x, -13, 13); } else g.p.x += (W / 2 - g.p.x) * .05; };
    const quad = (f, ...p) => g.poly(f, ...p.flatMap(q => at(...q).slice(0, 2)));
    const bat = (X, Y, Z, color, swing, dir) => { const [u, v, k] = at(X, Y, Z), r = .17 * k; x.save(); x.translate(u, v); x.rotate(dir * (.25 + swing * .9)); x.scale(1, .96); g.box(-r * .2, r * .6, r * .4, r * 1.25, g.fade(-r * .2, 0, r * .2, 0, '#c98d4d', '#8a5426'), r * .15); g.oval(r * .08, r * .1, r, r * 1.05, '#0006'); g.oval(0, 0, r, r * 1.05, '#e6c08a'); g.oval(0, -r * .02, r * .93, r * .97, color); g.oval(-r * .25, -r * .35, r * .42, r * .28, '#ffffff2e', -.6); x.restore(); };
    g.draw((dt, now) => {
      g.put(g.still('hall', W, H, () => { g.box(0, 0, W, H, g.fade(0, 0, 0, H, '#0a0d24', '#172350', '#0b1030')); for (let r = 0; r < 4; r++) for (let i = 0; i < 34; i++) { const X = i * 15 + r % 2 * 7, Y = 30 + r * 15; g.circle(X, Y, 4.6, ['#1d2a5a', '#243468', '#192450'][(i * 7 + r) % 3]); g.box(X - 7, Y + 4, 14, 12, ['#1d2a5a', '#2b3a72', '#192450'][(i * 5 + r) % 3], 5); } g.box(0, 92, W, 26, '#101944'); g.text('ARCADIUM  •  PING PONG OPEN  •  ARCADIUM', W / 2, 105, 11, '#7fa4ff'); g.box(0, 118, W, H - 118, g.fade(0, 118, 0, H, '#7a2f4a', '#a8405a')); for (const X of [70, 240, 410]) { g.poly('#ffffff0c', X - 6, 0, X + 6, 0, X + 90, 250, X - 90, 250); g.glow(X, 4, 60, '#cfe4ff', .9); } }));
      if (cheer > 0 && !calm()) for (let i = 0; i < 24; i++) g.circle(i * 21 + 5, 34 - Math.abs(Math.sin(now * 9 + i)) * 7 * cheer, 3, ['#ffd34d', '#ff8fa0', '#7fe8ff'][i % 3]);
      // opponent
      { const [u, v, k] = at(cpu.x * .85, .25, FAR + .35), j = Math.sin(now * 5) * 1.5 + (cpu.sad > 0 ? 5 : 0); x.save(); x.translate(u, v + j); const s = k / 80; x.scale(s, s); g.oval(0, 92, 40, 9, '#0006'); g.box(-26, -8, 52, 62, g.fade(-26, 0, 26, 0, '#8fa2cf', '#e9efff', '#7f91bd'), 16); g.box(-14, 4, 28, 20, '#1b2550', 7); g.circle(0, 14, 5 + Math.sin(now * 4), '#3ee6ff'); g.box(-22, -58, 44, 40, g.fade(-22, 0, 22, 0, '#a7b8e0', '#fff', '#8fa2cf'), 14); g.box(-17, -51, 34, 22, '#101a3f', 9); for (const e of [-1, 1]) if (cpu.sad > 0) g.line('#ff8fa0', 3, e * 8 - 4, -43 + e * 2, e * 8 + 4, -41 - e * 2); else g.oval(e * 8, -41, 3.6, 5, '#3ee6ff'); g.line('#a7b8e0', 3, 0, -58, 0, -70); g.circle(0, -72, 4.5, '#ff5d73'); x.restore(); }
      // table
      quad('#0007', [-1.1, -.75, -.1], [1.25, -.75, -.1], [1.25, -.75, FAR], [-1.1, -.75, FAR]); for (const [X, Z] of [[-.85, FAR - .3], [.85, FAR - .3], [-.85, .3], [.85, .3]]) { const p = at(X, -.05, Z), q = at(X, -.75, Z); g.line('#2a3358', .05 * p[2], p[0], p[1], q[0], q[1]); }
      const cpuBall = b.z > NET, ballNow = () => { const [u, v, k] = at(b.x, b.y, b.z), r = BALL * k * 1.35; if (Math.abs(b.x) < 1.02 && b.z > -.02 && b.z < FAR + .02 && b.y > 0) { const [su, sv, sk] = at(b.x, 0, b.z); g.oval(su, sv, BALL * sk * 1.4, BALL * sk * .7, '#0006'); } trail.forEach((p, i) => { const [tu, tv, tk] = at(...p); x.globalAlpha = i / trail.length * .35; g.circle(tu, tv, BALL * tk * 1.2 * i / trail.length, b.smashed ? '#ffb347' : '#fff'); }); x.globalAlpha = 1; if (b.smashed) g.glow(u, v, r * 5, '#ff9a3d', .9); g.circle(u, v, r, b.smashed ? '#ffe0a8' : '#fffdf5'); g.circle(u + r * .25, v + r * .3, r * .6, '#00000018'); if (state == 'play' && b.by == 'cpu' && b.bounces == 1 && b.z < .75 && b.y > .3) { x.strokeStyle = '#ffd34d'; x.lineWidth = 2; x.beginPath(); x.arc(u, v, r + 5 + Math.sin(now * 20) * 2, 0, TAU); x.stroke(); } };
      if (b.z > FAR + .1) ballNow(); bat(cpu.x, cpu.y, THEIRS + .02, '#2a2f45', cpu.swing, -1);
      quad('#0d3a80', [-1, -.07, 0], [1, -.07, 0], [1, 0, 0], [-1, 0, 0]); const p0 = at(0, 0, FAR)[1], p1 = at(0, 0, 0)[1]; quad(g.fade(0, p0, 0, p1, '#1a5fc0', '#2f86ee'), [-1, 0, 0], [1, 0, 0], [1, 0, FAR], [-1, 0, FAR]); for (const [l, r] of [[-1, -.97], [.97, 1], [-.006, .006]]) quad('#eaf3ff', [l, 0, 0], [r, 0, 0], [r, 0, FAR], [l, 0, FAR]); for (const [n, f] of [[0, .04], [FAR - .05, FAR]]) quad('#eaf3ff', [-1, 0, n], [1, 0, n], [1, 0, f], [-1, 0, f]);
      if (cpuBall && b.z <= FAR + .1) ballNow(); const [nl, nt] = at(-1.08, .2, NET), [nr] = at(1.08, .2, NET), nb = at(0, 0, NET)[1]; g.box(nl, nt, nr - nl, nb - nt, '#0b153a80'); x.strokeStyle = '#ffffff3a'; x.lineWidth = .7; x.beginPath(); for (let X = nl; X <= nr; X += 6) { x.moveTo(X, nt); x.lineTo(X, nb); } for (let Y = nt; Y < nb; Y += 5) { x.moveTo(nl, Y); x.lineTo(nr, Y); } x.stroke(); g.box(nl, nt - 2, nr - nl, 3.5, '#fff', 1); for (const X of [nl, nr]) g.box(X - 2, nt - 4, 4, nb - nt + 8, '#cfd8ea', 2);
      if (!cpuBall) ballNow(); x.globalAlpha = .93; bat(me.x, me.y, MINE, smash ? '#ff7a2f' : '#e0304a', me.swing, 1); x.globalAlpha = 1;
      return () => { g.box(W / 2 - 82, 6, 164, 34, '#070514d0', 10); g.text(mine, W / 2 - 24, 24, 24, '#ff8fa0'); g.text('–', W / 2, 23, 18, '#fff8'); g.text(theirs, W / 2 + 24, 24, 24, '#7fe8ff'); g.text('YOU', W / 2 - 60, 24, 10, '#fff'); g.text('CPU', W / 2 + 60, 24, 10, '#fff'); g.circle(W / 2 + (serving == 'me' ? -60 : 60), 35, 2.4, '#ffd34d'); if (rally > 3) g.chip('Rally ' + rally, W - 8, 8, '#ffd34d', 'right'); if (callT > 0) { x.globalAlpha = Math.min(1, callT * 3); g.text(call, W / 2, 160, 30, '#fff', 'center', '#0a0620'); x.globalAlpha = 1; } else if (state == 'serve' && serving == 'me') g.text('Click or press Space to serve', W / 2, 165, 15, '#ffd34d', 'center', '#0a0620'); };
    });
  };
})();
