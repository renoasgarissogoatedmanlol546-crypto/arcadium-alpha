/* Highway Rush and Moto Rush without a picture: weather, tires, engines, the car model, the motorcycle model, collisions and the rules of the run.
   Everything here is in meters, seconds, kilograms and newtons, and runs in fixed steps of 1/120 s, so the result never depends on the frame rate. Checked by tools/test-games.cjs.
   x is to the right, z is ahead, psi the direction of the nose, lean and roll are to the right. */
window.Highway = (() => {
  'use strict';
  const { clamp, lerp, rnd, any } = GameKit, G = 9.81, H = 1 / 120, KMH = 28 / 3.6, HALF = 7, EDGE = 7.75, { sin, cos, tan, atan, atan2, asin, abs, sign, min, max, sqrt, hypot, PI } = Math;
  // KMH: one unit of speed in the shop is 28 km/h. HALF: lanes are numbers from -1 to 1 over half the road. EDGE: where the barrier stands.

  /* ---------- weather: one line per kind, everything else follows from these numbers ---------- */
  // rain: how much falls. wet: how wet the road gets. fog: thickness. light: of the sun. wind: sideways, m/s. spray: behind wheels
  const WEATHER = {
    clear: { name: 'Clear', rain: 0, wet: 0, fog: 0, cloud: 0, wind: 0, next: ['light', 'fog', 'clear'] },
    light: { name: 'Light rain', rain: .25, wet: .5, fog: .15, cloud: .55, wind: 1, next: ['moderate', 'clear'] },
    moderate: { name: 'Rain', rain: .55, wet: .8, fog: .32, cloud: .8, wind: 2, next: ['heavy', 'light'] },
    heavy: { name: 'Heavy rain', rain: 1, wet: 1, fog: .55, cloud: 1, wind: 4, next: ['moderate'] },
    fog: { name: 'Fog', rain: 0, wet: .2, fog: 1, cloud: .7, wind: 0, next: ['clear', 'light'] },
  };
  function weather(kind) {
    const pick = kind || any(['clear', 'clear', 'clear', 'light', 'moderate', 'heavy', 'fog']), w = { kind: pick, time: rnd(35, 60), still: !!kind, ...WEATHER[pick] };
    // changes slowly: the sky in about 12 s, the road dries far slower than it gets wet
    w.step = dt => {
      if (!w.still && (w.time -= dt) < 0) { w.kind = any(WEATHER[w.kind].next); w.time = rnd(35, 60); w.turned = true; } const to = WEATHER[w.kind], k = dt / 12;
      for (const n of ['rain', 'fog', 'cloud', 'wind']) w[n] += clamp(to[n] - w[n], -k, k); w.wet += clamp(to.wet - w.wet, -dt / 40, dt / 14); w.name = to.name; return w;
    }; return w;
  }
  // Puddles lie in fixed places, the picture and the tires read the same table: [x, z in the cell, half width, half length]
  const CELL = 32, CELLS = 32, dice = n => { const v = sin(n * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };
  const PUDDLES = Array.from({ length: CELLS }, (_, i) => [(dice(i) * 2 - 1) * 5.6, 9 + dice(i + 40) * 14, .8 + dice(i + 80) * 1.3, 2.2 + dice(i + 120) * 5]);
  const puddle = (x, z) => { const c = Math.floor(z / CELL), p = PUDDLES[(c % CELLS + CELLS) % CELLS]; return clamp(1.5 - 1.5 * hypot((x - p[0]) / p[2], (z - c * CELL - p[1]) / p[3]), 0, 1); };
  // the surface is not flat: long waves, patches, and a joint every 24 m
  const bump = (x, z) => .006 * sin(z * .11 + x * .3) + .0018 * sin(z * .57 - x * .9) + .0007 * sin(z * 2.1 + x * 2.2) - .003 * max(0, 1 - abs((z % 24) - 12) * 2.2);

  /* ---------- tires ---------- */
  // Share of the grip in use for a slip of q (1 is the most the tire can give). Past the peak it slides and holds less.
  const B = tan(PI / 3), curve = q => sin(1.5 * atan(B * q)), need = f => tan(asin(clamp(f, -.985, .985)) / 1.5) / B;
  // One tire: slip ratio and slip angle share the same grip, so braking in a bend leaves less for turning. Twice the load gives less than twice the grip (soft): that is why weight moving to the outer wheels costs grip.
  function tire(load, mu, ratio, side, t) { const q = ratio / t.sx, p = side / t.sy, r = hypot(q, p); if (r < 1e-6 || load <= 0) return [0, 0, 0]; const F = mu * load * (1 - t.soft * (load / t.load - 1)) * curve(r); return [F * q / r, -F * p / r, r]; }
  const grip = (v, wet, pool, u) => v.mu * lerp(1, v.wet, wet) * (1 - .22 * pool * wet * clamp(u / 30, 0, 1)); // a puddle carries a fast tire a little

  /* ---------- engine and gearbox ---------- */
  // torque over revs, in tenths of the red line from 0 to 11. na: a big engine without turbo pulls best high up. turbo: a flat plateau, but it needs a moment to build pressure
  const PULL = { na: [.45, .5, .58, .66, .74, .82, .9, .97, 1, .95, .82, 0], turbo: [.4, .5, .78, .97, 1, 1, 1, .97, .9, .81, .7, 0], mild: [.55, .62, .72, .84, .93, .98, 1, .98, .94, .87, .76, 0] };
  const pullAt = (c, q) => { const i = clamp(q, 0, 1.09) * 10, n = i | 0; return lerp(c[n], c[n + 1], i - n); };
  function engine(v, u = 0) {
    const pull = PULL[v.pull || 'mild'], turbo = v.pull == 'turbo' ? .22 : 0, last = v.gears.length - 1, red = v.red * PI / 30, top = v.top * KMH, ratio = v.gears.map((g, i) => red / (g * top * (i == last ? 1.36 : 1.02) / v.R)), peak = v.kw * 1000 / red / max(...Array.from({ length: 61 }, (_, i) => (.4 + i * .01) * pullAt(pull, .4 + i * .01)));
    const fits = ratio.findIndex(r => u / v.R * r / red < .8), e = { gear: fits < 0 ? last : fits, rpm: v.idle, cut: 0, load: 0, air: 0, want: 0, manual: false, ratio, last, top }; // a rolling start is already in the right gear
    e.step = (wheel, gas, boost, dt) => {
      let rev = wheel * ratio[e.gear] / red; if ((e.cut -= dt) <= 0) {
        const down = e.gear ? rev * ratio[e.gear - 1] / ratio[e.gear] : 9; // what the engine would turn one gear lower
        if (e.manual) { if (e.want > 0 && e.gear < last) { e.gear++; e.cut = v.shift; } else if (e.want < 0 && down < 1.02) { e.gear--; e.cut = v.shift * .8; } e.want = 0; } else if (e.gear < last && rev > .97) { e.gear++; e.cut = v.shift; } else if (e.gear && down < .8) { e.gear--; e.cut = v.shift * .6; } rev = wheel * ratio[e.gear] / red; }
      e.air += (gas * clamp(rev * 2.6, e.gear ? .15 : .8, 1) - e.air) * min(1, dt / (gas > e.air ? .22 : .12));
      const slip = !e.gear && gas ? v.pull == 'na' ? .55 : .35 : 0, q = max(rev, slip, v.idle / v.red); e.rpm += (min(1.03, q) * v.red - e.rpm) * min(1, dt * 22); e.load += ((e.cut > 0 ? .08 : gas ? .5 + gas * .5 : .05) - e.load) * min(1, dt * 20);
      return (e.cut > 0 ? 0 : gas * peak * (rev > 1.04 ? 0 : pullAt(pull, q)) * (1 - turbo + turbo * e.air) * (boost ? 1.9 : 1) - (1 - gas) * peak * .13 * clamp(rev * 1.4, 0, 1)) * ratio[e.gear] * .9; // torque at the wheels; without gas the engine brakes
    }; return e;
  }
  // the wheel between the engine, the brake and the road. Solved for the next moment, so it cannot start to shake.
  const turn = (w, drive, brake, road, stiff, inertia, R, dt) => { const k = inertia + dt * stiff * R, free = w + dt * (drive - road * R) / k, stop = dt * brake / k; return abs(free) <= stop ? 0 : free - sign(free) * stop; };

  /* ---------- vehicles ---------- */
  // m mass (bikes with rider), base wheelbase, a from the centre of mass to the front axle, h its height, track between the wheels, kw power, pull the kind of engine, front share of the drive, lock how much the differential holds both wheels together,
  // mu grip, hold grip of the front and rear tires next to each other, slip at the limit: along, sideways front and rear, lag meters a tire rolls until it pulls sideways, soft how much grip load costs, wet what is left of it on a wet road,
  // cda air drag, down force from the air and its front share, hz springs front and rear, damp of them pressed and released, bar stabilizers front and rear, turn how hard the car is to turn around itself,
  // stop braking in g that the brakes can do, bias share of the front, fade how much hot brakes lose, rack steering wheel per front wheel, quick and side for the steering aid, tc traction control, esp stability
  const CARS = {
    // front-wheel drive, soft, runs wide at the limit
    starter: { m: 1560, base: 2.875, a: 1.24, h: .55, w: 1.82, track: 1.58, len: 4.78, kw: 180, pull: 'mild', front: 1, lock: .05, mu: 1.06, hold: [.97, 1.05], slip: [.12, .155, .135], lag: .62, soft: .13, wet: .72, cda: .7, down: 0, aero: .5, hz: [1.25, 1.35], damp: [.24, .4], bar: [.75, .35], turn: 1.2, stop: 1.2, bias: .68, fade: .3, rack: 14.8, quick: 4.5, side: 6.2, abs: 1, tc: .6, esp: .9, R: .352, gears: [.27, .5, .74, 1], red: 6200, idle: 750, shift: .2 },
    // rear-wheel drive with a turbo: the tail follows the throttle
    coupe: { m: 1480, base: 2.876, a: 1.42, h: .5, w: 1.95, track: 1.62, len: 4.62, kw: 300, pull: 'turbo', front: 0, lock: .35, mu: 1.2, hold: [1, 1.03], slip: [.115, .135, .12], lag: .5, soft: .11, wet: .74, cda: .68, down: .15, aero: .4, hz: [1.6, 1.75], damp: [.3, .46], bar: [.7, .5], turn: 1.12, stop: 1.55, bias: .64, fade: .18, rack: 14.5, quick: 5.5, side: 7, abs: 1, tc: .75, esp: .8, R: .37, gears: [.25, .46, .7, 1], red: 7000, idle: 800, shift: .14 },
    // light, stiff, engine behind the rear axle: sharp, planted by its wing, asks for a calm foot in a bend
    muscle: { m: 1530, base: 2.454, a: 1.5, h: .45, w: 1.9, track: 1.6, len: 4.57, kw: 386, pull: 'na', front: 0, lock: .55, mu: 1.36, hold: [.98, 1.1], slip: [.1, .108, .098], lag: .34, soft: .09, wet: .7, cda: .86, down: 1.3, aero: .36, hz: [2.3, 2.45], damp: [.38, .55], bar: [.6, .6], turn: 1.08, stop: 1.85, bias: .6, fade: 0, rack: 13.2, quick: 6.2, side: 7.5, abs: 1, tc: .7, esp: .7, R: .36, gears: [.22, .39, .58, .78, 1], red: 9000, idle: 950, shift: .08 },
    // middle engine, all wheels driven: turns in at once, pulls itself out of the bend
    sport: { m: 1650, base: 2.729, a: 1.55, h: .44, w: 2.04, track: 1.71, len: 4.94, kw: 620, pull: 'na', front: .3, lock: .45, mu: 1.42, hold: [1, 1.07], slip: [.1, .112, .102], lag: .36, soft: .09, wet: .73, cda: .78, down: 1.5, aero: .42, hz: [2.5, 2.6], damp: [.4, .58], bar: [.65, .55], turn: .98, stop: 1.95, bias: .62, fade: 0, rack: 13, quick: 6.5, side: 8, abs: 1, tc: .9, esp: .8, R: .35, gears: [.22, .4, .6, .8, 1], red: 8700, idle: 900, shift: .07 },
    // two tons and four turbos: enormous thrust after a breath, heavy in every change of direction
    chiron: { m: 2070, base: 2.733, a: 1.5, h: .46, w: 2.03, track: 1.72, len: 4.544, kw: 1200, pull: 'turbo', front: .38, lock: .5, mu: 1.45, hold: [.98, 1.05], slip: [.105, .125, .11], lag: .46, soft: .1, wet: .76, cda: .74, down: 1, aero: .42, hz: [2.05, 2.15], damp: [.4, .56], bar: [.75, .55], turn: 1.3, stop: 1.9, bias: .64, fade: 0, rack: 14.2, quick: 5.4, side: 7.6, abs: 1, tc: 1, esp: .9, R: .37, gears: [.2, .37, .57, .78, 1], red: 6900, idle: 760, shift: .08 },
  };
  // Motorcycles: lean the deepest lean in degrees, roll how fast they lean (rad/s), rake and trail of the fork in degrees and meters, fork and shock in Hz
  const BIKES = {
    b0: { m: 205, base: 1.3, a: .66, h: .62, w: .74, len: 1.95, kw: 26, mu: 1.2, wet: .74, cda: .44, down: 0, hz: [1.9, 1.8], damp: .3, stop: .9, bias: .6, quick: 7, side: 6.6, lean: 42, roll: 3.6, rake: 26, trail: .09, abs: 0, tc: 0, R: .3, gears: [.27, .5, .75, 1], red: 9200, idle: 1500, shift: .2 },
    b1: { m: 272, base: 1.44, a: .74, h: .62, w: .8, len: 2.1, kw: 92, mu: 1.36, wet: .73, cda: .5, down: 0, hz: [2.2, 2.1], damp: .36, stop: 1.05, bias: .66, quick: 7.5, side: 7.2, lean: 47, roll: 3.5, rake: 24.5, trail: .1, abs: 1, tc: .4, R: .31, gears: [.23, .43, .68, 1], red: 9000, idle: 1150, shift: .15 },
    b2: { m: 274, base: 1.41, a: .72, h: .6, w: .72, len: 2.05, kw: 190, mu: 1.58, wet: .7, cda: .3, down: .06, hz: [2.7, 2.5], damp: .44, stop: 1.15, bias: .7, quick: 8.5, side: 8, lean: 53, roll: 4.2, rake: 23.5, trail: .096, abs: 1, tc: .8, R: .31, gears: [.21, .39, .6, .8, 1], red: 14200, idle: 1300, shift: .07 },
    b3: { m: 292, base: 1.47, a: .74, h: .6, w: .76, len: 2.12, kw: 330, mu: 1.56, wet: .72, cda: .25, down: .14, hz: [2.5, 2.4], damp: .46, stop: 1.18, bias: .7, quick: 7.5, side: 7.8, lean: 51, roll: 3.9, rake: 24.3, trail: .104, abs: 1, tc: 1, R: .32, gears: [.19, .36, .57, .78, 1], red: 14000, idle: 1250, shift: .06 },
  };
  const spec = (ride, bike) => { const t = (bike ? BIKES : CARS)[ride.id] || (bike ? BIKES.b1 : CARS.coupe); return { ...t, top: ride.top, b: t.base - t.a }; };

  /* Who steers. aid.steer 0: the keys turn the wheel and nobody helps. 1: the same, but without input the hands bring the vehicle back along the road, and they do not turn it further than the road allows.
     2 (and every finger on the screen): the player says how fast to go sideways, the driver turns the front wheel as far as that needs and as the tire can hold. tc 0 to 3, abs and esp 0 or 1, manual: the player changes gear */
  const AID = { steer: 1, tc: 2, abs: 1, esp: 1, manual: 0 };
  const wantSide = (k, v, steer, mu, lead = 0) => { k.ask += clamp(steer - k.ask, -v.quick * H, v.quick * H); const vt = k.ask * min(v.side, k.u * .3); return clamp((vt - k.vx - lead) * (lead === 0 ? 4.2 : 3.2), -mu * G * .93, mu * G * .93); };
  const frontFor = (F, load, mu, syp) => -need(F / max(1, mu * load)) * syp; // the slip that gives this force
  const fade1 = (k, v, s) => { const most = max(.5, min(v.side * 1.3, k.u * .42)); return s * clamp((most - k.vx * sign(s)) / (most * .3), 0, 1); }; // steering aid 1: less and less the more the vehicle already goes sideways
  const TC = [[0, 1], [.35, 1.25], [1, .9], [1.5, .75]]; // traction control: how hard it cuts the throttle, and from which share of the best slip on

  /* ---------- the car: four wheels on springs, a body that pitches and rolls, real load on every tire ---------- */
  function car(v, x = 1.75, u = 0, aid = AID) {
    const e = engine(v, u), T = v.track, xs = [v.a, v.a, -v.b, -v.b], ys = [-T / 2, T / 2, -T / 2, T / 2], fr = [0, 0, 1, 1], F0 = [v.b, v.b, v.a, v.a].map(l => v.m * G * l / v.base / 2), K = F0.map((f, i) => f / G * (2 * PI * v.hz[fr[i]]) ** 2), D = F0.map((f, i) => 2 * sqrt(K[i] * f / G)), Iz = v.m * (.25 * v.len) ** 2 * v.turn, Ip = v.m * (.25 * v.len) ** 2, Ir = v.m * (.3 * v.w) ** 2, t = [1, 2].map(i => ({ sx: v.slip[0], sy: v.slip[i], load: v.m * G / 4, soft: v.soft })), [cutBy, cutAt] = TC[aid.tc]; e.manual = !!aid.manual;
    // how far the front wheels slip for the same force more than the rear ones: where the car goes when nothing slides (for the stability control)
    const bend = (t[0].sy / v.hold[0] - t[1].sy / v.hold[1]) / (v.mu * G) * .55;
    const k = { kind: 'car', v, e, aid, x, z: 0, vx: 0, u, go: u, w: 0, r: 0, psi: 0, ask: 0, hand: 0, steer: 0, gas: 0, brake: 0, spin: [0, 0, 0, 0].map(() => u / v.R), angle: [0, 0, 0, 0], Z: 0, vZ: 0, pitch: 0, vp: 0, roll: 0, vr: 0, sag: [0, 0, 0, 0], road: [0, 0, 0, 0], load: [...F0], slip: [0, 0, 0, 0], side: [0, 0, 0, 0], ax: 0, ay: 0, hot: 0, scrape: 0, half: v.w / 2, nitro: false };
    k.step = (c, wet = 0) => { // c: {gas, brake, steer, boost, shift, track: steer is a wish for sideways speed}
      const u = k.u, low = max(abs(u), 3), soft = min(1, low / 25), pools = xs.map((a, i) => wet ? puddle(k.x + ys[i], k.z + a) : 0), mu = pools.map((p, i) => grip(v, wet, p, u) * v.hold[fr[i]]), feel = min(...mu);
      k.gas += clamp((c.gas || 0) - k.gas, -9 * H, 4 * H); k.brake += clamp((c.brake || 0) - k.brake, -10 * H, 6 * H); if (c.shift) e.want = c.shift;
      // springs: each wheel follows the road, the body follows the wheels. Stabilizers join left and right, the softer end keeps more grip in a bend
      let lift = 0, nose = 0, side = 0; const sag = xs.map((a, i) => (k.road[i] += (bump(k.x + ys[i], k.z + a) - k.road[i]) * .45) - (k.Z + a * k.pitch - ys[i] * k.roll)), air = .6 * v.down * u * u;
      for (let i = 0; i < 4; i++) { const hit = abs(sag[i]) > .085 ? sign(sag[i]) * (abs(sag[i]) - .085) * K[i] * 6 : 0, go = (sag[i] - k.sag[i]) / H, f = max(0, F0[i] + K[i] * sag[i] + D[i] * v.damp[go > 0 ? 0 : 1] * go + v.bar[fr[i]] * K[i] * (sag[i] - sag[i ^ 1]) + hit); k.load[i] = f; lift += f; nose += xs[i] * f; side += ys[i] * f; } k.sag = sag;
      // the driver. go: where the front wheels roll without pulling sideways; a wheel that is let go turns there by itself (caster), which also catches a slide
      const front = k.load[0] + k.load[1], go = (k.w + v.a * k.r) / low, s = clamp(c.steer || 0, -1, 1), limit1 = t[0].sy * lerp(1, v.wet, wet * .5); let aim, rt;
      if (c.track || aid.steer == 2) { const ay = wantSide(k, v, s, feel); rt = ay / low; aim = go - frontFor((v.m * ay * v.b + Iz * 9 * (rt - k.r)) / v.base, front, feel, t[0].sy); }
      else {
        let want = aid.steer ? fade1(k, v, s) : s; k.ask += clamp(want - k.ask, -v.quick * 1.6 * H, v.quick * H / (1 + u / 28)); // keys are only on or off: the hands build up to it, slower the faster it goes
        let slip1 = k.ask * limit1 * (aid.steer ? .92 : 1.25); if (aid.steer && !s) { const ay = clamp(-k.vx * 3.2, -feel * G * .6, feel * G * .6); slip1 += -frontFor((v.m * ay * v.b + Iz * 6 * (ay / low - k.r)) / v.base, front, feel, t[0].sy) * clamp(1 - abs(k.ask) * 2, 0, 1); }
        aim = go * (aid.steer ? 1 : .85) + slip1; rt = clamp(u * k.steer / (v.base + bend * u * u * (bend > 0 ? 1 : .6)), -feel * G / low, feel * G / low);
      }
      const hands = 11.5 / v.rack * (c.track || aid.steer == 2 ? 1.7 : 1) * H; k.steer += clamp(clamp(aim, -.58, .58) - k.steer, -hands, hands);
      // engine: the governor ends at the top speed from the shop, traction control holds the driven wheels near their best slip
      const limit = e.top * (c.boost ? 1.3 : 1), spins = v.front == 1 ? (k.spin[0] + k.spin[1]) / 2 : v.front ? (k.spin[0] + k.spin[1]) * v.front / 2 + (k.spin[2] + k.spin[3]) * (1 - v.front) / 2 : (k.spin[2] + k.spin[3]) / 2, fast = v.front == 1 ? max(k.spin[0], k.spin[1]) : v.front ? max(...k.spin) : max(k.spin[2], k.spin[3]), over = (fast * v.R - u) / low / t[0].sx;
      // stability control: brakes one wheel when the car turns more or less than the steering asks for, and eases the throttle
      const off = k.r - rt, wild = aid.esp ? clamp((abs(off) - .05 - .25 / low) * 4 * v.esp, 0, 1) * clamp(u / 8 - .5, 0, 1) : 0, much = off * k.r > 0, held1 = wild ? much ? k.r > 0 ? 0 : 1 : k.r > 0 ? 3 : 2 : -1; k.esp = wild > .15;
      const gas = k.gas * clamp((limit * 1.004 - u) / (limit * .02), 0, 1) * (1 - .7 * wild), made = e.step(spins, gas, c.boost, H), engineI = .1 * e.ratio[e.gear] ** 2 * min(1, v.m / 1500);
      // all-wheel drive sends the torque to the axle that slips less
      const ahead = v.front > 0 && v.front < 1 ? clamp(v.front + ((k.spin[2] + k.spin[3] - k.spin[0] - k.spin[1]) * v.R / 2 / low) * 7 * soft, .1, .6) : v.front;
      // traction control: no more torque than the driven tires can take, and less the more they slip
      const room = (i, part) => part ? (k.load[i] * mu[i] + k.load[i + 1] * mu[i + 1]) * v.R / part : 1e9, torque = cutBy && over > cutAt - .35 ? min(made, max(min(room(0, ahead), room(2, 1 - ahead)) * (1 + (cutAt - over) * 1.4 * soft * v.tc * cutBy), .06 * made)) : made; k.slips = k.gas > .1 && torque < made * .9;
      k.abs = false; let Fx = 0, Fy = 0, M = 0, work = 0;
      for (let i = 0; i < 4; i++) {
        const f = i < 2, d = f ? k.steer : 0, tt = t[fr[i]], vy = k.w + xs[i] * k.r, vl = (u - ys[i] * k.r) * cos(d) + vy * sin(d), vs = (vy * cos(d) - u * sin(d)) / low; k.side[i] += (vs - k.side[i]) * (1 - Math.exp(-low * H / v.lag)); // a tire has to roll a little before it pulls sideways
        const ratio = (k.spin[i] * v.R - vl) / low, [fx, fy, q] = tire(k.load[i], mu[i], ratio, k.side[i], tt), axle = torque * (f ? ahead : 1 - ahead); k.slip[i] = q;
        // the differential: half for each side, and a part of it from the faster wheel to the slower one
        const inertia = 1.1 + engineI * (f ? ahead : 1 - ahead), lock = abs(axle) * v.lock / 2 + (v.lock > .1 && axle ? 25 : 0), share = axle / 2 - clamp((k.spin[i] - k.spin[i ^ 1]) * inertia * 25, -lock, lock);
        let stop = k.brake * v.stop * (1 - v.fade * clamp(k.hot - .45, 0, 1)) * v.m * G * v.R * (f ? v.bias : 1 - v.bias) / 2; work += stop * k.spin[i]; if (i == held1) stop += wild * k.load[i] * mu[i] * v.R * .8; const held = k.load[i] * mu[i], most = held * v.R * clamp(1 + (.9 + ratio / tt.sx) * 1.5 * soft, .1, 2); if (aid.abs && v.abs && stop > most) { stop = most; k.abs = k.brake > .2 && u > 2; } // ABS: no more brake than the tire can hold
        const stiff = max(held * .25, held * 2.6 * (1 - min(1, q))) / tt.sx / low * v.R; k.spin[i] = max(0, turn(k.spin[i], share, stop, fx, stiff, inertia, v.R, H)); k.angle[i] = (k.angle[i] + k.spin[i] * H) % (2 * PI);
        const X = fx * cos(d) - fy * sin(d), Y = fx * sin(d) + fy * cos(d); Fx += X; Fy += Y; M += xs[i] * Y - ys[i] * X;
      }
      k.hot = clamp(k.hot + (work / v.m * .00042 - k.hot * (.012 + u * .0011)) * H, 0, 1.4); const wind = .6 * v.cda * u * abs(u) + v.m * G * (.012 + .02 * max(...pools) * wet) * clamp(u, -1, 1);
      k.ax = (Fx - wind) / v.m; k.ay = Fy / v.m; const du = k.ax + k.r * k.w, dw = k.ay - k.r * u, calm = u < 2 ? 1 - min(1, 6 * H) : 1; k.u = max(0, u + du * H); k.w = (k.w + dw * H) * calm; k.r = (k.r + M / Iz * H) * calm; if (u < 2) k.steer *= calm;
      k.vZ += ((lift - v.m * G - air) / v.m) * H; k.Z += k.vZ * H; k.vp += (nose + Fx * v.h - air * (v.aero * v.a - (1 - v.aero) * v.b)) / Ip * H; k.pitch += k.vp * H; k.vr += (-side - Fy * v.h) / Ir * H; k.roll += k.vr * H;
      k.psi = clamp(k.psi + k.r * H, -1.2, 1.2); k.vx = k.u * sin(k.psi) + k.w * cos(k.psi); k.go = k.u * cos(k.psi) - k.w * sin(k.psi); k.x += k.vx * H; k.z += k.go * H; k.nitro = !!c.boost; k.pool = max(...pools) * wet; rail(k); return k;
    }; return k;
  }

  /* ---------- the motorcycle: falls into a bend and is caught by its own tires ---------- */
  // It leans like a pole on a cart: tires pushing right tip it to the left. So to lean right it must first steer a little to the left (countersteering), and the lean then holds the bend.
  // arm: how slowly it tips. A rider who moves the body along tips it about 3.4 times faster than the bare height says.
  function bike(v, x = 1.75, u = 0, aid = AID) {
    const e = engine(v, u), F0 = [v.m * G * v.b / v.base, v.m * G * v.a / v.base], K = F0.map((f, i) => f / G * (2 * PI * v.hz[i]) ** 2), D = F0.map((f, i) => 2 * v.damp * sqrt(K[i] * f / G)), Ip = v.m * .2, arm = (v.m * .09 + v.m * v.h ** 2) / (v.m * v.h) / 3.4, t = { sx: .12, sy: .11, load: v.m * G / 2, soft: .05 }, [cutBy, cutAt] = TC[aid.tc], deep = v.lean * PI / 180, xs = [v.a, -v.b], part = [v.b / v.base, v.a / v.base];
    e.manual = !!aid.manual; const k = { kind: 'bike', v, e, aid, x, z: 0, vx: 0, u, go: u, w: 0, r: 0, psi: 0, tail: 0, ask: 0, steer: 0, gas: 0, brake: 0, lean: 0, vl: 0, spin: [u / v.R, u / v.R], angle: [0, 0], Z: 0, vZ: 0, pitch: 0, vp: 0, sag: [0, 0], road: [0, 0], load: [...F0], slip: [0, 0], pulls: [0, 0], can: v.mu * G, ax: 0, ay: 0, scrape: 0, half: v.w / 2, nitro: false };
    // the sideways speed that is still added while the bike stands up again: the rider has to start early enough
    const standing = most => { let l = k.lean, q = k.vl, add = k.ay * .042; for (let i = 0; i < 16; i++) { const p = clamp((G * sin(l) - (clamp(-l * 5, -v.roll, v.roll) - q) * 12 * arm) / cos(l), -most, most); q += (G * sin(l) - p * cos(l)) / arm * .04; l += q * .04; add += p * .04; } return add; };
    // without the steering aid the keys say how far to lean. Let go, and the bike stands up and keeps its direction; with the small aid it also comes back along the road
    const leanTo = (s, hold, sure) => { const want = aid.steer ? fade1(k, v, s) : s; k.ask += clamp(want - k.ask, -v.quick * 2 * H, v.quick * 2 * H / (1 + k.u / 60)); const most = hold * G * .93; return aid.steer && !s ? clamp((-k.vx - standing(sure)) * 2.4, -most * .7, most * .7) : k.ask * most; };
    k.step = (c, wet = 0) => {
      const u = k.u, low = max(u, 4), pools = xs.map(a => wet ? puddle(k.x, k.z + a) : 0), mu = pools.map(p => grip(v, wet, p, u)), feel = min(...mu);
      k.gas += clamp((c.gas || 0) - k.gas, -9 * H, 4 * H); k.brake += clamp((c.brake || 0) * (1 - .24 * wet) - k.brake, -10 * H, 5 * H); if (c.shift) e.want = c.shift; // dry, the rear wheel lifting is the limit; on a wet road the rider brakes more carefully
      // fork and shock
      let lift = 0, nose = 0; const upright = cos(k.lean), air = .6 * v.down * u * u, sag = xs.map((a, i) => (k.road[i] += (bump(k.x, k.z + a) - k.road[i]) * .45) - (k.Z + a * k.pitch));
      for (let i = 0; i < 2; i++) { const hit = abs(sag[i]) > .1 ? sign(sag[i]) * (abs(sag[i]) - .1) * K[i] * 6 : 0, f = max(0, F0[i] + K[i] * sag[i] + D[i] * (sag[i] - k.sag[i]) / H + hit); k.load[i] = f; lift += f; nose += xs[i] * f; } k.sag = sag;
      // what each tire can still give sideways next to braking or driving; the weaker one decides
      const room = [0, 1].map(i => sqrt(max(0, (mu[i] * k.load[i]) ** 2 - k.pulls[i] ** 2)) / part[i] / v.m), can = min(room[0], room[1]); k.can += (can - k.can) * min(1, 9 * H); const sure = min(k.can, feel * G * 1.02);
      // the rider: the lean that holds the wanted bend, less of it on a wet road and while braking, and how fast to get there and still stop leaning in time
      const hold = (1 - .2 * k.brake) * sure / G * .54, own = !c.track && aid.steer < 2, s = clamp(c.steer || 0, -1, 1), ay = own ? leanTo(s, hold, sure) : wantSide(k, v, s, hold, standing(sure) || 1e-9), slow = clamp(u / 7, 0, 1), goal = clamp(atan(ay / G), -deep, deep) * slow, off = goal - k.lean, spare = max(.6, (sure * .95 - G * abs(tan(goal))) * .7 / arm), pace = min(v.roll, off * goal > 0 ? sqrt(.9 * spare * abs(off)) : 9), acc = (clamp(off * 5, -pace, pace) - k.vl) * 12;
      const push = (G * sin(k.lean) - acc * arm) / upright; // to lean to the right, the tires have to push to the left first
      const most = clamp(push, -can * .98, can * .98); k.ay += (most - k.ay) * min(1, H / .042); if (abs(k.ay) > can) k.ay = sign(k.ay) * can;
      const limit = e.top * (c.boost ? 1.3 : 1), over = (k.spin[1] * v.R - u) / low / t.sx, light = clamp(k.load[0] / F0[0] * 5 - .25, 0, 1), gas = k.gas * clamp((limit * 1.004 - u) / (limit * .02), 0, 1) * clamp(1 - (over - cutAt + .1) * 2.5 * max(.35, v.tc) * max(.3, cutBy), .05, 1) * min(light, 1 - .85 * min(1, max(abs(goal), abs(k.lean)) / deep)), keep = .16 + .48 * min(1, abs(k.ask) + abs(k.lean) * 3), torque = min(e.step(k.spin[1], gas, c.boost, H), max(.1, (v.m * G * v.b + air * v.a) * (1 - keep) / v.h) * (v.R + (.5 + .012 * e.ratio[e.gear] ** 2) / v.m / v.R)); // wheelie control: the front wheel keeps a share of its weight, more in a bend, or it could not steer. The rider also eases the throttle in a deep lean
      k.slips = !!v.tc && aid.tc > 0 && k.gas > .1 && over > cutAt; k.abs = false; // the traction control is at work: for the lamp on the dashboard
      let Fx = 0; const side = [0, 1].map(i => -need(v.m * k.ay * part[i] / max(1, mu[i] * k.load[i])) * t.sy);
      for (let i = 0; i < 2; i++) {
        const ratio = (k.spin[i] * v.R - u) / low, [fx, , q] = tire(k.load[i], mu[i], ratio, side[i], t); k.slip[i] = q; k.pulls[i] = fx; Fx += fx;
        let stop = k.brake * v.stop * v.m * G * v.R * (i ? 1 - v.bias : v.bias) * (i ? 1 : clamp(k.load[1] / F0[1] * 4 - .2, 0, 1)); const guard = v.abs && aid.abs; if (-ratio > t.sx * (guard ? .8 : 1.1)) { stop *= guard ? .2 : .5; k.abs = !!guard && k.brake > .2; } // the rear wheel stays on the road
        const held = k.load[i] * mu[i], stiff = max(held * .25, held * 2.6 * (1 - min(1, q))) / t.sx / low * v.R, inertia = .5 + (i ? .012 * e.ratio[e.gear] ** 2 : 0); k.spin[i] = max(0, turn(k.spin[i], i ? torque : 0, stop, fx, stiff, inertia, v.R, H)); k.angle[i] = (k.angle[i] + k.spin[i] * H) % (2 * PI);
      }
      const wind = .6 * v.cda * u * u + v.m * G * (.014 + .02 * max(...pools) * wet) * clamp(u, 0, 1); k.ax = (Fx - wind) / v.m; k.u = max(0, u + k.ax * H);
      k.vl += (G * sin(k.lean) - k.ay * upright) / arm * H; if (slow < 1) k.vl += (-k.lean * 60 - k.vl * 12) * (1 - slow) * H; k.lean += k.vl * H; const last = min(deep * 1.1, atan(.72 * sure / G)); if (abs(k.lean) > last) { k.lean += (sign(k.lean) * last - k.lean) * min(1, 14 * H); if (k.vl * k.lean > 0) k.vl *= 1 - min(1, 20 * H); } // slow: feet on the ground. Deeper than the tires can hold: the rider catches it with knee and body weight
      k.vZ += ((lift - air) / v.m - G) * H; k.Z += k.vZ * H; k.vp += (nose + Fx * v.h - air * v.a) / Ip * H; k.pitch += k.vp * H;
      // direction: the path, the slip of the rear tire, and more of it when the rear slides
      k.vx = clamp(k.vx + k.ay * H * min(1, u / 4), -k.u * .5, k.u * .5); if (u < 3) k.vx *= 1 - min(1, 6 * H); k.r = k.ay / low; k.tail += (sign(k.ay) * clamp((k.slip[1] - 1) * .1, 0, .22) - k.tail) * min(1, 7 * H); k.psi = atan2(k.vx, max(k.u, 1)) - side[1] * .5 + k.tail; k.steer = clamp(atan(v.base * k.ay / (low * low)) - side[0] + side[1] - k.tail, -.6, .6);
      k.go = sqrt(max(0, k.u * k.u - k.vx * k.vx)); k.x += k.vx * H; k.z += k.go * H; k.nitro = !!c.boost; k.pool = max(...pools) * wet; rail(k); return k;
    }; return k;
  }

  /* ---------- collisions ---------- */
  // Along the barrier: the push back is a small part of the speed into it, rubbing costs speed. Never adds energy.
  function rail(k) {
    k.scrape = max(0, k.scrape - 4 * H); const side = sign(k.x), reach = k.half * cos(k.psi) + (k.v.len / 2) * abs(sin(k.psi)), lim = EDGE - reach; if (abs(k.x) < lim) return; k.x = side * lim; const into = k.vx * side; if (into <= 0) return;
    const back = into * 1.12, rub = min(k.go * .5, .3 * back + .35 * G * H), vx = (into - back) * side, go = k.go - rub; k.hit = max(k.hit || 0, into); k.scrape = min(1, k.scrape + into * .25 + 10 * H);
    k.psi *= 1 - min(1, 10 * H); k.r *= .8; k.u = max(0, go * cos(k.psi) + vx * sin(k.psi)); k.w = vx * cos(k.psi) - go * sin(k.psi); k.vx = vx; k.go = go; if (k.kind == 'bike') { k.u = hypot(vx, go); k.ay = 0; }
  }
  /* Two vehicles meet. Each: {x, z, vx, vz, m, w, len}. Momentum stays the same, energy only gets less. Returns the turn each one takes from it. */
  function impact(a, b, bounce = .12) {
    const dx = b.x - a.x, dz = b.z - a.z, across = (a.w + b.w) / 2 - abs(dx), along = (a.len + b.len) / 2 - abs(dz), rear = along < across * 2.5 + .5, nx = rear ? 0 : sign(dx) || 1, nz = rear ? sign(dz) || 1 : 0, closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (closing <= 0) return 0;
    const M = 1 / (1 / a.m + 1 / b.m), J = (1 + bounce) * closing * M, tx = nz, tz = nx, slide = (a.vx - b.vx) * tx + (a.vz - b.vz) * tz, F = clamp(slide * M * .6, -.3 * J, .3 * J);
    a.vx -= (J * nx + F * tx) / a.m; a.vz -= (J * nz + F * tz) / a.m; b.vx += (J * nx + F * tx) / b.m; b.vz += (J * nz + F * tz) / b.m;
    const lever = rear ? dx / 2 : -dz / 2; a.turn = clamp(-J * lever * (rear ? nz : nx) / (a.m * (a.len * a.len + a.w * a.w) / 8), -4, 4); b.turn = clamp(J * lever * (rear ? nz : nx) / (b.m * (b.len * b.len + b.w * b.w) / 8), -4, 4); return J;
  }
  // after the impact: sliding on the tires and turning until the road has taken all the speed
  function slideOn(q, dt, mu = .75) { const v = hypot(q.vx, q.vz), s = max(0, 1 - mu * G * dt / max(v, .01)); q.vx *= s; q.vz *= s; q.turn *= max(0, 1 - 1.6 * dt); q.x += q.vx * dt; q.z += q.vz * dt; q.yaw = (q.yaw || 0) + q.turn * dt; const lim = EDGE - .9; if (abs(q.x) > lim) { q.x = sign(q.x) * lim; q.vx *= -.15; q.vz *= .97; } return q; }

  /* ---------- the run ---------- */
  // Traffic: [length, width, height, mass, how often, share of the speed]
  const KINDS = { hatch: [3.9, 1.74, 1.5, 1150, 5, 1], sedan: [4.78, 1.86, 1.54, 1500, 6, 1.02], coupe: [4.62, 1.98, 1.32, 1400, 2, 1.06], suv: [4.7, 1.94, 1.75, 1950, 5, 1], taxi: [4.78, 1.86, 1.65, 1550, 2, 1.04], van: [5.3, 2, 2.3, 2300, 3, .94], truck: [8.6, 2.45, 3.5, 9000, 3, .82], bus: [11.2, 2.5, 3.3, 12000, 1.4, .84] }, LOT = Object.entries(KINDS).flatMap(([k, v]) => Array(v[4] * 5 | 0).fill(k));
  const PAINT = ['#b9bec6', '#e8eaee', '#15171c', '#3a3f47', '#8d1b22', '#1d3f7a', '#5a6470', '#274d3b', '#b0532a', '#c9a227', '#6f7d8c'], LANES = [-.75, -.25, .25, .75];

  // on: what the picture wants to hear about. o: {weather}
  function rules(a, moto, on = {}, o = {}) {
    const { left, right, up, down, sfx } = GameKit, shop = Cosmetics.vehicles[moto ? 'BIKES' : 'CARS'], ride = shop.find(c => c.id == S[moto ? 'bike' : 'car']) || shop[0], v = spec(ride, moto), aid = typeof driving == 'function' ? driving() : AID, me = (moto ? bike : car)(v, LANES[2] * HALF, ride.top * KMH * .45, aid);
    const s = { ride, me, v, aid, line: null, gears: 0, pick: 0, sky: weather(o.weather), X: .25, cam: .25, vx: 0, speed: 0, top: 1, km: 0, far: 0, bonus: 0, nitro: 1, boost: false, combo: 0, hold: 0, dead: false, cars: [], cans: [], finger: null, part: 0, was: {} }; let spawn = 0, canAt = 140, tap = 0, left0 = 0, grind = 0;
    s.touch = c => { c.onpointerdown = e => { if (e.button == 2) return; s.finger = { x: 0, fast: performance.now() - tap < 320 }; tap = performance.now(); move(e); }; const move = c.onpointermove = e => { if (!s.finger || e.buttons & 2) return; const r = c.getBoundingClientRect(); s.finger.x = clamp(((e.clientX - r.left) / r.width - .5) * 2.2, -.9, .9); }; c.onpointerup = c.onpointercancel = c.onpointerleave = () => s.finger = null; };
    // traffic and cans join the road SIGHT metres ahead, where they are a dot. about: how fast the traffic is on the whole
    const SIGHT = 640, about = (38 + .18 * ride.top * 28) / 3.6 * .97, put = (kind, lane, z, u) => { const [len, w, h, m] = KINDS[kind], c = { kind, l: lane, to: lane, x: lane * HALF, z, u, cruise: u, len, w, h, m, color: kind == 'taxi' ? '#f2b705' : any(PAINT), blink: 0, brake: 0, ax: 0, plan: Math.random() < .3 ? rnd(40, 75) : 0 }; s.cars.push(c); on.spawn?.(c); return c; };
    const sync = () => { s.X = me.x / HALF; s.vx = me.vx / HALF; s.speed = me.u / KMH; for (const c of s.cars) { c.l = c.x / HALF; c.d = 1.2 + c.z / 8; } for (const c of s.cans) c.d = 1.2 + c.z / 8; };
    // the gap to the next car: at top speed one comes up after the same time as ever, however far away it joined
    const gap = () => [48, 36, 32, 29][a.d] * rnd(.8, 1.15) * max(.68, 1 - s.far * .055) * (max(me.u, ride.top * KMH * .9, about + 9) - about) / (moto ? 29 : 27) * (1 + (moto ? .25 : .7) * s.sky.rain);
    const join = z => { spawn = gap(); const near = l => s.cars.some(c => abs(c.z - z) < 24 + c.len / 2 && abs((c.to - l)) < .1), free = LANES.filter(l => !near(l));
      if (free.length > 1) { const kind = any(LOT), top = ride.top * 28; put(kind, any(free), z, rnd(36 + .1 * top, 40 + .26 * top) / 3.6 * KINDS[kind][5]); } }; // one lane always stays open
    const can = z => { canAt = rnd(176, 320); const c = { l: any(LANES), z }; c.x = c.l * HALF; s.cans.push(c); on.can?.(c); };
    for (let z = 130; z < SIGHT; z += spawn) join(z); for (let z = 240; z < SIGHT; z += canAt) can(z);
    function traffic() {
      if ((spawn -= max(0, me.go - about) * H) < 0) join(SIGHT);
      if ((canAt -= me.go * H) < 0) can(SIGHT);
      for (const c of s.cars) {
        c.pz = c.z; c.px = c.x; let want = c.cruise, room = 1e9, first = null; for (const q of s.cars) if (q != c && q.z > c.z && min(abs(q.x - c.x), abs(q.x - c.to * HALF)) < 2.3) { const gap = q.z - c.z - (q.len + c.len) / 2; if (gap < room) { room = gap; first = q; } }
        if (first && room < 10 + max(0, c.u - first.u) * 2.2) want = min(want, first.u - (room < 7 ? 1.5 : 0)); c.ax = clamp((want - c.u) * 1.6, room < 4 ? -8 : -4.5, 1.6); c.u = max(0, c.u + c.ax * H); c.brake = lerp(c.brake, c.ax < -.7 ? 1 : 0, .12); c.z += (c.u - me.go) * H;
        if (c.plan && c.z < c.plan + me.u * .6) { c.plan = 0; const to = c.to + any([-.5, .5]); if (abs(to) < .8 && c.z > 28 && !s.cars.some(q => q != c && abs(q.to - to) < .1 && abs(q.z - c.z) < 16)) { c.to = to; c.blink = 1; } }
        const gone = c.to * HALF - c.x; c.vx = 0; if (abs(gone) > .01 && (c.blink -= H) < 0) { c.vx = clamp(gone * 2, -2.9, 2.9) * min(1, -c.blink * 2 + .1); c.x += c.vx * H; if (abs(gone) < .03) c.x = c.to * HALF; }
        const dx = abs(c.x - me.x), dz = abs(c.z); if (dz < (c.len + v.len) * .48 && dx < (c.w + v.w) * .47) return crash(c);
        if (!c.passed && c.z < -(c.len * .3)) { c.passed = 1; whoosh(.3); if (dx < (moto ? .42 : .52) * HALF) { s.combo = min(5, s.combo + 1); s.hold = 3.6; const n = 120 * s.combo; s.bonus += n; s.nitro = min(1, s.nitro + .16); whoosh(1); sfx.combo(s.combo * 2); on.near?.(n, c); } }
      }
      for (const c of s.cans) { c.pz = c.z; c.z -= me.go * H; if (!c.got && abs(c.z) < 2.4 && abs(c.x - me.x) < 1.7) { c.got = true; s.nitro = min(1, s.nitro + .4); s.bonus += 25; sfx.power(); on.got?.(c); } }
      s.cars = s.cars.filter(c => c.z > -14 && c.z < SIGHT + 60 || (on.gone?.(c), false)); s.cans = s.cans.filter(c => (c.z > -8 && !c.got) || (on.gone?.(c), false));
    }
    function crash(c) { s.dead = true; const A = { x: me.x, z: 0, vx: me.vx, vz: me.go, m: v.m, w: v.w, len: v.len, yaw: me.psi, turn: 0 }, B0 = { x: c.x, z: c.z, vx: c.vx || 0, vz: c.u, m: c.m, w: c.w, len: c.len, yaw: 0, turn: 0 }; const J = impact(A, B0); s.wreck = { me: A, car: c, other: B0, J, time: 0 }; boom(1); on.crash?.(c, J); a.finish('Crash!', 1.5); }
    // the rest of the crash plays while the result waits; also in fixed steps
    s.slide = dt => { const w = s.wreck; w.time += dt; w.left = (w.left || 0) + dt; while (w.left >= H) { w.left -= H; slideOn(w.me, H, moto ? .55 : .75); slideOn(w.other, H); } };
    const toward = X => clamp((X - me.x - me.vx * (moto ? .45 : .12)) * (moto ? 2.5 - .7 * s.sky.wet : 2.2) / v.side, -1, 1);
    const tick = () => {
      const f = s.finger, p = s.pad, pick = (a.keys.r ? 1 : 0) - (a.keys.f ? 1 : 0); if (pick && pick != s.pick) s.gears = pick; s.pick = pick; // one gear for each press
      const gas = up(a) || !!f || p?.gas > .05, brake = down(a) || p?.brake > .05, want = ((a.keys.Shift || p?.boost) && gas) || f?.fast; s.boost = !!want && s.nitro > .02 && !brake; s.nitro = clamp(s.nitro + (s.boost ? -.24 : .035) * H, 0, 1); if (want && !s.boost && s.nitro <= .02) s.nitro = 0; s.top = ride.top * (s.boost ? 1.3 : 1); s.sky.step(H);
      const w = s.was; w.x = me.x; w.z = me.z; w.psi = me.psi; w.roll = me.roll; w.lean = me.lean; w.pitch = me.pitch; w.Z = me.Z; w.steer = me.steer; w.cam = s.cam;
      me.step({ gas: gas && !brake ? up(a) || f ? 1 : p.gas : 0, brake: brake ? down(a) ? 1 : p.brake : 0, boost: s.boost, shift: s.gears, track: !!f || s.line != null, steer: f ? toward(f.x * HALF) : s.line != null ? toward(s.line) : (right(a) ? 1 : 0) - (left(a) ? 1 : 0) || p?.steer || 0 }, s.sky.wet); s.gears = 0; s.cam += (me.x / HALF - s.cam) * min(1, H * 7);
      if (me.hit) { if (me.hit > 1.2) { sfx.hit(); on.rail?.(me.hit); } me.hit = 0; } if (me.scrape > .2 && (grind -= H) < 0) { grind = .09; on.scrape?.(); }
      s.km += me.go / KMH * H * 15; const mark = s.far | 0; s.far += me.go * H / 1000; if ((s.far | 0) > mark) { s.bonus += 100; s.nitro = 1; sfx.level(); on.mark?.(s.far | 0); } if ((s.hold -= H) < 0) s.combo = 0; if (s.sky.turned) { s.sky.turned = false; on.weather?.(s.sky); }
      traffic(); s.gas = gas && !brake; s.braking = brake;
    };
    s.step = dt => { left0 += dt; while (left0 >= H && !s.dead) { left0 -= H; tick(); } s.part = clamp(left0 / H, 0, 1); if (s.dead) return; sync(); drive(ride, moto, s.speed, s.top, s.gas, s.vx, { rev: me.e.rpm / v.red, load: me.e.load, gear: me.e.gear, skid: clamp((max(...me.slip) - .95) * .9, 0, 1) * clamp(me.u / 8, 0, 1) * (1 - s.sky.wet * .6) }); a.score((s.km + s.bonus) | 0); };
    // where things are between two steps, for the picture
    s.at = k => lerp(s.was[k] ?? me[k], me[k] ?? 0, s.part); s.ahead = c => lerp(c.pz ?? c.z, c.z, s.part); s.sideOf = c => lerp(c.px ?? c.x, c.x, s.part);

    let aim = null; s.bot = () => {
      const u = max(4, me.go), span = 4, quick = (moto ? 7 : 8) * (1 - s.sky.wet * .25), late = moto ? .22 : .12, width = c => (c.w + v.w) * .47 + .55, seen = s.cars.filter(c => c.z > -c.len - 2 && c.z < u * span + 20);
      const crash = (X, slow) => { let q = me.x, vx = me.vx, go = u, z = 0; for (let t = 0; t < span; t += .06) { const to = clamp((X - q) * 2, -v.side * .8, v.side * .8); if (t > late) vx += clamp(to - vx, -quick * .06, quick * .06); q += vx * .06; if (slow) go = max(6, go - v.stop * 7.5 * .06 * (1 - s.sky.wet * .25)); z += go * .06; for (const c of seen) { const wait = max(0, c.blink), cx = c.x + clamp(c.to * HALF - c.x, -2.9 * max(0, t - wait), 2.9 * max(0, t - wait)); if (abs(c.z + c.u * t - z) < (c.len + v.len) * .5 + 1.5 && abs(cx - q) < width(c)) return t; } } return span; };
      const options = [me.x, ...LANES.map(l => l * HALF)].flatMap(X => [0, 1].map(slow => [crash(X, slow) * 10 - abs(X - me.x) * .1 - slow * 4 + (X === aim ? 1 : 0) + (s.cans.some(c => c.x == X && c.z < 90 && c.z > 0) ? .8 : 0), X, slow])).sort((p, q) => q[0] - p[0]), [, X, slow] = options[0]; aim = X;
      a.keys.w = true; a.keys.s = !!slow && u > 8; a.keys.Shift = !slow && crash(X) >= span && (s.nitro > .35 || (s.boost && s.nitro > .05)); s.line = X;
    };
    a.bot = s.bot; sync(); return s;
  }
  return { rules, weather, WEATHER, PUDDLES, CELL, puddle, bump, car, bike, spec, AID, impact, slideOn, tire, grip, KINDS, PAINT, LANES, CARS, BIKES, H, KMH, HALF, EDGE, G };
})();

