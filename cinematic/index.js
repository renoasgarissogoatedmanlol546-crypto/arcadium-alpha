/* Opens a pack in full 3D. The site hands over an element and an item that has already been awarded; this only shows it.
   Nothing here can choose, change or save a reward. Skipping jumps to the same final picture. */
import { RARITIES } from './rarities.js';
import { createPost } from './post.js';
import { createEnvironment } from './environment.js';
import { createLighting } from './lighting.js';
import { createCamera } from './camera.js';
import { createParticles } from './particles.js';
import { createPack, createCard, fetchModel } from './packs.js';
import { createAudio } from './audio.js';
import { DIRECTIONS, SHOW, KEEP, WHEEL } from './choreography.js';
const T = window.THREE, M = window.Motion; const LENS = ['vignette', 'edge', 'flash', 'split', 'shock', 'bloom']; let renderer; // one WebGL context, reused for every opening

const el = (tag, parent, cls, text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; parent.append(e); return e; };
export const preload = rarity => Promise.all([fetchModel('pack-' + rarity), fetchModel('card-' + rarity)]).catch(() => { });

/* o: rarity, category, item {name, slot, svg}, info, actions [{label, primary, confirm, run}], audio {ctx, out, volume, get, set}, quality {bits, max}.
   Resolves when the scene is running, or throws before showing anything so the site can use its simple version. */
export async function play(root, o) {
  const cfg = RARITIES[o.rarity], high = o.quality.max >= 200, host = el('div', root, 'c3'), time = { value: 0 };
  if (!renderer || renderer.getContext().isContextLost()) { renderer = new T.WebGLRenderer({ antialias: false, alpha: false, powerPreference: 'high-performance' }); renderer.autoClear = false; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.setClearColor('#000000', 1); }
  renderer.outputEncoding = T.LinearEncoding; renderer.toneMapping = T.NoToneMapping; // post.js does both
  let pack, card; try { [pack, card] = await Promise.all([createPack(o.rarity, o.category, time, high), createCard(o.rarity, o.item, time, high)]); } catch (e) { host.remove(); throw e; }
  const s = M.scope(root), scene = new T.Scene(), sky = M.kit.studio(renderer, cfg.main); scene.environment = sky.texture; scene.add(pack.group, card.group);
  const free = () => { sky.dispose(); scene.traverse(x => { x.geometry?.dispose(); for (const m of [].concat(x.material || [])) { for (const k in m) if (m[k]?.isTexture && m[k] != sky.texture) m[k].dispose(); m.dispose(); } }); renderer.renderLists.dispose(); };
  if (!root.isConnected) { s.kill(); free(); return null; }

  const env = createEnvironment(scene, o.rarity, cfg), lights = createLighting(scene, cfg, high), cam = createCamera(), bits = createParticles(scene, cfg, Math.min(1400, o.quality.max * 4), Math.max(.4, Math.min(1.5, o.quality.bits))), post = createPost(renderer, cfg), audio = createAudio(o.audio, o.rarity), fx = { vignette: 0, edge: 0, flash: 0, split: 0, shock: 0, bloom: cfg.post.bloom };
  host.append(renderer.domElement);
  let scale = 1, slow = 0, frames = 0, sum = 0, phase = 'opening', turn = null, ended = false;
  const size = () => { const w = host.clientWidth || 1, h = host.clientHeight || 1, dpr = Math.min(devicePixelRatio || 1, o.quality.max > 300 ? 2 : high ? 1.5 : 1) * scale; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); post.resize(renderer.domElement.width, renderer.domElement.height); cam.resize(w / h); bits.uniforms.scale.value = renderer.domElement.height * 1.55; };
  const draw = (now, delta) => {
    if (!root.isConnected) return s.kill(); if (document.hidden) return; const dt = Math.min(.05, delta / 1000), t = time.value += dt; turn?.step(dt);
    pack.update(t, dt); card.update(t, turn); lights.update(t, pack.rig); env.update(t, pack.rig, card.rig); bits.uniforms.focus.value = cam.update(t, dt, card.rig); bits.update(t, dt);
    const u = post.uniforms; for (const k of LENS) u[k].value = fx[k]; u.time.value = t; post.render(scene, cam.camera);
    // too slow for this device: draw fewer pixels first, then drop shadows
    if (delta < 200) { sum += delta; if (++frames == 40) { if (sum / frames > 18 && slow < 3) { slow++; if (slow < 3) { scale *= .72; size(); } else renderer.shadowMap.autoUpdate = false; } frames = sum = 0; } }
  };
  const watch = new ResizeObserver(size); size(); watch.observe(host);

  /* ---------- controls ---------- */
  const hud = el('div', root, 'chud'), skip = el('button', hud, 'cskip', 'Skip'), sound = el('div', hud, 'csound'), mute = el('button', sound), slider = el('input', sound); skip.hidden = true;
  const showMute = () => { const m = o.audio.get().mute; mute.textContent = m ? '🔇' : '🔊'; mute.setAttribute('aria-label', m ? 'Turn sound on' : 'Mute'); audio.level(); }; Object.assign(slider, { type: 'range', min: 0, max: 100, value: o.audio.get().vol }); slider.setAttribute('aria-label', 'Sound effects volume');
  mute.onclick = () => { o.audio.set({ mute: !o.audio.get().mute }); showMute(); }; slider.oninput = () => { o.audio.set({ vol: +slider.value, mute: false }); showMute(); }; showMute();
  const info = el('div', root, 'cinfo'), bar = el('div', root, 'cbar'); info.hidden = bar.hidden = true; info.setAttribute('role', 'status');

  /* ---------- the show ---------- */
  const cue = {}; for (const k in audio) if (typeof audio[k] == 'function') cue[k] = audio[k]; // a repeated event can never double a sound: each timeline position fires once
  const tl = s.timeline({ paused: true }), d = { t: tl, cfg, P: pack.rig, C: card.rig, cam: cam.rig, light: lights.rig, env: env.rig, fx, dust: bits.rig, parts: pack.parts, part: n => pack.parts[n], packShine: pack.shine, cardShine: card.shine, snd: cue, emit: bits.emit };
  const end = DIRECTIONS[o.rarity](d); tl.call(() => showcase(), null, end);
  const keep = KEEP[o.rarity] || [];
  function finalPicture() {
    Object.assign(card.rig, SHOW.card); Object.assign(cam.rig, SHOW.cam, { shake: 0 }); Object.assign(lights.rig, { key: 1.05, rim: 1.15, fill: 1, inner: 0 }); Object.assign(env.rig, { dim: 1, energy: .38, cone: 0, wheel: WHEEL[o.rarity] }); Object.assign(fx, { vignette: cfg.post.vignette, edge: cfg.post.edge, flash: 0, split: 0, shock: 0, bloom: cfg.post.bloom }); bits.rig.rate = 1;
    for (const n in pack.parts) pack.parts[n].s = keep.includes(n) ? 1.05 : 0; Object.assign(pack.rig, { s: keep.length ? 1 : 0, x: 0, y: SHOW.card.y, z: keep.length ? -3 : 0, rx: 0, ry: 0, rz: 0, core: 0, shake: 0, seam: 0, squash: 0, orbit: 0, breathe: 0, gyro: keep.length ? 1.1 : 0 });
  }
  function showcase(skipped) {
    if (phase != 'opening') return; phase = 'show'; root.dataset.phase = 'show'; skip.remove(); finalPicture(); if (!skipped) audio.showcase(); s.timeline({ repeat: -1, repeatDelay: 3.4, delay: 2.4 }).fromTo(card.shine.uSweep, { value: -.3 }, { value: 1.7, duration: 1.4, ease: 'power1.inOut' }).set(card.shine.uShine, { value: .8 }, 0);
    turn = M.kit.turntable(host, s); info.hidden = bar.hidden = false; el('span', info, 'crar', cfg.symbol + ' ' + cfg.name); el('h2', info, '', o.item.name); el('p', info, '', o.info); el('small', info, '', 'Drag the card to turn it');
    const inspect = el('button', document.createDocumentFragment(), '', 'Inspect'); inspect.setAttribute('aria-pressed', 'false'); inspect.onclick = () => { const on = root.classList.toggle('inspecting'); inspect.textContent = on ? 'Back' : 'Inspect'; inspect.setAttribute('aria-pressed', on); gsap.to(cam.rig, { z: on ? 4.5 : SHOW.cam.z, ty: on ? .3 : SHOW.cam.ty, y: on ? .42 : SHOW.cam.y, duration: .8, ease: 'arcSoft', overwrite: true }); };
    const buttons = o.actions.map(a => { const b = el('button', bar, a.primary ? 'go' : '', a.label); b.onclick = () => { if (ended || bar.inert) return; if (a.confirm && !b.dataset.sure) { b.dataset.sure = 1; b.textContent = a.confirm; return; } bar.inert = true; a.run(); }; return b; }); bar.append(inspect);
    bar.inert = true; setTimeout(() => { if (ended) return; bar.inert = false; buttons[0].focus({ preventScroll: true }); }, 450); // a double click on Skip must not press what appears under it
    M.pop([...info.children, ...bar.children], { stagger: .06 });
  }
  skip.onclick = () => { if (phase != 'opening' || ended) return; tl.kill(); audio.cut(); bits.clear(); finalPicture(); gsap.fromTo(fx, { flash: .9 }, { flash: 0, duration: .55, ease: 'power2.out' }); audio.reveal(); bits.emit('stars', cfg.burst * .4, { at: [0, .4, .2] }); showcase(true); };
  s.on(window, 'keydown', e => { if (e.key != 'Escape' || ended) return; e.preventDefault(); if (phase == 'opening') { if (!skip.hidden) skip.onclick(); } else if (!bar.inert) { bar.inert = true; o.onEscape?.(); } });
  s.on(document, 'visibilitychange', () => { audio.hush(document.hidden); if (phase == 'opening') tl.paused(document.hidden); });
  s.add(() => { ended = true; gsap.ticker.remove(draw); gsap.killTweensOf([fx, cam.rig]); watch.disconnect(); audio.stop(); lights.dispose(); post.dispose(); free(); renderer.setRenderTarget(null); renderer.shadowMap.autoUpdate = true; renderer.domElement.remove(); });

  // draw once with everything visible, hidden behind the dark cover, so the first real frames do not stall
  env.cone.visible = env.wheel.visible = true; pack.rig.core = card.rig.s = 1; pack.update(0, 0); card.update(0); await M.kit.warm(renderer, [[scene, cam.camera], post.parts()], () => !ended && root.isConnected); if (ended || !root.isConnected) { s.kill(); return null; } post.render(scene, cam.camera); pack.rig.core = card.rig.s = 0; time.value = 0;
  gsap.ticker.add(draw); tl.play(0); setTimeout(() => { if (phase == 'opening' && !ended) { skip.hidden = false; skip.focus({ preventScroll: true }); } }, 600); root.dataset.phase = 'opening';
  return { timeline: tl, end, quiet: () => audio.stop(), skip: () => skip.onclick(), stats: () => ({ phase, sounds: audio.live, bits: bits.count, scale, drawn: card.drawn, memory: { ...renderer.info.memory }, card: Object.fromEntries(Object.keys(SHOW.card).map(k => [k, card.rig[k]])) }) };
}
