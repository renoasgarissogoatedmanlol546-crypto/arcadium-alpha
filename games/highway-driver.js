/* The driver of the first-person view: two arms with gloves, two legs. Everything is measured in the body of the vehicle: x right, y up, -z ahead, meters.
   The arm (models/cars/arm.car) is a right one. The left arm is the same one in a mirrored group, so all the math below knows only right arms: for the left one every place and turn is mirrored first.
   An arm gets one thing: where the hand is and how each finger lies. Elbow, forearm and sleeve follow from that. Moving from one hold to the next starts from wherever the hand is, so a move can be broken off at any time. */
window.HighwayDriver = (() => {
  'use strict';
  const { clamp, lerp } = GameKit, { sin, cos, abs, min, max, sqrt, hypot, PI, acos } = Math, RAD = PI / 180, soft = t => t * t * (3 - 2 * t);
  // 1 back of the glove, 2 second color, 3 palm, 4 seams, 5 sleeve, 6 its stripe. pat: 1 two stripes, 2 checks
  const GLOVES = {
    black: { name: 'Black', c: ['#1b1c20', '#3d424c', '#111114', '#9aa0aa', '#1e2127', '#434853'] }, red: { name: 'Red', c: ['#a30f17', '#15161a', '#111113', '#f0d9d9', '#1b1c20', '#a30f17'] }, white: { name: 'White', c: ['#c9ccd1', '#8d929b', '#2a2b2f', '#5f646d', '#bfc2c8', '#8d929b'] },
    stripe: { name: 'Racing stripes', c: ['#123f8c', '#c4c7cd', '#121316', '#c4c7cd', '#123f8c', '#c4c7cd'], pat: 1 }, check: { name: 'Checkered', c: ['#17181b', '#c4c7cd', '#101012', '#ffb01f', '#17181b', '#ffb01f'], pat: 2 }, track: { name: 'Track', c: ['#e07a10', '#14161b', '#121214', '#fff0d8', '#14161b', '#e07a10'], pat: 1 },
  };
  const colors = id => { const g = GLOVES[id] || GLOVES.black, l = g.c.map(HighwayShapes.linear); return { pal: [[1, 1, 1], ...l, [1, 1, 1], [1, 1, 1], [1, 1, 1]], pat: g.pat || 0 }; };

  async function load(fine) { const h = await HighwayShapes.read(fine ? 'arm' : 'arm-lo'); return { h, geo: HighwayShapes.mesh(h.parts.arm) }; }

  /* ---------- holds: 15 turns, three for each finger, seen from the hand ---------- */
  // closes every finger until it touches a rod of radius r that runs across the palm at c (y, z). So the hand fits every wheel and every handlebar
  function around(h, r, c) {
    const T = THREE, out = [], v = a => new T.Vector3(...a), C = v([0, ...c]), rest = (f, b) => [v(b < 3 ? h.bones[3 + f * 3 + b] : h.tips[f])][0];
    for (let f = 1; f < 5; f++) { const ax = v(h.axes[f]), at = rest(f, 0); let all = -.75; for (let b = 0; b < 3; b++) { const d = rest(f, b + 1).sub(rest(f, b)), from = all, rad = (h.radii[f][b] + h.radii[f][b + 1]) / 2; let a = b ? all : -.75, best = a; for (; a < from + (b ? 1.75 : 2.3); a += .02) { let close = 9; for (let t = b ? .3 : .55; t <= 1.01; t += .1) { const p = d.clone().applyAxisAngle(ax, -a).multiplyScalar(t).add(at); close = min(close, hypot(p.y - C.y, p.z - C.z)); } if (close < r + rad - .0016) break; best = a; } all = min(best, 1.9 + b * .5); out[f * 3 + b] = new T.Quaternion().setFromAxisAngle(ax, -all); at.add(d.applyAxisAngle(ax, -all)); } }
    // the thumb comes from the other side
    const low = c[0] - r - h.radii[0][2], dirs = [[-.62, -.52, -.42], [-.5, (low + .030) * 20, -.66], [-.18, (low + .045) * 8, -.95]]; for (let b = 0; b < 3; b++) out[b] = new T.Quaternion().setFromUnitVectors(rest(0, b + 1).sub(rest(0, b)).normalize(), v(dirs[b]).normalize()); return out;
  }
  // all fingers bent by these amounts (radians, 0: a hand that hangs loose; the model itself lies nearly flat), the thumb by th
  const FLAT = [.22, .49, .3], bent = (h, a, th = 0) => { const T = THREE, out = []; for (let f = 0; f < 5; f++) for (let b = 0; b < 3; b++) { const k = f ? a.slice(0, b + 1).reduce((p, q, i) => p + q + FLAT[i], 0) : th * (b + 1) / 2; out.push(new T.Quaternion().setFromAxisAngle(new T.Vector3(...h.axes[f]), -k)); } return out; };
  const mixed = (a, b, t, list = null) => a.map((q, i) => !list || list.includes(i) ? q.clone().slerp(b[i], t) : q.clone());

  /* ---------- one arm ---------- */
  function arm(h, geo, mat, side) {
    const T = THREE, V = () => new T.Vector3(), g = new T.Group(), mesh = new T.SkinnedMesh(geo, mat), rest = h.bones.map(b => new T.Vector3(...b)), tips = h.tips.map(b => new T.Vector3(...b)), bones = rest.map(() => { const b = new T.Bone(); b.matrixAutoUpdate = false; g.add(b); return b; }); g.scale.x = side; g.add(mesh); mesh.frustumCulled = false; mesh.bind(new T.Skeleton(bones, rest.map(p => new T.Matrix4().makeTranslation(-p.x, -p.y, -p.z))), new T.Matrix4());
    const now = { W: V(), Q: new T.Quaternion(), F: bent(h, [0, 0, 0]) }, from = { W: V(), Q: new T.Quaternion(), F: bent(h, [0, 0, 0]) }, S = V(), E = V(), d = V(), pole = V(), n = V(), x = V(), y = V(), z = V(), p = V(), hx = V(), q = new T.Quaternion(), m = new T.Matrix4(), one = new T.Vector3(1, 1, 1); let t = 1, dur = 1, lift = null, fresh = true;
    const frame = (b, at, dir, side0) => { z.copy(dir).negate(); x.copy(side0).addScaledVector(z, -side0.dot(z)).normalize(); y.crossVectors(z, x); m.makeBasis(x, y, z); m.setPosition(at); b.matrix.copy(m); b.matrixWorldNeedsUpdate = true; };
    return {
      g, mesh, now, side, get busy() { return t < 1; },
      // starts to move to another hold. up: how far the hand leaves the straight way, and where to
      move(time, up = null) { from.W.copy(now.W); from.Q.copy(now.Q); from.F.forEach((f, i) => f.copy(now.F[i])); t = 0; dur = time; lift = up; },
      // to: {W, Q, F} seen from the body, already mirrored for the left arm. shoulder: the same. fast: how fast the fingers follow
      pose(to, shoulder, dt, out = .55, fast = 26) {
        if (fresh) { t = 1; now.F.forEach((f, i) => f.copy(to.F[i])); } t = min(1, t + dt / dur); const k = soft(t); if (t < 1) { now.W.lerpVectors(from.W, to.W, k); if (lift) now.W.addScaledVector(lift, sin(PI * k)); now.Q.slerpQuaternions(from.Q, to.Q, k); } else { now.W.copy(to.W); now.Q.copy(to.Q); }
        const open = t < 1 ? sin(PI * min(1, t * 1.15)) * .8 : 0, f0 = fresh ? 1 : 1 - Math.exp(-fast * dt); for (let i = 0; i < 15; i++) { q.copy(to.F[i]); if (open) q.slerp(this.loose[i], open); now.F[i].slerp(q, f0); } fresh = false;
        // two bones between shoulder and wrist. When the way is too long the shoulder comes along
        S.copy(shoulder); d.subVectors(now.W, S); let l = d.length(); const a = h.upper, b = h.fore, far = (a + b) * .985; if (l > far) { S.addScaledVector(d, (l - far) / l); d.subVectors(now.W, S); l = far; } d.divideScalar(l); const c = clamp((a * a + l * l - b * b) / (2 * a * l), -1, 1); pole.set(out, -1, .18); pole.addScaledVector(d, -pole.dot(d)).normalize(); E.copy(S).addScaledVector(d, a * c).addScaledVector(pole, a * sqrt(1 - c * c)); n.crossVectors(d, pole).normalize();
        hx.set(1, 0, 0).applyQuaternion(now.Q); p.subVectors(now.W, E).normalize(); const ux = n.clone(); if (ux.dot(hx) < 0) ux.negate(); const fx = ux.clone().lerp(hx, .55); frame(bones[1], E, p, fx); p.subVectors(E, S).normalize(); frame(bones[0], S, p, ux);
        m.compose(now.W, now.Q, one); bones[2].matrix.copy(m); bones[2].matrixWorldNeedsUpdate = true;
        for (let f = 0; f < 5; f++) { p.copy(rest[3 + f * 3]).applyQuaternion(now.Q).add(now.W); for (let j = 0; j < 3; j++) { const i = f * 3 + j; q.copy(now.Q).multiply(now.F[i]); bones[3 + i].matrix.compose(p, q, one); bones[3 + i].matrixWorldNeedsUpdate = true; d.copy(j < 2 ? rest[4 + i] : tips[f]).sub(rest[3 + i]).applyQuaternion(q); p.add(d); } }
      },
      loose: bent(h, [-.1, -.2, -.1], -.1), elbow: E, reset() { fresh = true; }, free() { mesh.skeleton.dispose(); },
    };
  }

  /* ---------- where a hand is ---------- */
  // on the rim of a wheel: angle from the top, clockwise, as the arm sees it (mirrored for the left one). w: {at, tilt, R, r, off}
  function onRim(w, side, angle, to, elbow = null) { // the hand tips around the rim until it lies in line with the forearm
    const press = 0;
    const T = THREE, s = sin(w.tilt * RAD), c = cos(w.tilt * RAD), X = [1, 0, 0], Y = [0, c, -s], A = [0, s, c], mix = (a, b, e) => new T.Vector3(...X.map((_, i) => X[i] * a + Y[i] * b + A[i] * e)), sa = sin(angle), ca = cos(angle), t = mix(ca, -sa, 0), rho = mix(sa, ca, 0), a = mix(0, 0, 1); let be = .36; if (elbow) { const d = to.W.clone().sub(elbow).normalize(), goal = clamp(Math.atan2(d.dot(rho), -d.dot(a)) * .8, -.35, 1.05); to.be = be = to.be === undefined ? goal : lerp(to.be, goal, .12); } const y = rho.clone().multiplyScalar(cos(be)).addScaledVector(a, sin(be)), z = a.clone().multiplyScalar(cos(be)).addScaledVector(rho, -sin(be));
    to.Q.setFromRotationMatrix(new T.Matrix4().makeBasis(t, y, z)); to.W.set(0, -w.c[0], -w.c[1]).applyQuaternion(to.Q).add(new T.Vector3(w.at[0] * side, w.at[1], w.at[2])).addScaledVector(rho, w.R).addScaledVector(a, (w.off || 0) + press); return to;
  }
  // where a rod lies in the palm: it rests on the skin below the knuckles
  const palm = r => [-.0150 - r, -.0845];

  /* ---------- legs: thigh, shin and shoe follow the foot ---------- */
  function leg(mat, add, side) {
    const T = THREE, S = HighwayShapes.Shape, cloth = (c, k) => s => s.paint(c, .85, 0, 0, k), L1 = .44, L2 = .43, grp = geo => { const g = new T.Group(); g.matrixAutoUpdate = false; add(geo, mat, g); return g; };
    const thigh = S(); thigh.paint('#ffffff', .85, 0, 0, 5).tube([[0, 0, -.04], [0, .004, .1], [0, .006, .25], [0, .004, .38], [0, 0, L1 + .02]], t => [.092, .09, .08, .068, .062][Math.round(t * 4)], 18).ball(.064, .064, .064, 0, 0, L1, 8, 16); thigh.paint('#ffffff', .8, 0, 0, 6).box(.012, .018, .34, side * .083, .0, .18, .004);
    const shin = S(); shin.paint('#ffffff', .85, 0, 0, 5).tube([[0, 0, 0], [0, -.006, .1], [0, -.004, .22], [0, 0, .34], [0, 0, L2 + .01]], t => [.06, .062, .054, .046, .05][Math.round(t * 4)], 16);
    const shoe = S(); shoe.paint('#ffffff', .6, 0, 0, 3).loft([[-.085, .035, .03, .035, 2.2], [-.07, .045, .036, .05, 2.2], [-.01, .055, .038, .062, 2.2], [.05, .04, .041, .046, 2.3], [.12, .026, .046, .032, 2.4], [.17, .02, .038, .024, 2.3], [.195, .014, .02, .014, 2]], 18, { pole: [0, 6] }); shoe.paint('#ffffff', .5, 0, 0, 2).box(.05, .004, .07, 0, .082, .035, .002).paint('#ffffff', .9, 0, 0, 4).box(.082, .012, .26, 0, -.002, .055, .005); cloth('#ffffff', 2)(shoe).tube([[0, .05, -.02], [0, .13, -.035]], .047, 16);
    const g = [thigh, shin, shoe].map(s => grp(s.geometry(true))), H = new T.Vector3(), K = new T.Vector3(), A = new T.Vector3(), d = new T.Vector3(), up = new T.Vector3(), x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(), m = new T.Matrix4(), bone = (o, at, to) => { z.subVectors(at, to).normalize(); x.set(1, 0, 0).addScaledVector(z, -z.x).normalize(); y.crossVectors(z, x); m.makeBasis(x, y, z); m.setPosition(at); o.matrix.copy(m); o.matrixWorldNeedsUpdate = true; };
    // hip and heel, and how far the toes point up
    return { g, pose(hip, heel, toes, wide = 0) { H.copy(hip); A.copy(heel); A.y += .075; A.z += .02; d.subVectors(A, H); let l = d.length(); const far = (L1 + L2) * .99; if (l > far) { H.addScaledVector(d, (l - far) / l); l = far; d.subVectors(A, H); } d.divideScalar(l); const c = clamp((L1 * L1 + l * l - L2 * L2) / (2 * L1 * l), -1, 1); up.set(wide * side, 1, -.2).addScaledVector(d, -up.dot(d)).normalize(); K.copy(H).addScaledVector(d, L1 * c).addScaledVector(up, L1 * sqrt(1 - c * c)); bone(g[0], H, K); bone(g[1], K, A); g[2].matrix.makeRotationX(toes).setPosition(heel); g[2].matrixWorldNeedsUpdate = true; } };
  }
  return { GLOVES, colors, load, around, bent, mixed, arm, onRim, palm, leg };
})();
