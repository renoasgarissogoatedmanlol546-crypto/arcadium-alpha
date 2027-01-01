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

  /* Builds the shaders side by side while the page keeps running. Asking for the result of each one in turn froze the page for up to two seconds.
     A first pass only hands them in. When the graphics card is done they are thrown away, and the normal pass finds them ready in the browser's cache. */
  async function warm(r, sets, go = () => true) {
    r.debug.checkShaderErrors = false; const gl = r.getContext(), ext = gl.getExtension('KHR_parallel_shader_compile'); if (!ext) return;
    const ask = gl.getProgramParameter, all = new Set(); gl.getProgramParameter = (p, k) => k == gl.ACTIVE_UNIFORMS ? (all.add(p), 0) : ask.call(gl, p, k);
    try { sets.forEach(([scene, camera]) => r.compile(scene, camera)); } finally { delete gl.getProgramParameter; }
    const end = performance.now() + 5000; while (go() && performance.now() < end && !gl.isContextLost() && ![...all].every(p => gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR))) await new Promise(ok => setTimeout(ok, 16));
    sets.forEach(([scene]) => scene.traverse(o => [].concat(o.material || []).forEach(m => m.dispose())));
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
    return { scene, camera, scope: s, start: async () => { await warm(renderer, [[scene, camera]], () => current == s); if (current == s) g.ticker.add(tick); }, info: () => renderer.info.memory };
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

  /* ---------- models exported from Blender (.glb, Draco compression allowed) ---------- */
  const CDN = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/', scripts = {}, script = src => scripts[src] = scripts[src] || new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { delete scripts[src]; no(new Error('Could not load ' + src)); }; document.head.append(s); });
  M.kit = { stage, turntable, studio, warm, loader: () => script('lib/GLTFLoader.js') }; // shared with cinematic/
  // resolves to null when 3D is off, so callers can show a flat picture instead
  M.model = async (host, url, { tint = '#7b4dff', size = 3 } = {}) => {
    await script('lib/GLTFLoader.js'); await script(CDN + 'loaders/DRACOLoader.js'); const draco = new T.DRACOLoader().setDecoderPath(CDN + 'libs/draco/'), loader = new T.GLTFLoader().setDRACOLoader(draco);
    let gltf; try { gltf = await new Promise((ok, no) => loader.load(url, ok, undefined, no)); } finally { draco.dispose(); } if (!host.isConnected) return null;
    let turn, mixer; const holder = new T.Group(), st = stage(host, { tint, update: (t, dt) => { turn.step(dt); mixer?.update(dt); holder.rotation.set(turn.x, turn.y + Math.sin(t * .6) * .4, 0); holder.position.y = Math.sin(t * 1.4) * .05; } }); if (!st) return null;
    turn = turntable(host, st.scope); const box = new T.Box3().setFromObject(gltf.scene), k = size / Math.max(...box.getSize(new T.Vector3()).toArray(), .001); gltf.scene.scale.multiplyScalar(k); gltf.scene.position.sub(box.getCenter(new T.Vector3()).multiplyScalar(k)); holder.add(gltf.scene); st.scene.add(holder);
    if (gltf.animations.length) { mixer = new T.AnimationMixer(gltf.scene); gltf.animations.forEach(a => mixer.clipAction(a).play()); st.scope.add(() => mixer.stopAllAction()); } st.start(); return { object: gltf.scene, scope: st.scope };
  };
})();
