/* The first-person view of Highway Rush and Moto Rush. It only looks at the run (highway-rules.js) and never changes it: speed, gears and steering are the same in both views.
   camera: view(). driver: cars in drive(), motorcycles in ride(). dashboards: clocks(). glass, mirrors, light: glass(), before(), light(). Numbers of each vehicle: highway-cabin.js. Arms and legs: highway-driver.js. Options: firstPerson() in settings.js. */
window.HighwayCockpit = (() => {
  'use strict';
  const { clamp, lerp } = GameKit, { sin, cos, abs, min, max, sqrt, hypot, PI, sign, exp, round } = Math, RAD = PI / 180, soft = t => t * t * (3 - 2 * t), D = HighwayDriver, C = HighwayCabin, { MODELS } = HighwayShapes;
  // places of the pedals [height of the floor, how far ahead], and how the shifting hand finds the gates of a manual gearbox: [sideways, ahead]
  const FEET = { starter: [.31, .86], coupe: [.28, .42], muscle: [.25, .78], sport: [.11, 1.02], chiron: [.23, 1.12] }, GATE = [[-.034, .05], [-.034, -.05], [.004, .05], [.004, -.05], [.04, .05]];

  /* ---------- a controller, where the browser knows one. Read once per picture ---------- */
  let was = [];
  function pad() {
    const p = [...navigator.getGamepads?.() || []].find(g => g?.connected && g.mapping == 'standard'); if (!p) return null; const b = p.buttons.map(k => k.value), dead = v => abs(v) < .12 ? 0 : (v - sign(v) * .12) / .88, hit = i => b[i] > .5 && !(was[i] > .5), o = { steer: clamp(dead(p.axes[0]) + (b[15] || 0) - (b[14] || 0), -1, 1), gas: max(b[7], b[12] || 0), brake: max(b[6], b[13] || 0), boost: b[0] > .5, look: [dead(p.axes[2] || 0), dead(p.axes[3] || 0)], view: hit(3), left: hit(4), right: hit(5), gear: (hit(1) ? 1 : 0) - (hit(2) ? 1 : 0) }; was = b; return o;
  }

  // o: {s, w, R, T, cam, moto, body, mat, hud, frame, warm, live, view2, color, calm}
  function create(o) {
    const { s, w, R, T, cam, moto, body, mat } = o, { me, v } = s, U = w.U, set = firstPerson(), id = s.ride.id, cfg = (moto ? C.BIKES : C.CARS)[id], V = (...a) => new T.Vector3(...a), Q = () => new T.Quaternion(), u = value => ({ value }), trash = [], keep = t => (trash.push(t), t), quiet = o.calm;
    let ready = null, k = 0, want = false, on = false, time = 0, started = 0, theta = 0, sign0 = 0, signT = 0, signX = 0, tock = 0, all = null, h = null, arms = null, shakeT = 0; const cab = new T.Group(), head = { p: V(), v: V() }, eye = V(), inv = new T.Matrix4(), out = [], swapList = []; body.add(cab); cab.visible = false;
    const api = { get on() { return on; }, get moving() { return k > 0 && k < 1; }, get want() { return want; }, get behind() { return on && !!rear; }, blink: [0, 0], get k() { return k; } };

    /* ---------- materials ---------- */
    const cube = w.lv.cube && set.stuff > 0 ? { CUBE: '' } : {}, cabMat = (d = {}, extra = {}, own = {}) => { const m = w.lit('car', { ...extra, defines: { CABIN: '', CABMAT: set.stuff, ...cube, ...d } }, own); m.own.uTint = mat.car.own.uTint; m.own.uState = mat.car.own.uState; return m; };
    const paint = D.colors(set.glove), M = { cab: cabMat(), hand: cabMat({ HANDS: '', SLEEVE: '', GLOVE_BOX: `vec4(${Object.values(HighwayGlove.BOX).map(v => v.toFixed(4))})` }, { skinning: true }, { uJoint: u([]), uGlove: u(null), uPanel: u(null), uPal: u(paint.pal.map(c => V(...c))), uPat: u(paint.pat) }), leg: cabMat({ HANDS: '' }, {}, { uPal: u([[1, 1, 1], [.02, .02, .023], [.3, .02, .02], [.014, .014, .016], [.012, .012, .012], [.022, .026, .036], [.05, .055, .07], [1, 1, 1], [1, 1, 1], [1, 1, 1]].map(c => V(...c))), uPat: u(0) }), pane: cabMat({ K_PANE: '', DROPS: set.glass }, { transparent: true, depthWrite: false, side: T.DoubleSide }) };
    M.pane.blendDstAlpha = T.OneMinusSrcAlphaFactor; // what lies behind a drop must not smear it
    const mesh = (g, m, to = cab) => { const q = new T.Mesh(g, m); q.frustumCulled = false; to.add(q); return q; }, group = (to = cab) => { const g = new T.Group(); to.add(g); return g; };
    const VS = `varying vec3 vW,vB;varying vec2 vUv;void main(){vUv=uv;vec4 p=modelMatrix*vec4(position,1.);vW=vB=p.xyz;p=viewMatrix*p;gl_Position=projectionMatrix*p;gl_Position.z=(12.03*gl_Position.w-.72)/11.97*.14-.86*gl_Position.w;}`;

    /* ---------- dashboards: one picture for all screens, drawn again only when a number changed ---------- */
    const K = set.cabin > 1 ? 1 : .5, cv = document.createElement('canvas'); cv.width = 1024 * K; cv.height = 512 * K; const pen = C.pen(cv.getContext('2d')), tex = keep(new T.CanvasTexture(cv)); tex.minFilter = T.LinearMipmapLinearFilter; tex.anisotropy = 4; const screen = w.raw(VS, `uniform sampler2D t;uniform float uPow;varying vec2 vUv;void main(){vec3 c=texture2D(t,vUv).rgb;gl_FragColor=vec4(SHOW(c*c*uPow/uGrade.x+uSky1*.012,vW),0.);}`, {}, { t: u(tex), uPow: u(1) });
    const needles = [], dash = { on: 0 }; let drawn = '', next = 0; pen.x.scale(K, K);
    const screens = to => {
      const P = [], N = [], I = []; for (const c of cfg.screens) { const g = new T.Matrix4().makeRotationFromEuler(new T.Euler(-(c.tilt || 0) * RAD, (c.yaw || 0) * RAD, 0, 'YXZ')).setPosition(c.at[0], c.at[1], -c.at[2]), [x, y, W, H] = c.u, n = P.length / 3; if (c.round) { const m = 40; for (let i = 0; i < m; i++) { const a = i / m * 2 * PI; P.push(...V(sin(a) * c.w / 2, cos(a) * c.h / 2, 0).applyMatrix4(g).toArray()); N.push((x + W * (.5 + sin(a) / 2)) / 1024, 1 - (y + H * (.5 - cos(a) / 2)) / 512); if (i > 1) I.push(n, n + i, n + i - 1); } } else { for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { P.push(...V((i - .5) * c.w, (j - .5) * c.h, 0).applyMatrix4(g).toArray()); N.push((x + W * i) / 1024, 1 - (y + H * (1 - j)) / 512); } I.push(n, n + 1, n + 2, n, n + 2, n + 3); } }
      const g = keep(new T.BufferGeometry()); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(N, 2)); g.setIndex(I); mesh(g, screen, to);
      for (const n of cfg.needles) { const b = group(to), t = group(b); b.position.set(n.at[0], n.at[1], -n.at[2] + .0035); b.rotation.order = 'YXZ'; b.rotation.set(-(n.tilt || 0) * RAD, (n.yaw || 0) * RAD, 0); mesh(keep(C.needle(n.r, n.color)), M.cab, t); needles.push([t, n]); }
    };
    const SKY = y => y.fog > .5 ? 'Fog' : y.rain > .6 ? 'Heavy rain' : y.rain > .08 ? 'Rain' : y.wet > .3 ? 'Wet road' : y.cloud > .6 ? 'Cloudy' : 'Clear';
    const clocks = dt => {
      if (!o.paused() && !s.dead) time += dt; dash.on = min(1, dash.on + dt / 1.7); const go = me.go, top = needles.map(([, n]) => n.of == 'rpm' ? Math.ceil(v.red * (cfg == C.CARS.muscle ? 1.08 : id == 'b1' ? 1.1 : 1.12) / 1000) * 1000 : C.topOf(s.ride, id == 'chiron' ? 40 : 20)), idle = me.e.rpm + (me.gas < .05 && go < 1 ? sin(time * 9) * 12 : 0);
      needles.forEach(([t, n], i) => { const real = clamp((n.of == 'rpm' ? idle : go * 2.23694) / top[i], 0, 1.02), x = dash.on < 1 ? max(sin(PI * dash.on) * (dash.on < .5 ? 1 : .98), dash.on > .5 ? real * soft(dash.on * 2 - 1) : 0) : real; t.now = lerp(t.now ?? 0, x, 1 - exp(-dt * 22)); t.rotation.z = -lerp(n.from, n.to, t.now) * RAD; });
      if ((next -= dt) > 0) return; next = set.cabin > 1 ? .033 : .09; const rpm = dash.on < .8 ? v.red * sin(PI * dash.on / .8) : me.e.rpm, step = set.cabin > 1 ? 50 : 150;
      const d = { mph: round(go * 2.23694), kmh: round(go * 3.6), rpm: round(rpm / step) * step, red: v.red, gear: me.e.gear + 1, gearName: (cfg.box != 'auto' ? '' : s.aid.manual ? 'M' : 'D') + (me.e.gear + 1), nitro: round(s.nitro * 50) / 50, boost: s.boost, hot: me.e.rpm > v.red * .93, tc: !!me.slips || !!me.esp || !s.aid.tc, abs: !!me.abs || !!v.abs && !s.aid.abs, rain: s.sky.rain > .15 || s.sky.wet > .45, head: U.uHead.value.x > .08, left: !!api.blink[0], right: !!api.blink[1], trip: Math.floor(s.far * 10) / 10, sky: SKY(s.sky), time: time | 0, on: dash.on < .7 ? 0 : 1 }, now = JSON.stringify(d);
      if (now == drawn) return; if (!drawn) C.DASH[id].face(pen, d, s.ride); drawn = now; C.DASH[id].live(pen, d, s.ride); tex.needsUpdate = true;
    };

    /* ---------- what the left and right arm share ---------- */
    const mir = (side, p, q) => { if (side < 0) { p.x *= -1; if (q) { q.y *= -1; q.z *= -1; } } }, hold = () => ({ W: V(), Q: Q(), F: null });
    const build = async first => {
      const fine = set.cabin > 0, base = MODELS[id], jobs = [D.load(fine)]; if (!moto) jobs.push(HighwayShapes.read(base + '-cab' + (set.cabin > 1 ? '' : '-lo'))); const [a, c] = await Promise.all(jobs); if (!o.live()) return; h = c; trash.push(a.geo); M.hand.own.uJoint.value = a.h.bones.map(b => V(...b)); [M.hand.own.uGlove.value, M.hand.own.uPanel.value] = HighwayGlove.maps(a.h, set.cabin ? 1024 : 512).map(keep);
      arms = [1, -1].map(side => { const q = D.arm(a.h, a.geo, M.hand, side); cab.add(q.g); q.to = hold(); q.sh = V(); return q; }); all = a.h; moto ? bike() : car(); cab.traverse(m => { if (m.isMesh) { m.receiveShadow = true; m.frustumCulled = false; } });
      if (first) return; // compiled with everything else
      // compiled while the run goes on in the other view: no hitch at the change
      const there = new T.Scene(), sun = w.sun.clone(); there.environment = w.scene.environment; sun.castShadow = w.sun.castShadow; there.add(sun, sun.target); cab.visible = true; const at = [...cab.children, ...out.map(g => g)]; const homes = at.map(g => g.parent); there.add(...at); cab.visible = false; const go = o.warm(R, [[there, cam]], o.live); at.forEach((g, i) => homes[i].add(g)); await go; w.sun.shadow.needsUpdate = true;
    };

    /* ---------- cars ---------- */
    let column, rim, pads = [], lever = null, grips = {}, pedals = {}, legs = null, foot = { x: 0, left: 0, clutch: 0 }, gearAt = 0, seen = me.e.gear, pull = [0, 0], wipe = null, E = V(), F = V(), sit = V(); const rod = { at: [0, 0, 0] };
    function car() {
      const [ex, ey, ea] = h.eye, W = h.wheel; sit.set(ex, ey, -ea); E.set(ex, ey + cfg.view[0] / 100, -ea - cfg.view[1] / 100); const inner = keep(HighwayShapes.mesh(h.parts.cab)); mesh(inner, M.cab); const gg = keep(HighwayShapes.mesh(h.parts.glass)), pane = mesh(gg, M.pane); pane.renderOrder = 50;
      column = group(); column.position.set(W.at[0], W.at[1], -W.at[2]); column.rotation.x = -W.tilt * RAD; rim = group(column); mesh(keep(HighwayShapes.mesh(h.parts.wheel)), M.cab, rim); for (const n of ['padL', 'padR']) if (h.parts[n]) { const g = group(id == 'sport' ? column : rim); mesh(keep(HighwayShapes.mesh(h.parts[n])), M.cab, g); pads[+(n == 'padR')] = g; }
      Object.assign(rod, { at: [W.at[0], W.at[1], -W.at[2]], tilt: W.tilt, R: W.R, r: W.r, off: W.off || 0, c: D.palm(W.r) }); grips.rim = D.around(all, W.r, rod.c); grips.pull = D.mixed(grips.rim, D.bent(all, [.05, .15, .1]), .85, [3, 4, 5]); grips.knob = D.around(all, .025, [-.036, -.074]); arms.forEach((q, i) => { q.phi = q.side * 1.48; q.hold = 'rim'; });
      screens(cab);
      const [floor, ahead] = FEET[id], X = W.at[0], ped = (n, x) => { const g = group(); g.position.set(x, floor + .16, -ahead); g.add(mesh(keep(C.pedal(n)), M.cab, group(g)).parent); pedals[n] = g; return g; }; ped('gas', X + .145); ped('brake', X + .02); if (cfg.box == 'stick') ped('clutch', X - .13);
      legs = [1, -1].map(side => D.leg(M.leg, (g, m, to) => { trash.push(g); cab.add(to); mesh(g, m, to); }, side)); foot.x = X + .145;
      if (cfg.stick) { lever = group(); lever.position.set(cfg.stick[0], cfg.stick[1], -cfg.stick[2]); mesh(keep(C.lever()), M.cab, lever); lever.now = [...GATE[me.e.gear]]; lever.gear = me.e.gear; }
      const roof = cfg.roof; U.uRoof.value.set(ey + .2, -(ea + .3), -(ea - .95), roof.half); glassPlane(gg, ea); mirrors(inner); o.shell().forEach(m => m.layers.enable(6)); if (set.shade) shade(h.parts);
    }
    // where the hands are on the wheel. They let go one at a time when the wheel has turned too far for the arm
    const HOME = 1.48, LOW = .4, HIGH = 2.3; let freeAt = 0;
    function drive(dt) {
      const real = clamp(s.at('steer') * v.rack, -cfg.turns * RAD, cfg.turns * RAD); theta += (real - theta) * (1 - exp(-dt * 26)); const rough = quiet ? 0 : min(1, me.go / 60) * .006 * (sin(time * 91) + sin(time * 67)) * (.4 + abs(me.road[0]) * 30), turn = set.wheel ? theta + rough : 0; rim.rotation.z = -turn;
      // gears: what happened, never what might have
      const g = me.e.gear; if (g != seen) { if (pads.length && set.shift) pull[g > seen ? 1 : 0] = 1; seen = g; } pull = pull.map(p => max(0, p - dt * 4.5)); pads.forEach((p, i) => { const t = sin(PI * min(1, pull[i] * 1.2)); p.rotation.y = (i ? -1 : 1) * t * .09; p.position.z = t * .006; });
      let busy = 0; if (lever) { // the hand goes to the lever shortly before the engine is at its limit, or when braking; the lever itself moves only with the gearbox
        const soon = set.shift && !s.dead && (lever.gear != g || me.gas > .5 && me.e.rpm > v.red * .88 && g < v.gears.length - 1 || me.brake > .3 && g > 0 && me.e.rpm < v.red * .62), q = arms[0]; if (soon) gearAt = time + .38; if (time < gearAt && q.hold == 'rim' && set.shift) { q.hold = 'stick'; q.move(.2, V(0, .02, .05)); } else if (time >= gearAt && q.hold == 'stick') { q.hold = 'rim'; q.phi = HOME - turn; q.move(.24, V(0, .02, .05)); }
        if (!set.shift || q.hold == 'stick' && !q.busy) lever.gear = g; const at = GATE[lever.gear], n = lever.now, far = hypot(at[0] - n[0], at[1] - n[1]), st = dt * .9; if (far > .001) { busy = 1; if (abs(at[0] - n[0]) > .002 && abs(n[1]) > .004) n[1] -= sign(n[1]) * min(abs(n[1]), st); else if (abs(at[0] - n[0]) > .002) n[0] += clamp(at[0] - n[0], -st, st); else n[1] += clamp(at[1] - n[1], -st, st); } lever.rotation.set(-n[1] / .18, 0, -n[0] / .18);
      }
      for (const q of arms) {
        const to = q.to, sd = q.side; q.sh.set(sd * sit.x + .195, sit.y - .29, sit.z + .06); if (q.hold == 'stick') { const top = F.set(0, .184, 0).applyEuler(lever.rotation).add(lever.position); to.Q.setFromEuler(new T.Euler(-.42, .12, -.1)); to.W.set(0, .036, .074).applyQuaternion(to.Q).add(top); to.F = grips.knob; q.pose(to, q.sh, dt, .7); continue; }
        let A = sd * (q.phi + turn); if ((A < LOW || A > HIGH) && !q.busy && time > freeAt && dt) { A = HOME + (A < LOW ? .55 : -.5); q.phi = sd * A - turn; q.move(.2, V(.03, .01, .055)); freeAt = time + .2; } else if (A < LOW - .5 || A > HIGH + .35) { A = clamp(A, LOW - .5, HIGH + .35); q.phi = sd * A - turn; } // turned faster than the hands can follow: the rim slides through them
        D.onRim(rod, sd, A, to, q.elbow); const p = pull[sd > 0 ? 1 : 0]; to.F = p > 0 && pads.length && set.hands ? D.mixed(grips.rim, grips.pull, p > .55 ? 1 : p / .55) : grips.rim; q.pose(to, q.sh, dt);
      }
      // feet
      const [floor, ahead] = FEET[id], X = rod.at[0], P = set.pedals ? 1 : 0, b = me.brake * P, a = me.gas * P, c = lever && P ? (busy || me.e.cut > 0 && lever.gear != g ? 1 : 0) : 0; foot.clutch = lerp(foot.clutch, c, 1 - exp(-dt * 18)); foot.x = lerp(foot.x, b > .03 ? X + .03 : X + .145, 1 - exp(-dt * 16));
      pedals.gas.rotation.x = .62 - a * .3; pedals.brake.rotation.x = .5; pedals.brake.position.z = -ahead - b * .045; pedals.brake.position.y = floor + .16 - b * .02; if (pedals.clutch) { pedals.clutch.rotation.x = .5; pedals.clutch.position.z = -ahead - foot.clutch * .08; pedals.clutch.position.y = floor + .16 - foot.clutch * .03; }
      const hip = y => V(X + y * .09, cfg.seat.y + .09, sit.z), on = max(a, b); legs[0].pose(hip(1), F.set(foot.x + .01, floor + .015, -ahead + .19 - b * .045), .95 - on * .28, .1); legs[1].pose(hip(-1), F.set(X - (lever ? lerp(.19, .125, foot.clutch) : .2), floor + .015 + foot.clutch * .07, -ahead + .15 - foot.clutch * .07), lever ? .85 - foot.clutch * .2 : .7, .25);
      wipers(dt);
    }

    /* ---------- windshield: a plane laid on the glass, the blades follow the real one ---------- */
    function glassPlane(g, ea) {
      const p = g.attributes.position; let n = 0, sy = 0, sz = 0, yy = 0, yz = 0, lo = 9; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (abs(x) > .45 || z > -ea - .22) continue; n++; sy += y; sz += z; yy += y * y; yz += y * z; lo = min(lo, y); }
      const m = n * yy - sy * sy > 1e-6 ? (n * yz - sy * sz) / (n * yy - sy * sy) : 1.2, z0 = (sz - m * sy) / max(1, n), Y = V(0, 1, m).normalize(), O = V(0, lo, z0 + m * lo), N = V(0, Y.z, -Y.y); U.uGlassO.value.copy(O); U.uGlassY.value.copy(Y); wipe = { arms: [], t: 0, rest: 9, on: 0, dry: 9 }; if (!set.glass) return;
      const ray = new T.Raycaster(), probe = mesh(g, new T.MeshBasicMaterial({ side: T.DoubleSide })); cab.remove(probe); probe.updateMatrixWorld(true); const hit = (x, y) => { const at = V(x, 0, 0).add(O).addScaledVector(Y, y); ray.set(at.clone().addScaledVector(N, .4), N.clone().negate()); const q = ray.intersectObject(probe)[0]; return (q ? q.point : at).addScaledVector(N, .008); }; probe.material.dispose();
      cfg.wipers.forEach(([x, len, sweep], i) => { const a0 = .05, y0 = -.005, steps = []; for (let j = 0; j <= 16; j++) { const a = a0 + sweep * j / 16; steps.push([hit(x + cos(a) * .06, y0 + .02 + sin(a) * .06), hit(x + cos(a) * len * .97, y0 + sin(a) * len * .97)]); } const g1 = group(); g1.matrixAutoUpdate = false; mesh(keep(C.wiper(len)), M.cab, g1); U.uBlade.value[i].set(x, y0, len * .26, len); U.uArc.value[i].set(a0, a0 + sweep); wipe.arms.push({ g: g1, steps, N }); });
    }
    const wm = new T.Matrix4();
    function wipers(dt) {
      const r = s.sky.rain, tun = o.inside(); U.uGlassQ.value = set.glass ? clamp(max(r * 1.3, (s.sky.wet - .55) * .25), 0, 1) * (tun > .5 ? .55 : 1) : 0; U.uFlow.value = (U.uFlow.value + me.go * dt * .35) % 1000; if (!wipe?.arms.length) return;
      const run = r > .04 && dash.on > .5, period = r > .6 ? 1.05 : 1.5; wipe.dry += dt; if (wipe.on) { wipe.t += dt / period; if (wipe.t >= 1) { wipe.t = 0; wipe.on = 0; wipe.rest = 0; } } else { wipe.rest += dt; if (run && wipe.rest >= lerp(3.2, 0, clamp(r / .45, 0, 1))) wipe.on = 1; }
      U.uWipe.value.set(wipe.t, period, wipe.on ? 0 : wipe.rest, 1); const q = (1 - cos(wipe.t * 2 * PI)) / 2 * 16, i = min(15, q | 0), f = q - i; for (const b of wipe.arms) { const A = F.lerpVectors(b.steps[i][0], b.steps[i + 1][0], f), B = V().lerpVectors(b.steps[i][1], b.steps[i + 1][1], f).sub(A).normalize(), Z = b.N.clone().addScaledVector(B, -b.N.dot(B)).normalize().negate(); wm.makeBasis(B, V().crossVectors(Z, B), Z).setPosition(A); b.g.matrix.copy(wm); b.g.matrixWorldNeedsUpdate = true; }
    }

    /* ---------- mirrors: each has its own camera, where the eye of the driver would be behind the glass. bent: how much closer, because outer mirrors are curved and show more ---------- */
    let rear = null, rearCam = null, turnNo = 0, panes = []; const BENT = moto ? [1, .42, .42] : [.72, .4, .4], BACK = [[0, -.03, 1], [-.2, -.035, 1], [.2, -.035, 1]], TILE = [[0, 0, 1, .42], [0, .43, .495, .57], [.505, .43, .495, .57]];
    if (set.mirror) {
      const W = [0, 448, 704, 1152][set.mirror], H = W * .7 | 0, t = { type: w.lv.post ? T.HalfFloatType : T.UnsignedByteType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }; rear = keep(set.mirror > 1 ? Object.assign(new T.WebGLMultisampleRenderTarget(W, H, t), { samples: 4 }) : new T.WebGLRenderTarget(W, H, t)); rear.scissorTest = true;
      rearCam = new T.Camera(); rearCam.matrixAutoUpdate = false; TILE.forEach(([x, y, a, b], i) => U.uMirT.value[i].set(x + 1 / W, y + 1 / H, a - 2 / W, b - 2 / H));
    }
    // the glass of each mirror is found in the model: its middle, its size and how it has to stand for this driver
    function mirrors(geo, place) {
      const P = geo.attributes.position, K = geo.attributes.pbr, found = [[], [], []]; for (let i = 0; i < P.count; i++) if (round(K.getW(i) / (K.normalized ? 255 : 1) * 16) == 13) { const p = V().fromBufferAttribute(P, i); if (place) p.applyMatrix4(place); found[!moto && abs(p.x) < .35 ? 0 : p.x < 0 ? 1 : 2].push(p); }
      panes = found.map((list, i) => { if (!list.length) return null; const lo = V(9, 9, 9), hi = V(-9, -9, -9); list.forEach(p => { lo.min(p); hi.max(p); }); const c = lo.add(hi).multiplyScalar(.5), n = V(...BACK[i]).normalize().sub(c.clone().sub(E).normalize()).normalize(), Z = n.clone().negate(), X = V(0, 1, 0).cross(Z).normalize(), Y = Z.clone().cross(X), most = d => list.reduce((m, p) => max(m, abs(p.clone().sub(c).dot(d))), 0) * (moto ? 1.3 : 1.05); U.uMirN.value[i].copy(n); return { i, c, n, X, Y, Z, w: most(X), h: most(Y), age: 1e3 }; }).filter(Boolean);
    }
    const mp = V(), mq = V(), mm = new T.Matrix4();
    function reflect(g) { // draws what this mirror shows
      const off = mp.copy(eye).sub(g.c).dot(g.n), k = BENT[g.i], at = mp.copy(eye).addScaledVector(g.n, -2 * off).sub(g.c).multiplyScalar(k), x = -at.dot(g.X), y = -at.dot(g.Y), d = max(.04, -at.dot(g.n)); at.add(g.c);
      mm.makeBasis(g.X, g.Y, g.Z).setPosition(at); rearCam.matrix.multiplyMatrices(body.matrixWorld, mm); rearCam.updateMatrixWorld(true); rearCam.projectionMatrix.makePerspective(x - g.w, x + g.w, y + g.h, y - g.h, d, 420); rearCam.projectionMatrixInverse.copy(rearCam.projectionMatrix).invert(); U.uMirM.value[g.i].copy(mm).invert().premultiply(rearCam.projectionMatrix);
      rearCam.layers.set(1); rearCam.layers.enable(2); rearCam.layers.enable(5); if (g.i && !moto && set.mirror > 1) rearCam.layers.enable(6); const [a, b, e, f] = TILE[g.i], W = rear.width, H = rear.height; rear.viewport.set(a * W | 0, b * H | 0, e * W | 0, f * H | 0); rear.scissor.copy(rear.viewport); R.setRenderTarget(rear); R.clear(); R.render(w.scene, rearCam); g.age = 0;
    }
    const before = c => {
      if (!on) return; turnNo++; if (rear) {
        for (const g of panes) { mq.copy(g.c).applyMatrix4(body.matrixWorld).project(c); g.seen = mq.z < 1 && abs(mq.x) < 1.3 && abs(mq.y) < 1.3; g.age++; }
        // as many as the setting allows, the oldest first. One that just came into view is never late
        const list = panes.filter(g => g.seen).sort((p, q) => q.age - p.age), now = list.filter((g, i) => g.age > 20 || i < (set.rate || turnNo % 2));
        if (now.length) { const n = R.shadowMap.needsUpdate, wet = U.uMirrorOn.value; R.shadowMap.needsUpdate = false; U.uMirrorOn.value = 0; U.uRear.value = null; now.forEach(reflect); R.setRenderTarget(null); U.uRear.value = rear.texture; U.uMirrorOn.value = wet; R.shadowMap.needsUpdate = n; }
      }
      if (sunMap) sunlight();
    };

    /* ---------- sun through the windows: its own small shadow picture in the space of the car ---------- */
    let sunMap = null, sunCam, sunScene, sunWas = V(); function shade(parts) {
      const N = [0, 512, 1024, 2048][set.shade]; sunMap = keep(new T.WebGLRenderTarget(N, N, { minFilter: T.NearestFilter, magFilter: T.NearestFilter })); sunCam = new T.OrthographicCamera(-1.35, 1.35, 1.35, -1.35, .1, 7); sunScene = new T.Scene(); const m = keep(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: T.DoubleSide })), add = g => mesh(g, m, sunScene); add(cab.children.find(q => q.isMesh && q.material == M.cab).geometry); add(o.ride().parts); const wl = add(rim.children[0].geometry); wl.position.copy(column.position); wl.rotation.copy(column.rotation); U.uCabMap.value = sunMap.texture;
    }
    const clear0 = new T.Color();
    function sunlight() {
      const lit = w.sun.intensity > .2 && U.uSun.value.y > .02; U.uShadeOn.value = lit ? 1 : 0; if (!lit) return; const d = F.copy(U.uSun.value).transformDirection(inv); if (d.dot(sunWas) > .99994) return; sunWas.copy(d); sunCam.position.set(E.x * .4, E.y - .35, E.z - .1).addScaledVector(d, 3.4); sunCam.lookAt(E.x * .4, E.y - .35, E.z - .1); sunCam.updateMatrixWorld(); U.uShadeM.value.multiplyMatrices(sunCam.projectionMatrix, sunCam.matrixWorldInverse);
      const a = R.getClearAlpha(); R.getClearColor(clear0); R.setClearColor('#ffffff', 1); const n = R.shadowMap.needsUpdate; R.shadowMap.needsUpdate = false; R.setRenderTarget(sunMap); R.clear(); R.render(sunScene, sunCam); R.setRenderTarget(null); R.setClearColor(clear0, a); R.shadowMap.needsUpdate = n;
    }

    /* ---------- motorcycles ---------- */
    let clampG, throttle, levers = [], B = null, MV = new T.Matrix4(), LQ = Q(), bar = V(), lastGear = me.e.gear, clutch = 0;
    function bike() {
      const r = o.ride(), g = r.g; E.set(0, r.line.bar[1] + (cfg.mirror == 'wing' ? .4 : .41), -r.line.bar[2] + .5); /* further back than the helmet in the other view, so the handlebar is in the picture */ clampG = new T.Group(); g.fork.add(clampG); clampG.position.y = r.len / 2; clampG.rotation.x = -r.rake; out.push(clampG); clampG.visible = false; B = C.bars(id, r.line, r.top[0], r.top[1], set.cabin); mesh(keep(B.geo), M.cab, clampG); const S1 = HighwayShapes.Shape(), [bx, by, bz] = B.grip; throttle = group(clampG); throttle.position.set(0, by, -bz); C.grip(S1, r.line.bar[0], 0, 0); mesh(keep(S1.geometry(true)), M.cab, throttle);
      const hg = keep(C.hand(.155)); levers = [1, -1].map(e => { const p = group(clampG); p.position.set(e * B.pivot[0], B.pivot[1], -B.pivot[2]); p.scale.x = e; mesh(hg, M.cab, p); return p; }); const face = group(clampG); face.position.set(cfg.dash.at[0], cfg.dash.at[1], -cfg.dash.at[2]); face.rotation.x = -cfg.dash.tilt * RAD; face.position.add(V(0, 0, .0035).applyEuler(face.rotation)); screens(face); clampG.traverse(m => { if (m.isMesh) m.receiveShadow = true; });
      grips.bar = D.around(all, .0165, D.palm(.0165)); grips.lever = D.mixed(grips.bar, D.bent(all, [.35, .55, .35]), 1, [3, 4, 5, 6, 7, 8]); grips.reach = D.mixed(grips.bar, D.bent(all, [.1, .3, .25]), 1, [3, 4, 5, 6, 7, 8]); U.uRoof.value.w = 0; matrices(); mirrors(B.geo, MV);
    }
    const matrices = () => { const g = o.ride().g; for (const q of [g.tilt, g.fork, clampG]) q.updateMatrix(); MV.multiplyMatrices(g.tilt.matrix, g.fork.matrix).multiply(clampG.matrix); };
    function ride(dt) {
      matrices(); LQ.setFromRotationMatrix(MV); const g = me.e.gear; if (g != lastGear) { if (cfg.clutch && set.shift) clutch = 1; lastGear = g; } clutch = max(0, clutch - dt / .34); const pulled = sin(PI * clutch), gas = set.rider ? me.gas : 0, brake = set.rider ? me.brake : 0; throttle.rotation.x = gas * .95; levers[0].rotation.y = -brake * .2; levers[1].rotation.y = pulled * .26;
      arms.forEach((q, i) => {
        const to = q.to, sd = q.side, twist = (i ? .22 : .22 + gas * .5), lev = i ? pulled : brake; to.Q.copy(LQ); to.W.set(sd * B.grip[0], B.grip[1], -B.grip[2]).applyMatrix4(MV); mir(sd, to.W, to.Q); to.Q.multiply(new T.Quaternion().setFromEuler(new T.Euler(twist, 0, 0))); const c = D.palm(.0165); to.W.sub(bar.set(0, c[0], c[1]).applyQuaternion(to.Q)); q.use = lerp(q.use || 0, lev > .03 ? 1 : 0, 1 - exp(-dt * 20)); to.F = q.use > .02 ? D.mixed(grips.bar, D.mixed(grips.reach, grips.lever, lev), q.use) : grips.bar;
        const up = set.rider ? me.lean * .05 : 0; q.sh.set(.19 + sd * up, E.y - .27, E.z + .05); q.pose(to, q.sh, dt, .95);
      }); U.uGlassQ.value = 0;
    }

    /* ---------- light inside, the same in every vehicle ---------- */
    const light = () => { const dark = w.lights || 0, p = set.dash ? 1 : 0, c = cfg.screens[0].at; inv.copy(body.matrixWorld).invert(); U.uCab.value.copy(inv); U.uCabOn.value = on ? 1 : 0; U.uEyeL.value.copy(eye); if (moto) { F.set(cfg.dash.at[0], cfg.dash.at[1] + .06, -cfg.dash.at[2] + .08).applyMatrix4(MV); U.uDash.value.set(F.x, F.y, F.z, p * .012 * dark); } else U.uDash.value.set(c[0], c[1], -c[2] + .07, p * .055 * dark * (.3 + .7 * dash.on)); U.uDashCol.value.set(...cfg.glow); U.uAmb.value.set(...(cfg.amb || [0, 0, 0])).multiplyScalar(p * .5 * dark); screen.uniforms.uPow.value = lerp(1.15, .8, dark); };

    /* ---------- the camera ---------- */
    const P0 = V(), Q0 = Q(), Q1 = Q(), q1 = Q(), eu = new T.Euler(0, 0, 0, 'YXZ'), acc = V(); let fov1 = set.fov, lookA = 0, rolled = 0, fade = null;
    function view(dt, info) { // after the camera of the other view is in place
      if (!ready) return; const goal = want && !(moto && s.wreck) ? 1 : 0; if (k != goal) { k = quiet ? goal : clamp(k + (goal ? 1 : -1) * dt / .6, 0, 1); const now = k > .8; if (quiet && !fade) { fade = anim(o.frame, [{ opacity: .25 }, { opacity: 1 }], 200); fade && (fade.onfinish = () => { fade = null; }); } if (now != on) swap(now); }
      if (!k) return; const Qk = quiet ? 0 : set.head / 100, sh = quiet ? 0 : set.shake / 100; body.updateWorldMatrix(true, true);
      // the head hangs on a spring: braking pushes it forward, a bend outward, a bump up and down
      const m = moto ? .0042 : .0026; acc.set(moto ? me.lean * .085 : -clamp(me.ay, -14, 14) * m, -abs(me.pitch) * .1 - (me.vZ || 0) * .02, clamp(me.ax, -14, 14) * m * 1.1).multiplyScalar(Qk); for (let left = min(dt, .1); left > 0; left -= .01) { const t = min(left, .01); head.v.addScaledVector(acc.clone().sub(head.p), 130 * t).multiplyScalar(exp(-17 * t)); head.p.addScaledVector(head.v, t); }
      shakeT += dt * (8 + me.go * .5); const f = min(1, me.go / 75), S2 = sh * (f * f * .0011 + info.jolt * .035 + info.pull * .0016 + (me.scrape ? .0015 : 0)); eye.copy(E).add(head.p); eye.x += sin(shakeT * 1.31) * S2; eye.y += set.up / 100 + (moto ? cfg.lift * .3 : 0) + (sin(shakeT * 2.07) + sin(shakeT * 3.3) * .6) * S2; eye.z += set.back / 100;
      const apex = set.apex && !quiet ? clamp(me.vx * (moto ? .016 : .012) + s.at('steer') * (moto ? 0 : .1), -.16, .16) : 0; lookA += (apex - lookA) * (1 - exp(-dt * 4)); const yaw = clamp(info.lookX, -1.95, 1.95), pitch = clamp(info.lookY, -.5, .8); P0.copy(cam.position); Q0.copy(cam.quaternion);
      const psi = o.root.rotation.y, lean = moto ? s.at('lean') : 0, dip = body.rotation.x; rolled = moto ? -lean * .62 : body.rotation.z * .55 - clamp(me.ay, -14, 14) * .0012 * Qk; eu.set((moto ? -.2 : -cfg.view[2] * RAD) + set.tilt * RAD + dip * .5 * Qk - pitch * .8 - head.p.z * .25, psi - lookA - (moto ? 0 : cfg.view[3] * RAD), rolled); Q1.setFromEuler(eu); q1.setFromEuler(eu.set(0, -yaw, 0)); Q1.multiply(q1);
      const at = F.copy(eye).applyMatrix4(body.matrixWorld), e = soft(k); cam.position.lerpVectors(P0, at, e); cam.position.y += sin(PI * e) * (moto ? .15 : .28); cam.quaternion.slerpQuaternions(Q0, Q1, e); fov1 = lerp(fov1, set.fov + (quiet ? 0 : f * 4 + info.pull * 5), min(1, dt * 4)); cam.fov = lerp(cam.fov, fov1, e); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); if (!on) { U.uCabOn.value = 0; return; }
      (moto ? ride : drive)(dt); clocks(dt); body.updateWorldMatrix(true, true); light();
    }
    // the outside of the own vehicle leaves the picture, but keeps its shadow and its reflection on the wet road
    function swap(now) { on = now; cab.visible = now; out.forEach(g => g.visible = now); for (const m of o.shell()) now ? m.layers.disable(0) : m.layers.enable(0); w.cabin = now && !moto; w.blur = now ? [0, .45, .75, 1][set.blur] : 1; if (now) { dash.on = started ? 1 : 0; started = 1; arms.forEach(q => q.reset()); theta = clamp(me.steer * (v.rack || 0), -7, 7); arms.forEach(q => { if (!moto) { q.phi = q.side * HOME - theta; q.hold = 'rim'; } }); for (const g of arms) g.g.visible = !!set.hands; } else { U.uCabOn.value = 0; } o.hud.classList.toggle('fp', now); }
    w.before = before; const up = w.sun.shadow.updateMatrices; w.sun.shadow.updateMatrices = function (l) { if (on) cam.layers.enable(4); up.call(this, l); }; w.after = () => cam.layers.disable(4);

    /* ---------- turn signals: on by hand, off by themselves when the lane is changed ---------- */
    const signal = d => { sign0 = d == 3 || sign0 == d ? sign0 == d ? 0 : d : d; signT = 0; signX = me.x; };
    const signals = dt => { signT += dt; if (sign0 && sign0 < 3 && ((me.x - signX) * (sign0 == 1 ? -1 : 1) > 2.4 && abs(me.vx) < .7 || signT > 14)) sign0 = 0; if (s.wreck) sign0 = 3; const lit = sign0 && signT % .74 < .4 ? 1 : 0; if (on && lit != tock && sign0 && !S.mute) note(lit ? 1700 : 1250, .012, 'square', .16); tock = lit; const grow = lit && clamp(signT % .74 / .2, .02, 1); api.blink[0] = sign0 & 1 ? grow : 0; api.blink[1] = sign0 & 2 ? grow : 0; };

    let loading = null;
    return Object.assign(api, {
      async toggle(to = !want) { if (!set.on) return o.say('First-person view is off in Settings'); want = to; S.fp = { ...S.fp, view: want ? 1 : 0 }; save(); if (!want || ready) return; if (!loading) { loading = build().then(() => { ready = true; }).catch(e => { console.warn(e); loading = null; want = false; o.say('The cockpit could not be loaded'); }); await loading; } },
      prepare() { if (!set.on || !S.fp?.view) return Promise.resolve(); want = true; loading = build(true).then(() => { ready = true; k = 1; body.updateWorldMatrix(true, true); swap(true); }).catch(e => { console.warn(e); loading = null; want = false; }); return loading; },
      key(c) { if (c == 'x') api.toggle(); else if (c == 'q') signal(1); else if (c == 'e') signal(2); else if (c == 'h') signal(3); }, signal, view, signals, eyeX: () => cam.position.x,
      free() { w.before = null; trash.forEach(t => t.dispose()); arms?.forEach(q => q.free()); },
    });
  }
  return { create, pad };
})();
