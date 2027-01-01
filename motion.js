/* ARCADIUM motion system. Every animation on the site goes through this file; see MOTION.md.
   GSAP runs timelines, the spring solver runs anything the pointer touches, one canvas draws all particles.
   Without GSAP, on Low graphics or with reduced motion, every call jumps straight to its end state.
   The player can also switch off single kinds of animation (KINDS in settings.js): quiet(kind) here, data-off on <html> in CSS. */
window.Motion = (() => {
  'use strict';
  const g = window.gsap;

  const config = {
    dur: { fast: .18, med: .34, slow: .6, page: .46 },
    stagger: .035, staggerMax: 9,
    // stiffness and damping, mass 1. Lower damping = more overshoot.
    spring: { press: [620, 26], release: [420, 15], hover: [300, 22], tilt: [170, 17], drag: [95, 8.5], drift: [22, 9] },
    lift: { button: -2, card: -6 }, tilt: 9,
    // glint: light sweep when a card appears. sparks: particles when one is revealed or bought.
    rarity: [{ glint: 0, sparks: 8 }, { glint: 0, sparks: 12 }, { glint: 0, sparks: 18 }, { glint: .5, sparks: 28 }, { glint: .75, sparks: 40 }, { glint: 1, sparks: 60 }],
  };

  /* ---------- quality ---------- */
  const calmQuery = matchMedia('(prefers-reduced-motion: reduce)');
  let level = { bits: 1, max: 220, tilt: true, webgl: true };
  let off = {}, eased = false; // what the player switched off, and their own Reduced Motion
  const calm = () => eased || calmQuery.matches, on = kind => !off[kind];
  const still = () => !g || calm() || !level.bits, quiet = kind => still() || !!off[kind];
  function prefs(kinds, reduced) { const root = document.documentElement, list = Object.keys(kinds).filter(k => kinds[k]).join(' '); if (list == root.dataset.off && reduced == eased) return; off = { ...kinds }; eased = reduced; root.classList.toggle('calm', reduced); root.dataset.off = list; rest(); }
  const setQuality = l => { level = l; if (still()) rest(); };

  /* ---------- easing ---------- */
  const bezier = (x1, y1, x2, y2) => {
    const at = (a, b, t) => 3 * (1 - t) * (1 - t) * t * a + 3 * (1 - t) * t * t * b + t * t * t;
    return x => { if (x <= 0 || x >= 1) return x; let lo = 0, hi = 1, t = x; for (let i = 0; i < 18; i++) { at(x1, x2, t) < x ? lo = t : hi = t; t = (lo + hi) / 2; } return at(y1, y2, t); };
  };
  const damped = (decay, freq) => p => p >= 1 ? 1 : 1 - Math.exp(-decay * p) * Math.cos(freq * p) * (1 - p * p * p);
  const eases = {
    arcOut: bezier(.16, 1, .3, 1), arcIn: bezier(.6, 0, .9, .3), arcInOut: bezier(.7, 0, .2, 1),
    arcSoft: damped(7.5, 6), arcSpring: damped(6, 11), arcWind: bezier(.5, -.45, .3, 1.25), // arcWind pulls back first, then overshoots
  };
  if (g) { for (const k in eases) g.registerEase(k, eases[k]); g.config({ nullTargetWarn: false }); }
  const cssSpring = 'linear(' + Array.from({ length: 31 }, (_, i) => eases.arcSpring(i / 30).toFixed(3)).join(',') + ')';

  /* ---------- lifetime: a scope owns timelines, listeners and GPU resources, and dies with its root element ---------- */
  const scopes = new Set(), tracked = new Set();
  function scope(root) {
    const timelines = [], undo = [];
    const s = {
      root,
      timeline: o => { const t = g.timeline(o); timelines.push(t); return t; },
      on: (target, type, fn, o) => { target.addEventListener(type, fn, o); undo.push(() => target.removeEventListener(type, fn, o)); },
      add: fn => undo.push(fn),
      kill: () => { if (!scopes.delete(s)) return; timelines.forEach(t => t.kill()); undo.splice(0).reverse().forEach(f => f()); },
    };
    scopes.add(s); return s;
  }
  function sweep() {
    for (const e of tracked) if (!e.isConnected) { g.killTweensOf(e); tracked.delete(e); }
    for (const s of scopes) if (s.root && !s.root.isConnected) s.kill();
  }

  /* ---------- keyframes: thin adapter for short in-game effects written as CSS keyframes ---------- */
  const anim = (e, frames, ms = 400, o = {}) => {
    if (!e || calm()) return;
    if (!level.bits) return frames[0]?.opacity === 0 ? e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 140 }) : undefined;
    return e.animate(frames, { duration: ms, easing: 'cubic-bezier(.16,1,.3,1)', ...o });
  };

  /* ---------- springs ---------- */
  const REST = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1 }, state = new WeakMap(), awake = new Set();
  const write = (e, s) => {
    const p = s.p; let t = p.rx || p.ry ? 'perspective(800px)' : '';
    if (p.x || p.y) t += ` translate3d(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px,0)`;
    if (p.rx) t += ` rotateX(${p.rx.toFixed(2)}deg)`; if (p.ry) t += ` rotateY(${p.ry.toFixed(2)}deg)`; if (p.rz) t += ` rotate(${p.rz.toFixed(2)}deg)`;
    if (p.sx != 1 || p.sy != 1) t += ` scale(${p.sx.toFixed(4)},${p.sy.toFixed(4)})`;
    if (s.base) t += ' ' + s.base; e.style.transform = t.trim();
  };
  function solve(time, delta) {
    const dt = Math.min(.05, delta / 1000), n = Math.max(1, Math.ceil(dt / .008)), h = dt / n;
    for (const e of awake) {
      if (!e.isConnected) { awake.delete(e); continue; }
      const s = state.get(e), [k, d] = s.k; let moving = false;
      for (const a in REST) {
        const goal = s.t[a], unit = a[0] == 's' ? 200 : 1;
        for (let i = 0; i < n; i++) { s.v[a] += (k * (goal - s.p[a]) - d * s.v[a]) * h; s.p[a] += s.v[a] * h; }
        if (Math.abs(goal - s.p[a]) * unit > .05 || Math.abs(s.v[a]) * unit > .5) moving = true; else { s.p[a] = goal; s.v[a] = 0; }
      }
      write(e, s); if (!moving) awake.delete(e);
    }
    if (!awake.size) g.ticker.remove(solve);
  }
  function spring(e, target, kind = 'hover', o = {}) {
    if (!e || still() || (tracked.has(e) && g.isTweening(e))) return;
    let s = state.get(e); if (!s) state.set(e, s = { p: { ...REST }, v: { x: 0, y: 0, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0 }, t: { ...REST } });
    if (o.base != null) s.base = o.base;
    Object.assign(s.t, target); for (const a in o.kick) s.v[a] += o.kick[a]; s.k = config.spring[kind];
    // add first: a sleeping ticker runs a new listener at once, and with nothing to do it would remove itself
    awake.add(e); if (awake.size == 1) g.ticker.add(solve);
  }
  const rest = () => { for (const e of awake) { const s = state.get(e); e.style.transform = s.base || ''; state.delete(e); } awake.clear(); g?.ticker.remove(solve); cool(); };

  /* ---------- particles: one canvas, capped, gone when idle ---------- */
  const parts = [], sprites = new Map(); let cv, cx, ratio = 1;
  const fit = () => { if (!cv) return; ratio = Math.min(1.5, devicePixelRatio || 1); cv.width = innerWidth * ratio; cv.height = innerHeight * ratio; };
  function sprite(text) {
    let s = sprites.get(text); if (s) return s;
    s = document.createElement('canvas'); const c = s.getContext('2d'), font = '700 32px Inter,"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
    c.font = font; s.width = Math.ceil(c.measureText(text).width) + 8; s.height = 44; c.font = font; c.textBaseline = 'middle'; c.fillStyle = '#ffd34d'; c.fillText(text, 4, 23);
    if (sprites.size > 60) sprites.clear(); sprites.set(text, s); return s;
  }
  const draw = {
    coin(p) { const w = Math.max(.12, Math.abs(Math.cos(p.spin))); cx.scale(w, 1); cx.fillStyle = '#b97a10'; cx.beginPath(); cx.arc(1.5, 0, p.size, 0, 7); cx.fill(); cx.fillStyle = '#ffcf4a'; cx.beginPath(); cx.arc(0, 0, p.size, 0, 7); cx.fill(); cx.fillStyle = '#fff3bf'; cx.beginPath(); cx.arc(-p.size * .25, -p.size * .25, p.size * .35, 0, 7); cx.fill(); },
    confetti(p) { cx.rotate(p.rot); cx.scale(1, Math.cos(p.spin)); cx.fillStyle = p.color; cx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); },
    spark(p) { cx.globalCompositeOperation = 'lighter'; const v = Math.hypot(p.vx, p.vy), l = Math.min(26, v * .04) + 2; cx.rotate(Math.atan2(p.vy, p.vx)); cx.fillStyle = p.color; cx.beginPath(); cx.ellipse(-l / 2, 0, l, p.size * .22, 0, 0, 7); cx.fill(); cx.fillStyle = '#fff'; cx.beginPath(); cx.arc(0, 0, p.size * .2, 0, 7); cx.fill(); },
  };
  function paint(time, delta) {
    const dt = Math.min(.05, delta / 1000); cx.setTransform(1, 0, 0, 1, 0, 0); cx.clearRect(0, 0, cv.width, cv.height);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i]; if ((p.wait -= dt) > 0) continue; p.age += dt; const k = p.age / p.life;
      if (k >= 1) { parts.splice(i, 1); p.done?.(); continue; }
      let fade = k > .65 ? (1 - k) / .35 : 1;
      if (p.to) { const e = k * k * (3 - 2 * k), q = 1 - e; p.x = q * q * p.x0 + 2 * q * e * p.cx + e * e * p.to[0]; p.y = q * q * p.y0 + 2 * q * e * p.cy + e * e * p.to[1]; fade = 1; }
      else { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy = p.vy * f + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      p.rot += p.vr * dt; p.spin += p.vs * dt;
      cx.setTransform(ratio, 0, 0, ratio, p.x * ratio, p.y * ratio); cx.globalAlpha = fade; cx.globalCompositeOperation = 'source-over';
      if (draw[p.shape]) draw[p.shape](p); else { cx.rotate(p.rot); const s = sprite(p.shape), z = p.size / 32; cx.drawImage(s, -s.width * z / 2, -s.height * z / 2, s.width * z, s.height * z); }
    }
    if (!parts.length) cool();
  }
  function cool() { parts.length = 0; if (!cv) return; g.ticker.remove(paint); cv.remove(); cv = cx = null; }
  function emit(list) {
    if (quiet('bits')) return; const room = level.max - parts.length; if (room <= 0) return;
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'motes'; cv.setAttribute('aria-hidden', 'true'); document.body.append(cv); cx = cv.getContext('2d'); fit(); }
    const idle = !parts.length; for (const p of list.slice(0, room)) parts.push({ age: 0, life: 1, wait: 0, vx: 0, vy: 0, g: 900, drag: 1.6, rot: 0, vr: 0, spin: Math.random() * 6, vs: 0, size: 12, color: '#ffd34d', ...p });
    if (idle && parts.length) g.ticker.add(paint);
  }
  const rnd = (a, b) => a + Math.random() * (b - a), PARTY = ['#ffd34d', '#ff4fd8', '#3ee6ff', '#3ee6b0', '#a78bfa'];
  // shapes: 'spark', 'coin', 'confetti', or any text or emoji. fall: rain from the top instead of bursting.
  function burst(x, y, shapes, n = 10, fall = false, colors = PARTY) {
    n = Math.round(n * level.bits); emit(Array.from({ length: n }, (_, i) => {
      const shape = shapes[i % shapes.length], color = colors[i % colors.length], a = Math.random() * 6.283, v = rnd(120, 520), text = !draw[shape];
      return fall ? { shape, color, x: rnd(0, innerWidth), y: -20, vx: rnd(-60, 60), vy: rnd(120, 320), g: 260, drag: .5, life: rnd(1.8, 2.8), wait: i * .014, vr: rnd(-4, 4), vs: rnd(4, 11), size: text ? 24 : rnd(8, 14) }
        : { shape, color, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, g: shape == 'spark' ? 260 : 900, drag: shape == 'spark' ? 3.4 : 1.8, life: rnd(.55, 1), vr: rnd(-6, 6), vs: rnd(6, 14), size: text ? 20 : rnd(6, 11) };
    }));
  }
  const middle = e => { const r = (typeof e == 'string' ? document.querySelector(e) : e)?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; };
  // coins arc from one element to another; the target bounces as the first one lands
  function coins(from, to, n = 14) {
    const a = middle(from), b = middle(to); if (!a || !b || quiet('bits')) return; const target = typeof to == 'string' ? document.querySelector(to) : to;
    emit(Array.from({ length: Math.round(n * Math.min(1.4, level.bits)) }, (_, i) => ({ shape: 'coin', x0: a[0], y0: a[1], cx: (a[0] + b[0]) / 2 + rnd(-140, 140), cy: Math.min(a[1], b[1]) - rnd(40, 200), to: b, life: rnd(.6, .85), wait: i * .035, vs: rnd(8, 15), size: rnd(7, 10), done: i ? undefined : () => spring(target, { sx: 1, sy: 1 }, 'release', { kick: { sx: 4, sy: 4 } }) })));
  }

  /* ---------- timeline building blocks ---------- */
  const track = els => { for (const e of els) { tracked.add(e); awake.delete(e); state.delete(e); } return els; };
  const free = els => () => els.forEach(e => tracked.delete(e));
  function reveal(els, o = {}) {
    els = [...els]; if (quiet('page') || !els.length) return;
    track(els); // the browser runs these by itself. A tween had to read the style of every card first, which made long grids stutter while scrolling
    els.forEach((e, i) => { g.killTweensOf(e); const a = e.animate([{ transform: `translateY(${o.y ?? 26}px) scale(.965)`, ...(o.solid ? {} : { opacity: 0 }) }, { transform: 'none', ...(o.solid ? {} : { opacity: 1 }) }], { duration: config.dur.slow * 1000, delay: ((o.delay || 0) + Math.min(i, config.staggerMax) * config.stagger) * 1000, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' }); a.onfinish = () => { tracked.delete(e); glint(e); }; a.oncancel = () => tracked.delete(e); });
  }
  function pop(els, o = {}) {
    els = [...(els.length === undefined || els.nodeType ? [els] : els)]; if (quiet(o.kind || 'other') || !els.length) return;
    track(els); g.fromTo(els, { y: o.y ?? 18, scale: o.scale ?? .9, opacity: 0 }, { y: 0, scale: 1, opacity: 1, duration: .55, stagger: o.stagger ?? .04, delay: o.delay || 0, ease: 'arcSoft', overwrite: true, clearProps: 'transform,opacity', onComplete: free(els) });
  }
  const tierOf = e => +(/(?:^|\s)r([0-5])(?:\s|$)/.exec(e.className)?.[1] ?? 0);
  function glint(e) { if (quiet('bits') || !config.rarity[tierOf(e)].glint || !e.matches('.cab,.item')) return; const i = document.createElement('i'); i.className = 'glint'; i.style.opacity = config.rarity[tierOf(e)].glint; e.prepend(i); i.animate([{ transform: 'translateX(-130%)' }, { transform: 'translateX(130%)' }], { duration: 900, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'both' }).onfinish = () => i.remove(); }
  function modal(box, panel) {
    if (quiet('other')) return; const kids = panel ? [panel] : [...box.children]; track([box, ...kids]);
    g.fromTo(box, { opacity: 0 }, { opacity: 1, duration: config.dur.fast, clearProps: 'opacity', onComplete: free([box]) }); pop(kids, { y: 26, scale: panel ? .8 : .94 });
  }
  // plays an exit, then removes. The element gives up its id and input at once so a new one can open immediately.
  function out(e, done, { keepId, kind = 'other', ...o } = {}) {
    const end = () => { e.remove(); sweep(); done?.(); }; if (quiet(kind)) return end();
    if (!keepId) e.removeAttribute('id'); e.inert = true; e.style.pointerEvents = 'none'; g.killTweensOf([e, ...e.children]); track([e]);
    g.to(e, { opacity: 0, duration: .2, ease: 'power2.in', ...o, onComplete: () => { tracked.delete(e); end(); } });
  }
  function fadeCopy(e) { if (quiet('other')) return; const c = e.cloneNode(true); e.after(c); out(c); }

  /* ---------- pages ---------- */
  let freshUntil = 0, way = 1; const fresh = (ms = 2000) => freshUntil = performance.now() + ms;
  // moves the old page into an inert layer that slides away while the new one is built underneath
  function leave(app, direction = 1) {
    way = direction; fresh(); document.querySelectorAll('.ghost').forEach(x => x.remove());
    if (quiet('page') || !app.firstChild) return; const r = app.getBoundingClientRect(), x = document.createElement('main');
    x.className = 'ghost'; x.inert = true; x.setAttribute('aria-hidden', 'true'); x.append(...app.childNodes); x.querySelectorAll('[id]').forEach(e => e.closest('svg') || e.removeAttribute('id'));
    Object.assign(x.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: Math.max(0, innerHeight - r.top) + 'px' }); document.body.append(x);
    track([x]); g.to(x, { opacity: 0, y: -26 * way, scale: .985, duration: .2, ease: 'power2.in', onComplete: () => { x.remove(); sweep(); } });
  }
  function enter(app) { fresh(); if (quiet('page')) return; track([app]); g.fromTo(app, { opacity: 0, y: 34 * way }, { opacity: 1, y: 0, duration: config.dur.page, delay: .06, ease: 'arcOut', overwrite: true, clearProps: 'transform,opacity', onComplete: free([app]) }); }

  // re-renders a list and glides surviving items from their old places to their new ones
  function shuffle(selector, key, render, kind = 'other') {
    let box = document.querySelector(selector); const had = box?.children.length;
    const vis = r => r.bottom > -200 && r.top < innerHeight + 200, was = new Map();
    if (!quiet(kind) && had) for (const e of box.children) { const k = key(e), r = e.getBoundingClientRect(); if (k && vis(r)) was.set(k, r); }
    render(); box = document.querySelector(selector); if (quiet(kind) || !had || !box) return; const moves = [], fresh = [];
    for (const e of box.children) { const k = key(e), r = e.getBoundingClientRect(); if (!k || !vis(r)) continue; const o = was.get(k); if (!o) fresh.push(e); else if (Math.abs(o.left - r.left) + Math.abs(o.top - r.top) > 2) moves.push([e, o.left - r.left, o.top - r.top]); }
    track(moves.map(m => m[0])); moves.forEach(([e, x, y]) => g.fromTo(e, { x, y }, { x: 0, y: 0, duration: .55, ease: 'arcSoft', overwrite: true, clearProps: 'transform', onComplete: free([e]) }));
    if (fresh.length) pop(fresh, { stagger: .02, kind });
  }

  /* ---------- tabs: the highlight slides from the old choice to the new one ---------- */
  const pills = new Map();
  function tabs(bar, active, key) {
    const old = pills.get(key); if (old) { old.watch.disconnect(); g?.killTweensOf(old.pill); old.pill.remove(); old.bar.classList.remove('gliding'); pills.delete(key); }
    if (quiet('other') || !active) return;
    const pill = document.createElement('i'), box = () => ({ x: active.offsetLeft, y: active.offsetTop, width: active.offsetWidth, height: active.offsetHeight }); pill.className = 'pill'; pill.setAttribute('aria-hidden', 'true');
    bar.classList.add('gliding'); bar.append(pill); const to = box(), from = old && old.at;
    if (from && (from.x != to.x || from.y != to.y)) { g.set(pill, from); const move = { ...to }; /* an unchanged size is left alone: writing it costs a layout on every frame */ for (const k in move) if (move[k] == from[k]) delete move[k]; g.to(pill, { ...move, duration: .5, ease: 'arcSoft' }); const side = Math.abs(to.x - from.x) > Math.abs(to.y - from.y); g.fromTo(pill, { [side ? 'scaleY' : 'scaleX']: .82 }, { [side ? 'scaleY' : 'scaleX']: 1, duration: .5, ease: 'arcSpring' }); } else g.set(pill, to);
    const entry = { bar, active, pill, at: to }, watch = new ResizeObserver(() => { if (!bar.isConnected) return watch.disconnect(); const b = box(); if (b.width && (b.x != entry.at.x || b.y != entry.at.y || b.width != entry.at.width || b.height != entry.at.height)) { g.killTweensOf(pill); g.set(pill, { ...b, scaleX: 1, scaleY: 1 }); entry.at = b; } });
    entry.watch = watch; watch.observe(bar); for (const c of bar.children) if (c != pill) watch.observe(c); pills.set(key, entry);
  }

  /* ---------- numbers and bars ---------- */
  // 1,000,000 looks the same on every computer, whatever its language. The counting below depends on the commas.
  const plain = Number.prototype.toLocaleString; Number.prototype.toLocaleString = function (l, o) { return plain.call(this, l && l.length !== 0 ? l : 'en-US', o); };
  const shown = {}, running = {}, kindOf = { arc: 'money', gem: 'money', level: 'level' };
  function count(e, to, key, format = n => Math.round(n).toLocaleString(), kind = kindOf[key] || 'other') {
    const from = key in shown ? shown[key] : key ? to : 0; if (key) { running[key]?.kill(); shown[key] = to; }
    if (quiet(kind) || from == to || !e) { if (e) e.textContent = format(to); return; }
    const n = { v: from }; e.textContent = format(from); if (key) shown[key] = from;
    const w = g.to(n, { v: to, duration: Math.min(1.1, .45 + Math.log10(1 + Math.abs(to - from)) * .13), ease: 'power3.out', onUpdate: () => { e.textContent = format(n.v); if (key) shown[key] = n.v; }, onComplete: () => { e.textContent = format(to); if (key) shown[key] = to; } });
    if (key) { running[key] = w; if (to > from) spring(e, { sx: 1, sy: 1 }, 'release', { kick: { sx: 6, sy: 6 } }); }
    return w;
  }
  function tally(b) { const t = b.textContent; if (/^[\d,]{2,}$/.test(t) && !still()) count(b, +t.replace(/,/g, ''))?.eventCallback('onComplete', () => b.textContent = t); }
  let barWas;
  function progress(i, rank, pct) { // fills up; on a new rank it fills to the end, flashes, and starts again
    const was = barWas; barWas = { rank, pct }; i.style.width = pct + '%'; if (quiet('level') || !was || (was.rank == rank && was.pct == pct)) return; g.killTweensOf(i);
    if (rank > was.rank) g.timeline().fromTo(i, { width: was.pct + '%' }, { width: '100%', duration: .4, ease: 'power2.in' }).fromTo(i, { filter: 'brightness(3)' }, { filter: 'brightness(1)', duration: .3, clearProps: 'filter' }).fromTo(i, { width: '0%' }, { width: pct + '%', duration: .7, ease: 'arcOut' }, '<');
    else g.fromTo(i, { width: was.pct + '%' }, { width: pct + '%', duration: .8, ease: 'arcOut' });
  }

  /* ---------- notices ---------- */
  function noteIn(c, special) { if (!quiet('slide')) { track([c]); g.fromTo(c, { x: 140, rotation: 4, opacity: 0 }, { x: 0, rotation: 0, opacity: 1, duration: .7, ease: 'arcSoft', clearProps: 'transform,opacity', onComplete: free([c]) }); } if (quiet('notes')) return; g.fromTo(c.firstElementChild, { scale: 0, rotation: -50 }, { scale: 1, rotation: 0, duration: .8, delay: .14, ease: 'arcSpring', clearProps: 'transform' }); if (special) { const i = document.createElement('u'); i.className = 'glint'; c.append(i); g.fromTo(i, { xPercent: -130 }, { xPercent: 130, duration: 1, delay: .3, ease: 'power2.inOut', onComplete: () => i.remove() }); } }
  const noteOut = (c, done) => out(c, done, { x: 90, height: 0, paddingTop: 0, paddingBottom: 0, marginBottom: -10, duration: .3, ease: 'arcIn', kind: 'slide' });
  function banner(o) {
    if (quiet('notes')) return setTimeout(() => o.remove(), 2400);
    const s = scope(o); s.timeline({ onComplete: () => { o.remove(); s.kill(); } }).set(o, { xPercent: -50 }).fromTo(o, { y: -110, scale: .7, rotationX: -70, transformPerspective: 700, opacity: 0 }, { y: 0, scale: 1, rotationX: 0, opacity: 1, duration: .8, ease: 'arcSpring' }).fromTo(o.children, { y: 12, opacity: 0 }, { y: 0, opacity: 1, duration: .4, stagger: .08, ease: 'arcOut' }, .12).call(() => { const r = o.getBoundingClientRect(); burst(r.left + r.width / 2, r.bottom - 8, ['spark'], 22, false, ['#ffd34d', '#fff', '#ff8a5c']); }, null, .2).to(o, { y: -120, scale: .9, opacity: 0, duration: .35, ease: 'arcIn' }, 2.5);
  }
  function loading(e) { const d = document.createElement('i'); d.className = 'dots'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = '<i></i><i></i><i></i>'; e.prepend(d); return e; }

  /* ---------- pointer: hover, press, tilt, drag ---------- */
  const CARD = '.cab,.closet>.item,.closet>button,.tier', ROW = '.rank,.most li,.notice', NOT = '.tiles *,#box *,.ghost *';
  let card, sheen, held, hoverBtn, ambient; const mouse = e => e.pointerType == 'mouse';
  const lamp = () => { if (!sheen) { sheen = document.createElement('i'); sheen.className = 'sheen'; } return sheen; };
  const drop = () => { if (card) { spring(card, { y: 0, x: 0, rx: 0, ry: 0 }); sheen?.remove(); card = null; } };
  document.addEventListener('pointerover', e => {
    if (!mouse(e) || quiet('hover')) return; const t = e.target; if (!t.closest || t.closest(NOT)) return;
    const c = t.closest(CARD) || t.closest(ROW), b = t.closest('button:not(:disabled)');
    if (c != card) { drop(); if (c) { card = c; const row = c.matches(ROW); spring(c, row ? { x: 5 } : { y: config.lift.card }); if (!row && level.tilt) { lamp().className = 'sheen r' + tierOf(c); c.prepend(sheen); } } }
    if (b != hoverBtn) { if (hoverBtn) spring(hoverBtn, { x: 0, y: 0 }); hoverBtn = b && b != c ? b : null; if (hoverBtn) spring(hoverBtn, hoverBtn.closest('header') ? { x: 4 } : { y: config.lift.button }); }
  });
  document.documentElement.addEventListener('pointerleave', () => { drop(); if (hoverBtn) { spring(hoverBtn, { x: 0, y: 0 }); hoverBtn = null; } });
  document.addEventListener('pointermove', e => {
    if (!mouse(e) || still() || !level.tilt) return;
    if (ambient?.isConnected && on('world')) spring(ambient, { x: (e.clientX / innerWidth - .5) * -50, y: (e.clientY / innerHeight - .5) * -36 }, 'drift');
    if (!card || card.matches(ROW) || !on('hover')) return; const r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5, soft = Math.min(1, 260 / r.width);
    spring(card, { rx: -y * config.tilt * soft, ry: x * config.tilt * soft, y: config.lift.card }, 'tilt'); if (sheen) sheen.style.transform = `translate(${(x * r.width).toFixed(1)}px,${(y * r.height).toFixed(1)}px)`;
  }, { passive: true });
  document.addEventListener('pointerdown', e => { const b = e.target.closest?.('button:not(:disabled)'); if (!b || e.button || b.closest(NOT) || quiet('press')) return; held = b; spring(b, { sx: .95, sy: .92 }, 'press'); });
  const letGo = () => { if (held) { spring(held, { sx: 1, sy: 1 }, 'release'); held = null; } };
  for (const t of ['pointerup', 'pointercancel', 'blur']) addEventListener(t, letGo);

  // drag to turn something in 3D; it keeps its momentum, then swings back
  function inspect(e, o = {}) {
    if (!e || still()) return; const s = scope(e); let id, px, py, dragged = false; e.classList.add('grab'); if (o.base) spring(e, {}, 'drag', { base: o.base });
    s.on(e, 'pointerdown', v => { if (v.button) return; id = v.pointerId; px = v.clientX; py = v.clientY; dragged = false; });
    s.on(window, 'pointermove', v => { if (v.pointerId !== id) return; const dx = v.clientX - px, dy = v.clientY - py; if (Math.abs(dx) + Math.abs(dy) > 5) dragged = true; spring(e, { ry: Math.max(-65, Math.min(65, dx * .45)), rx: Math.max(-35, Math.min(35, -dy * .3)) }, 'tilt'); });
    for (const t of ['pointerup', 'pointercancel']) s.on(window, t, v => { if (v.pointerId !== id) return; id = undefined; spring(e, { rx: 0, ry: 0 }, 'drag'); });
    s.on(e, 'click', v => { if (dragged) { v.stopPropagation(); v.preventDefault(); dragged = false; } }, true); return s;
  }
  // mouse users can throw the horizontal shelves; touch already does this natively
  document.addEventListener('pointerdown', e => {
    const box = e.target.closest?.('.shelf'); if (!box || !mouse(e) || e.button || still()) return; g.killTweensOf(box);
    const x0 = e.clientX, left = box.scrollLeft, s = scope(box); let v = 0, last = x0, t = performance.now(), on = false;
    s.on(window, 'pointermove', m => { if (!on && Math.abs(m.clientX - x0) < 6) return; if (!on) { on = true; box.classList.add('dragging'); drop(); letGo(); } const now = performance.now(); v = v * .6 + (last - m.clientX) / Math.max(1, now - t) * .4; last = m.clientX; t = now; box.scrollLeft = left + x0 - m.clientX; });
    for (const type of ['pointerup', 'pointercancel']) s.on(window, type, () => {
      s.kill(); if (!on) return; const stopClick = c => { c.stopPropagation(); c.preventDefault(); }; box.addEventListener('click', stopClick, { capture: true, once: true }); setTimeout(() => box.removeEventListener('click', stopClick, true));
      if (performance.now() - t > 80) v = 0; g.to(box, { scrollLeft: box.scrollLeft + v * 420, duration: .9, ease: 'power3.out', onComplete: () => box.classList.remove('dragging') });
    });
  });

  /* ---------- page observer: entrances, off-screen pausing, cleanup ---------- */
  function watch(app, selector) {
    const root = document.documentElement, tab = () => root.classList.toggle('hidden-tab', document.hidden); document.addEventListener('visibilitychange', tab); tab();
    addEventListener('resize', fit); calmQuery.addEventListener?.('change', () => still() && rest());
    ambient = document.createElement('div'); ambient.id = 'ambient'; ambient.setAttribute('aria-hidden', 'true'); ambient.innerHTML = '<i></i><i></i><i></i>'; document.body.prepend(ambient);
    const seen = new IntersectionObserver(list => { const now = list.filter(e => e.isIntersecting).map(e => e.target); now.forEach(e => { seen.unobserve(e); e.querySelectorAll(':scope>b').forEach(tally); }); reveal(now, { solid: true }); });
    const loops = new IntersectionObserver(list => list.forEach(e => e.target.classList.toggle('offscreen', !e.isIntersecting)));
    new MutationObserver(records => {
      const isFresh = performance.now() < freshUntil, near = []; let gone = false;
      for (const r of records) { if (r.removedNodes.length) gone = true; for (const node of r.addedNodes) {
        if (node.nodeType != 1 || !node.isConnected || node.closest('.stage') || node.matches('.sheen,.glint,.pill')) continue;
        for (const e of [node, ...node.querySelectorAll('svg,.r5,.stand,' + selector)]) { if (e.tagName == 'svg' ? !e.parentNode.classList.contains('posed') /* a resting picture has nothing to pause, and the class would restyle all of it */ && e.querySelector('.ca,.fx,.az-dash,.az-twinkle,[class*=cf-]') : e.matches('.r5,.stand')) loops.observe(e); if (isFresh && !quiet('page') && e.matches(selector)) near.push(e); }
      } }
      if (near.length) { const rects = near.map(e => e.getBoundingClientRect().top), now = near.filter((e, i) => rects[i] < innerHeight); near.forEach((e, i) => rects[i] >= innerHeight && seen.observe(e)); now.forEach(e => e.querySelectorAll(':scope>b').forEach(tally)); reveal(now, { delay: .05 }); }
      if (gone && g) sweep();
    }).observe(app, { childList: true, subtree: true });
  }

  /* ---------- 3D: loaded on first use ---------- */
  let loading3d;
  // A script that is only fetched when it is needed. A failed one can be asked for again.
  const wanted = {}, ran = new Set(), script = src => wanted[src] = wanted[src] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { ran.add(src); ok(); }; s.onerror = () => { delete wanted[src]; s.remove(); no(new Error('Could not load ' + src)); }; document.head.append(s); });
  script.done = src => ran.has(src); script.ahead = src => { if (wanted[src] || script.ahead[src]) return; script.ahead[src] = 1; const l = document.createElement('link'); l.rel = 'preload'; l.as = 'script'; l.href = src; document.head.append(l); };
  const load3d = () => loading3d = loading3d || (async () => { if (still() || !level.webgl) return loading3d = null; const l = ['lib/three.min.js', 'motion3d.js?v=4']; l.forEach(script.ahead); for (const f of l) await script(f); })().catch(e => { loading3d = null; throw e; }); // no time limit here: a slow connection must not switch 3D off

  return { config, calm, still, on, quiet, prefs, get device() { return calmQuery.matches; }, setQuality, get level() { return level; }, cap: fps => g?.ticker.fps(fps || 240), eases, cssSpring, scope, sweep, anim, spring, burst, coins, middle, reveal, pop, glint, modal, out, fadeCopy, leave, enter, fresh, shuffle, tabs, count, progress, noteIn, noteOut, banner, loading, inspect, watch, load3d, script,
    stats: () => ({ tweens: g ? g.globalTimeline.getChildren().length : 0, springs: awake.size, particles: parts.length, scopes: scopes.size, tracked: tracked.size }) };
})();
