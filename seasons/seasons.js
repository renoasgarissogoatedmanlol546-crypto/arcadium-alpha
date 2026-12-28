/* Holiday themes. The owner puts one on for everyone (Owner Dashboard, Themes); it arrives with the server's sign of life (Live.beat).
   A theme has colors (here) and a scene (scenes.js, loaded when it is first needed). Three canvases: a still one and a moving one behind the page,
   and the strip at the top. All of it pauses in games, pack openings and hidden tabs, and is one still picture on Low graphics or with reduced motion. */
const Season = (() => {
  'use strict';
  const LIST = {
    xmas: { name: 'Christmas', text: 'Fairy lights, Santa with his reindeer, snow and northern lights', card: '#122445', side: '#0b1830', a: '#ffd35c', bg: '#0f2a55' },
    newyear: { name: 'New Year', text: 'Fireworks, disco balls and the new year in gold', card: '#1d1845', side: '#110d30', a: '#ffd34d', bg: '#1b1450' },
    lunar: { name: 'Lunar New Year', text: 'Red lanterns and a dragon chasing its pearl', card: '#42101a', side: '#2b0910', a: '#ffcf5c', bg: '#5c0d17' },
    valentine: { name: 'Valentine’s Day', text: 'Beating hearts, balloons and flying love letters', card: '#43163f', side: '#2c0d2b', a: '#ff9dbd', bg: '#5e1546' },
    patrick: { name: 'St. Patrick’s Day', text: 'A pot of gold that leaps along its rainbow', card: '#0f3a2b', side: '#08271d', a: '#ffd95c', bg: '#0d4432' },
    eid: { name: 'Ramadan and Eid', text: 'Glowing lanterns, a crescent moon and white birds', card: '#1a2658', side: '#0f1840', a: '#ffd98a', bg: '#1c2b66' },
    easter: { name: 'Easter', text: 'Painted eggs, a hopping rabbit and its chicks', card: '#352a63', side: '#241c4a', a: '#ffd77a', bg: '#6a4a9a' },
    summer: { name: 'Summer', text: 'Sunset, waves, a leaping dolphin and a beach ball', card: '#3a1c56', side: '#28123f', a: '#ffc56b', bg: '#c2467a' },
    july4: { name: '4th of July', text: 'Bunting, a banner plane and red, white and blue fireworks', card: '#16225a', side: '#0c1540', a: '#ffd75e', bg: '#122058' },
    halloween: { name: 'Halloween', text: 'Pumpkins, spiders, ghosts and a witch with her bats', card: '#26143f', side: '#180c2b', a: '#ff9d3d', bg: '#2a1248' },
    diwali: { name: 'Diwali', text: 'Oil lamps, marigolds, rangoli and spinning sparks', card: '#33133f', side: '#210b2d', a: '#ffc34d', bg: '#3a1258' },
    thanksgiving: { name: 'Thanksgiving', text: 'Autumn leaves, geese and a turkey out for a walk', card: '#431d1c', side: '#2e1214', a: '#ffbe5c', bg: '#8a3a30' },
    hanukkah: { name: 'Hanukkah', text: 'A menorah that lights up and a spinning dreidel', card: '#13265e', side: '#0b1843', a: '#ffdc7a', bg: '#0f2566' },
    birthday: { name: 'Birthday party', text: 'Balloons, cake, confetti and a banner plane', card: '#34206e', side: '#221350', a: '#ffd34d', bg: '#4a1f8a' },
  };
  const css = document.createElement('style'), root = document.documentElement; css.textContent = Object.entries(LIST).map(([k, x]) => `:root[data-season=${k}] body{--card:${x.card}f2;--side:${x.side}e0;--a:${x.a};background:${x.bg}}`).join('\n'); document.head.append(css);

  let given = null, trying, id = '', still = false, cv = [], scene, E, raf = 0, nap = 0, last = 0, clock = 40, lost;
  try { given = JSON.parse(localStorage.arcadiumSeason || 'null'); } catch (e) { } // so the page opens in the right theme
  const good = x => x && LIST[x.id] && !(x.until && Date.parse(x.until) <= serverNow()) ? x.id : '', shown = () => trying ?? (S.noSeason ? '' : good(given)), FPS = { medium: 30, high: 60, ultra: 60 };
  const rests = () => Motion.calm() || !Motion.on('world') || !FPS[S.gfx], away = () => document.hidden || document.body.classList.contains('playing') || !!document.querySelector('#cine');
  const load = () => window.Scenes || typeof Scenes == 'object' ? Promise.resolve(true) : lost ||= script('seasons/scenes.js?v=1').then(() => typeof Scenes == 'object' || (lost = null, false));

  // Called by hud() whenever settings change. True: a holiday theme covers the player's own.
  function apply() {
    const want = shown(), rest = rests(); if (want == id && rest == still && (cv.length || !want)) { wake(); return !!id; }
    const fresh = want != id; id = want; still = rest; if (id) root.dataset.season = id; else delete root.dataset.season;
    if (!id) { cancelAnimationFrame(raf); raf = 0; cv.forEach(c => c.remove()); cv = []; scene = null; return false; }
    load().then(ok => { if (!ok || id != want) return; if (!cv.length) { cv = ['back', 'move', 'top'].map(k => { const c = document.createElement('canvas'); c.id = 'season-' + k; c.setAttribute('aria-hidden', 'true'); return c; }); document.body.prepend(...cv); slide(); } if (fresh) { cv[2].classList.remove('in'); void cv[2].offsetWidth; cv[2].classList.add('in'); } build(); }); return true;
  }
  function build() {
    if (!cv.length) return; const [back, move, top] = cv, W = innerWidth, H = innerHeight, T = top.clientHeight || E?.T || 130, dpr = devicePixelRatio || 1, fine = S.gfx == 'ultra' ? Math.min(dpr, 1.5) : S.gfx == 'medium' ? .75 : 1;
    const size = (c, w, h, q) => { c.width = Math.max(1, w * q | 0); c.height = Math.max(1, h * q | 0); const g = c.getContext('2d'); g.setTransform(q, 0, 0, q, 0, 0); return g; }, w = top.clientWidth || E?.w || W;
    // The strip is narrower than the page beside the left menu, so it gets a scene of its own width.
    const k = GFX[S.gfx].bits || .6, base = { T, s: T / 130, k, still }; E = { T, w }; scene = { a: Scenes.make(id, { ...base, W, H }), b: Scenes.make(id, { ...base, W: w, H: T }), W, H, w, T };
    scene.g = [size(back, W, H, Math.min(dpr, 1.5)), size(move, W, H, fine), size(top, w, T, Math.min(dpr, 2))]; scene.a.back(scene.g[0]); draw(0);
    wake();
  }
  function draw(dt) { const { a, b, g, W, H, w, T } = scene; g[1].clearRect(0, 0, W, H); a.move(g[1], clock, dt); g[2].clearRect(0, 0, w, T); b.top(g[2], clock, dt); }
  function frame(now) {
    raf = 0; if (!scene || !id || still) return; if (away()) { nap ||= setTimeout(() => { nap = 0; wake(); }, 400); return; }
    const gap = 1000 / FPS[S.gfx]; if (now - last < gap - 2) return void (raf = requestAnimationFrame(frame)); const dt = Math.min(.05, (now - last) / 1000); last = now; clock += dt; draw(dt); raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (scene && !still && !raf && !nap) raf = requestAnimationFrame(frame); };
  // Scrolling lifts the decorations until only their tips are left, so they never hang over what you read.
  const slide = () => { if (cv[2]) cv[2].style.translate = '0 ' + -Math.min(scrollY, cv[2].clientHeight - 12) + 'px'; }; addEventListener('scroll', slide, { passive: true });
  const poke = (e, push) => { if (!scene || still || away()) return; const r = cv[2].getBoundingClientRect(); if (e.clientY < r.bottom) scene.b.poke(e.clientX - r.left, e.clientY - r.top, push); };
  addEventListener('pointermove', e => poke(e, e.movementX || 4), { passive: true }); addEventListener('pointerdown', e => poke(e, Math.random() < .5 ? 70 : -70), { passive: true });
  let later; addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => { if (scene && (scene.W != innerWidth || scene.H != innerHeight)) { build(); slide(); } }, 150); });

  // From the server. Undefined: it does not know themes yet.
  function take(t) { if (t === undefined || JSON.stringify(t) == JSON.stringify(given)) return; given = t; localStorage.arcadiumSeason = JSON.stringify(t); hud(); document.dispatchEvent(new Event('season')); }
  // A small moving picture of a theme for the dashboard. Moves while f says so.
  async function picture(c, key, f) {
    if (!await load()) return; const W = 760, H = 451, g = c.getContext('2d'), q = c.width / W, mk = rest => Scenes.make(key, { W, H, T: 130, s: 1, k: .6, still: rest }); let sc = mk(true), t = 40, was = 0, on = false; const bg = document.createElement('canvas'); bg.width = c.width; bg.height = c.height; const b = bg.getContext('2d'); b.scale(q, q); sc.back(b);
    const one = dt => { g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(bg, 0, 0); g.setTransform(q, 0, 0, q, 0, 0); sc.move(g, t, dt); sc.top(g, t, dt); }; one(0); const step = now => { if (!c.isConnected || !f() || rests()) { on = false; return; } if (now - was > 30) { const dt = Math.min(.05, (now - was) / 1000); was = now; t += dt; one(dt); } requestAnimationFrame(step); };
    return () => { if (on || rests()) return; if (!on) { on = true; sc = mk(false); requestAnimationFrame(step); } };
  }
  return { LIST, apply, take, picture, get id() { return id; }, get given() { return good(given) ? given : null; }, get trying() { return trying; }, try(k) { trying = k; hud(); } };
})();
