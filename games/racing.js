/* Traffic Dodge, seen from above */
(() => {
  'use strict';
  const { W, H, TAU, clamp, lerp, rnd, any, view, left, right, up, down, sfx } = GameKit;
  const PAINT = ['#ff5d73', '#54c8ff', '#ffc53d', '#3ee6b0', '#c79bff', '#f4f4ff', '#ff9a4d', '#3d4a6b'];

  /* ---------- Traffic Dodger, seen from above ---------- */
  const KINDS = { car: [30, 54], sport: [30, 52], van: [33, 64], truck: [38, 104], bike: [16, 40], police: [30, 54] };
  function topCar(g, X, Y, kind, color, now, o = {}) {
    const x = g.x, [w, h] = KINDS[kind], l = -w / 2, t = -h / 2; x.save(); x.translate(X, Y); x.rotate(o.tilt || 0); g.box(l + 4, t + 6, w, h, '#0007', 9);
    if (kind == 'bike') { g.box(-3, t, 6, h, '#101018', 3); g.box(-6, -9, 12, 22, color, 6); g.line('#cfd6e6', 2.5, -9, -9, 9, -9); g.circle(0, 0, 6.5, '#20243a'); g.circle(0, -1, 4.4, color); }
    else {
      for (const e of [-1, 1]) for (const f of [-1, 1]) g.box(e * (w / 2) - 3, f * h * .3 - 6, 6, 12, '#0b0b12', 2);
      if (kind == 'truck') { g.box(l + 2, t, w - 4, 24, color, 6); g.box(l + 6, t + 6, w - 12, 8, '#17243f', 3); g.box(l, t + 27, w, h - 27, '#dfe4ef', 3); g.box(l + 3, t + 30, w - 6, h - 33, '#c3cad9', 2); for (let j = 0; j < 5; j++) g.box(l + 3, t + 36 + j * 13, w - 6, 2, '#a7b0c4'); }
      else {
        g.box(l, t, w, h, g.fade(l, 0, -l, 0, color, '#fff', color), 9); x.globalAlpha = .82; g.box(l, t, w, h, color, 9); x.globalAlpha = 1; g.box(l + 4, t + h * .27, w - 8, h * .15, '#14223c', 4); g.box(l + 5, t + h * .4, w - 10, h * .26, color, 3); g.box(l + 5, t + h * .4, w - 10, h * .26, '#ffffff30', 3); g.box(l + 5, t + h * .68, w - 10, h * .11, '#14223c', 3); g.box(l + 6, t + h * .29, 5, h * .1, '#7fb6e855', 2);
        if (kind == 'sport') { g.box(-5, t + 1, 3, h - 2, '#fff', 1); g.box(2, t + 1, 3, h - 2, '#fff', 1); g.box(l - 1, -t - 7, w + 2, 5, '#15151f', 2); } if (kind == 'van') for (const e of [-6, 4]) g.box(e, t + h * .42, 2, h * .24, '#0004'); if (kind == 'police') { const on = Math.sin(now * 14) > 0; g.box(-9, -3, 9, 5, on ? '#ff3355' : '#661526', 2); g.box(0, -3, 9, 5, on ? '#1b3a80' : '#4f8dff', 2); g.glow(on ? -5 : 5, 0, 34, on ? '#ff3355' : '#4f8dff', .7); }
      }
      for (const e of [-1, 1]) { g.box(e * (w / 2 - 6) - 4, t + 1, 8, 4, '#fff6c8', 2); g.box(e * (w / 2 - 6) - 4, -t - 5, 8, 4, o.brake ? '#ff2244' : '#a3172f', 2); if (o.brake) g.glow(e * (w / 2 - 6), -t - 3, 13, '#ff2244', .8); }
      if (o.blink && Math.sin(now * 16) > 0) for (const f of [t + 4, -t - 5]) { g.glow(o.blink * (w / 2), f, 15, '#ffb300', 1); g.circle(o.blink * (w / 2 - 1), f, 3, '#ffd34d'); }
    } x.restore();
  }
  Games.traffic = a => {
    const g = view(a, 'Traffic Dodge'), x = g.x, LEFT = 90, LANE = 60, laneX = i => LEFT + LANE * (i + .5), Y0 = 292;
    let wave = 10, queue = [], waves = 0; let cars = [], coins = [], px = W / 2, tilt = 0, t = 1, time = 0, sc = 0, far = 0, shield = 0, safe = 0, combo = 0, hold = 0, dead = false;
    const side = Array.from({ length: 16 }, (_, i) => ({ y: i * 50, left: i % 2, off: rnd(8, 60), kind: R(3), size: rnd(13, 21) }));
    a.loop(dt => {
      time += dt; safe -= dt; if ((hold -= dt) < 0) combo = 0; const fall = 135 + time * 3, road = fall + 170; far += road * dt; if (left(a)) g.p.x -= 370 * dt; if (right(a)) g.p.x += 370 * dt; g.p.x = clamp(g.p.x, LEFT + 17, W - LEFT - 17);
      const was = px; px = lerp(px, g.p.x, 1 - Math.exp(-16 * dt)); tilt = lerp(tilt, clamp((px - was) / dt / 900, -.32, .32), Math.min(1, dt * 12));
      // now and then the traffic comes in a formation with one way through
      if ((wave -= dt) < 0) { wave = Math.max(6, 11 - time / 25); t = 1.9; const gap = R(5), dir = any([-1, 1]), kind = waves++ % 3; queue = kind == 0 ? [0, 1, 2, 3, 4].filter(l => l != gap && l != (gap + 1) % 5).map(l => [l, 0, 'car']) : kind == 1 ? [0, 1, 2, 3].map(i => [dir > 0 ? i : 4 - i, i * .5, 'sport']) : [0, .75, 1.5].flatMap(q => [[1, q, 'truck'], [3, q, 'truck']]); g.say(['Roadblock', 'Racers', 'Convoy'][kind], W / 2, 70, '#ff8fa0', 20); }
      for (const q of queue) if ((q[1] -= dt) <= 0) { if (!cars.some(c => (c.lane == q[0] || c.to == q[0]) && c.y < 40)) cars.push({ lane: q[0], to: q[0], x: laneX(q[0]), y: -80, kind: q[2], color: any(PAINT), k: 1, mind: 999, wait: 0 }); q[0] = -1; } queue = queue.filter(q => q[0] >= 0);
      if ((t -= dt) < 0) { t = Math.max(.32, .85 - time / 95) * [1.3, 1, .92, .84][a.d]; const free = [0, 1, 2, 3, 4].filter(i => !cars.some(c => (c.lane == i || c.to == i) && c.y < 90)); if (free.length > 1) { const lane = any(free), kind = any(['car', 'car', 'sport', 'van', 'bike', time > 12 ? 'truck' : 'car', time > 25 ? 'police' : 'car']); cars.push({ lane, to: lane, x: laneX(lane), y: -70, kind, color: kind == 'police' ? '#f4f4ff' : any(PAINT), k: { truck: .8, bike: 1.25, police: 1.3 }[kind] || rnd(.92, 1.12), mind: Math.random() < .22 + time / 200 ? rnd(40, 120) : 999, wait: 0 }); } }
      if (Math.random() < dt * .32) { const i = R(5); if (!coins.some(c => c.y < 40)) { if (Math.random() < .13 && !shield) coins.push({ x: laneX(i), y: -20, shield: 1 }); else for (let j = 0; j < 4; j++) coins.push({ x: laneX(i), y: -20 - j * 30 }); } }
      for (const c of cars) {
        const [w, h] = KINDS[c.kind], ahead = cars.find(o => o != c && Math.abs(o.x - c.x) < 34 && o.y > c.y && o.y - c.y < (h + KINDS[o.kind][1]) / 2 + 12); if (ahead) c.k = Math.min(c.k, ahead.k); c.y += fall * c.k * dt;
        if (c.y > c.mind && c.y < 150) { c.mind = 999; const to = c.lane + any([-1, 1]); if (to >= 0 && to < 5 && !cars.some(o => o != c && (o.lane == to || o.to == to) && Math.abs(o.y - c.y) < 120)) { c.to = to; c.wait = .55; } }
        if (c.to != c.lane && (c.wait -= dt) < 0) { const X = laneX(c.to); c.x += clamp(X - c.x, -95 * dt, 95 * dt); if (c.x == X) c.lane = c.to; }
        const gx = Math.abs(c.x - px), gy = Math.abs(c.y - Y0); if (gx < w / 2 + 12 && gy < h / 2 + 23 && safe <= 0) { if (shield) { shield = 0; safe = 1.3; c.y = 900; g.shake(9); g.ring(px, Y0, '#7fe8ff', 80); g.burst(c.x, Y0 - 40, { n: 26, color: [c.color, '#fff'], speed: 220, square: true, glow: false }); sfx.hit(); } else { dead = true; boom(.7); g.shake(15); g.flash('#ffb347', .7); g.burst(px, Y0 - 16, { n: 60, color: ['#ffb347', '#ff5d73', '#777', '#fff'], speed: 260, life: 1.1, pull: 40 }); g.ring(px, Y0, '#ffb347', 130); return a.finish('Crash!'); } }
        if (!c.ok && c.y > Y0 + 12) { c.ok = 1; sc += 5; if (gx < w / 2 + 27) { combo++; hold = 3; const n = Math.min(25, 10 + combo * 3); sc += n; whoosh(.8); g.say('Close! +' + n + (combo > 1 ? ' x' + combo : ''), px, Y0 - 44, '#ffd34d'); g.burst((px + c.x) / 2, Y0, { n: 9, color: ['#ffd34d', '#fff'], speed: 160, angle: TAU / 4, spread: .5 }); } else beep(260); }
      }
      for (const c of coins) { c.y += road * .72 * dt; if (Math.abs(c.x - px) < 27 && Math.abs(c.y - Y0) < 34) { c.y = 999; if (c.shield) { shield = 1; sfx.power(); g.say('SHIELD', px, Y0 - 40, '#7fe8ff'); } else { sc += 5; sfx.coin(); g.burst(px, Y0 - 24, { n: 6, color: '#ffd34d', speed: 100 }); } } }
      cars = cars.filter(c => c.y < H + 70); coins = coins.filter(c => c.y < H + 20); a.score(sc);
    });
    a.bot = () => {
      const fall = 135 + time * 3, crash = X => { for (let u = 0, q = px; u < 2.2; u += .05) { q += clamp(X - q, -17, 17); for (const c of cars) { const [w, h] = KINDS[c.kind], y = c.y + fall * c.k * u, move = laneX(c.to) - c.x, cx = c.x + Math.sign(move) * Math.min(Math.abs(move), 95 * Math.max(0, u - Math.max(0, c.wait))); if (Math.abs(cx - q) < w / 2 + 16 && Math.abs(y - Y0) < h / 2 + 28) return u; } } return 2.2; };
      const score = X => crash(X) * 100 - Math.abs(X - px) / 20 + (coins.some(c => Math.abs(c.x - X) < 20 && c.y < Y0 && c.y > 0) ? 8 : 0), best = [px, ...[0, 1, 2, 3, 4].map(laneX)].map(X => [score(X), X]).sort((p, q) => q[0] - p[0])[0][1];
      a.keys.a = g.p.x > best + 9; a.keys.d = g.p.x < best - 9;
    };
    g.draw((dt, now) => {
      const night = clamp(Math.sin(time / 26 - .5) * 1.6, 0, 1);
      g.box(0, 0, W, H, '#2f8f58'); for (let j = -1; j < 7; j++) g.box(0, j * 60 + far % 120 - 60 * (j % 2 ? 0 : 0), W, 30, '#ffffff0a');
      g.put(g.still('road', 316, H + 60, () => { g.box(0, 0, 316, H + 60, '#343847'); for (let i = 0; i < 900; i++) g.box(rnd(316), rnd(H + 60), 1.6, 1.6, Math.random() < .5 ? '#ffffff0d' : '#0000001f'); }), 82, 0);
      for (let j = -1; j < 14; j++) for (const s of [82, 392]) g.box(s, j * 30 + far % 60, 7, 30, (j + 200) % 2 ? '#f4f4ff' : '#e0364f'); for (let i = 1; i < 5; i++) for (let j = -1; j < 7; j++) g.box(LEFT + i * LANE - 2, j * 64 + far % 64, 4, 32, '#ffffffb0', 2);
      for (const s of side) { const Y = (s.y + far) % 800 - 60, X = s.left ? 74 - s.off : 406 + s.off; g.circle(X + 4, Y + 6, s.size, '#0004'); if (s.kind < 2) { g.circle(X, Y, s.size, '#1c6b3d'); g.circle(X - 3, Y - 4, s.size * .74, '#2fa35c'); g.circle(X - 5, Y - 7, s.size * .4, '#57cf83'); } else { g.box(X - 15, Y - 15, 30, 30, '#8d4a3a', 3); g.poly('#b8614b', X - 15, Y - 15, X + 15, Y - 15, X, Y); g.poly('#a35241', X - 15, Y + 15, X + 15, Y + 15, X, Y); } }
      for (const c of coins) { if (c.shield) { g.glow(c.x, c.y, 34, '#7fe8ff', .8); g.circle(c.x, c.y, 12, '#0d3a55'); x.strokeStyle = '#7fe8ff'; x.lineWidth = 2; x.stroke(); g.text('◈', c.x, c.y + 1, 14); } else { const w = Math.abs(Math.cos(now * 5 + c.y * .01)) * 8 + 1; g.glow(c.x, c.y, 20, '#ffd34d', .5); g.oval(c.x, c.y, w, 9, '#ffd34d'); g.oval(c.x, c.y, w * .5, 5.5, '#fff3bf'); } }
      for (const c of cars) topCar(g, c.x, c.y, c.kind, c.color, now, { blink: c.to != c.lane ? Math.sign(c.to - c.lane) : 0, brake: c.wait > 0, tilt: c.to != c.lane && c.wait <= 0 ? Math.sign(c.to - c.lane) * .12 : 0 });
      if (!dead) { if (!calm()) for (const e of [-10, 10]) g.glow(px + e, Y0 + 32 + Math.sin(now * 50) * 2, 13, '#ff9a4d', .7); if (safe <= 0 || Math.sin(now * 40) > 0) topCar(g, px, Y0, 'sport', '#ffc53d', now, { tilt }); if (shield) { g.glow(px, Y0, 58, '#7fe8ff', .35); x.strokeStyle = '#7fe8ff'; x.lineWidth = 2; x.beginPath(); x.ellipse(px, Y0, 27, 38, 0, 0, TAU); x.stroke(); } } else g.glow(px, Y0, 60, '#ff7a2f', .6 + Math.sin(now * 20) * .2);
      if (night > 0) { x.globalAlpha = night * .56; x.fillStyle = '#04051c'; x.fillRect(0, 0, W, H); x.globalAlpha = 1; if (!S.lite) { x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = night * .5; for (const c of [...cars.map(c => [c.x, c.y - KINDS[c.kind][1] / 2, 110]), [px, Y0 - 26, 210]]) { const f = x.createLinearGradient(0, c[1], 0, c[1] - c[2]); f.addColorStop(0, '#fff2b8'); f.addColorStop(1, '#fff2b800'); g.poly(f, c[0] - 9, c[1], c[0] + 9, c[1], c[0] + 34, c[1] - c[2], c[0] - 34, c[1] - c[2]); } x.restore(); } }
      return () => { g.chip(Math.round((135 + time * 3) * .62) + ' km/h', 8, 8); g.chip((far / 6000).toFixed(2) + ' km', 8, 34); if (combo > 1) { g.chip('Close calls x' + combo, W - 8, 8, '#ffd34d', 'right'); g.bar(W - 74, 34, 66, 5, hold / 3, '#ffd34d'); } };
    });
  };

})();
