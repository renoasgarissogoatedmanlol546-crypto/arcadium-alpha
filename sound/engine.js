/* Engines for Highway Drive and Moto Rush: which engine each vehicle has, its gearbox, and drive(), which the game calls on every step.
   The sound itself is made in sound/engine-worklet.js.
   fire: crank angle (0-720) at which each cylinder fires. bank: which exhaust pipe it uses. pipe: length of header and tailpipe in seconds of travel.
   body: the exhaust's own notes [Hz, sharpness, strength]. edge: brightness. gears: share of top speed where each gear ends. */
const drive = (() => {
  'use strict';
  const even = n => Array.from({ length: n }, (_, i) => i * 720 / n), base = { rough: .1, lope: .004, bite: .5, grit: 1.4, raw: .5, open: .4, breath: .5, tick: .3, intake: 420, shift: .16, edge: 3, level: 1 };
  const ENGINES = {
    // tired four-cylinder: rattly, uneven, a bit thin
    starter: { fire: even(4), idle: 850, red: 6000, pipe: [.0042, .0121], body: [[125, 2.4, 1.1], [310, 3, .8], [820, 3, .4]], gears: [.27, .5, .74, 1], rough: .34, lope: .012, tick: .75, bite: .75, open: .4, level: 1.25 },
    // tuned V6 with a turbo
    coupe: { fire: even(6), bank: [0, 1, 0, 1, 0, 1], idle: 850, red: 7000, pipe: [.0036, .0098], body: [[145, 2.2, 1], [390, 2.8, .9], [1050, 3, .45]], gears: [.25, .46, .7, 1], turbo: .8, breath: .7, open: .4, shift: .13, pops: 1, rough: .26, level: 1.4 },
    // cross-plane V8: the uneven left-right order makes the burble
    muscle: { fire: even(8), bank: [0, 1, 0, 0, 1, 0, 1, 1], idle: 720, red: 6300, pipe: [.0052, .0148], body: [[88, 2, 1.5], [205, 2.4, 1.1], [540, 2.6, .5]], gears: [.27, .5, .74, 1], rough: .2, lope: .02, bite: .6, grit: 2.2, raw: .6, open: .32, breath: .8, intake: 300, shift: .19, pops: 1, level: 1.3 },
    // flat-plane V10: a hard, high scream
    sport: { fire: even(10), bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1], idle: 1000, red: 8800, pipe: [.0024, .0071], body: [[190, 2, .9], [620, 2.4, 1.1], [1650, 2.6, .8]], gears: [.22, .4, .6, .8, 1], rough: .3, grit: 2, open: .6, level: 1.1, breath: .7, intake: 700, tick: .2, shift: .08, pops: 1 },
    // sixteen cylinders and four turbos: deep, dense, with a rush of air
    chiron: { fire: even(16), bank: [0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1], idle: 760, red: 6900, pipe: [.0046, .0132], body: [[78, 1.8, 1.5], [230, 2.2, 1.1], [720, 2.4, .6]], gears: [.2, .37, .57, .78, 1], rough: .28, level: 1.1, grit: 2.4, raw: .6, open: .42, breath: .9, turbo: 1.5, shift: .09, pops: 1 },
    // one small cylinder: put-put at idle, a buzz at speed
    b0: { fire: [0], idle: 1500, red: 9200, pipe: [.0028, .0066], body: [[165, 2.4, 1.1], [480, 3, .9], [1300, 3, .5]], gears: [.27, .5, .75, 1], rough: .14, lope: .02, tick: .8, bite: .7, open: .4, breath: .7, intake: 520, shift: .17 },
    // big V-twin: two firings close together, then a gap
    b1: { fire: [0, 270], bank: [0, 1], idle: 1150, red: 9000, pipe: [.0043, .0104], body: [[105, 2, 1.5], [265, 2.4, 1.1], [760, 2.8, .6]], gears: [.23, .43, .68, 1], rough: .16, lope: .022, tick: .6, bite: .6, grit: 2.2, raw: .6, open: .4, breath: .8, shift: .13, pops: 1 },
    // race-tuned inline four
    b2: { fire: even(4), idle: 1300, red: 14200, pipe: [.0021, .0058], body: [[210, 2, .9], [700, 2.2, 1.2], [2100, 2.4, .8]], gears: [.21, .39, .6, .8, 1], rough: .26, bite: .5, grit: 2, open: .65, breath: .9, intake: 850, tick: .35, whine: 7.3, shift: .07, pops: 1 },
    // V4 with an uneven beat and a supercharger
    b3: { fire: [0, 90, 290, 380], bank: [0, 1, 0, 1], idle: 1250, red: 14000, pipe: [.0026, .0074], body: [[150, 2, 1.3], [520, 2.2, 1.2], [1500, 2.4, .8]], gears: [.19, .36, .57, .78, 1], rough: .2, level: .65, bite: .55, grit: 2.4, raw: .6, open: .6, breath: .9, intake: 760, tick: .35, turbo: 1.1, whine: 9.1, shift: .06, pops: 1 },
  };
  let node, loading, box; const url = document.currentScript.src.replace('engine.js', 'engine-worklet.js');
  const engineOf = v => ({ ...base, ...(ENGINES[v.id] || ENGINES[v.bike ? 'b1' : 'coupe']) });
  // gearbox and throttle: turns speed into revs. Kept apart from the sound so it can be tested alone.
  function gearbox(v, e = engineOf(v)) {
    const g = { id: v.id, gear: 0, rpm: e.idle, load: 0, cut: 0, speed: 0 };
    g.step = (dt, speed, gas) => {
      const q = speed / v.top, reach = i => e.gears[i] * (i == e.gears.length - 1 ? 1.32 : 1), pull = clamp((speed - g.speed) / dt / v.acc, -1, 1); g.speed = speed; // the last gear is long, so nitro still has revs to climb
      if ((g.cut -= dt) <= 0) { if (g.gear < e.gears.length - 1 && q > reach(g.gear) * .97) { g.gear++; g.cut = e.shift; } else if (g.gear && q < reach(g.gear - 1) * .7) { g.gear--; g.cut = e.shift * .6; } }
      const low = g.gear ? 0 : e.idle * 1.05, wheels = Math.max(low, q / reach(g.gear) * e.red), slip = !g.gear && gas ? e.idle + (e.red - e.idle) * .3 : 0; // pulling away, the clutch slips
      const want = clamp(Math.max(e.idle, wheels, slip), e.idle, e.red * 1.03); g.rpm += (want - g.rpm) * Math.min(1, dt * (g.cut > 0 ? 16 : 24));
      const load = g.cut > 0 ? .08 : !gas ? .06 : .5 + Math.max(0, pull) * .5; g.load += (load - g.load) * Math.min(1, dt * 22); return g;
    };
    return g;
  }
  function start(v) {
    const e = engineOf(v); box = gearbox(v, e); if (node) return node.port.postMessage(e);
    loading = loading || ac.audioWorklet.addModule(url).then(() => { node = new AudioWorkletNode(ac, 'engine', { numberOfInputs: 0, outputChannelCount: [2], processorOptions: engineOf(box) }); node.connect(bus()); });
    loading.catch(() => { }); // no worklet support: the game stays playable without the engine
  }
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x)); let last = 0;
  function drive(v, bike, speed, top, gas, steer) {
    try {
      audio(); if (box?.id != v.id) start(v); const n = ac.currentTime, now = performance.now(), dt = Math.min(.1, (now - last) / 1000), fresh = now - last > 400; if (dt < .004) return; last = now; // a frame can hold several game steps
      if (fresh) { box.speed = speed; if (speed < .05) { box.gear = 0; box.cut = 0; box.rpm = engineOf(v).idle; } } box.step(dt, speed, gas); if (!node) return;
      const set = (k, x) => { const p = node.parameters.get(k); p.cancelScheduledValues(n); p.setTargetAtTime(x, n, .025); return p; };
      set('rpm', box.rpm); set('load', box.load); set('speed', Math.min(1.2, speed / 13)); set('skid', Math.abs(steer) > 1.6 && speed > 4 ? .5 : 0);
      set('gain', S.mute ? 0 : S.vol / 100 * .8).setTargetAtTime(0, n + .2, .06); // fades by itself when the game stops calling
    } catch (e) { }
  }
  drive.gearbox = gearbox; drive.engineOf = engineOf; return drive;
})();
