/* The Settings page: themes, graphics and sound. Saved values live in S (index.html); themes in themes.js; songs in sound/music.js. */
let setTab = 'look', setArt = null;
const FPS_STEPS = [10, 30, 60, 90, 120, 144, 240, 360, 500, 1000, 0]; // 0: no limit

// a rocker switch: a real checkbox, so keyboard and screen readers work
function rocker(box, title, hint, on, change) {
  const l = el('label', box), text = el('span', l); l.className = 'set-row'; el('b', text, title); if (hint) el('small', text, hint);
  const c = el('input', l); c.type = 'checkbox'; c.className = 'rocker'; c.setAttribute('role', 'switch'); c.checked = on; c.onchange = () => change(c.checked, c); return c;
}
// a fader with lit segments. write turns the position into the text beside it
function fader(box, title, hint, value, max, write, move, done) {
  const l = el('label', box), text = el('span', l), out = document.createElement('output'), r = document.createElement('input'); l.className = 'set-row fade'; el('b', text, title); if (hint) el('small', text, hint);
  r.type = 'range'; r.className = 'led'; r.min = 0; r.max = max; r.value = value; r.style.setProperty('--n', max > 20 ? 20 : max);
  const show = () => { r.style.setProperty('--v', r.value / max * 100 + '%'); out.textContent = write(+r.value); r.setAttribute('aria-valuetext', out.textContent); };
  r.oninput = () => { show(); move?.(+r.value, r); show(); }; r.onchange = () => done?.(+r.value); show(); l.append(r, out); return { r, show };
}

function themeRoom(box) {
  if (Season.given) { const p = el('section', box); p.className = 'panel set-panel'; el('h3', p, Season.LIST[Season.given.id].name + ' is on'); rocker(p, 'Show holiday themes', 'ARCADIUM is decorated for everyone right now. Off: you see the theme you picked below.', !S.noSeason, v => { S.noSeason = !v; save(); hud(); }).id = 'season'; }
  const cards = []; setArt?.free(); const art = setArt = Themes.painter(); if (art) Motion.scope(box).add(() => { art.free(); if (setArt == art) setArt = null; });
  const paint = (x, time) => { if (!art || art.lost || !art.ready(x.t.id)) return false; art.draw(x.t.id, 320, 190, time); x.cv.getContext('2d').drawImage(art.cv, 0, 0); return true; };
  const group = (title, hint, list) => {
    const s = el('section', box); s.className = 'panel set-panel'; el('h3', s, title); el('p', s, hint).className = 'set-hint'; const grid = el('div', s); grid.className = 'set-themes';
    for (const t of list) {
      const b = el('button', grid), scr = el('span', b), cv = el('canvas', scr), mini = el('span', scr); b.className = 'set-theme'; b.setAttribute('aria-pressed', S.site == t.id); scr.className = 'scr'; mini.className = 'mini'; mini.innerHTML = '<i></i><i></i><i></i>'; el('span', b, t.name).className = 'nm';
      cv.width = 320; cv.height = 190; cv.setAttribute('aria-hidden', 'true'); scr.style.cssText = `--tb:${t.bg};--tb2:${t.bg2};--tc:${t.card};--ta:${t.a}`; const x = { t, b, cv }; cards.push(x); if (!t.live) cv.remove();
      b.onclick = () => { S.site = t.id; save(); hud(); cards.forEach(c => c.b.setAttribute('aria-pressed', c.t.id == S.site)); };
      if (t.live) { let raf = 0, clock = 40, last = 0; const go = () => { if (!raf && !Motion.quiet('world')) { last = performance.now(); raf = requestAnimationFrame(step); } }, step = now => { raf = 0; if (!b.isConnected || !(b.matches(':hover') || b.matches(':focus-visible'))) return; if (now - last > 30) { clock += Math.min(.1, (now - last) / 1000); last = now; paint(x, clock); } raf = requestAnimationFrame(step); }; b.onpointerenter = b.onfocus = go; }
    }
  };
  group('Live themes', Motion.still() ? 'These move on Medium graphics and higher. On Low graphics or with reduced motion you see a still picture.' : 'The whole background moves, and follows your pointer a little. It pauses while you play.', Themes.all.filter(t => t.live));
  group('Still themes', 'Plain colors, lightest on your device.', Themes.all.filter(t => !t.live));
  // draws the little screens one by one as their programs become ready, so the page never stutters
  const todo = cards.filter(x => x.t.live), one = () => { if (!box.isConnected || !todo.length || !art) return; const i = todo.findIndex(x => paint(x, 40)); if (i >= 0) todo.splice(i, 1)[0].b.classList.add('drawn'); setTimeout(one, i < 0 ? 60 : 16); }; todo.forEach(x => art?.ready(x.t.id)); setTimeout(one, 60);
}

/* The effects of Highway Rush and Moto Rush, each from 0 (off) to 3 (high). RX_SET: what the levels use; S.rx holds what the player set by hand. highway-world.js reads rx() when a run starts. */
const RX = [ // key, name, what it does, name of the lowest step where it is not simply off
  ['sky', 'Atmospheric scattering', 'Color of the sky, haze and distant hills.'], ['smoke', 'Volumetric smoke', 'Tires, exhaust, steam and dust.'], ['leaf', 'Foliage', 'Trees, bushes and grass.', 'Simple'], ['water', 'Water', 'Waves, foam and reflections.', 'Simple'], ['paint', 'Materials', 'How rough or shiny surfaces are, and what paint reflects.', 'Simple'],
  ['glow', 'Light through leaves', 'Leaves and grass light up against the sun.'], ['rays', 'Volumetric light', 'Sun shafts and cones of light under lamps.'], ['ao', 'Ambient occlusion', 'Soft shadows where things meet.'], ['blur', 'Motion blur', 'Grows with your speed. Your own vehicle stays sharp.'],
  ['shadow', 'Shadows', 'Sharpness of the shadows of vehicles, trees and bridges.'], ['mirror', 'Reflections on the wet road', 'High also shows buildings and trees.'], ['aa', 'Edge smoothing', 'Fewer jagged edges.'], ['res', 'Resolution', 'How many pixels are drawn. The biggest effect on speed.', 'Low'],
  ['flame', 'Exhaust flames', 'Backfires and nitro: flames, sparks and smoke.'], ['haze', 'Heat haze', 'Hot air that shimmers behind the exhaust.'],
], RX_SET = { verylow: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0], low: [1, 1, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0], medium: [2, 2, 1, 2, 1, 2, 1, 1, 1, 1, 1, 1, 1, 2, 0], high: [2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2, 2], ultra: [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 2, 3, 3, 3] };
// the driving games can have their own level, Very Low included. Empty: the one of the whole site
const DRIVE = { verylow: 'Very Low', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' }, driveLevel = () => DRIVE[S.drive] ? S.drive : S.gfx;
const rx = (gfx = driveLevel()) => Object.fromEntries(RX.map(([k], i) => [k, [0, 1, 2, 3].includes(S.rx?.[k]) ? S.rx[k] : (RX_SET[gfx] || RX_SET.high)[i]]));

/* The first-person view of Highway Rush and Moto Rush (X). S.fp holds what the player chose; highway-cockpit.js reads firstPerson() when a run starts. */
const FP_BASE = { on: 1, fov: 68, up: 0, back: 0, tilt: 0, shake: 100, head: 100, apex: 1, glove: 'black', hands: 1, wheel: 1, pedals: 1, shift: 1, rider: 1 }, FP = [ // key, name, what it does, name of the lowest step where it is not simply off
  ['cabin', 'Interior detail', 'Shapes, arms and sharpness of the dashboards.', 'Simple'], ['stuff', 'Interior materials', 'Grain of leather, suede, wood, carpet and gloves.'], ['mirror', 'Mirrors', 'How sharp the rear-view and side mirrors are. Each shows its own side.'], ['shade', 'Interior shadows', 'Sun through the windows.'], ['dash', 'Dashboard light', 'Instruments light up the cabin at night.'], ['glass', 'Rain on the windshield', 'Drops, streaks and wipers.'], ['blur', 'Motion blur outside', 'Needs Motion blur above. The cockpit stays sharp.'], ['rate', 'Mirror updates', 'How often the mirrors are drawn. High: every mirror in every picture.', 'Lowest'],
], FP_SET = { verylow: [0, 0, 0, 0, 1, 0, 0, 0], low: [0, 0, 0, 0, 1, 1, 0, 0], medium: [1, 1, 1, 1, 2, 1, 1, 1], high: [2, 2, 2, 2, 3, 2, 2, 2], ultra: [3, 3, 3, 3, 3, 3, 3, 3] };
const firstPerson = () => ({ ...FP_BASE, ...Object.fromEntries(FP.map(([k], i) => [k, (FP_SET[S.fp?.set] || FP_SET[driveLevel()] || FP_SET.high)[i]])), ...Object.fromEntries(Object.entries(S.fp || {}).filter(([k, v]) => k in FP_BASE ? typeof v == typeof FP_BASE[k] : FP.some(f => f[0] == k) && [0, 1, 2, 3].includes(v))) });

/* How Highway Rush and Moto Rush drive. S.dr holds what the player chose; highway-rules.js reads driving() when a run starts and has the meaning of every number. */
const AIDS = { steer: 1, tc: 2, abs: 1, esp: 1, manual: 0 }, AID_MOST = { steer: 2, tc: 3, abs: 1, esp: 1, manual: 1 }, AID_SETS = { Realistic: { steer: 1, tc: 2, abs: 1, esp: 1 }, Assisted: { steer: 2, tc: 3, abs: 1, esp: 1 }, Simulation: { steer: 0, tc: 1, abs: 0, esp: 0 } };
const driving = () => Object.fromEntries(Object.entries(AIDS).map(([k, v]) => [k, Number.isInteger(S.dr?.[k]) && S.dr[k] >= 0 && S.dr[k] <= AID_MOST[k] ? S.dr[k] : v]));

function driveRoom(box) {
  const p = el('section', box); p.className = 'panel set-panel'; el('h3', p, 'How it drives'); el('p', p, 'For Highway Rush and Moto Rush, in every view. Changes start with your next run. On a touch screen the car always follows your finger.').className = 'set-hint';
  const sets = el('div', p), rows = el('div', p), put = (k, v) => { S.dr = { ...S.dr, [k]: v }; }, done = () => { save(); mark(); }; sets.className = 'set-sets'; sets.setAttribute('role', 'group'); sets.setAttribute('aria-label', 'Driving style');
  const mark = () => { const now = driving(); for (const b of sets.children) b.setAttribute('aria-pressed', Object.entries(AID_SETS[b.textContent]).every(([k, v]) => now[k] == v)); };
  for (const name in AID_SETS) el('button', sets, name).onclick = () => { S.dr = { ...S.dr, ...AID_SETS[name] }; done(); draw(); };
  const draw = () => { rows.replaceChildren(); const now = driving(), turn = (k, t, hint) => rocker(rows, t, hint, now[k], v => { put(k, v ? 1 : 0); done(); });
    fader(rows, 'Steering assist', 'Off: you turn the wheel and straighten it yourself. Low: let go, and your hands bring the car straight. Medium: the car also keeps you from steering too far.', now.steer, 2, v => ['Off', 'Low', 'Medium'][v], v => put('steer', v), done);
    fader(rows, 'Traction control', 'Takes back gas when the wheels spin.', now.tc, 3, v => ['Off', 'Low', 'Medium', 'High'][v], v => put('tc', v), done);
    turn('abs', 'ABS', 'Keeps the wheels from locking when you brake hard. The City 125 has none.'); turn('esp', 'Stability control', 'Brakes single wheels to catch a slide. Cars only.');
    turn('manual', 'Manual gearbox', 'You change gear: R up and F down, B and X on a controller, or the buttons on the screen.'); mark(); }; draw();
}

function seatRoom(box) {
  const put = (k, v) => { S.fp = { ...S.fp }; if (v === undefined) delete S.fp[k]; else S.fp[k] = v; save(); }, panel = (title, text) => { const p = el('section', box); p.className = 'panel set-panel'; el('h3', p, title); if (text) el('p', p, text).className = 'set-hint'; return p; }, LEVEL = ['Off', 'Low', 'Medium', 'High'], f = firstPerson();
  const c = panel('First-person camera', 'Sit in the car or on the motorcycle in Highway Rush and Moto Rush. Press X, tap View, or press Y on a controller to change the view. Changes here start with your next run.');
  rocker(c, 'First-person view', 'Off: X and the View button do nothing.', f.on, v => put('on', v ? 1 : 0)).id = 'seat';
  const slide = (k, t, hint, min, max, unit) => fader(c, t, hint, f[k] - min, max - min, v => (min < 0 && v + min > 0 ? '+' : '') + (v + min) + unit, v => { S.fp = { ...S.fp, [k]: v + min }; }, save);
  slide('fov', 'Field of view', 'Higher shows more at the sides.', 45, 90, '°'); slide('up', 'Seat height', '', -8, 8, ' cm'); slide('back', 'Seat forward or back', 'Higher moves you back.', -10, 10, ' cm'); slide('tilt', 'Look up or down', '', -10, 10, '°');
  slide('shake', 'Camera shake', 'Road, engine and bumps.', 0, 150, '%'); slide('head', 'Head movement', 'Your head moves when you brake, speed up and turn.', 0, 150, '%'); rocker(c, 'Look into the turn', 'The view turns a little to where you steer.', f.apex, v => put('apex', v ? 1 : 0));
  el('button', c, 'Reset the camera').onclick = () => { for (const k of ['fov', 'up', 'back', 'tilt', 'shake', 'head', 'apex']) { S.fp = { ...S.fp }; delete S.fp[k]; } save(); box.replaceChildren(); seatRoom(box); };
  const a = panel('Driver'); for (const [k, t, hint] of [['hands', 'Hands', 'Arms and gloves. They steer, move on the wheel in long turns and change gear. Off: hidden.'], ['wheel', 'Steering wheel', 'It turns with your steering.'], ['pedals', 'Pedals and feet', ''], ['shift', 'Gear changes', 'Lever, paddles or foot, as each vehicle has it.'], ['rider', 'Motorcycle rider', 'Throttle hand, brake and clutch levers, and leaning.']]) rocker(a, t, hint, f[k], v => put(k, v ? 1 : 0));
  const g = panel('Gloves'), row = el('div', g); row.className = 'set-gloves'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Gloves');
  for (const [id, name, one, two] of [['black', 'Black', '#16171a', '#2c2f36'], ['red', 'Red', '#a30f17', '#15161a'], ['white', 'White', '#c9ccd1', '#8d929b'], ['stripe', 'Racing stripes', '#123f8c', '#c4c7cd'], ['check', 'Checkered', '#17181b', '#c4c7cd'], ['track', 'Track', '#e07a10', '#14161b']]) { const b = el('button', row); el('i', b).style.background = `linear-gradient(135deg,${one} 50%,${two} 50%)`; el('span', b, name); b.setAttribute('aria-pressed', f.glove == id); b.onclick = () => { put('glove', id); [...row.children].forEach(o => o.setAttribute('aria-pressed', o == b)); }; }
  const q = panel('Inside graphics', 'Auto follows the graphics quality on the Graphics page.'), sets = el('div', q), rows = el('div', q); sets.className = 'set-sets'; sets.setAttribute('role', 'group'); sets.setAttribute('aria-label', 'Inside graphics level');
  const draw = () => { rows.replaceChildren(); sets.replaceChildren(); const now = firstPerson(); for (const [id, name] of [['', 'Auto'], ...Object.entries(DRIVE)]) { const b = el('button', sets, name), own = FP.some(([k]) => S.fp?.[k] >= 0); b.setAttribute('aria-pressed', !own && (S.fp?.set || '') == id); b.onclick = () => { S.fp = { ...S.fp, set: id }; for (const [k] of FP) delete S.fp[k]; save(); draw(); }; }
    for (const [k, t, hint, off] of FP) fader(rows, t, hint, now[k], 3, v => v ? LEVEL[v] : off || 'Off', v => { S.fp = { ...S.fp, [k]: v }; }, () => { save(); for (const b of sets.children) b.setAttribute('aria-pressed', false); }); }; draw();
}

function gfxRoom(box) {
  const p = el('section', box); p.className = 'panel set-panel'; el('h3', p, 'Graphics quality'); const row = el('div', p); row.className = 'set-levels'; const keys = Object.keys(GFX);
  keys.forEach((k, i) => { const b = el('button', row), bars = el('span', b); bars.className = 'bars'; bars.setAttribute('aria-hidden', 'true'); keys.forEach((_, j) => el('i', bars).className = j <= i ? 'lit' : ''); el('b', b, GFX[k].name); el('small', b, GFX[k].text); b.setAttribute('aria-pressed', k == S.gfx); b.onclick = () => { setGfx(k); [...row.children].forEach((c, j) => c.setAttribute('aria-pressed', keys[j] == k)); autos.forEach(a => a.show()); }; });
  if (Motion.calm()) el('p', p, (Motion.device ? 'Your device asks for reduced motion' : 'Reduced Motion is on') + ', so animations stay minimal at every level.').className = 'set-hint';
  const e = el('section', box); e.className = 'panel set-panel'; el('h3', e, 'Highway Rush and Moto Rush'); el('p', e, 'Auto follows the graphics quality above. Changes start with your next run.').className = 'set-hint'; const sets = el('div', e); sets.className = 'set-sets'; sets.setAttribute('role', 'group'); sets.setAttribute('aria-label', 'Level of the driving games'); for (const [id, name] of [['', 'Auto'], ...Object.entries(DRIVE)]) { const b = el('button', sets, name); b.setAttribute('aria-pressed', (S.drive || '') == id); b.onclick = () => { S.drive = id; save(); [...sets.children].forEach(o => o.setAttribute('aria-pressed', o == b)); draw(); }; }
  rocker(e, 'Adjust by itself', 'Lowers the resolution when the game runs slowly, and raises it again when there is room. Off: your choice stays, even if it stutters.', S.steady !== false, v => { S.steady = v; save(); }).id = 'steady'; const LEVEL = ['Off', 'Low', 'Medium', 'High'], autos = [];
  const draw = () => { rows.replaceChildren(); autos.length = 0; for (const [k, t, hint, off] of RX) autos.push(fader(rows, t, hint, S.rx?.[k] >= 0 ? S.rx[k] + 1 : 0, 4, v => (v ? '' : 'Auto: ') + ((v ? v - 1 : rx()[k]) ? LEVEL[v ? v - 1 : rx()[k]] : off || 'Off'), v => { S.rx = { ...S.rx }; if (v) S.rx[k] = v - 1; else delete S.rx[k]; }, save)); }, rows = el('div', e); draw();
  fader(e, 'Flame brightness', 'How strong exhaust flames and nitro look.', S.flame ?? 100, 150, v => v + '%', v => { S.flame = v; }, save);
  const all = el('button', e, 'Set all to Auto'); all.onclick = () => { S.rx = {}; save(); draw(); };
  fader(e, 'Look around: speed', 'Hold the right mouse button and move the mouse.', S.lookSpeed ?? 100, 200, v => v + '%', v => { S.lookSpeed = v; }, save); fader(e, 'Look around: how far', '', S.lookMax ?? 150, 180, v => v + '°', v => { S.lookMax = v; }, save);
  const f = el('section', box); f.className = 'panel set-panel'; el('h3', f, 'Frame rate'); const last = FPS_STEPS.length - 1, allowed = v => !v || !hz || v <= hz * 1.05;
  const at = Math.max(0, FPS_STEPS.indexOf(S.fps)), fd = fader(f, 'Limit in games', 'Lower saves battery.', at, last, i => FPS_STEPS[i] ? FPS_STEPS[i] + ' FPS' : 'No limit', (i, r) => { if (!allowed(FPS_STEPS[i])) { const top = FPS_STEPS.findLastIndex(v => v && allowed(v)); r.value = i > (top + last) / 2 ? last : top; } S.fps = FPS_STEPS[r.value]; }, () => save());
  const info = el('p', f, 'Checking your screen…'); info.className = 'set-hint'; info.id = 'hz'; rocker(f, 'Show FPS during games', '', S.showFps, v => { S.showFps = v; save(); });
  const say = () => { info.textContent = 'Your screen runs at about ' + hz + ' FPS. Limits above that are skipped.'; fd.show(); }; if (hz) say();
  const times = [], tick = t => { if (!box.isConnected) return; times.push(t); if (times.length < 40) return requestAnimationFrame(tick); hz = Math.round(1000 / times.slice(1).map((v, i) => v - times[i]).sort((a, b) => a - b)[19]); say(); }; requestAnimationFrame(tick);
}

function soundRoom(box) {
  const m = el('section', box); m.className = 'panel set-panel'; el('h3', m, 'Menu music'); const deck = el('div', m); deck.className = 'set-deck'; const eq = el('span', deck); eq.className = 'eq'; eq.setAttribute('aria-hidden', 'true'); eq.innerHTML = '<i></i><i></i><i></i><i></i><i></i>'; const song = el('span', deck); song.className = 'song'; song.setAttribute('aria-live', 'polite'); const next = el('button', deck, 'Next song'); next.onclick = () => Music.next();
  const show = () => { if (!deck.isConnected) return document.removeEventListener('song', show); const on = S.musicOn && !S.mute && S.volMusic > 0; deck.classList.toggle('on', on); song.replaceChildren(); el('b', song, Music.name); el('small', song, on ? 'Playing in the menus' : S.mute && S.musicOn ? 'All sound is muted' : 'Turned off'); next.disabled = !on; }; document.addEventListener('song', show);
  rocker(m, 'Play music in the menus', 'Three songs in turn. It stops while you play a game.', S.musicOn, v => { S.musicOn = v; save(); show(); });
  const x = el('section', box); x.className = 'panel set-panel'; el('h3', x, 'Volume');
  for (const [k, t, hint] of [['volMusic', 'Music', ''], ['vol', 'Games', 'Effects and engines'], ['volUi', 'Buttons and menus', '']]) fader(x, t, hint, S[k], 100, v => v + '%', v => { S[k] = v; if (k == 'volMusic') show(); }, () => { save(); k == 'volUi' ? ui(UI.wear) : k == 'vol' && beep(500); });
  const r = el('section', box); r.className = 'panel set-panel'; el('h3', r, 'Driving games'); for (const [k, t, hint] of [['volEngine', 'Engine', ''], ['volBang', 'Exhaust backfires', ''], ['volRoad', 'Tires, road and wind', ''], ['volEnv', 'Traffic and rain', ''], ['volFx', 'Crashes and pickups', '']]) fader(r, t, hint, S[k] ?? 100, 100, v => v + '%', v => { S[k] = v; }, save);
  rocker(r, 'Sound from the left and right', 'You hear on which side a car passes. Best with headphones.', S.spatial !== false, v => { S.spatial = v; save(); }); rocker(r, 'Light sound', 'Shorter tunnel echo and fewer cars you can hear. For slower devices.', S.soundQ == 'light', v => { S.soundQ = v ? 'light' : ''; save(); });
  rocker(x, 'Mute all sound', '', S.mute, v => { S.mute = v; save(); hud(); show(); }).id = 'muteAll'; show();
}

/* Every kind of animation a player can switch off. A kind listed here is checked in motion.js (Motion.quiet) or in the data-off rules of motion.css. */
const KINDS = [
  ['Level', [['level', 'Count the level up', 'The number and the bar run to your new level.'], ['tier', 'Fade to a new level color', 'Off: the color changes at once.'], ['rainbow', 'Rainbow from level 200', 'Off: the rainbow stays and stands still.']]],
  ['Rewards and balance', [['money', 'Count ARC and Gems', 'Balances run up or down when they change.'], ['pack', 'Pack opening', 'Off: you see your item straight away.'], ['reward', 'Reward reveals', 'Gifts, daily rewards, challenges and the pass.'], ['bits', 'Particles', 'Sparks, confetti, flying coins and light sweeps.']]],
  ['Characters and cosmetics', [['idle', 'Characters at rest', 'Breathing and moving parts of what they wear.'], ['show', 'Character showcase', 'The slow turn in 3D. You can still drag it.'], ['preview', 'Cosmetic previews', 'Items that move in shops and on your racks.'], ['equip', 'Putting items on and off', '']]],
  ['Notifications', [['slide', 'Slide in and out', 'Off: they appear and disappear at once.'], ['notes', 'Effects on notifications', 'Bouncing icons, light sweeps and the level up banner.']]],
  ['Pages and buttons', [['page', 'Page changes', 'Pages and cards that glide into place.'], ['hover', 'Pointing at things', 'Cards and buttons that lift, tilt or play a clip.'], ['press', 'Pressing buttons', ''], ['other', 'Everything else', 'Tabs, windows, sorting, switches and loading dots.']]],
  ['Friends and background', [['friends', 'Friends and messages', 'Online dots, sorting, folding and new messages.'], ['profile', 'Profiles', 'Numbers that count and level rings that fill.'], ['world', 'Background', 'Themes, light and scenery that move by themselves.']]],
];
function motionRoom(box) {
  const p = el('section', box); p.className = 'panel set-panel'; el('h3', p, 'Reduced Motion'); const say = el('p', p); say.className = 'set-hint'; say.setAttribute('role', 'status');
  const hint = () => say.textContent = Motion.device && !S.calm ? 'Your device already asks for reduced motion, so nearly everything rests.' : S.calm ? 'Everything below rests. Your own choices are kept for when you turn this off.' : S.gfx == 'low' ? 'Low graphics switches most animations off. Pick a higher level under Graphics to see them.' : 'You can also switch single animations off below.';
  rocker(p, 'Rest all animations', 'Rests transitions, decoration and particles. Games still show what happens.', S.calm, v => { S.calm = v; save(); hud(); hint(); }).id = 'calm'; hint();
  const g = el('div', box); g.className = 'set-kinds'; for (const [title, list] of KINDS) { const s = el('section', g); s.className = 'panel set-panel'; el('h3', s, title); for (const [k, t, h] of list) rocker(s, t, h, !S.off[k], v => { S.off = { ...S.off, [k]: !v }; if (v) delete S.off[k]; save(); hud(); }).dataset.kind = k; }
}
function privacyRoom(box) {
  const p = el('section', box); p.className = 'panel set-panel'; el('h3', p, 'Friend requests');
  const c = rocker(p, 'Allow friend requests', 'Off: nobody can send you new ones. Your friends and open requests stay.', true, async v => { c.disabled = true; const r = await Live.ask('set_friend_asks', { allow: v }); c.disabled = false; c.checked = r === undefined ? !v : r; }), l = c.parentNode, say = el('p', p, 'Loading…'); c.id = 'asks'; c.disabled = true; say.className = 'set-hint'; l.hidden = true;
  Live.call('profile_of', { who: Live.id || S.uid }).then(r => { c.checked = r.privacy.ask != 'nobody'; c.disabled = false; l.hidden = false; say.remove(); }, () => say.textContent = 'This setting is kept on the server, which cannot be reached right now.');
  const q = el('section', box); q.className = 'panel set-panel'; el('h3', q, 'Notifications'); rocker(q, 'Do Not Disturb', 'No pop-ups or sounds for requests, invitations, gifts and rewards. Everything waits under Alerts, and nothing is declined. Security and platform notices still show.', S.dnd, v => { S.dnd = v; save(); badge(); }).id = 'dnd';
  const a = el('section', box); a.className = 'panel set-panel'; el('h3', a, 'Achievements'); Ach.prefs(a);
  const m = el('section', box); m.className = 'panel set-panel'; el('h3', m, 'What others see'); el('p', m, 'Who can see your level, character, achievements and online status is set on your profile.').className = 'set-hint'; el('button', m, 'Open my profile').onclick = () => visit(me, 'me');
}

function settings() {
  const app = $('#app'); app.replaceChildren(); el('h2', app, 'Settings'); const bar = el('div', app); bar.className = 'set-tabs'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Settings sections'); const room = el('div', app); room.className = 'set-room';
  const ROOMS = { look: ['Themes', themeRoom], gfx: ['Graphics', gfxRoom], seat: ['First-Person', seatRoom], drive: ['Driving', driveRoom], motion: ['Appearance & Animations', motionRoom], social: ['Privacy & Social', privacyRoom], sound: ['Sound', soundRoom] };
  const open = k => { setTab = k; room.replaceChildren(); const box = el('div', room); ROOMS[k][1](box); [...bar.querySelectorAll('button')].forEach(b => { b.classList.toggle('go', b.dataset.k == k); b.setAttribute('aria-pressed', b.dataset.k == k); }); Motion.tabs(bar, bar.querySelector('.go'), 'settings'); };
  for (const k in ROOMS) { const b = el('button', bar, ROOMS[k][0]); b.dataset.k = k; b.onclick = () => { if (k == setTab) return; open(k); Motion.pop(room.querySelectorAll('.set-panel')); }; } open(setTab);
  checkOwner().then(ok => { if (!ok || !room.isConnected || $('#free')) return; const p = el('section', app); p.className = 'panel set-panel'; el('h3', p, 'Owner'); rocker(p, 'Test mode', 'Cosmetics, vehicles, packs and the premium pass are free.', S.free, v => { S.free = v; save(); }).id = 'free'; });
}
