/* The surface of the racing glove for the first-person view: panels, seams with their stitches, folds, padding and the grip print, drawn once when the cockpit is loaded.
   The hand of models/cars/arm.car rests nearly flat, so one picture from above (left half) and one from below (right half) show all of it. Everything is placed from its joints, in meters: x to the right, z back.
   Two pictures come out: relief (slope sideways, slope lengthwise, shade) and panels (accent, leather, thread, grip print). The colors follow in the shader (CABIN_LOOK in highway-world.js). */
window.HighwayGlove = (() => {
  'use strict';
  const { clamp } = GameKit, { sin, cos, PI, min, max, hypot } = Math, BOX = { x: -.078, z: -.2, w: .14, d: .28 }; // what part of the hand the picture shows
  function maps(h, size) {
    const W = size / 2, H = size, px = W / BOX.w, sheet = (fill) => { const c = document.createElement('canvas'); c.width = size; c.height = size; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = fill; x.fillRect(0, 0, size, size); x.lineCap = x.lineJoin = 'round'; return x; };
    const up = sheet('#808080'), pan = sheet('#000'), sew = sheet('#000'), all = [up, pan, sew]; let side = 0, seed = 7; const dice = () => (seed = seed * 16807 % 2147483647) / 2147483647, rnd = (a, b) => a + dice() * (b - a);
    const on = s => { side = s; for (const x of all) { x.restore(); x.save(); x.beginPath(); x.rect(s * W, 0, W, H); x.clip(); x.setTransform(px, 0, 0, H / BOX.d, s * W - BOX.x * px, -BOX.z * H / BOX.d); } }; for (const x of all) x.save();
    const path = (x, pts) => { x.beginPath(); pts.forEach(([a, b], i) => i ? i < pts.length - 1 ? x.quadraticCurveTo(a, b, (a + pts[i + 1][0]) / 2, (b + pts[i + 1][1]) / 2) : x.lineTo(a, b) : x.moveTo(a, b)); };
    // height: a soft line in several widths, v from -1 (deep) to 1 (high)
    const ridge = (pts, w, v, dash) => { const n = 5; for (let i = 0; i < n; i++) { up.setLineDash(dash || []); path(up, pts); up.lineWidth = w * (1 - i / n); up.strokeStyle = `rgba(${v > 0 ? '255,255,255' : '0,0,0'},${Math.abs(v) / n * 1.15})`; up.stroke(); } up.setLineDash([]); };
    const line = (x, pts, w, c, dash) => { x.setLineDash(dash || []); path(x, pts); x.lineWidth = w; x.strokeStyle = c; x.stroke(); x.setLineDash([]); }, area = (x, pts, c) => { path(x, [...pts, pts[0]]); x.fillStyle = c; x.fill(); };
    // a seam: the edge of one piece lies on the other, and two threads hold it
    const seam = (pts, both) => { ridge(pts, .0034, .5); ridge(pts, .0011, -.9); for (const e of both ? [-1, 1] : [1]) { const q = shift(pts, e * .00185); line(sew, q, .00062, '#f00', [.0017, .0013]); ridge(q, .0009, .55, [.0017, .0013]); } };
    const shift = (pts, d) => pts.map((p, i) => { const a = pts[max(0, i - 1)], b = pts[min(pts.length - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - (b[1] - a[1]) / l * d, p[1] + (b[0] - a[0]) / l * d]; });
    const wave = (x, z, len, a, v, w = .0016) => { const c = cos(a), s = sin(a), k = rnd(-.16, .16); ridge([[-.5, 0], [-.2, k], [.2, k * .7], [.5, rnd(-.1, .1)]].map(([p, q]) => [x + (p * c - q * s) * len, z + (p * s + q * c) * len]), w, v); };
    // the fingers as lines in the picture: joints, width and the direction across
    const F = [0, 1, 2, 3, 4].map(f => { const j = [0, 1, 2].map(b => h.bones[3 + f * 3 + b]).concat([h.tips[f]]).map(p => [p[0], p[2]]), r = h.radii[f], at = (t, s) => { const i = min(2, t | 0), u = t - i, a = j[i], b = j[i + 1], l = hypot(b[0] - a[0], b[1] - a[1]), R = (r[i] + (r[i + 1] - r[i]) * u) * .96; return [a[0] + (b[0] - a[0]) * u - (b[1] - a[1]) / l * s * R, a[1] + (b[1] - a[1]) * u + (b[0] - a[0]) / l * s * R]; }; return { j, r, at, run: (s, t0, t1, n = 9) => Array.from({ length: n }, (_, i) => at(t0 + (t1 - t0) * i / (n - 1), s)) }; }), K = F.slice(1).map(f => f.j[0]), wrist = .004;

    /* ---------- the back ---------- */
    on(0);
    // second color: a wedge from the wrist to the two middle knuckles, along the outside of the little finger, and the first joint of every finger
    area(pan, [[-.020, .0], [-.0135, -.05], [K[1][0] - .006, K[1][1] + .016], [K[1][0], K[1][1] + .0125], [(K[1][0] + K[2][0]) / 2, K[1][1] + .020], [K[2][0] + .002, K[2][1] + .0125], [K[2][0] + .004, K[2][1] + .018], [.0125, -.045], [.017, 0]], '#f00');
    F.forEach((f, i) => { if (!i) return; area(pan, [...f.run(-.62, 1.25, 2.02), ...f.run(.62, 1.25, 2.02).reverse()], '#f00'); for (const s of [-.66, .66]) seam(f.run(s, i ? .35 : .5, 2.55)); });
    seam(F[0].run(-.55, .55, 2.6)); seam(F[0].run(.6, .55, 2.6));
    for (const e of [[[-.022, 0], [-.0155, -.05], [K[1][0] - .008, K[1][1] + .018]], [[.019, 0], [.0145, -.045], [K[2][0] + .006, K[2][1] + .020]]]) seam(e, true); // the wedge
    { const a = K.map(([x, z]) => [x, z + .0175]); seam([[a[0][0] - .0125, a[0][1] + .002], ...a, [a[3][0] + .010, a[3][1] + .002]]); } // behind the knuckles
    F.forEach((f, i) => { // pads of the knuckles with small holes, ribs that open when the finger bends, holes for air
      if (i) { const c = f.j[0]; ridge(Array.from({ length: 25 }, (_, n) => [c[0] + cos(n / 12 * PI) * .0078, c[1] - .001 + sin(n / 12 * PI) * .0122]), .0015, -.8); pan.fillStyle = '#0f0'; pan.beginPath(); pan.ellipse(c[0], c[1] - .001, .0072, .0116, 0, 0, 7); pan.fill(); for (let y = -3; y <= 3; y++) for (let x = -1; x <= 1; x++) dot(c[0] + (x + (y & 1) * .5 - .25) * .0034, c[1] - .001 + y * .0027, .00062); }
      for (const b of i ? [1, 2] : [2]) for (let n = -2; n <= 2; n++) ridge([-.62, -.3, 0, .3, .62].map(s => { const p = f.at(b + n * (b == 1 ? .07 : .075), s); return p; }), .0017, .75);
      if (i) for (let n = 0; n < 4; n++) for (const s of [-.3, 0, .3]) { const p = f.at(.42 + n * .1 + (s ? 0 : .05), s); dot(p[0], p[1], .0005); }
      const e = f.run(-.8, 2.36, 2.36, 2)[0], g = f.at(2.36, .8); ridge([e, f.at(2.42, 0), g], .0012, -.5);
    });
    function dot(x, z, r) { up.fillStyle = 'rgba(0,0,0,.55)'; up.beginPath(); up.arc(x, z, r, 0, 7); up.fill(); sew.fillStyle = '#0f0'; sew.beginPath(); sew.arc(x, z, r, 0, 7); sew.fill(); }
    for (let i = 0; i < 26; i++) wave(rnd(-.032, .04), rnd(-.07, -.008), rnd(.010, .024), rnd(-.5, .5) + (dice() < .4 ? 1.2 : 0), rnd(-.34, .34), rnd(.0016, .0036)); // loose cloth
    for (let i = 0; i < 9; i++) { const t = i / 8; wave(-.034 + t * .006, -.036 - t * .028, .015, .5 + rnd(-.2, .2), i & 1 ? -.45 : .4, .0024); } // between thumb and hand
    cuff(false);

    /* ---------- the palm: leather all over, grip print where it holds the wheel ---------- */
    on(1); area(pan, [[-.09, -.21], [.09, -.21], [.09, wrist], [-.09, wrist]], '#0f0');
    F.forEach((f, i) => { for (const t of i ? [0.02, 1, 2] : [1, 2]) { ridge([-.95, -.4, .4, .95].map(s => f.at(t, s)), .0022, -.85); ridge([-.9, 0, .9].map(s => f.at(t + .07, s)), .0016, -.35); }
      for (let t = i ? .2 : .55; t < 2.75; t += .135) { const d = Math.abs(t - Math.round(t)); if (d < .12 && t < 2.3) continue; for (const e of [-1, 1]) grip([f.at(t, e * .62), f.at(t + .11, e * .05)]); } for (const s of [-.84, .84]) seam(f.run(s, .4, 2.5)); });
    function grip(p) { line(pan, p, .0013, '#0ff'); ridge(p, .0017, .6); }
    for (let r = 0; r < 9; r++) for (let c = -3; c <= 3; c++) { const x = c * .0098 + .007, z = -.0815 + r * .0068 + Math.abs(c) * .0006; if (x < -.021 + max(0, r - 3) * .0052 || x > .041 - r * .0012 || z > -.02) continue; grip([[x - .0036, z + .0022], [x, z - .0012]]); grip([[x, z - .0012], [x + .0036, z + .0022]]); }
    seam([[-.030, -.082], [-.018, -.066], [-.0075, -.046], [-.004, -.024], [-.008, -.001]], true); // around the ball of the thumb
    seam([[.041, -.080], [.037, -.05], [.029, -.022], [.024, 0]]); ridge([[-.028, -.088], [-.004, -.078], [.018, -.0755], [.040, -.079]], .003, -.55); ridge([[-.030, -.074], [-.010, -.066], [.014, -.055], [.034, -.052]], .0026, -.4);
    for (let i = 0; i < 20; i++) wave(rnd(-.03, .035), rnd(-.08, -.01), rnd(.008, .018), rnd(-.9, .9), rnd(-.3, .22), rnd(.0014, .003)); cuff(true);

    // wrist: elastic that gathers the cloth, a strap over it on the back, binding at the end
    function cuff(palm) {
      for (let x = -.034; x < .036; x += .0021) ridge([[x, .003], [x + rnd(-.0007, .0007), .011], [x, .0195]], .0015, rnd(.35, .75)); for (const z of [.0015, .0205]) seam([[-.05, z], [0, z + .0004], [.05, z]]);
      area(pan, [[-.06, .0015], [.06, .0015], [.06, .0205], [-.06, .0205]], palm ? '#000' : '#000'); area(pan, [[-.06, .039], [.06, .039], [.06, .06], [-.06, .06]], '#f00'); ridge([[-.06, .039], [.06, .039]], .0022, -.7); line(sew, [[-.06, .0412], [.06, .0412]], .00062, '#f00', [.0017, .0013]);
      if (palm) return; const q = [[-.0165, .0035], [.0235, .0035], [.0285, .011], [.0235, .0185], [-.0165, .0185]], r = [...q, q[0]], sq = (x, c) => { x.beginPath(); q.forEach(([a, b], i) => i ? x.lineTo(a, b) : x.moveTo(a, b)); x.closePath(); x.fillStyle = c; x.fill(); };
      sq(up, '#808080'); for (let i = 0; i < 4; i++) { up.beginPath(); r.forEach(([a, b], n) => n ? up.lineTo(a, b) : up.moveTo(a, b)); up.lineWidth = .0026 - i * .0006; up.strokeStyle = 'rgba(0,0,0,.24)'; up.stroke(); } sq(up, '#b4b4b4'); sq(pan, '#f00'); sew.setLineDash([.0017, .0013]); sew.beginPath(); q.forEach(([a, b], i) => { const x = .006 + (a - .006) * .9, z = .011 + (b - .011) * .76; i ? sew.lineTo(x, z) : sew.moveTo(x, z); }); sew.closePath(); sew.lineWidth = .00062; sew.strokeStyle = '#f00'; sew.stroke(); sew.setLineDash([]);
      for (const e of [0, 1, 2]) { const x = -.006 + e * .0062; line(pan, [[x, .0075], [x + .0034, .011], [x, .0145]], .0017, '#0f0'); ridge([[x, .0075], [x + .0034, .011], [x, .0145]], .0017, .55); } // three arrows: the same on both hands
    }

    /* ---------- height to slope ---------- */
    for (const x of all) x.restore(); const a = up.getImageData(0, 0, size, size).data, p = pan.getImageData(0, 0, size, size).data, s = sew.getImageData(0, 0, size, size).data, n = size * size, hi = new Float32Array(n), A = new Uint8Array(n * 4), B = new Uint8Array(n * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, l = x ? i - 1 : i, r = x < size - 1 ? i + 1 : i, t = y ? i - size : i, b = y < size - 1 ? i + size : i; hi[i] = (a[i * 4] * 4 + a[l * 4] + a[r * 4] + a[t * 4] + a[b * 4]) / 8 / 255 - .5; }
    const high = .0021, dx = BOX.w / W * 2, dz = BOX.d / H * 2; // high: meters between black and white
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const i = y * size + x, l = x % W ? i - 1 : i, r = (x + 1) % W ? i + 1 : i, t = y ? i - size : i, b = y < size - 1 ? i + size : i, j = i * 4; A[j] = clamp((hi[r] - hi[l]) * high / dx * .5 + .5, 0, 1) * 255; A[j + 1] = clamp((hi[b] - hi[t]) * high / dz * .5 + .5, 0, 1) * 255; A[j + 2] = clamp(.5 + hi[i], 0, 1) * 255; A[j + 3] = s[j + 1]; B[j] = p[j]; B[j + 1] = p[j + 1]; B[j + 2] = s[j]; B[j + 3] = p[j + 2]; }
    const tex = d => { const T = THREE, t = new T.DataTexture(d, size, size, T.RGBAFormat); t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t; }; return [tex(A), tex(B)];
  }
  return { maps, BOX };
})();
