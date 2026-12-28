/* The 3D stage of the newer games: one WebGL context for all of them, light, shadows, reflections, particles and the sharp 2D layer for scores on top.
   Wide on a computer, tall on a phone held upright. Rules run in a.loop, pictures in s.draw. Everything is freed when the game is left. */
window.Stage3 = (() => {
  'use strict';
  const T = window.THREE, { clamp, lerp, rnd, any, view } = GameKit; let R = null;
  const lin = c => new T.Color(c).convertSRGBToLinear(), V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
  // the same numbers for everyone with the same seed (online matches)
  const dice = seed => () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

  /* o: label, sky [top, middle, bottom], fog [color, near, far], fov, sun {color, power, at, area}, fill {sky, ground, power}, tint (of the reflections), bloom, exposure */
  function open(a, o) {
    const tall = a.box.clientWidth < 560 && innerHeight > innerWidth, W = tall ? 360 : 640, H = tall ? 500 : 400, low = S.gfx == 'low', high = S.gfx == 'high' || S.gfx == 'ultra';
    if (!R || R.getContext().isContextLost()) { R = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' }); R.shadowMap.type = T.PCFSoftShadowMap; R.domElement.className = 'g3-world'; R.domElement.setAttribute('aria-hidden', 'true'); }
    a.box.classList.add('has3'); $('#stage').classList.add('stage3'); $('#stage').classList.toggle('tall3', tall);
    const host = el('div', a.box); host.className = 'g3'; host.style.aspectRatio = W + '/' + H; host.append(R.domElement);
    const g = view(a, o.label, { w: W, h: H, box: host, clear: true }), scene = new T.Scene(), cam = new T.PerspectiveCamera(o.fov || 50, W / H, .1, o.far || 260), junk = new Set, keep = x => (junk.add(x), x);
    R.shadowMap.enabled = !low; R.shadowMap.autoUpdate = true; R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = o.exposure || 1.1; R.setRenderTarget(null); R.autoClear = true;
    const studio = Motion.kit?.studio(R, o.tint || '#8f7bff'); if (studio) scene.environment = studio.texture;

    /* ---------- the sky ---------- */
    const sky = o.sky || ['#0a0726', '#2b1a66', '#7a3b8f'], dome = new T.Mesh(new T.SphereGeometry(o.far ? o.far * .9 : 230, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: lin(sky[0]) }, b: { value: lin(sky[1]) }, c: { value: lin(sky[2]) } }, vertexShader: 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 a,b,c;varying vec3 d;void main(){float h=normalize(d).y;vec3 k=h>0.?mix(b,a,pow(clamp(h*1.4,0.,1.),.7)):mix(b,c,clamp(-h*3.,0.,1.));gl_FragColor=vec4(k,1.);\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}' })); dome.renderOrder = -10; scene.add(dome);
    if (o.fog) scene.fog = new T.Fog(lin(o.fog[0]), o.fog[1], o.fog[2]);

    /* ---------- light ---------- */
    const f = o.fill || {}, hemi = new T.HemisphereLight(lin(f.sky || '#b9c4ff'), lin(f.ground || '#3a2458'), f.power ?? .7), q = o.sun || {}, sun = new T.DirectionalLight(lin(q.color || '#fff1d8'), q.power ?? 1.6), m = q.area || 8; scene.add(hemi, sun, sun.target);
    sun.position.set(...(q.at || [4, 10, 6])); sun.castShadow = !low; sun.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024); Object.assign(sun.shadow.camera, { left: -m, right: m, top: m, bottom: -m, near: .5, far: q.far || 60 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02;

    /* ---------- building blocks ---------- */
    const mat = (color, k = {}) => { const { glow, rough = .5, metal = 0, ...more } = k, x = new T.MeshStandardMaterial({ color: lin(color), roughness: rough, metalness: metal, ...more }); if (glow) { x.emissive = lin(glow === true ? color : glow); x.emissiveIntensity = k.emissiveIntensity ?? 1; } return keep(x); };
    const tex = (w, h, paint, k = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = keep(new T.CanvasTexture(c)); t.encoding = k.data ? T.LinearEncoding : T.sRGBEncoding; t.anisotropy = Math.min(8, R.capabilities.getMaxAnisotropy()); if (k.repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...k.repeat); } return t; };
    const mesh = (geo, material, x = 0, y = 0, z = 0, k = {}) => { const e = new T.Mesh(geo, material); e.position.set(x, y, z); e.castShadow = k.cast ?? true; e.receiveShadow = k.receive ?? true; (k.to || scene).add(e); return e; };
    const box = (w, h, d, material, x, y, z, k) => mesh(new T.BoxGeometry(w, h, d), material, x, y, z, k), ball = (r, material, x, y, z, k = {}) => mesh(new T.SphereGeometry(r, k.fine || 32, (k.fine || 32) * .7 | 0), material, x, y, z, k), rod = (r1, r2, h, material, x, y, z, k = {}) => mesh(new T.CylinderGeometry(r1, r2, h, k.fine || 24, 1, !!k.open), material, x, y, z, k), hoop = (r, tube, material, x, y, z, k = {}) => mesh(new T.TorusGeometry(r, tube, 14, k.fine || 48), material, x, y, z, k), lathe = (pts, material, x, y, z, k = {}) => mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), k.fine || 28), material, x, y, z, k);
    // a box with soft edges: rounded in the plane, bevelled in depth
    const soft = (w, h, d, r = .06) => { const s = new T.Shape(), X = w / 2 - r, Y = h / 2 - r; s.moveTo(-X, -Y - 0); s.lineTo(X, -Y); s.lineTo(X, Y); s.lineTo(-X, Y); s.closePath(); const e = new T.ExtrudeGeometry(s, { depth: Math.max(.001, d - r * 2), bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: low ? 1 : 3 }); e.translate(0, 0, -d / 2 + r); return e; };
    // a flat glowing spot, for lamps and the light they leave on a surface
    const spotTex = tex(128, 128, (x, w) => { const e = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); e.addColorStop(0, '#fff'); e.addColorStop(.3, '#ffffff80'); e.addColorStop(1, '#fff0'); x.fillStyle = e; x.fillRect(0, 0, w, w); });
    const shine = (size, color, x, y, z, power = .6) => { const e = new T.Sprite(keep(new T.SpriteMaterial({ map: spotTex, color: lin(color), opacity: power, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false }))); e.scale.setScalar(size); e.position.set(x, y, z); scene.add(e); return e; };

    /* ---------- particles: one draw call ---------- */
    const MAX = low ? 0 : high ? 700 : 320, bits = [], P = new Float32Array(Math.max(1, MAX) * 3), C = new Float32Array(Math.max(1, MAX) * 4), Z = new Float32Array(Math.max(1, MAX)), pg = keep(new T.BufferGeometry()); pg.setAttribute('position', new T.BufferAttribute(P, 3)); pg.setAttribute('tone', new T.BufferAttribute(C, 4)); pg.setAttribute('size', new T.BufferAttribute(Z, 1));
    const pm = keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { h: { value: 400 } }, vertexShader: 'attribute vec4 tone;attribute float size;uniform float h;varying vec4 k;void main(){k=tone;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=size*h/max(.1,-p.z);gl_Position=projectionMatrix*p;}', fragmentShader: 'varying vec4 k;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(k.rgb*1.6,k.a*smoothstep(1.,.1,r));}' })), cloud = new T.Points(pg, pm); cloud.frustumCulled = false; cloud.renderOrder = 5; scene.add(cloud);
    const tones = new Map, tone = c => tones.get(c) || (tones.set(c, lin(c)), tones.get(c));
    function burst(at, k = {}) {
      const n = Motion.level.bits ? Math.round((k.n || 14) * Math.min(1.4, Motion.level.bits)) : 0, colors = [].concat(k.color || '#fff'), d = k.dir || [0, 0, 0];
      for (let i = 0; i < n && bits.length < MAX; i++) { const u = rnd(-1, 1), t = rnd(6.283), r = Math.sqrt(1 - u * u), v = (k.speed ?? 3) * rnd(.3, 1), life = (k.life || .8) * rnd(.6, 1.1), j = k.area || 0; bits.push({ x: at.x + rnd(-j, j), y: at.y + rnd(-j, j) * (k.flat ? 0 : 1), z: at.z + rnd(-j, j), vx: r * Math.cos(t) * v + d[0], vy: u * v * (k.flat ? .2 : 1) + d[1], vz: r * Math.sin(t) * v + d[2], pull: k.pull ?? 6, life, full: life, size: (k.size || .09) * rnd(.6, 1.3), c: tone(any(colors)) }); }
    }
    /* a ribbon of light behind something that moves */
    function trail(color, width = .12, n = 26) {
      const p = [], pos = new Float32Array(n * 6), al = new Float32Array(n * 2), e = keep(new T.BufferGeometry()), ix = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); e.setIndex(ix); e.setAttribute('position', new T.BufferAttribute(pos, 3)); e.setAttribute('al', new T.BufferAttribute(al, 1));
      const mm = keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: { c: { value: lin(color) }, k: { value: 1 } }, vertexShader: 'attribute float al;varying float v;void main(){v=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 c;uniform float k;varying float v;void main(){gl_FragColor=vec4(c*1.5,v*v*.75*k);}' })), line = new T.Mesh(e, mm), side = V(), dir = V(), eye = V(); line.frustumCulled = false; scene.add(line);
      return { clear() { p.length = 0; line.visible = false; }, color(c) { mm.uniforms.c.value.copy(lin(c)); }, push(v) { p.unshift(v.clone()); if (p.length > n) p.pop(); line.visible = p.length > 2 && !low; for (let i = 0; i < n; i++) { const at = p[Math.min(i, p.length - 1)], nx = p[Math.min(i + 1, p.length - 1)]; if (at != nx) { dir.subVectors(at, nx); eye.subVectors(cam.position, at); side.crossVectors(dir, eye).normalize().multiplyScalar(width * (1 - i / n)); } at.clone().add(side).toArray(pos, i * 6); at.clone().sub(side).toArray(pos, i * 6 + 3); al[i * 2] = al[i * 2 + 1] = i >= p.length ? 0 : 1 - i / n; } e.attributes.position.needsUpdate = e.attributes.al.needsUpdate = true; } };
    }

    /* ---------- camera: goes smoothly to where it is asked to be ---------- */
    const eye = { at: V(0, 4, 8), to: V(), wantAt: V(0, 4, 8), wantTo: V(), k: 5, shake: 0 }, aim = (at, to, k = 5) => { eye.wantAt.set(...at); eye.wantTo.set(...to); eye.k = k; if (k >= 99) { eye.at.copy(eye.wantAt); eye.to.copy(eye.wantTo); } }, shake = n => { if (!calm()) eye.shake = Math.max(eye.shake, n); }, tmp = V();
    const spot = v => { tmp.copy(v).project(cam); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H, tmp.z < 1]; }, ray = new T.Raycaster, plane = (X, Y, p) => { ray.setFromCamera({ x: X / W * 2 - 1, y: 1 - Y / H * 2 }, cam); return ray.ray.intersectPlane(p, V()); };
    const say = (t, v, color, size) => { const [X, Y] = spot(v); g.say(t, X, Y, color, size); };

    /* ---------- drawing ---------- */
    let post = null, scale = 1, sum = 0, frames = 0, w = 0, h = 0, gone = false;
    if (high && o.bloom !== 0 && R.capabilities.isWebGL2) import('../cinematic/post.js').then(m => { if (gone) return; post = m.createPost(R, { main: o.tint || '#8f7bff', deep: sky[0], hot: '#ffffff', post: { bloom: o.bloom || .5 } }); post.uniforms.vignette.value = .5; size(true); }, () => { });
    const size = force => { const W0 = host.clientWidth || W, H0 = host.clientHeight || H, k = Math.min(devicePixelRatio || 1, { low: 1, medium: 1.25, high: 1.6 }[S.gfx] || 2) * scale; if (!force && w == W0 && h == H0) return; w = W0; h = H0; R.setPixelRatio(k); R.setSize(w, h, false); post?.resize(R.domElement.width, R.domElement.height); pm.uniforms.h.value = R.domElement.height; }; size(true);
    const watch = new ResizeObserver(() => { size(); a.redraw(); }); watch.observe(host);
    // too slow for this device: fewer pixels first, then shadows that rest
    const pace = dt => { if (!dt || dt > .2) return; sum += dt; if (++frames < 45) return; if (sum / frames > .026 && scale > .5) { scale *= .8; size(true); if (scale < .6) sun.shadow.mapSize.set(512, 512), sun.shadow.map?.dispose(), sun.shadow.map = null; } sum = frames = 0; };
    const draw = (fn, hud) => g.draw((dt, time) => {
      pace(dt); fn(dt, time); const k = eye.k >= 99 ? 1 : 1 - Math.exp(-eye.k * dt); eye.at.lerp(eye.wantAt, k); eye.to.lerp(eye.wantTo, k); cam.position.copy(eye.at); if (eye.shake > .002) { cam.position.x += rnd(-1, 1) * eye.shake; cam.position.y += rnd(-1, 1) * eye.shake; eye.shake *= Math.exp(-7 * dt); } cam.lookAt(eye.to); cam.updateMatrixWorld(); dome.position.copy(cam.position);
      for (let i = bits.length; i--;) { const b = bits[i]; if ((b.life -= dt) <= 0) { bits[i] = bits[bits.length - 1]; bits.pop(); continue; } b.vy -= b.pull * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; }
      bits.forEach((b, i) => { P[i * 3] = b.x; P[i * 3 + 1] = b.y; P[i * 3 + 2] = b.z; C[i * 4] = b.c.r; C[i * 4 + 1] = b.c.g; C[i * 4 + 2] = b.c.b; C[i * 4 + 3] = Math.min(1, b.life / b.full * 1.5); Z[i] = b.size; }); pg.setDrawRange(0, bits.length); for (const k in pg.attributes) pg.attributes[k].needsUpdate = true;
      if (post) { R.outputEncoding = T.LinearEncoding; R.toneMapping = T.NoToneMapping; post.uniforms.time.value = time; post.render(scene, cam); } else { R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.setRenderTarget(null); R.render(scene, cam); }
      hud?.(dt, time);
    });
    a.onStop = () => { if (gone) return; gone = true; watch.disconnect(); s.quit?.(); post?.dispose(); studio?.dispose(); scene.traverse(x => { x.geometry?.dispose(); for (const m of [].concat(x.material || [])) m.dispose(); if (x != scene) x.dispose?.(); }); junk.forEach(x => x.dispose()); sun.shadow.map?.dispose(); R.renderLists.dispose(); R.domElement.remove(); $('#stage')?.classList.remove('stage3', 'tall3'); };
    const s = { a, g, W, H, tall, low, high, scene, cam, sun, hemi, eye, dome, mat, tex, mesh, box, ball, rod, hoop, lathe, soft, shine, burst, trail, aim, shake, spot, plane, say, draw, keep, lin, V }; return s;
  }

  /* A sound that goes on for as long as something moves: rolling, wind. level(0 to 1, pitch) */
  function hum(kind = 'bandpass', freq = 300) { let n; return { level(v, f = 1) { if (S.mute || v < .01) { if (n) n.g.gain.setTargetAtTime(0, ac.currentTime, .08); return; } try { if (!n) { audio(); n = noise(kind, freq); } n.f.frequency.setTargetAtTime(freq * f, ac.currentTime, .05); n.g.gain.setTargetAtTime(v * S.vol / 260, ac.currentTime, .05); } catch (e) { } }, stop() { n?.s.stop(); n = null; } }; }

  // Drag back and let go, or hold Space. get() gives {on, dx, dy} in the 2D space; both ways end in fire(dx, dy, byKey).
  function pull(a, s, { fire, free }) {
    let q = null; const c = s.g.c, at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * s.W / r.width, (e.clientY - r.top) * s.H / r.height]; };
    c.addEventListener('pointerdown', e => { if (!q && !a.paused() && free()) q = { id: e.pointerId, a: at(e), b: at(e) }; }); c.addEventListener('pointermove', e => { if (q?.id === e.pointerId) q.b = at(e); });
    c.addEventListener('pointerup', e => { if (q?.id !== e.pointerId) return; const k = q; q = null; if (!a.paused()) fire(k.b[0] - k.a[0], k.b[1] - k.a[1]); }); c.addEventListener('pointercancel', () => q = null);
    return { get: () => q && { dx: q.b[0] - q.a[0], dy: q.b[1] - q.a[1] }, drop: () => q = null };
  }
  // Round buttons on the picture: {id, x, y, r, t, hide()}. held(id) while a finger is on one, on(id) once per press. always: also for a mouse.
  function pads(a, s, list, on, always) {
    const down = new Map, c = s.g.c, show = always || s.tall || matchMedia('(pointer: coarse)').matches, at = e => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) * s.W / r.width, (e.clientY - r.top) * s.H / r.height]; }, hit = ([X, Y]) => show ? list.find(p => !p.hide?.() && Math.hypot(X - p.x, Y - p.y) < p.r * 1.3) : null;
    c.addEventListener('pointerdown', e => { const p = hit(at(e)); if (p && !a.paused()) { down.set(e.pointerId, p.id); on?.(p.id); } }); c.addEventListener('pointermove', e => { if (down.has(e.pointerId)) { const p = hit(at(e)); if (p) down.set(e.pointerId, p.id); } }); for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, e => down.delete(e.pointerId));
    return { show, held: id => [...down.values()].includes(id), hit: e => !!hit(at(e)), draw() { if (show) for (const p of list) if (!p.hide?.()) { const on = [...down.values()].includes(p.id); s.g.circle(p.x, p.y, p.r, on ? '#ffffff60' : '#0a062099'); s.g.x.strokeStyle = '#ffffff70'; s.g.x.lineWidth = 1.5; s.g.x.beginPath(); s.g.x.arc(p.x, p.y, p.r, 0, 7); s.g.x.stroke(); s.g.text(p.t, p.x, p.y + 1, p.size || p.r * .62, '#fff'); } } };
  }
  // The chosen look of a game: see Games.LOOKS in games/next.js
  const look = (id, key) => { const n = +S.looks?.[id + '.' + key] || 0, l = Games.LOOKS[id]?.[key]; return l && n < l[1].length ? n : 0; };
  return { open, dice, hum, pull, pads, look, V };
})();
