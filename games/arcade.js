/* Snake, Brick Breaker, Star Blaster, Sky Hopper and Neon Dash */
(() => {
  'use strict';
  const { W, H, TAU, clamp, lerp, rnd, any, view, left, right, up, down, swipe, sfx, tune } = GameKit;

  /* ---------- Snake ---------- */
  Games.snake = a => {
    const g = view(a, 'Snake board'), x = g.x, C = 20, COLS = 24, ROWS = 18, DIR = { ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1], ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0] };
    let s = [[8, 9], [7, 9], [6, 9]], tail = [5, 9], d = [1, 0], turns = [], food, extra = null, t = 0, sc = 0, fast = 0, combo = 0, ghost = 0, slow = 0, eaten = 0, dead = false, bulges = [];
    const same = (p, q) => p[0] == q[0] && p[1] == q[1], free = () => { let p; do p = [R(COLS), R(ROWS)]; while (s.some(q => same(p, q)) || (food && same(p, food)) || (extra && same(p, extra.at))); return p; };
    food = [16, 9];
    const turn = k => { const m = DIR[k], from = turns[turns.length - 1] || d; if (!m || turns.length > 2 || m[0] == -from[0] && m[1] == -from[1] || same(m, from)) return; turns.push(m); };
    a.onKey = turn; swipe(g.c, turn);
    const KIND = { gold: ['#ffd34d', 9], ghost: ['#c79bff', 9], ice: ['#7fe8ff', 9] };
    const at = p => [p[0] * C + C / 2, p[1] * C + C / 2], step = () => Math.max(.072, .122 - s.length * .0011) * (slow > 0 ? 1.55 : 1);
    a.loop(dt => {
      fast -= dt; ghost -= dt; slow -= dt; if (extra && (extra.left -= dt) <= 0) extra = null; if (fast < 0) combo = 0;
      if ((t += dt) < step()) return; t = 0; d = turns.shift() || d;
      let h = [s[0][0] + d[0], s[0][1] + d[1]]; const out = h[0] < 0 || h[1] < 0 || h[0] >= COLS || h[1] >= ROWS;
      if (out && ghost > 0) h = [(h[0] + COLS) % COLS, (h[1] + ROWS) % ROWS];
      const eat = same(h, food), body = eat ? s : s.slice(0, -1);
      if (ghost <= 0 && (out || body.some(p => same(p, h)))) { dead = true; t = 1; s.forEach((p, i) => i % 2 || g.burst(...at(p), { n: 5, color: ['#3ee6b0', '#baffdf'], speed: 130, life: .9 })); g.shake(9); g.flash('#ff3355', .45); return a.finish(); }
      if (!eat) tail = s.pop(); else tail = s[s.length - 1]; s.unshift(h); bulges = bulges.map(b => b + 1).filter(b => b < s.length);
      if (eat) {
        eaten++; combo = Math.min(5, combo + 1); fast = 3.4; const n = 10 + (combo - 1) * 2; a.score(sc += n); sfx.combo(combo * 2); bulges.push(0);
        g.burst(...at(h), { n: 14, color: ['#ff5d73', '#ffd0a0'], speed: 120 }); g.say('+' + n + (combo > 1 ? ' x' + combo : ''), ...at(h), combo > 2 ? '#ffd34d' : '#fff'); food = free();
        if (eaten % 5 == 0) extra = { at: free(), kind: any(['gold', 'gold', 'ghost', 'ice']), left: 7 };
      }
      if (extra && same(h, extra.at)) {
        const [col] = KIND[extra.kind]; sfx.power(); g.ring(...at(h), col, 60); g.burst(...at(h), { n: 26, color: [col, '#fff'], speed: 190 });
        if (extra.kind == 'gold') { a.score(sc += 30); g.say('+30', ...at(h), col, 20); } else if (extra.kind == 'ghost') { ghost = 6; g.say('GHOST: pass through walls', ...at(h), col); } else { slow = 6; g.say('SLOW', ...at(h), col); } extra = null;
      }
    });
    // plays by itself for the preview clips: nearest safe step to the food
    a.bot = () => {
      if (turns.length) return; const goal = extra?.at || food, room = p => { const seen = new Set([p + '']), q = [p]; while (q.length && seen.size < s.length + 12) { const [X, Y] = q.shift(); for (const m of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const n = [X + m[0], Y + m[1]]; if (n[0] >= 0 && n[1] >= 0 && n[0] < COLS && n[1] < ROWS && !seen.has(n + '') && !s.some(b => same(b, n))) { seen.add(n + ''); q.push(n); } } } return seen.size; };
      const best = Object.entries({ w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] }).filter(([, m]) => m[0] != -d[0] || m[1] != -d[1]).map(([k, m]) => { const n = [s[0][0] + m[0], s[0][1] + m[1]], bad = n[0] < 0 || n[1] < 0 || n[0] >= COLS || n[1] >= ROWS || s.slice(0, -1).some(b => same(b, n)); return [k, bad ? 1e6 : Math.abs(n[0] - goal[0]) + Math.abs(n[1] - goal[1]) + (room(n) < s.length + 10 ? 1e3 : 0)]; }).sort((p, q) => p[1] - q[1])[0]; turn(best[0]);
    };
    const pal = () => ghost > 0 ? ['#4c3a8f', '#a98bff', '#e6dcff'] : slow > 0 ? ['#1d5f86', '#5fd4ff', '#dcf7ff'] : ['#0f5a48', '#2fd89c', '#b9ffdf'];
    g.draw((dt, time) => {
      g.put(g.still('board', W, H, () => {
        g.box(0, 0, W, H, g.fade(0, 0, W, H, '#123a3f', '#0a1f33')); for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) if ((i + j) % 2) g.box(i * C, j * C, C, C, '#ffffff0b', 4);
        for (let i = 0; i < 46; i++) { const X = rnd(W), Y = rnd(H); g.line('#5fffc21c', 1.5, X, Y, X + rnd(-3, 3), Y - rnd(4, 8)); }
        const v = g.x.createRadialGradient(W / 2, H / 2, 120, W / 2, H / 2, 330); v.addColorStop(0, '#0000'); v.addColorStop(1, '#02060fb0'); g.x.fillStyle = v; g.x.fillRect(0, 0, W, H);
      }));
      x.strokeStyle = ghost > 0 ? '#c79bff' : '#3ee6b066'; x.lineWidth = 3; x.setLineDash(ghost > 0 ? [10, 8] : []); x.lineDashOffset = -time * 40; x.beginPath(); x.roundRect(1.5, 1.5, W - 3, H - 3, 12); x.stroke(); x.setLineDash([]);
      // food
      const [fx, fy] = at(food), beat = 1 + Math.sin(time * 6) * .07; g.glow(fx, fy, 30, '#ff4d62', .5); x.save(); x.translate(fx, fy); x.scale(beat, beat);
      g.oval(0, 8, 8, 2.5, '#0006'); g.circle(-2.6, 1, 6.6, '#e0223f'); g.circle(2.6, 1, 6.6, '#ff4058'); g.oval(-3.5, -2, 2, 3, '#ffb9c2', .5); g.line('#7a4a22', 2, 0, -4, 1, -9); g.oval(4.5, -8.5, 4.4, 2.3, '#5fe06a', -.5); x.restore();
      if (extra) { const [X, Y] = at(extra.at), [col] = KIND[extra.kind], k = extra.left < 2 && Math.sin(time * 18) > 0 ? .35 : 1; x.globalAlpha = k; g.glow(X, Y, 40, col, .7); x.save(); x.translate(X, Y + Math.sin(time * 5) * 2); x.rotate(time * 1.6); g.poly(col, 0, -10, 3, -3, 10, 0, 3, 3, 0, 10, -3, 3, -10, 0, -3, -3); x.restore(); g.circle(X, Y + Math.sin(time * 5) * 2, 3, '#fff'); x.globalAlpha = 1; x.strokeStyle = col; x.lineWidth = 2; x.beginPath(); x.arc(X, Y, 14, -TAU / 4, -TAU / 4 + TAU * extra.left / 7); x.stroke(); }
      if (dead) return;
      // body: overlapping circles that slide between cells, thinner towards the tail
      const k = clamp(t / step(), 0, 1), dots = [], [dark, main, light] = pal();
      const pos = i => { const p = at(s[i]), q = at(s[i + 1] || tail); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > C * 1.5 ? p : [lerp(q[0], p[0], k), lerp(q[1], p[1], k)]; };
      const P = s.map((_, i) => pos(i));
      for (let i = P.length - 1; i > 0; i--) { const [X, Y] = P[i], [U, V] = P[i - 1], thin = clamp((P.length - i) / 5, .4, 1), fat = bulges.reduce((m, b) => Math.max(m, 1 - Math.abs(b + k - i) * .7), 0) * 3.6; if (Math.hypot(X - U, Y - V) > C * 1.6) dots.push([X, Y, 8.2 * thin, i]); else for (let j = 0; j < 4; j++) dots.push([lerp(X, U, j / 4), lerp(Y, V, j / 4), 8.2 * thin + fat, i - j / 4]); }
      x.globalAlpha = .35; for (const [X, Y, r] of dots) g.circle(X + 2, Y + 4, r, '#000'); x.globalAlpha = 1;
      for (const [X, Y, r] of dots) g.circle(X, Y, r + 1.4, dark); for (const [X, Y, r, i] of dots) g.circle(X, Y, r, Math.floor(i) % 4 < 2 ? main : dark == '#0f5a48' ? '#22b98a' : main); x.globalAlpha = .4; for (const [X, Y, r] of dots) g.circle(X - 1.5, Y - 2.4, r * .38, light); x.globalAlpha = 1;
      // head
      const [hx, hy] = P[0], near = Math.hypot(fx - hx, fy - hy) < 48, turnTo = Math.atan2(d[1], d[0]); g.glow(hx, hy, 34, main, .35); x.save(); x.translate(hx, hy); x.rotate(turnTo);
      if (Math.sin(time * 9) > .3) { g.line('#ff4d6d', 1.8, 9, 0, 17, 0, 21, -3); g.line('#ff4d6d', 1.8, 17, 0, 21, 3); }
      g.oval(2, 0, 12.4, 10.6, dark); g.oval(2, 0, 11, 9.2, main); if (near) { x.fillStyle = '#5a0f22'; x.beginPath(); x.moveTo(3, 0); x.arc(4, 0, 10, -.5, .5); x.fill(); } g.oval(-1, -4, 6, 2, '#ffffff55');
      const look = Math.atan2(fy - hy, fx - hx) - turnTo; for (const e of [-1, 1]) { g.circle(3, e * 6, 4.2, '#fff'); g.circle(3 + Math.cos(look) * 1.7, e * 6 + Math.sin(look) * 1.7, 2.2, '#0a1220'); } x.restore();
      return () => { let Y = 8; for (const [left, name, col] of [[ghost, 'Ghost', '#c79bff'], [slow, 'Slow', '#7fe8ff']]) if (left > 0) { g.bar(W / 2 - 50, Y, 100, 7, left / 6, col); Y += 11; } if (combo > 1) g.bar(W / 2 - 30, H - 12, 60, 5, fast / 3.4, '#ffd34d'); };
    });
  };

  /* ---------- Brick Breaker ---------- */
  // 1 to 3: hits needed. x: explodes. Dots are gaps.
  const WALLS = [
    ['11111111', '11x11x11', '11111111', '11111111', '11111111'], ['1.1221.1', '11211211', '.1x22x1.', '11211211', '1.1111.1'],
    ['..1221..', '.12xx21.', '1233.321', '.12xx21.', '..1221..', '1......1'], ['21212121', '1x1..1x1', '32122123', '1x1..1x1', '12121212'], ['33333333', '1x2112x1', '2.1xx1.2', '1x2112x1', '22222222', '11111111'],
  ];
  const DROP = { wide: ['#3ee6b0', '↔'], multi: ['#54c8ff', '●●'], laser: ['#ff5d73', '⚡'], slow: ['#c79bff', '◷'], life: ['#ffd34d', '♥'] };
  Games.bricks = a => {
    const g = view(a, 'Brick Breaker'), x = g.x, base = [110, 80, 58, 42][a.d], ROW = ['#ff5d73', '#ff9a4d', '#ffd34d', '#3ee6b0', '#54c8ff', '#b48bff'];
    let wall = 0, bricks = [], balls = [], drops = [], shots = [], lives = 3, sc = 0, px = W / 2, pw = base, wide = 0, laser = 0, slow = 0, gun = 0, combo = 0, wait = 0, lit = 0, intro = 0;
    const speed = () => (276 + wall * 16) * (slow > 0 ? .68 : 1), serve = () => { balls = [{ x: px, y: 326, vx: 0, vy: 0, held: 1.6, trail: [] }]; combo = 0; };
    const build = () => { bricks = WALLS[wall].flatMap((r, j) => [...r].map((c, i) => c == '.' ? null : { x: i * 59 + 6, y: j * 21 + 34, i, j, hp: +c || 1, full: +c || 1, boom: c == 'x', color: ROW[j % 6], hit: 0, drop: 0 })).filter(Boolean); drops = []; shots = []; intro = 1.6; serve(); };
    const launch = () => { if (!a.paused()) for (const b of balls) if (b.held) { b.held = 0; const t = rnd(-.45, .45); b.vx = Math.sin(t) * speed(); b.vy = -Math.cos(t) * speed(); sfx.hit(); } };
    const hurt = (b, all) => {
      if (!bricks.includes(b)) return; b.hit = 1; if (!all && --b.hp > 0) { note(320, .08, 'square', .8, 0, .6); g.burst(b.x + 26, b.y + 8, { n: 4, color: '#cfd8ea', speed: 80, size: 2 }); return; }
      bricks.splice(bricks.indexOf(b), 1); combo++; a.score(sc += 10); sfx.combo(combo); g.burst(b.x + 26, b.y + 8, { n: 11, color: [b.color, '#fff'], speed: 150, square: true, pull: 340, glow: false }); g.shake(1.6); if (combo % 5 == 0) g.say(combo + ' in a row', b.x + 26, b.y, '#ffd34d');
      if (b.boom) { boom(.3); g.shake(8); g.ring(b.x + 26, b.y + 8, '#ff9a4d', 90); g.burst(b.x + 26, b.y + 8, { n: 26, color: ['#ff9a4d', '#ffd34d', '#ff5d73'], speed: 240 }); bricks.filter(o => Math.abs(o.i - b.i) < 2 && Math.abs(o.j - b.j) < 2).forEach(o => hurt(o, true)); }
      else if (Math.random() < .15) drops.push({ x: b.x + 26, y: b.y, kind: Math.random() < .08 ? 'life' : any(['wide', 'multi', 'laser', 'slow']) });
    };
    const gain = k => { sfx.power(); g.ring(px, 338, DROP[k][0], 60); if (k == 'wide') wide = 14; if (k == 'laser') laser = 9; if (k == 'slow') slow = 9; if (k == 'life') lives = Math.min(5, lives + 1); if (k == 'multi') balls = balls.flatMap(b => b.held ? [b] : [b, ...[-.4, .4].map(t => ({ ...b, trail: [], vx: b.vx * Math.cos(t) - b.vy * Math.sin(t), vy: b.vx * Math.sin(t) + b.vy * Math.cos(t) }))]).slice(0, 12); g.say({ wide: 'WIDE PADDLE', multi: 'MULTI-BALL', laser: 'LASER', slow: 'SLOW BALL', life: 'EXTRA LIFE' }[k], px, 310, DROP[k][0]); };
    g.c.addEventListener('pointerdown', launch); a.onKey = k => (k == ' ' || k == 'ArrowUp' || k == 'w') && launch(); build();
    a.loop(dt => {
      if (left(a)) g.p.x -= 460 * dt; if (right(a)) g.p.x += 460 * dt; wide -= dt; laser -= dt; slow -= dt; intro -= dt; lit = Math.max(0, lit - dt * 4);
      pw = lerp(pw, base * (wide > 0 ? 1.55 : 1), Math.min(1, dt * 10)); g.p.x = clamp(g.p.x, pw / 2, W - pw / 2); px = g.p.x;
      if (laser > 0 && (gun -= dt) < 0) { gun = .28; for (const e of [-1, 1]) shots.push({ x: px + e * (pw / 2 - 6), y: 328 }); note(1300, .07, 'sawtooth', .4, 0, .35); }
      for (const s of shots) { s.y -= 520 * dt; const b = bricks.find(b => s.x > b.x && s.x < b.x + 54 && s.y > b.y && s.y < b.y + 18); if (b) { s.y = -99; hurt(b); } } shots = shots.filter(s => s.y > -10);
      for (const o of drops) { o.y += 115 * dt; if (o.y > 326 && o.y < 350 && Math.abs(o.x - px) < pw / 2 + 14) { gain(o.kind); o.y = 999; } } drops = drops.filter(o => o.y < H + 12);
      for (const b of balls) {
        if (b.held) { b.x = px; b.y = 326; if ((b.held -= dt) <= 0) { b.held = 1; launch(); } continue; }
        const v = Math.hypot(b.vx, b.vy) || 1, want = speed(); b.vx *= want / v; b.vy *= want / v; if (Math.abs(b.vy) < want * .3) { b.vy = want * .3 * (Math.sign(b.vy) || 1); }
        const n = Math.ceil(want * dt / 4);
        for (let i = 0; i < n; i++) {
          b.x += b.vx * dt / n; b.y += b.vy * dt / n;
          if (b.x < 6 && b.vx < 0 || b.x > W - 6 && b.vx > 0) { b.vx = -b.vx; sfx.tick(); } if (b.y < 6 && b.vy < 0) { b.vy = -b.vy; sfx.tick(); }
          if (b.vy > 0 && b.y > 331 && b.y < 346 && Math.abs(b.x - px) < pw / 2 + 6) { const t = clamp((b.x - px) / (pw / 2), -1, 1) * 1.05; b.vx = Math.sin(t) * want; b.vy = -Math.cos(t) * want; b.y = 330; combo = 0; lit = 1; sfx.hit(); g.burst(b.x, 334, { n: 5, color: '#ffd34d', speed: 90, angle: -TAU / 4, spread: 1 }); }
          const hit = bricks.find(k => { const X = clamp(b.x, k.x, k.x + 54), Y = clamp(b.y, k.y, k.y + 18); return (b.x - X) ** 2 + (b.y - Y) ** 2 < 36; });
          if (hit) { const ox = Math.min(b.x + 6 - hit.x, hit.x + 60 - b.x), oy = Math.min(b.y + 6 - hit.y, hit.y + 24 - b.y); if (ox < oy) b.vx = Math.abs(b.vx) * (b.x < hit.x + 27 ? -1 : 1); else b.vy = Math.abs(b.vy) * (b.y < hit.y + 9 ? -1 : 1); hurt(hit); }
        }
        b.trail.push([b.x, b.y]); if (b.trail.length > 14) b.trail.shift();
      }
      balls = balls.filter(b => b.y < H + 14);
      if (!bricks.length) { if (wait <= 0) { wait = 1.1; sfx.level(); g.flash('#ffd34d', .3); } balls.forEach(b => b.vy = -Math.abs(b.vy)); if ((wait -= dt) <= 0) { if (++wall == WALLS.length) { wall--; return a.end('You cleared every wall!'); } build(); } return; }
      if (!balls.length) { g.shake(8); g.flash('#ff3355', .35); if (--lives <= 0) { boom(); return a.finish(); } sfx.bad(); wide = laser = slow = 0; serve(); }
    });
    a.bot = () => { const b = balls.filter(b => b.vy > 0).sort((p, q) => q.y - p.y)[0], d = drops.find(o => o.y > 230); if (balls[0]?.held) launch(); if (b || d) { const to = b && b.y > 190 ? b.x + Math.sin(g.time * 3) * pw * .3 : d ? d.x : b.x; g.p.x += clamp(to - g.p.x, -11, 11); } };
    g.draw((dt, time) => {
      const hue = ['#2a1a6b', '#0f3f66', '#5a1a55', '#14513f', '#5a2418'][wall];
      g.put(g.still('bg' + wall, W, H, q => { g.box(0, 0, W, H, g.fade(0, 0, 0, H, hue, '#070512')); q.strokeStyle = '#ffffff0d'; q.lineWidth = 1; for (let j = 0; j < 12; j++) for (let i = 0; i < 11; i++) { const X = i * 48 + (j % 2) * 24, Y = j * 34; q.beginPath(); for (let k = 0; k < 6; k++) q.lineTo(X + Math.sin(k * TAU / 6) * 22, Y + Math.cos(k * TAU / 6) * 22); q.closePath(); q.stroke(); } }));
      for (const b of bricks) {
        b.hit = Math.max(0, b.hit - dt * 5); b.drop = Math.min(1, b.drop + dt * 3); const Y = b.y - (1 - b.drop) ** 2 * (90 + b.i * 12), hard = b.full > 1, c = b.boom ? '#ff7a2f' : hard ? ['#7d88a8', '#a7b2cf', '#cdd6ee'][b.hp - 1] : b.color;
        g.box(b.x, Y + 3, 54, 18, '#0006', 5); g.box(b.x, Y, 54, 18, c, 5); g.box(b.x, Y + 11, 54, 7, '#0000002e', 4); g.box(b.x + 3, Y + 2, 48, 4, '#ffffff66', 2);
        if (b.boom) { g.glow(b.x + 27, Y + 9, 26 + Math.sin(time * 7 + b.i) * 5, '#ffb347', .6); g.text('✸', b.x + 27, Y + 10, 15, '#fff6d8'); } if (hard && b.hp < b.full) g.line('#1a2036', 1.5, b.x + 14, Y + 1, b.x + 22, Y + 8, b.x + 17, Y + 12, b.x + 25, Y + 17); if (b.hit) { x.globalAlpha = b.hit; g.box(b.x, Y, 54, 18, '#fff', 5); x.globalAlpha = 1; }
      }
      for (const o of drops) { const [c, icon] = DROP[o.kind]; g.glow(o.x, o.y, 26, c, .6); g.box(o.x - 17, o.y - 9, 34, 18, '#0b0a1c', 9); x.strokeStyle = c; x.lineWidth = 2; x.stroke(); g.text(icon, o.x, o.y + 1, 11, c); }
      for (const s of shots) { g.glow(s.x, s.y, 14, '#ff5d73', .8); g.box(s.x - 1.5, s.y - 7, 3, 14, '#ffe0e4', 2); }
      for (const b of balls) { b.trail.forEach(([X, Y], i) => { x.globalAlpha = i / b.trail.length * .4; g.circle(X, Y, 5.5 * i / b.trail.length, slow > 0 ? '#c79bff' : '#8fe6ff'); }); x.globalAlpha = 1; g.glow(b.x, b.y, 24, slow > 0 ? '#c79bff' : '#8fe6ff', .7); g.circle(b.x, b.y, 6, '#fff'); g.circle(b.x + 1.5, b.y + 1.5, 3.6, '#cfeaff'); }
      const col = laser > 0 ? '#ff5d73' : wide > 0 ? '#3ee6b0' : '#ffc53d'; g.glow(px, 342, pw * .7, col, .35 + lit * .5); g.box(px - pw / 2, 336 + lit * 2, pw, 12, g.fade(0, 336, 0, 348, '#fff', col, '#7a4a12'), 6); g.box(px - pw / 2 + 5, 338 + lit * 2, 8, 8, '#1b1440', 4); g.box(px + pw / 2 - 13, 338 + lit * 2, 8, 8, '#1b1440', 4);
      return () => { g.chip('Wall ' + (wall + 1) + ' of ' + WALLS.length, 8, 5); for (let i = 0; i < lives; i++) g.text('♥', W - 16 - i * 18, 17, 17, '#ff5d73'); if (intro > 0) { x.globalAlpha = Math.min(1, intro * 2); g.text('WALL ' + (wall + 1), W / 2, 210, 34, '#fff', 'center', '#0a0620'); g.text('Click or press Space to launch', W / 2, 240, 13, '#ffd34d'); x.globalAlpha = 1; } };
    });
  };

  /* ---------- Star Blaster ---------- */
  Games.blast = a => {
    const g = view(a, 'Star Blaster'), x = g.x, stars = Array.from({ length: 90 }, () => ({ x: rnd(W), y: rnd(H), z: rnd(.25, 1) })), full = 3;
    let foes = [], shots = [], bad = [], drops = [], ship = { x: W / 2, y: 310, tilt: 0 }, hull = full, shield = 0, safe = 0, spread = 0, rapid = 0, fire = 0, t = 1, time = 0, sc = 0, boss = null, nextBoss = 45, kills = 0, dead = false; g.p.y = 310;
    const rock = (X, Y, r, vx = 0) => ({ kind: 'rock', x: X, y: Y, r, hp: r > 15 ? 2 : 1, vx, vy: rnd(.85, 1.15), spin: rnd(-1.6, 1.6), turn: rnd(TAU), hit: 0, shape: Array.from({ length: 10 }, (_, i) => [i * TAU / 10, rnd(.78, 1.08)]) });
    const blow = (e, big) => { boom(big ? .8 : .22); g.burst(e.x, e.y, { n: big ? 90 : 20, color: e.kind == 'rock' ? ['#ffb36b', '#d8b9a0', '#fff'] : ['#ff5d73', '#ffd34d', '#fff'], speed: big ? 320 : 170, life: big ? 1.2 : .6, pull: 0 }); g.ring(e.x, e.y, e.kind == 'rock' ? '#ffb36b' : '#ff8fa0', big ? 170 : e.r * 2.4); g.shake(big ? 14 : 3); };
    const hurt = () => { if (safe > 0 || dead) return; if (shield > 0) { shield = 0; safe = 1; sfx.hit(); g.ring(ship.x, ship.y, '#7fe8ff', 70); return; } hull--; safe = 1.6; g.flash('#ff3355', .45); g.shake(10); if (hull <= 0) { dead = true; blow({ ...ship, r: 24, kind: 'ship' }, true); a.finish(); } else sfx.bad(); };
    const kill = e => { e.gone = true; kills++; const n = { rock: 10, drone: 10, gunner: 20, boss: 200 }[e.kind]; a.score(sc += n); g.say('+' + n, e.x, e.y, n > 10 ? '#ffd34d' : '#fff', n > 100 ? 26 : 14); blow(e, e.kind == 'boss');
      if (e.kind == 'rock' && e.r > 15) for (const s of [-1, 1]) foes.push(rock(e.x + s * 8, e.y, 10, s * rnd(30, 60))); if (e.kind == 'boss') { boss = null; nextBoss = time + 50; drops.push({ x: e.x, y: e.y, kind: 'repair' }); } else if (kills % 11 == 0) drops.push({ x: e.x, y: e.y, kind: any(['spread', 'rapid', 'shield', 'nova']) }); };
    const DROPS = { spread: ['#ffd34d', '⋔'], rapid: ['#54c8ff', '»'], shield: ['#7fe8ff', '◯'], nova: ['#ff4fd8', '✸'], repair: ['#3ee6b0', '✚'] };
    a.loop(dt => {
      time += dt; safe -= dt; spread -= dt; rapid -= dt; if (left(a)) g.p.x -= 380 * dt; if (right(a)) g.p.x += 380 * dt; if (up(a)) g.p.y -= 300 * dt; if (down(a)) g.p.y += 300 * dt; g.p.x = clamp(g.p.x, 20, W - 20); g.p.y = clamp(g.p.y, 170, 334);
      const was = ship.x, k = 1 - Math.exp(-18 * dt); ship.x = lerp(ship.x, g.p.x, k); ship.y = lerp(ship.y, g.p.y, k); ship.tilt = lerp(ship.tilt, clamp((ship.x - was) / dt / 500, -1, 1), Math.min(1, dt * 10));
      if (!boss && time > nextBoss) { boss = { kind: 'boss', x: W / 2, y: -50, r: 42, hp: 34 + time * .25, vy: 0, hit: 0, gun: 2, age: 0 }; boss.full = boss.hp; foes.push(boss); g.say('WARNING', W / 2, 150, '#ff5d73', 30); tune([220, 220, 220], 'square', .22, .8); }
      if (!boss && (t -= dt) < 0) { t = Math.max(.42, 1.05 - time / 110) * [1.3, 1, .95, .9][a.d]; const X = rnd(30, W - 30), q = Math.random(); foes.push(time > 22 && q < .16 ? { kind: 'gunner', x: X, y: -24, r: 17, hp: 3, vy: .55, gun: 1.2, hit: 0 } : time > 8 && q < .45 ? { kind: 'drone', x: clamp(X, 80, W - 80), y: -20, r: 14, hp: 1, vy: 1.15, hit: 0, home: clamp(X, 80, W - 80), age: rnd(TAU) } : rock(X, -26, q > .75 ? 20 : 15)); }
      if ((fire -= dt) < 0) { fire = rapid > 0 ? .12 : .24; for (const v of spread > 0 ? [-110, 0, 110] : [0]) shots.push({ x: ship.x, y: ship.y - 22, vx: v }); note(950, .09, 'sawtooth', .25, 0, .35); }
      const fall = 118 + time * 1.6;
      for (const e of foes) {
        e.hit = Math.max(0, e.hit - dt * 7);
        if (e.kind == 'boss') { e.age += dt; e.y = Math.min(78, e.y + 50 * dt); e.x = W / 2 + Math.sin(e.age * .8) * 150; if ((e.gun -= dt) < 0) { e.gun = e.hp < e.full / 2 ? .85 : 1.3; const n = e.hp < e.full / 2 ? 7 : 5; for (let i = 0; i < n; i++) { const q = TAU / 4 + (i - (n - 1) / 2) * .3; bad.push({ x: e.x, y: e.y + 30, vx: Math.cos(q) * 150, vy: Math.sin(q) * 150 }); } note(170, .2, 'square', .6, 0, .6); } }
        else { e.y += fall * e.vy * dt; if (e.vx) { e.x += e.vx * dt; if (e.x < 14 || e.x > W - 14) e.vx = -e.vx; } if (e.spin) e.turn += e.spin * dt; if (e.kind == 'drone') { e.age += dt * 2.6; e.x = e.home + Math.sin(e.age) * 55; } if (e.kind == 'gunner' && e.y > 20 && e.y < 230 && (e.gun -= dt) < 0) { e.gun = 1.7; const q = Math.atan2(ship.y - e.y, ship.x - e.x); bad.push({ x: e.x, y: e.y + 14, vx: Math.cos(q) * 170, vy: Math.sin(q) * 170 }); note(300, .1, 'square', .6, 0, .4); } }
        for (const s of shots) if (!e.gone && !s.gone && Math.hypot(s.x - e.x, s.y - e.y) < e.r + 5) { s.gone = true; e.hit = 1; g.burst(s.x, s.y, { n: 3, color: '#9ff3ff', speed: 90, size: 2, pull: 0 }); if (--e.hp <= 0) kill(e); }
        if (!e.gone && Math.hypot(e.x - ship.x, e.y - ship.y) < e.r + 13) { if (e.kind != 'boss') { e.gone = true; blow(e); } hurt(); } else if (!e.gone && e.y > H + 24) { e.gone = true; if (e.r > 11) { g.say('One got past!', e.x, H - 24, '#ff8fa0'); hurt(); } }
      }
      for (const s of shots) { s.y -= 520 * dt; s.x += s.vx * dt; } for (const b of bad) { b.x += b.vx * dt; b.y += b.vy * dt; if (Math.hypot(b.x - ship.x, b.y - ship.y) < 14) { b.y = 999; hurt(); } }
      for (const o of drops) { o.y += 75 * dt; if (Math.hypot(o.x - ship.x, o.y - ship.y) < 28) { sfx.power(); g.ring(ship.x, ship.y, DROPS[o.kind][0], 70); if (o.kind == 'spread') spread = 9; if (o.kind == 'rapid') rapid = 9; if (o.kind == 'shield') shield = 1; if (o.kind == 'repair') hull = Math.min(full, hull + 1); if (o.kind == 'nova') { g.flash('#ff4fd8', .5); g.ring(ship.x, ship.y, '#ff4fd8', 420, .7); bad = []; foes.filter(e => e.kind != 'boss' && e.y > -10).forEach(kill); if (boss) { boss.hp -= 10; if (boss.hp <= 0) kill(boss); } } g.say({ spread: 'TRIPLE SHOT', rapid: 'RAPID FIRE', shield: 'SHIELD', nova: 'NOVA', repair: 'REPAIR' }[o.kind], o.x, o.y - 12, DROPS[o.kind][0]); o.y = 999; } }
      foes = foes.filter(e => !e.gone); shots = shots.filter(s => !s.gone && s.y > -10); bad = bad.filter(b => b.y < H + 10 && b.x > -10 && b.x < W + 10 && b.y > -20); drops = drops.filter(o => o.y < H + 14);
    });
    a.bot = () => {
      const threat = bad.filter(b => b.y < ship.y && Math.abs(b.x + b.vx * .3 - ship.x) < 34 && ship.y - b.y < 90)[0], goal = drops.find(o => o.y > 120) || foes.filter(e => e.y > -5 && e.y < ship.y - 45 && e.r > 11).sort((p, q) => q.y - p.y)[0] || foes[0];
      const X = threat ? ship.x + (threat.x > ship.x ? -60 : 60) : goal ? goal.x + (goal.vx || 0) * .3 : W / 2; a.keys.a = g.p.x > X + 8; a.keys.d = g.p.x < X - 8; g.p.y = 300 + Math.sin(g.time * 1.3) * 18;
    };
    g.draw((dt, now) => {
      g.put(g.still('sky', W, H, () => { g.box(0, 0, W, H, g.fade(0, 0, 0, H, '#0a0724', '#04030d')); for (const [X, Y, r, c] of [[90, 90, 190, '#6b2fb0'], [390, 210, 210, '#154a8f'], [250, 330, 170, '#7a1f5c']]) g.glow(X, Y, r, c, .5); }));
      const drift = now * 5 % 460; g.circle(392, 70 + drift, 34, '#2b3f7a'); g.circle(384, 62 + drift, 30, '#4a69b8'); g.oval(392, 72 + drift, 56, 9, '#9fb8ff38', -.3);
      for (const s of stars) { s.y += (16 + 150 * s.z * s.z) * dt; if (s.y > H) { s.y = -4; s.x = rnd(W); } x.globalAlpha = .3 + s.z * .7; g.box(s.x, s.y, s.z * 1.8, s.z * 1.8 + s.z * s.z * 7, '#fff'); } x.globalAlpha = 1;
      for (const o of drops) { const [c, i] = DROPS[o.kind]; g.glow(o.x, o.y, 34, c, .7); g.circle(o.x, o.y, 12, '#0b0a1c'); x.strokeStyle = c; x.lineWidth = 2.5; x.stroke(); g.text(i, o.x, o.y + 1, 14, c); }
      for (const e of foes) {
        x.save(); x.translate(e.x, e.y);
        if (e.kind == 'rock') { x.rotate(e.turn); g.poly('#4a3d38', ...e.shape.flatMap(([t, k]) => [Math.cos(t) * e.r * k * 1.08, Math.sin(t) * e.r * k * 1.08])); g.poly('#9a8577', ...e.shape.flatMap(([t, k]) => [Math.cos(t) * e.r * k * .92 - 1, Math.sin(t) * e.r * k * .92 - 1.5])); g.circle(-e.r * .3, -e.r * .2, e.r * .24, '#5e5047'); g.circle(e.r * .36, e.r * .3, e.r * .17, '#5e5047'); g.circle(e.r * .2, -e.r * .45, e.r * .12, '#c2ab9b'); }
        if (e.kind == 'drone') { g.glow(0, 0, 32, '#c03bff', .5); g.poly('#5b2a94', -18, -6, 0, -13, 18, -6, 9, 12, 0, 5, -9, 12); g.poly('#9a5be0', -10, -6, 0, -11, 10, -6, 0, 6); g.circle(0, -3, 4, '#ff7ae0'); g.circle(0, -3, 2, '#fff'); }
        if (e.kind == 'gunner') { g.glow(0, 0, 38, '#ff5d73', .45); g.box(-19, -8, 38, 14, '#7a1f35', 7); g.box(-12, -14, 24, 24, '#c23a52', 8); g.box(-3, 6, 6, 13, '#e6c1c8', 2); g.circle(0, -3, 5, '#ffd34d'); }
        if (e.kind == 'boss') { g.glow(0, 0, 100, '#ff3d68', .5); g.poly('#3a1030', -64, -8, -30, -30, 30, -30, 64, -8, 44, 22, 16, 14, 0, 36, -16, 14, -44, 22); g.poly('#8f2348', -46, -8, -22, -24, 22, -24, 46, -8, 20, 8, 0, 24, -20, 8); for (const s of [-1, 1]) { g.circle(s * 34, 2, 8, '#1b0a1c'); g.circle(s * 34, 2, 4, '#ffb347'); } g.circle(0, -4, 12, '#1b0a1c'); g.circle(Math.sin(now * 3) * 3, -3, 7, '#ff3d68'); g.circle(0, -5, 3, '#fff'); }
        if (e.hit) { x.globalAlpha = e.hit * .7; g.circle(0, 0, e.r, '#fff'); } x.restore();
      }
      for (const s of shots) { g.glow(s.x, s.y, 13, '#54e0ff', .8); g.box(s.x - 1.6, s.y - 8, 3.2, 15, '#e8fdff', 2); } for (const b of bad) { g.glow(b.x, b.y, 17, '#ff3d68', .9); g.circle(b.x, b.y, 4, '#ffd9df'); }
      if (!dead && (safe <= 0 || Math.sin(now * 40) > -.2)) {
        x.save(); x.translate(ship.x, ship.y); x.rotate(ship.tilt * .25); x.scale(1 - Math.abs(ship.tilt) * .22, 1); const f = 14 + Math.sin(now * 60) * 4; g.glow(0, 24, 26, '#ff9d2e', .8); g.poly('#ff9d2e', -7, 16, 0, 16 + f, 7, 16); g.poly('#fff1c2', -3.5, 16, 0, 16 + f * .55, 3.5, 16);
        for (const s of [-1, 1]) { g.poly('#24539c', s * 6, -3, s * 26, 17, s * 8, 14); g.poly('#4f93ea', s * 6, -3, s * 21, 12, s * 8, 9); g.box(s * 23 - 2, 6, 4, 13, '#ff3d68', 2); } g.poly('#aebcdf', 0, -26, 9, -6, 10, 17, -10, 17, -9, -6); g.poly('#f3f7ff', 0, -26, 4, -6, 4, 17, -9, 17, -8, -6); g.poly('#1c8fd0', 0, -14, 5, -3, 0, 5, -5, -3); g.poly('#b8efff', -1, -11, 1, -4, -3, -3); x.restore();
        if (shield) { g.glow(ship.x, ship.y, 46, '#7fe8ff', .35); x.strokeStyle = '#7fe8ff'; x.globalAlpha = .6 + Math.sin(now * 6) * .2; x.lineWidth = 2; x.beginPath(); x.arc(ship.x, ship.y, 31, 0, TAU); x.stroke(); x.globalAlpha = 1; }
      }
      return () => { for (let i = 0; i < full; i++) g.poly(i < hull ? '#3ee6b0' : '#ffffff26', 12 + i * 18, 10, 26 + i * 18, 10, 23 + i * 18, 22, 9 + i * 18, 22); let Y = 28; for (const [left, c] of [[spread, '#ffd34d'], [rapid, '#54c8ff']]) if (left > 0) { g.bar(10, Y, 52, 5, left / 9, c); Y += 9; } if (boss) { g.bar(W / 2 - 100, 10, 200, 9, boss.hp / boss.full, '#ff3d68'); } };
    });
  };

  /* ---------- Sky Hopper ---------- */
  Games.flap = a => {
    const g = view(a, 'Sky Hopper'), x = g.x, gap = [170, 135, 115, 96][a.d], SKY = [['#4fb7ff', '#d6f3ff', '#6fcf6a'], ['#ff8a5c', '#ffe0a3', '#b98a4a'], ['#2a1a5e', '#b0528f', '#4a4a7a'], ['#070a2b', '#28408a', '#22305e']];
    let y = 170, v = 0, t = .6, gates = [], things = [], sc = 0, passed = 0, wing = 0, shield = 0, safe = 0, far = 0, dead = false, coins = 0;
    const flapUp = () => { if (a.paused()) return; v = -270; wing = 1; note(420, .09, 'sine', 1.7, 0, .8); g.burst(92, y + 9, { n: 4, color: '#fff', speed: 60, size: 2.5, glow: false, life: .4 }); };
    g.c.addEventListener('pointerdown', flapUp); a.onKey = k => (k == ' ' || k == 'ArrowUp' || k == 'w') && flapUp();
    const speed = () => Math.min(215, 150 + passed * 1.5);
    const hit = () => { if (safe > 0) return false; if (shield) { shield = 0; safe = 1.3; v = Math.min(v, -160); sfx.hit(); g.ring(110, y, '#7fe8ff', 60); g.shake(6); return false; } dead = true; g.shake(12); g.flash('#fff', .8); g.burst(110, y, { n: 34, color: ['#ffd34d', '#fff', '#ff9a4d'], speed: 220, life: 1 }); a.finish(); return true; };
    a.loop(dt => {
      v += 800 * dt; y += v * dt; safe -= dt; far += speed() * dt; if ((t -= dt * speed() / 150) < 0) { t = 1.6; const h = rnd(44, H - gap - 74), moves = passed > 5 && Math.random() < Math.min(.7, passed / 30); gates.push({ x: 510, h, home: h, amp: moves ? rnd(16, 34) : 0, age: rnd(TAU) }); const q = Math.random(); things.push(q < .1 && !shield ? { x: 625, y: rnd(90, 230), shield: 1 } : { x: 625, y: rnd(70, 260) }); if (q > .5) things.push({ x: 535, gate: gates[gates.length - 1] }); }
      for (const o of gates) { o.x -= speed() * dt; o.age += dt; if (o.amp) o.h = clamp(o.home + Math.sin(o.age * 1.7) * o.amp, 26, H - gap - 46); if (o.x < 121 && o.x + 52 > 99 && (y - 10 < o.h || y + 10 > o.h + gap) && hit()) return; if (!o.ok && o.x + 52 < 99) { o.ok = 1; passed++; a.score(sc += 10); sfx.combo(passed % 12); if (passed % 10 == 0) { g.say(passed + ' gates!', W / 2, 110, '#ffd34d', 24); sfx.level(); } } }
      for (const c of things) { c.x -= speed() * dt; if (c.gate) c.y = c.gate.h + gap / 2; if (!c.got && Math.hypot(c.x - 110, c.y - y) < 25) { c.got = 1; if (c.shield) { shield = 1; sfx.power(); g.say('SHIELD', 110, y - 20, '#7fe8ff'); } else { a.score(sc += 5); coins++; sfx.coin(); g.say('+5', c.x, c.y - 10, '#ffd34d'); } g.burst(c.x, c.y, { n: 10, color: c.shield ? '#7fe8ff' : '#ffd34d', speed: 110 }); } }
      gates = gates.filter(o => o.x > -60); things = things.filter(c => c.x > -20 && !c.got); if (y < 8) { y = 8; v = Math.max(0, v); } if (y > 318) { if (shield || safe > 0) { y = 318; v = -280; if (shield) hit(); } else hit(); }
    });
    a.bot = () => { const o = gates.find(o => o.x + 52 > 96), aimAt = o && o.x < 330 ? o.h + gap / 2 + 14 : 185; if (y + v * .05 > aimAt && v > -40) flapUp(); };
    const hills = (key, h, c, rough) => g.still(key, W * 2, 140, q => { q.fillStyle = c; q.beginPath(); q.moveTo(0, 140); for (let i = 0; i <= W * 2; i += 6) q.lineTo(i, 140 - h * (.55 + .3 * Math.sin(i / (W * 2) * TAU * rough) + .15 * Math.sin(i / (W * 2) * TAU * rough * 3 + 1))); q.lineTo(W * 2, 140); q.fill(); });
    const scroll = (s, Y, k) => { const o = far * k % (W * 2); g.put(s, -o, Y); g.put(s, W * 2 - o, Y); };
    g.draw((dt, now) => {
      const stage = passed / 12, i = Math.floor(stage) % 4, mix = clamp((stage % 1 - .75) * 4, 0, 1); for (const [k, al] of [[i, 1], [(i + 1) % 4, mix]]) if (al > 0) { x.globalAlpha = al; g.put(g.still('sky' + k, W, H, () => { g.box(0, 0, W, H, g.fade(0, 0, 0, 300, SKY[k][0], SKY[k][1])); if (k > 1) for (let j = 0; j < 60; j++) g.circle(rnd(W), rnd(190), rnd(.5, 1.4), '#fff'); g.glow(360, 86, 90, k > 1 ? '#cfe0ff' : '#fff2b0', .8); g.circle(360, 86, 26, k > 1 ? '#eef3ff' : '#fff6cf'); if (k > 1) g.circle(370, 80, 22, SKY[k][0]); })); } x.globalAlpha = 1;
      for (let j = 0; j < 6; j++) { const X = ((j * 103 - far * (.1 + j % 3 * .05)) % 600 + 600) % 600 - 70, Y = 40 + j * 47 % 120; x.globalAlpha = i > 1 ? .22 : .75; g.oval(X, Y, 34, 11, '#fff'); g.circle(X - 10, Y - 7, 13, '#fff'); g.circle(X + 10, Y - 9, 16, '#fff'); x.globalAlpha = 1; }
      x.globalAlpha = .55; scroll(hills('h1', 130, '#5470a8', 2), 200, .18); x.globalAlpha = .8; scroll(hills('h2', 90, '#3d7f7a', 3), 210, .35); x.globalAlpha = 1;
      for (const o of gates) for (const top of [1, 0]) { const Y = top ? -10 : o.h + gap, h = top ? o.h + 10 : H - Y, lip = top ? o.h - 18 : Y; g.box(o.x + 4, Y, 44, h, g.fade(o.x, 0, o.x + 50, 0, '#0e8f6a', '#5ff0bd', '#17b083', '#0a5f49')); g.box(o.x - 2, lip, 56, 18, g.fade(o.x, 0, o.x + 52, 0, '#0e8f6a', '#a5ffe0', '#1fc694', '#0a5f49'), 5); g.box(o.x + 4, top ? lip - 4 : lip + 18, 44, 4, '#0004'); if (o.amp) g.circle(o.x + 26, lip + 9, 4, '#ffd34d'); }
      for (const c of things) { if (c.shield) { g.glow(c.x, c.y, 32, '#7fe8ff', .7); g.circle(c.x, c.y, 11, '#7fe8ff66'); x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); g.text('◈', c.x, c.y + 1, 13); } else { const w = Math.abs(Math.cos(now * 4 + c.x * .01)) * 9 + 1; g.glow(c.x, c.y, 22, '#ffd34d', .5); g.oval(c.x, c.y, w, 10, '#c98a1e'); g.oval(c.x, c.y, w * .78, 8, '#ffd95e'); g.oval(c.x, c.y, w * .3, 5, '#fff3bf'); } }
      const ground = SKY[i][2]; g.box(0, 332, W, 28, ground); g.box(0, 332, W, 5, '#ffffff40'); for (let j = 0; j < 14; j++) { const X = ((j * 40 - far) % 560 + 560) % 560 - 40; g.poly('#00000022', X, 337, X + 20, 337, X + 8, 360, X - 12, 360); }
      if (!dead) { // bird
        wing = Math.max(0, wing - dt * 3.2); x.save(); x.translate(110, y); x.rotate(clamp(v / 520, -.45, 1)); if (safe > 0 && Math.sin(now * 40) > 0) x.globalAlpha = .4; g.poly('#e07a1f', -13, -2, -25, -7, -22, 1, -26, 6, -13, 5); g.oval(0, 0, 15, 12.5, '#b86a12'); g.oval(0, -.8, 14, 11.5, '#ffc53d'); g.oval(3, 5, 8, 5.5, '#fff0c0');
        const f = Math.sin(wing * Math.PI) * 1.3 - .25; x.save(); x.translate(-3, 0); x.rotate(f); g.oval(-6, 2, 9.5, 5.5, '#e8921c'); g.oval(-6, 1, 7.5, 3.8, '#ffe08a'); x.restore(); g.circle(7, -5, 5, '#fff'); g.circle(8.7, -5, 2.5, '#111'); g.circle(9.4, -6, .9, '#fff'); g.poly('#ff6a2b', 12, -2, 23, 1.5, 12, 5); g.line('#b8431a', 1, 13, 1.6, 20, 1.6); x.restore(); if (shield) { g.glow(110, y, 34, '#7fe8ff', .4); x.strokeStyle = '#d5f8ff'; x.lineWidth = 2; x.beginPath(); x.arc(110, y, 22, 0, TAU); x.stroke(); } }
      return () => { g.text(passed, W / 2, 40, 40, '#fff', 'center', '#1b2a55'); };
    });
  };

  /* ---------- Neon Dash ---------- */
  Games.runner = a => {
    const g = view(a, 'Neon Dash'), x = g.x, FLOOR = 300;
    let y = 0, v = 0, jumps = 0, duck = 0, t = 1, things = [], coins = [], time = 0, land = 0, extra = 0, shield = 0, safe = 0, far = 0, dead = false, got = 0;
    const jump = () => { if (a.paused() || jumps > 1) return; v = jumps ? 440 : 490; if (jumps) { g.ring(72, FLOOR - y, '#3ee6ff', 28); g.burst(72, FLOOR - y, { n: 8, color: '#3ee6ff', speed: 100, angle: TAU / 4, spread: 1 }); } note(jumps ? 520 : 380, .12, 'square', 1.8, 0, .6); jumps++; duck = 0; }, slide = () => { if (a.paused()) return; duck = .55; if (y > 0) v = Math.min(v, -700); };
    g.c.addEventListener('pointerdown', jump); swipe(g.c, k => k == 's' && slide(), 26); a.onKey = k => { if (k == ' ' || k == 'ArrowUp' || k == 'w') { if (!held) jump(); held = true; } if (k == 'ArrowDown' || k == 's') slide(); }; let held = false;
    const speed = () => Math.min(500, 220 + time * 4);
    const spawn = () => { const q = Math.random(), far = speed() > 260; let gapT = 0;
      if (time > 9 && q < .24) things.push({ k: 'drone', x: 510, w: 34, lo: 36, hi: 64 }); else if (time > 14 && q < .4) things.push({ k: 'wall', x: 510, w: 24, lo: 0, hi: 92 }); else if (far && q < .58) { for (let i = 0; i < 3; i++) things.push({ k: 'spike', x: 510 + i * 20, w: 18, lo: 0, hi: 26 }); gapT = .15; } else things.push({ k: 'crate', x: 510, w: 26, lo: 0, hi: 26 + R(34) });
      const o = things[things.length - 1], arc = o.k != 'drone'; if (Math.random() < .55) for (let i = 0; i < 5; i++) coins.push({ x: 470 + i * 24, y: arc ? 50 + Math.sin((i + .5) / 5 * Math.PI) * (o.hi > 80 ? 90 : 55) : 16 }); else if (Math.random() < .09 && !shield) coins.push({ x: 640, y: 60, shield: 1 }); return gapT; };
    a.loop(dt => {
      time += dt; if (!(a.keys[' '] || up(a))) held = false; duck -= dt; safe -= dt; if (down(a) && !y) duck = Math.max(duck, .08); far += speed() * dt; v -= 1400 * dt; const air = y > 0; y = Math.max(0, y + v * dt); if (!y) { if (air) { land = .25; note(120, .1, 'sine', .6); g.burst(72, FLOOR, { n: 7, color: '#b78bff', speed: 90, angle: -TAU / 4, spread: 1.3 }); } v = 0; jumps = 0; } else if (!jumps) jumps = 1; land = Math.max(0, land - dt);
      if ((t -= dt) < 0) t = (1 + Math.random() * .8) * [1.2, 1, .85, .72][a.d] + spawn(); const tall = duck > 0 ? 28 : 54;
      for (const o of things) { o.x -= speed() * dt; if (o.x < 83 && o.x + o.w > 61 && y < o.hi - 2 && y + tall > o.lo && safe <= 0) { if (shield) { shield = 0; safe = 1.2; g.shake(7); g.ring(72, FLOOR - y - 25, '#7fe8ff', 70); sfx.hit(); } else { dead = true; g.shake(12); g.flash('#ff4fd8', .6); g.burst(72, FLOOR - y - 26, { n: 46, color: ['#3ee6ff', '#ff4fd8', '#ffd34d'], speed: 260, life: 1.1, square: true }); return a.finish(); } } if (!o.ok && o.x + o.w < 58) { o.ok = 1; if (o.hi - y > -14 && o.k != 'drone' && y > 0) { extra += 3; g.say('Close! +3', 72, FLOOR - y - 60, '#3ee6ff', 12); } } }
      for (const c of coins) { c.x -= speed() * dt; if (Math.abs(c.x - 72) < 22 && c.y > y - 12 && c.y < y + tall + 14) { c.x = -99; if (c.shield) { shield = 1; sfx.power(); g.say('SHIELD', 72, FLOOR - y - 60, '#7fe8ff'); } else { extra += 5; got++; sfx.coin(); g.burst(72, FLOOR - c.y, { n: 6, color: '#ffd34d', speed: 90 }); } } }
      things = things.filter(o => o.x > -40); coins = coins.filter(c => c.x > -20); a.score((time * 10 | 0) + extra);
    });
    a.bot = () => { const o = things.find(o => o.x + o.w > 58); if (!o) return; const near = (o.x - 83) / speed(); if (o.k == 'drone') { if (near < .12 && !y) slide(); } else if (near < (o.hi > 80 ? .3 : .2) && near > 0 && !y) jump(); else if (o.hi > 80 && y > 60 && v < 120 && jumps == 1) jump(); };
    const city = (key, h, c, light, seed) => g.still(key, W * 2, 200, () => { let X = 0, i = seed; while (X < W * 2) { const w = 26 + (i * 37 % 34), tall = h * (.45 + (i * 53 % 100) / 180); g.box(X, 200 - tall, Math.min(w, W * 2 - X), tall, c); for (let Y = 206 - tall; Y < 194; Y += 10) for (let k = X + 5; k < X + w - 6; k += 8) if ((k * 7 + Y * 13 + i * 31 | 0) % 5 < 2) g.box(k, Y, 3.4, 4.5, light); X += w + (i++ % 3) * 4; } });
    const scroll = (s, Y, k) => { const o = far * k % (W * 2); g.put(s, -o, Y); g.put(s, W * 2 - o, Y); };
    g.draw((dt, now) => {
      g.put(g.still('dusk', W, H, q => { g.box(0, 0, W, H, g.fade(0, 0, 0, 300, '#12063a', '#5a1a7a', '#ff5f8f')); for (let j = 0; j < 50; j++) g.circle(rnd(W), rnd(150), rnd(.4, 1.3), '#ffffffb0'); g.glow(330, 160, 150, '#ff7ab0', .8); q.save(); q.beginPath(); for (let j = 0; j < 9; j++) q.rect(240, 78 + j * 20 - j * j * .3, 180, 17 - j * 1.3); q.clip(); g.circle(330, 160, 74, g.fade(0, 86, 0, 234, '#ffe36b', '#ff4f9a')); q.restore(); }));
      x.globalAlpha = .75; scroll(city('c1', 150, '#3a1560', '#ff9ad055', 3), 100, .1); x.globalAlpha = 1; scroll(city('c2', 110, '#1c0a3d', '#5fe9ff90', 8), 100, .28);
      g.box(0, FLOOR, W, 60, g.fade(0, FLOOR, 0, H, '#2b0f5c', '#0a0420')); x.save(); x.beginPath(); x.rect(0, FLOOR, W, 60); x.clip(); x.globalAlpha = .55; for (let j = -14; j < 15; j++) g.line('#ff4fd8', 1, W / 2 + j * 34 - far % 34, FLOOR, W / 2 + (j * 34 - far % 34) * 3.2, H); for (let j = 0; j < 6; j++) g.line('#ff4fd8', 1, 0, FLOOR + j * j * 2.2 + 2, W, FLOOR + j * j * 2.2 + 2); x.restore(); g.glow(W / 2, FLOOR, 240, '#3ee6ff', .12); g.box(0, FLOOR - 1.5, W, 3, '#3ee6ff');
      if (speed() > 300 && !calm()) for (let j = 0; j < 7; j++) { const X = W - (far * 2.2 + j * 131) % (W + 160); x.globalAlpha = .25; g.box(X, 70 + j * 31 % 200, 70, 1.5, '#fff'); x.globalAlpha = 1; }
      for (const o of things) {
        const Y = FLOOR - o.hi, h = o.hi - o.lo; if (o.k == 'crate') { g.glow(o.x + 13, Y + h / 2, 34, '#ff4f7a', .4); g.box(o.x, Y, o.w, h, g.fade(0, Y, 0, FLOOR, '#ff7a9a', '#8f1f4a'), 4); x.strokeStyle = '#ffc3d2'; x.lineWidth = 1.5; x.strokeRect(o.x + 4, Y + 4, o.w - 8, h - 8); g.line('#ffc3d2', 1.5, o.x + 4, Y + 4, o.x + o.w - 4, Y + h - 4); }
        if (o.k == 'spike') { g.glow(o.x + 9, FLOOR - 9, 20, '#ffb347', .45); g.poly('#ff8a3d', o.x - 1, FLOOR, o.x + 9, Y, o.x + 19, FLOOR); g.poly('#ffe0a3', o.x + 5, FLOOR, o.x + 9, Y + 4, o.x + 10, FLOOR); }
        if (o.k == 'wall') { g.glow(o.x + 12, Y + 40, 60, '#a45bff', .45); g.box(o.x, Y, o.w, h, g.fade(o.x, 0, o.x + o.w, 0, '#4a1f9a', '#b07aff', '#4a1f9a'), 5); for (let j = 0; j < 4; j++) g.poly('#ffd34d', o.x + 4, Y + 18 + j * 21, o.x + 12, Y + 10 + j * 21, o.x + 20, Y + 18 + j * 21, o.x + 20, Y + 22 + j * 21, o.x + 12, Y + 14 + j * 21, o.x + 4, Y + 22 + j * 21); }
        if (o.k == 'drone') { const b = Math.sin(now * 8) * 2; g.glow(o.x + 17, Y + 14 + b, 36, '#ff3d68', .6); g.box(o.x, Y + 6 + b, 34, 14, '#2a2f4a', 7); g.box(o.x + 4, Y + 8 + b, 26, 4, '#6b76a8', 2); g.circle(o.x + 8, Y + 15 + b, 3.6, '#ff3d68'); g.circle(o.x + 8, Y + 15 + b, 1.6, '#fff'); for (const e of [6, 28]) g.oval(o.x + e, Y + 3 + b, 9 * Math.abs(Math.sin(now * 50 + e)) + 2, 1.6, '#cfe6ff'); g.poly('#ff3d6822', o.x + 8, Y + 18 + b, o.x - 14, FLOOR, o.x + 12, FLOOR); }
      }
      for (const c of coins) { const Y = FLOOR - c.y; if (c.shield) { g.glow(c.x, Y, 34, '#7fe8ff', .8); g.circle(c.x, Y, 11, '#0d3a55'); x.strokeStyle = '#7fe8ff'; x.lineWidth = 2; x.stroke(); g.text('◈', c.x, Y + 1, 13, '#d5f8ff'); } else { const w = Math.abs(Math.cos(now * 5 + c.x * .02)) * 7 + 1; g.glow(c.x, Y, 18, '#ffd34d', .5); g.oval(c.x, Y, w, 8, '#ffd34d'); g.oval(c.x, Y, w * .5, 5, '#fff3bf'); } }
      if (!dead) { if (!calm()) for (let j = 1; j < 4; j++) { x.globalAlpha = .1; g.box(62 - j * 13, FLOOR - y - (duck > 0 ? 22 : 46), 12, duck > 0 ? 18 : 40, j % 2 ? '#3ee6ff' : '#ff4fd8', 6); } x.globalAlpha = safe > 0 && Math.sin(now * 40) > 0 ? .4 : 1; g.oval(72, FLOOR + 3, clamp(18 - y / 10, 6, 18), 3, '#0008'); x.save(); if (duck > 0 && !y) { x.translate(72, FLOOR); x.rotate(-.5); x.scale(1.05, .6); x.translate(-72, -FLOOR); } dasher(x, y, time, land); x.restore(); x.globalAlpha = 1; if (shield) { g.glow(72, FLOOR - y - 26, 50, '#7fe8ff', .35); x.strokeStyle = '#7fe8ff'; x.lineWidth = 2; x.beginPath(); x.ellipse(72, FLOOR - y - 26, 24, 35, 0, 0, TAU); x.stroke(); } }
      return () => { g.chip((far / 40 | 0) + ' m', 8, 8); g.chip('● ' + got, W - 8, 8, '#ffd34d', 'right'); };
    });
  };
})();
