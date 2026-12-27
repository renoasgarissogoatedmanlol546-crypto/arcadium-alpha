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
  const cards = []; setArt?.free(); const art = setArt = Themes.painter(); if (art) Motion.scope(box).add(() => { art.free(); if (setArt == art) setArt = null; });
  const paint = (x, time) => { if (!art || art.lost || !art.ready(x.t.id)) return false; art.draw(x.t.id, 320, 190, time); x.cv.getContext('2d').drawImage(art.cv, 0, 0); return true; };
  const group = (title, hint, list) => {
    const s = el('section', box); s.className = 'panel set-panel'; el('h3', s, title); el('p', s, hint).className = 'set-hint'; const grid = el('div', s); grid.className = 'set-themes';
    for (const t of list) {
      const b = el('button', grid), scr = el('span', b), cv = el('canvas', scr), mini = el('span', scr); b.className = 'set-theme'; b.setAttribute('aria-pressed', S.site == t.id); scr.className = 'scr'; mini.className = 'mini'; mini.innerHTML = '<i></i><i></i><i></i>'; el('span', b, t.name).className = 'nm';
      cv.width = 320; cv.height = 190; cv.setAttribute('aria-hidden', 'true'); scr.style.cssText = `--tb:${t.bg};--tb2:${t.bg2};--tc:${t.card};--ta:${t.a}`; const x = { t, b, cv }; cards.push(x); if (!t.live) cv.remove();
      b.onclick = () => { S.site = t.id; save(); hud(); cards.forEach(c => c.b.setAttribute('aria-pressed', c.t.id == S.site)); };
      if (t.live) { let raf = 0, clock = 40, last = 0; const go = () => { if (!raf && !Motion.still()) { last = performance.now(); raf = requestAnimationFrame(step); } }, step = now => { raf = 0; if (!b.isConnected || !(b.matches(':hover') || b.matches(':focus-visible'))) return; if (now - last > 30) { clock += Math.min(.1, (now - last) / 1000); last = now; paint(x, clock); } raf = requestAnimationFrame(step); }; b.onpointerenter = b.onfocus = go; }
    }
  };
  group('Live themes', Motion.still() ? 'These move on Medium graphics and higher. On Low graphics or with reduced motion you see a still picture.' : 'The whole background moves, and follows your pointer a little. It pauses while you play.', Themes.all.filter(t => t.live));
  group('Still themes', 'Plain colors, lightest on your device.', Themes.all.filter(t => !t.live));
  // draws the little screens one by one as their programs become ready, so the page never stutters
  const todo = cards.filter(x => x.t.live), one = () => { if (!box.isConnected || !todo.length || !art) return; const i = todo.findIndex(x => paint(x, 40)); if (i >= 0) todo.splice(i, 1)[0].b.classList.add('drawn'); setTimeout(one, i < 0 ? 60 : 16); }; todo.forEach(x => art?.ready(x.t.id)); setTimeout(one, 60);
}

function gfxRoom(box) {
  const p = el('section', box); p.className = 'panel set-panel'; el('h3', p, 'Graphics quality'); const row = el('div', p); row.className = 'set-levels'; const keys = Object.keys(GFX);
  keys.forEach((k, i) => { const b = el('button', row), bars = el('span', b); bars.className = 'bars'; bars.setAttribute('aria-hidden', 'true'); keys.forEach((_, j) => el('i', bars).className = j <= i ? 'lit' : ''); el('b', b, GFX[k].name); el('small', b, GFX[k].text); b.setAttribute('aria-pressed', k == S.gfx); b.onclick = () => { setGfx(k); [...row.children].forEach((c, j) => c.setAttribute('aria-pressed', keys[j] == k)); }; });
  if (Motion.calm()) el('p', p, 'Your device asks for reduced motion, so animations stay minimal at every level.').className = 'set-hint';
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
  rocker(x, 'Mute all sound', '', S.mute, v => { S.mute = v; save(); hud(); show(); }).id = 'muteAll'; show();
}

function settings() {
  const app = $('#app'); app.replaceChildren(); el('h2', app, 'Settings'); const bar = el('div', app); bar.className = 'set-tabs'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Settings sections'); const room = el('div', app); room.className = 'set-room';
  const ROOMS = { look: ['Themes', themeRoom], gfx: ['Graphics', gfxRoom], sound: ['Sound', soundRoom] };
  const open = k => { setTab = k; room.replaceChildren(); const box = el('div', room); ROOMS[k][1](box); [...bar.querySelectorAll('button')].forEach(b => { b.classList.toggle('go', b.dataset.k == k); b.setAttribute('aria-pressed', b.dataset.k == k); }); Motion.tabs(bar, bar.querySelector('.go'), 'settings'); };
  for (const k in ROOMS) { const b = el('button', bar, ROOMS[k][0]); b.dataset.k = k; b.onclick = () => { if (k == setTab) return; open(k); Motion.pop(room.querySelectorAll('.set-panel')); }; } open(setTab);
  checkOwner().then(ok => { if (!ok || !room.isConnected || $('#free')) return; const p = el('section', app); p.className = 'panel set-panel'; el('h3', p, 'Owner'); rocker(p, 'Test mode', 'Cosmetics, vehicles, packs and the premium pass are free.', S.free, v => { S.free = v; save(); }).id = 'free'; });
}
