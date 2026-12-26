/* ARCADIUM motion system, 3D part (Three.js r128). motion.js loads this the first time a 3D scene is needed. */
(() => {
  'use strict';
  const T = window.THREE, g = window.gsap, M = window.Motion; if (!T || !g || !M) return;
  let renderer, current; // one shared WebGL context for every scene in the interface

  // light boxes baked into a reflection map, so foil and metal have something to reflect
  function studio(r, tint) {
    const s = new T.Scene(), geo = new T.BoxGeometry(1, 1, 1), mats = [];
    const box = (color, power, x, y, z, w, h, d) => { const m = new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power) }); mats.push(m); const b = new T.Mesh(geo, m); b.position.set(x, y, z); b.scale.set(w, h, d); s.add(b); };
    s.background = new T.Color('#07060f'); box('#ffffff', 9, -4, 5, 4, 3, .4, 3); box('#cfe0ff', 5, 6, 1, 2, .3, 7, 1.6); box(tint, 7, -6, -1, 1, .3, 6, 2); box('#ffffff', 3, 0, -6, 5, 6, .3, 1); box(tint, 4, 0, 1, -7, 7, 3, .3);
    const p = new T.PMREMGenerator(r), target = p.fromScene(s, .03); p.dispose(); geo.dispose(); mats.forEach(m => m.dispose()); return target;
  }

  // mounts a scene in an element and returns null when WebGL is unavailable. The scene is freed when the element leaves the page.
  function stage(host, { tint = '#ff4fd8', update }) {
    if (M.still() || !M.level.webgl) return null;
    try { renderer = renderer || new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' }); if (renderer.getContext().isContextLost()) { renderer.dispose(); renderer = null; return null; } } catch (e) { return null; }
    current?.kill(); const s = current = M.scope(host), scene = new T.Scene(), camera = new T.PerspectiveCamera(32, 1, 1, 40), env = studio(renderer, tint);
    renderer.outputEncoding = T.sRGBEncoding; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.setClearColor(0, 0); scene.environment = env.texture; camera.position.z = 9;
    const key = new T.DirectionalLight('#ffffff', 1.1), rim = new T.PointLight(tint, 14, 14, 2); key.position.set(-3, 5, 6); rim.position.set(3.5, -1, -2.5); scene.add(key, rim); host.append(renderer.domElement);
    let visible = true, time = 0; const size = () => { const w = host.clientWidth || 1, h = host.clientHeight || 1; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, M.level.max > 300 ? 2 : 1.5)); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
    const tick = (now, delta) => { if (!visible || document.hidden) return; const dt = Math.min(.05, delta / 1000); time += dt; update?.(time, dt); renderer.render(scene, camera); };
    const ro = new ResizeObserver(size), io = new IntersectionObserver(l => visible = l[l.length - 1].isIntersecting); size(); ro.observe(host); io.observe(host); // the caller adds its objects, then calls start
    s.add(() => { g.ticker.remove(tick); ro.disconnect(); io.disconnect(); renderer.domElement.remove(); env.dispose(); scene.traverse(o => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { for (const k in m) if (m[k]?.isTexture && m[k] != env.texture) m[k].dispose(); m.dispose(); } }); if (current == s) current = null; });
    return { scene, camera, scope: s, start: () => g.ticker.add(tick), info: () => renderer.info.memory };
  }

  // drag to spin, with momentum, then a slow return to the front
  function turntable(host, s) {
    const r = { y: 0, x: 0, vy: 0, held: false }; let id, px, py;
    s.on(host, 'pointerdown', e => { if (e.button) return; id = e.pointerId; px = e.clientX; py = e.clientY; r.held = true; });
    s.on(window, 'pointermove', e => { if (e.pointerId !== id) return; r.vy = (e.clientX - px) * .6; r.y += (e.clientX - px) * .011; r.x = Math.max(-.7, Math.min(.7, r.x + (e.clientY - py) * .006)); px = e.clientX; py = e.clientY; });
    for (const t of ['pointerup', 'pointercancel']) s.on(window, t, e => { if (e.pointerId === id) { id = undefined; r.held = false; } });
    r.step = dt => { if (r.held) return; r.y += r.vy * dt; r.vy *= Math.exp(-1.9 * dt); if (Math.abs(r.vy) < 1.2) { const home = Math.round(r.y / (Math.PI * 2)) * Math.PI * 2; r.y += (home - r.y) * (1 - Math.exp(-2.4 * dt)); } r.x *= Math.exp(-2.6 * dt); };
    return r;
  }

  /* ---------- the booster pack ---------- */
  const W = 1.05, H = 1.5, CUT = .845, mix = (a, b, k) => { k = Math.max(0, Math.min(1, (k - a) / (b - a))); return k * k * (3 - 2 * k); };
  const tearLine = u => CUT + .009 * Math.sin(u * 23) + .006 * Math.sin(u * 61 + 1);
  function surface(u, v, side) { // u across, v up: flat crimped seals at both ends, a filled pouch between, small foil creases
    const full = mix(.05, .2, v) * mix(.95, .8, v), seal = 1 - full, belly = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 2.4)), .7);
    const crease = (Math.sin(u * 9 + v * 31) * Math.sin(v * 17 - u * 5) * .014 + Math.sin(u * 27 - v * 13) * .004) * full * belly, z = side * (.25 * full * belly + .012 * (1 - Math.pow(Math.abs(u), 8))) + crease + seal * .014 * Math.sin(v * 330);
    const end = v < .5 ? -1 : 1, saw = Math.abs((u * 11 + 100) % 1 - .5) * .05 * (v < .004 || v > .996 ? 1 : 0); return [u * W * (1 - .035 * full), (v - .5) * 2 * H - end * saw, z];
  }
  function sheet(side, top) {
    const nx = 88, ny = top ? 26 : 90, pos = [], uv = [], idx = [];
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, cut = tearLine(u), v = top ? cut + (1 - cut) * j / ny : cut * j / ny; pos.push(...surface(u, v, side)); uv.push(side > 0 ? i / nx : 1 - i / nx, v); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; side > 0 ? idx.push(a, b, d, a, d, c) : idx.push(a, d, b, a, c, d); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
  }
  function artwork(color, dark, rainbow, glow) { // glow: only the parts that light up as the pack charges
    const c = document.createElement('canvas'), w = c.width = 512, h = c.height = 730, x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, w, h);
    if (!glow) { const bg = x.createLinearGradient(0, 0, w, h); bg.addColorStop(0, color); bg.addColorStop(.3, dark); bg.addColorStop(.72, dark); bg.addColorStop(1, color); x.fillStyle = bg; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) { x.save(); x.translate(w / 2, h * .46); x.rotate(i / 26 * 6.283); x.globalAlpha = i % 2 ? .1 : .2; x.fillStyle = rainbow ? ['#ff4fd8', '#3ee6ff', '#ffd34d'][i % 3] : color; x.beginPath(); x.moveTo(0, 0); x.lineTo(-34, -h); x.lineTo(34, -h); x.fill(); x.restore(); }
      x.globalAlpha = 1; x.fillStyle = '#d9dcea'; x.fillRect(0, 0, w, h * .055); x.fillRect(0, h * .945, w, h * .055); }
    const ink = x.createLinearGradient(0, h * .25, w, h * .65); if (rainbow) ['#ffd34d', '#ff4fd8', '#3ee6ff'].forEach((q, i) => ink.addColorStop(i / 2, q)); else { ink.addColorStop(0, '#ffffff'); ink.addColorStop(1, color); }
    x.fillStyle = ink; x.beginPath(); [[256, 180], [398, 520], [316, 520], [256, 366], [196, 520], [114, 520]].forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fill(); if (!glow) { x.lineWidth = 6; x.strokeStyle = '#ffffffcc'; x.stroke(); }
    x.fillStyle = '#fff'; x.fillRect(170, 446, 172, 16); x.font = '400 50px Bungee,Sora,sans-serif'; x.textAlign = 'center'; x.fillText('ARCADIUM', w / 2, 612);
    const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; return t;
  }
  const soft = () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), r = x.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff'); r.addColorStop(.25, '#ffffffa0'); r.addColorStop(1, '#fff0'); x.fillStyle = r; x.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c); };

  // pose is what timelines animate; idle turns on the slow showcase motion and dragging
  M.pack3d = (host, { color = '#ff4fd8', dark = '#12003a', rainbow = false, idle = false } = {}) => {
    const pose = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: idle ? 1.32 : 1, squash: 0, shake: 0, charge: 0, glow: 0, lidX: 0, lidY: 0, lidZ: 0, lidR: 0, lidT: 0 }; let turn;
    const st = stage(host, { tint: color, update: (t, dt) => {
      const p = pose, k = p.shake; if (turn) turn.step(dt); const sway = idle ? 1 : 0;
      pack.position.set(p.x + Math.sin(t * 71) * .035 * k, p.y + Math.sin(t * 1.5) * .06 * sway + Math.sin(t * 93) * .02 * k, p.z);
      pack.rotation.set(p.rx + (turn?.x || 0) + Math.sin(t * .9) * .05 * sway, p.ry + (turn?.y || 0) + Math.sin(t * .7) * .38 * sway, p.rz + Math.sin(t * 83) * .045 * k);
      pack.scale.set(p.s * (1 + p.squash), p.s * (1 - p.squash), p.s * (1 + p.squash)); foil.emissiveIntensity = p.charge * (1.1 + Math.sin(t * 24) * .25 * k); lid.position.set(p.lidX, mouth + p.lidY, p.lidZ); lid.rotation.set(p.lidT, 0, p.lidR);
      halo.material.opacity = p.glow * .8; halo.scale.setScalar(1.6 + p.glow * 2.6); beam.material.opacity = p.glow * .75; beam.scale.set(1 + p.glow * .5, .3 + p.glow, 1); inner.intensity = p.glow * 26;
    } }); if (!st) return null;
    const mouth = (CUT - .5) * 2 * H, foil = new T.MeshPhysicalMaterial({ map: artwork(color, dark, rainbow), emissiveMap: artwork(color, dark, rainbow, true), emissive: new T.Color('#ffffff'), emissiveIntensity: 0, metalness: .72, roughness: .27, clearcoat: .7, clearcoatRoughness: .18, envMapIntensity: 1.25, side: T.DoubleSide });
    const pack = new T.Group(), lid = new T.Group(), body = new T.Group(); for (const side of [1, -1]) { body.add(new T.Mesh(sheet(side, false), foil)); const top = sheet(side, true); top.translate(0, -mouth, 0); lid.add(new T.Mesh(top, foil)); }
    const add = { transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false }, tone = rainbow ? '#ff7fdc' : color, halo = new T.Sprite(new T.SpriteMaterial({ map: soft(), color: tone, ...add })), inner = new T.PointLight(tone, 0, 8, 2);
    const beamGeo = new T.PlaneGeometry(2.6, 3.4); beamGeo.translate(0, 1.7, 0); const bc = document.createElement('canvas'); bc.width = 64; bc.height = 128; const bx = bc.getContext('2d'), img = bx.createImageData(64, 128); for (let j = 0; j < 128; j++) for (let i = 0; i < 64; i++) { const up = 1 - j / 127, half = .3 + up * .7, d = Math.abs(i / 31.5 - 1) / half, q = (j * 64 + i) * 4; img.data[q] = img.data[q + 1] = img.data[q + 2] = 255; img.data[q + 3] = 255 * Math.max(0, 1 - d * d) * Math.pow(1 - up, 1.4); } bx.putImageData(img, 0, 0);
    const beam = new T.Mesh(beamGeo, new T.MeshBasicMaterial({ map: new T.CanvasTexture(bc), color: tone, side: T.DoubleSide, ...add })); beam.position.y = halo.position.y = inner.position.y = mouth;
    pack.add(body, lid, halo, inner, beam); st.scene.add(pack); if (idle) turn = turntable(host, st.scope); st.start();
    return { pose, scope: st.scope, info: st.info };
  };

  /* ---------- models exported from Blender (.glb, Draco compression allowed) ---------- */
  const CDN = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/', scripts = {}, script = src => scripts[src] = scripts[src] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; no(new Error('Could not load ' + src)); }; document.head.append(s); });
  // resolves to null when 3D is off, so callers can show a flat picture instead
  M.model = async (host, url, { tint = '#7b4dff', size = 3 } = {}) => {
    await script(CDN + 'loaders/GLTFLoader.js'); await script(CDN + 'loaders/DRACOLoader.js'); const draco = new T.DRACOLoader().setDecoderPath(CDN + 'libs/draco/'), loader = new T.GLTFLoader().setDRACOLoader(draco);
    let gltf; try { gltf = await new Promise((ok, no) => loader.load(url, ok, undefined, no)); } finally { draco.dispose(); } if (!host.isConnected) return null;
    let turn, mixer; const holder = new T.Group(), st = stage(host, { tint, update: (t, dt) => { turn.step(dt); mixer?.update(dt); holder.rotation.set(turn.x, turn.y + Math.sin(t * .6) * .4, 0); holder.position.y = Math.sin(t * 1.4) * .05; } }); if (!st) return null;
    turn = turntable(host, st.scope); const box = new T.Box3().setFromObject(gltf.scene), k = size / Math.max(...box.getSize(new T.Vector3()).toArray(), .001); gltf.scene.scale.multiplyScalar(k); gltf.scene.position.sub(box.getCenter(new T.Vector3()).multiplyScalar(k)); holder.add(gltf.scene); st.scene.add(holder);
    if (gltf.animations.length) { mixer = new T.AnimationMixer(gltf.scene); gltf.animations.forEach(a => mixer.clipAction(a).play()); st.scope.add(() => mixer.stopAllAction()); } st.start(); return { object: gltf.scene, scope: st.scope };
  };
})();
