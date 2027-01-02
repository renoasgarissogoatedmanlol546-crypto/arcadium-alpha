/* ARCADIUM game kit. Shared by every game in this folder: a sharp canvas, particles, shake, sounds and the bar above board games.
   Canvas games draw in a 480 x 360 space whatever the real size is. Game rules run in a.loop, pictures in g.draw. */
window.Games = {};
window.GameKit = (() => {
  'use strict';
  const W = 480, H = 360, TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v)), lerp = (a, b, t) => a + (b - a) * t, rnd = (a = 1, b) => b === undefined ? Math.random() * a : a + Math.random() * (b - a), any = list => list[Math.random() * list.length | 0];
  const commas = t => String(t).replace(/\d{4,}/g, n => (+n).toLocaleString());
  const shuffle = list => { const l = [...list]; for (let i = l.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [l[i], l[j]] = [l[j], l[i]]; } return l; };

  /* ---------- glow: one small picture per colour, far cheaper than canvas shadows ---------- */
  const glows = new Map();
  function glowOf(color) {
    if (glows.has(color)) return glows.get(color);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, color); g.addColorStop(.35, color); g.addColorStop(1, 'transparent'); x.globalAlpha = .8; x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    x.globalCompositeOperation = 'destination-in'; const m = x.createRadialGradient(32, 32, 0, 32, 32, 32); m.addColorStop(0, '#fff'); m.addColorStop(.4, '#fff6'); m.addColorStop(1, '#fff0'); x.globalAlpha = 1; x.fillStyle = m; x.fillRect(0, 0, 64, 64);
    glows.set(color, c); return c;
  }

  /* ---------- canvas ---------- */
  // o: another size (w, h), another parent (box), and clear for a see-through layer over a 3D world
  function view(a, label, o = {}) {
    const W = o.w || 480, H = o.h || 360;
    const c = document.createElement('canvas'), stills = {}; let x = c.getContext('2d'), scale = 0, wide = W;
    c.className = 'gamecanvas'; c.setAttribute('role', 'img'); c.setAttribute('aria-label', label); (o.box || a.box).append(c);
    const fit = () => { const k = S.lite ? 1 : clamp(wide / W * (window.devicePixelRatio || 1), 1, { medium: 2, high: 2.5 }[S.gfx] || 3); if (Math.abs(k - scale) < .02) return; scale = k; c.width = Math.round(W * k); c.height = Math.round(H * k); };
    fit(); new ResizeObserver(() => { wide = c.clientWidth || W; fit(); a.redraw(); }).observe(c); // collected together with the canvas

    const p = { x: W / 2, y: H * .8, down: false, moved: 0 };
    const track = e => { const r = c.getBoundingClientRect(); p.x = (e.clientX - r.left) * W / r.width; p.y = (e.clientY - r.top) * H / r.height; p.moved = performance.now(); };
    c.addEventListener('pointermove', track); c.addEventListener('pointerdown', e => { track(e); p.down = true; try { c.setPointerCapture(e.pointerId); } catch (_) { } });
    for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => p.down = false);

    const bits = [], words = [], rings = []; let shake = 0, flash = 0, flashColor = '#fff', time = 0;
    const g = {
      c, p,
      get x() { return x; }, get time() { return time; },
      // a picture that never changes, painted once with the same helpers and then only copied
      still(key, w, h, paint) {
        let s = stills[key]; if (!s || s.at != scale) { s = stills[key] = document.createElement('canvas'); s.at = scale; s.width = Math.ceil(w * scale); s.height = Math.ceil(h * scale); const main = x; x = s.getContext('2d'); x.scale(scale, scale); try { paint(x); } finally { x = main; } }
        return s;
      },
      put(s, X = 0, Y = 0) { x.drawImage(s, X, Y, s.width / s.at, s.height / s.at); },
      circle(X, Y, r, f) { x.fillStyle = f; x.beginPath(); x.arc(X, Y, Math.max(0, r), 0, TAU); x.fill(); },
      oval(X, Y, rx, ry, f, turn = 0) { x.fillStyle = f; x.beginPath(); x.ellipse(X, Y, Math.max(0, rx), Math.max(0, ry), turn, 0, TAU); x.fill(); },
      box(X, Y, w, h, f, r = 0) { x.fillStyle = f; x.beginPath(); x.roundRect(X, Y, w, h, r); x.fill(); },
      poly(f, ...q) { x.fillStyle = f; x.beginPath(); x.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) x.lineTo(q[i], q[i + 1]); x.closePath(); x.fill(); },
      line(f, w, ...q) { x.strokeStyle = f; x.lineWidth = w; x.lineCap = x.lineJoin = 'round'; x.beginPath(); x.moveTo(q[0], q[1]); for (let i = 2; i < q.length; i += 2) x.lineTo(q[i], q[i + 1]); x.stroke(); },
      fade(X0, Y0, X1, Y1, ...stops) { const q = x.createLinearGradient(X0, Y0, X1, Y1); stops.forEach((s, i) => q.addColorStop(i / (stops.length - 1), s)); return q; },
      glow(X, Y, r, color, alpha = 1) { if (S.lite) return; x.save(); x.globalCompositeOperation = 'lighter'; x.globalAlpha = clamp(alpha, 0, 1); x.drawImage(glowOf(color), X - r, Y - r, r * 2, r * 2); x.restore(); },
      text(t, X, Y, size = 14, f = '#fff', align = 'center', edge) { t = commas(t); x.font = `700 ${size}px Sora,Inter,sans-serif`; x.textAlign = align; x.textBaseline = 'middle'; if (edge) { x.strokeStyle = edge; x.lineWidth = size / 5; x.lineJoin = 'round'; x.strokeText(t, X, Y); } x.fillStyle = f; x.fillText(t, X, Y); },
      // rounded label in a corner; returns its width
      chip(t, X, Y, f = '#fff', align = 'left') { t = commas(t); x.font = '700 12px Sora,Inter,sans-serif'; const w = x.measureText(t).width + 16, l = align == 'right' ? X - w : align == 'center' ? X - w / 2 : X; g.box(l, Y, w, 22, '#070514b8', 11); g.text(t, l + 8, Y + 11.5, 12, f, 'left'); return w; },
      bar(X, Y, w, h, part, f) { g.box(X, Y, w, h, '#070514b8', h / 2); if (part > .01) g.box(X, Y, Math.max(h, w * clamp(part, 0, 1)), h, f, h / 2); },
      burst(X, Y, o = {}) {
        const room = Motion.level.bits ? Math.round((o.n || 12) * Math.min(1.5, Motion.level.bits)) : 0, colors = [].concat(o.color || '#fff');
        for (let i = 0; i < room && bits.length < 500; i++) { const t = o.angle === undefined ? rnd(TAU) : o.angle + rnd(-1, 1) * (o.spread ?? .5), v = (o.speed || 120) * rnd(.3, 1.1), life = (o.life || .6) * rnd(.6, 1.1); bits.push({ x: X, y: Y, vx: Math.cos(t) * v + (o.vx || 0), vy: Math.sin(t) * v + (o.vy || 0), life, full: life, size: (o.size || 3) * rnd(.6, 1.3), color: any(colors), pull: o.pull ?? 160, square: o.square, spin: rnd(-9, 9), glow: o.glow !== false }); }
      },
      ring(X, Y, color, r = 40, life = .45) { rings.push({ x: X, y: Y, color, r, life, full: life }); },
      say(t, X, Y, color = '#fff', size = 15) { const half = String(t).length * size * .36 + 4; words.push({ t, x: clamp(X, Math.min(half, W / 2), Math.max(W - half, W / 2)), y: Math.max(22, Y), color, size, life: .9 }); if (words.length > 14) words.shift(); },
      shake(power) { if (!calm()) shake = Math.max(shake, power); },
      flash(color, power = .5) { flashColor = color; flash = calm() ? Math.min(power, .15) : power; },
      // fn(dt, time) paints the game; effects go on top. fn may return a function for things that must stay above them (the score line).
      draw(fn) {
        a.draw(dt => {
          time += dt; x.setTransform(scale, 0, 0, scale, 0, 0); x.globalAlpha = 1; x.globalCompositeOperation = 'source-over'; if (o.clear) x.clearRect(0, 0, W, H); x.save();
          if (shake > .2) { x.translate(rnd(-shake, shake), rnd(-shake, shake)); shake *= Math.exp(-7 * dt); } else shake = 0;
          const top = fn(dt, time);
          for (let i = rings.length; i--;) { const r = rings[i], k = 1 - r.life / r.full; if ((r.life -= dt) <= 0) { rings.splice(i, 1); continue; } x.globalAlpha = 1 - k; x.strokeStyle = r.color; x.lineWidth = 5 * (1 - k) + .5; x.beginPath(); x.arc(r.x, r.y, r.r * (1 - (1 - k) ** 3), 0, TAU); x.stroke(); }
          x.globalAlpha = 1;
          for (let i = bits.length; i--;) {
            const b = bits[i]; if ((b.life -= dt) <= 0) { bits.splice(i, 1); continue; } b.vy += b.pull * dt; b.x += b.vx * dt; b.y += b.vy * dt; const k = b.life / b.full;
            if (b.glow) g.glow(b.x, b.y, b.size * 3.2 * k, b.color, k); x.globalAlpha = Math.min(1, k * 1.6);
            if (b.square) { x.save(); x.translate(b.x, b.y); x.rotate(b.spin * b.life); x.fillStyle = b.color; x.fillRect(-b.size, -b.size * .6, b.size * 2, b.size * 1.2); x.restore(); } else g.circle(b.x, b.y, b.size * k, b.color); x.globalAlpha = 1;
          }
          for (let i = words.length; i--;) { const w = words[i]; if ((w.life -= dt) <= 0) { words.splice(i, 1); continue; } w.y -= 34 * dt; const k = 1 - w.life / .9; x.globalAlpha = Math.min(1, w.life * 3); g.text(w.t, w.x, w.y, w.size * (k < .15 ? .6 + k * 4 : 1.2 - Math.min(.2, (k - .15))), w.color, 'center', '#0a0620'); x.globalAlpha = 1; }
          x.restore();
          if (flash > .01) { x.globalAlpha = flash; x.fillStyle = flashColor; x.fillRect(0, 0, W, H); x.globalAlpha = 1; flash *= Math.exp(-8 * dt); }
          if (typeof top == 'function') top();
        });
      },
    };
    return g;
  }

  /* ---------- input ---------- */
  const left = a => !!(a.keys.ArrowLeft || a.keys.a), right = a => !!(a.keys.ArrowRight || a.keys.d), up = a => !!(a.keys.ArrowUp || a.keys.w), down = a => !!(a.keys.ArrowDown || a.keys.s);
  // calls fn with 'a', 'd', 'w' or 's' as soon as the finger has moved far enough
  function swipe(c, fn, far = 18) { let q; c.addEventListener('pointerdown', e => q = [e.clientX, e.clientY]); c.addEventListener('pointermove', e => { if (!q) return; const X = e.clientX - q[0], Y = e.clientY - q[1]; if (Math.max(Math.abs(X), Math.abs(Y)) < far) return; fn(Math.abs(X) > Math.abs(Y) ? (X > 0 ? 'd' : 'a') : (Y > 0 ? 's' : 'w')); q = [e.clientX, e.clientY]; }); for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, () => q = null); }

  /* ---------- sounds, on top of note, beep and boom in index.html ---------- */
  const tune = (list, type = 'triangle', gap = .06, gain = 1) => list.forEach((f, i) => note(f, .14, type, 1, i * gap, gain));
  const sfx = {
    coin: () => tune([988, 1319], 'square', .055, .7), power: () => tune([392, 523, 659, 1047], 'triangle', .05), bad: () => { note(190, .22, 'sawtooth', .5, 0, .8); note(120, .25, 'square', .6, .04, .6); },
    combo: n => note(420 * 2 ** (Math.min(n, 14) / 12), .13, 'triangle', 1.12), tick: () => note(1200, .03, 'sine', 1, 0, .5), hit: () => note(200, .07, 'square', .5, 0, .6), level: () => tune([523, 659, 784, 1047, 1319], 'triangle', .07),
  };

  /* ---------- the bar above board games ---------- */
  function hud(a, names) {
    const bar = el('div', a.box), out = {}; bar.className = 'ghud';
    for (const n of names) { const d = el('div', bar); el('small', d, n); const b = el('b', d, '–'); out[n] = v => { v = commas(v); if (b.textContent != v) { b.textContent = v; b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); } }; }
    const track = el('div', a.box), fill = el('i', track); track.className = 'gtime'; track.hidden = true;
    out.time = part => { track.hidden = false; fill.style.transform = `scaleX(${clamp(part, 0, 1)})`; track.classList.toggle('low', part < .25); }; return out;
  }
  const mid = e => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  // particles over a page element, for games made of buttons
  const spray = (e, bits = ['spark'], n = 10, colors) => { if (e?.isConnected) Motion.burst(...mid(e), bits, n, false, colors); };
  const secs = t => { t = Math.max(0, Math.ceil(t)); return (t / 60 | 0) + ':' + String(t % 60).padStart(2, '0'); };

  return { W, H, TAU, clamp, lerp, rnd, any, shuffle, view, left, right, up, down, swipe, sfx, tune, hud, spray, secs };
})();

/* A game is downloaded the first time it is wanted: when its Play button is touched, or when it starts. file?version: the games in it. Raise the version when the file changes. */
Games.FILES = {
  'arcade.js?v=1': 'snake bricks blast flap runner', 'racing.js?v=3': 'traffic', 'highway-rules.js?v=3': 'carhw motohw', 'highway-models.js?v=3': 'carhw motohw', 'highway-places.js?v=1': 'carhw motohw', 'highway-world.js?v=3': 'carhw motohw', 'highway-glove.js?v=1': 'carhw motohw', 'highway-cabin.js?v=2': 'carhw motohw', 'highway-driver.js?v=2': 'carhw motohw', 'highway-cockpit.js?v=2': 'carhw motohw', 'highway.js?v=3': 'carhw motohw', 'puzzle.js?v=3': 'memory mines slide', 'skill.js?v=2': 'mole react aim color echo', 'board.js?v=2': 'ttt four draw', 'online.js?v=1': 'ttt four memory draw', 'pong.js?v=1': 'pong',
  'quiz.js?v=2': 'trivia buzzer typing', 'logic.js?v=1': 'sudoku wordsearch spot sort', 'chase.js?v=1': 'redlight ghosts maze', 'sports.js?v=1': 'hockey hoops soccer golf', 'pool.js?v=1': 'pool', 'chess.js?v=1': 'chess',
  'stage.js?v=2': 'bowling hoopm stack ringtoss blocks word climb pipes fishing marbles kart', 'bowling.js?v=1': 'bowling', 'hoopm.js?v=1': 'hoopm', 'stack.js?v=1': 'stack', 'ringtoss.js?v=1': 'ringtoss', 'blocks.js?v=1': 'blocks', 'words.js?v=1': 'word',
  'climb.js?v=1': 'climb', 'pipes.js?v=1': 'pipes', 'fishing.js?v=1': 'fishing', 'marbles.js?v=1': 'marbles', 'kart-rules.js?v=1': 'kart', 'kart.js?v=1': 'kart',
};
Games.files = id => { const l = Object.keys(Games.FILES).filter(f => Games.FILES[f].split(' ').includes(id)).map(f => 'games/' + f); return l[0].includes('stage') || id.endsWith('hw') ? ['lib/three.min.js', ...l] : l; };
Games.ready = id => Games.files(id).every(Motion.script.done);
// All files travel at once, but each one runs after the one it needs.
Games.load = async id => { const l = Games.files(id); l.forEach(Motion.script.ahead); for (const f of l) await Motion.script(f); };
