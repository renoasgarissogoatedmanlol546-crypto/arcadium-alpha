/* The sound of driving: which engine each vehicle has, its gearbox, and drive(), which the game calls on every step.
   The engine itself is worked out in sound/engine-worklet.js; it is a model of the engine, not a recording.
   desk() is the mixing desk (engine, tires and road, surroundings, effects) and drive.scene() adds what is around you: tunnel, rain, other cars.
   fire: crank angle (0-720) at which each cylinder fires. bank: which exhaust pipe it uses. pipe: length of header and tailpipe in seconds of travel.
   body: the exhaust's own notes [Hz, sharpness, strength]. edge: brightness. gears: share of top speed where each gear ends.
   turbo: strength of its whistle and of the valve that lets the air out. blow: a supercharger, its whine is tied to the revs. limit: how hard the rev limiter cuts.
   bang: backfire. lift, shift, down: how likely when the gas is released, at a gear change near the red line, and when changing down; only above from (share of the red line). over: how long it goes on crackling afterwards.
   size, reach: how strong, and how long its flames are in meters. tint: the two colors they lie between.
   deep, sharp, metal, tail: the sound of the bang: its note in Hz, the hardness of the crack, how much the pipe rings, and how long it rolls on in seconds. files: recordings (next to this file) to play instead of the worked-out sound.
   A new vehicle needs one line here with the same id as in cosmetics/catalog.js; whatever the line leaves out comes from base. */
const drive = (() => {
  'use strict';
  const even = n => Array.from({ length: n }, (_, i) => i * 720 / n), base = { rough: .1, lope: .004, bite: .5, grit: 1.4, raw: .5, open: .4, breath: .5, tick: .3, intake: 420, shift: .16, edge: 3, level: 1, limit: .8, bang: null }, FIRE = [2.6, 1, .2], GOLD = [2.6, 1.5, .55], BLUE = [.8, 1.1, 2.6], VIOLET = [1.5, .8, 2.6];
  const ENGINES = {
    // the sedan: a quiet, smooth six with long pipes
    starter: { fire: even(6), idle: 750, red: 6200, pipe: [.0044, .0136], body: [[98, 2.2, 1.2], [240, 2.6, .8], [640, 3, .35]], gears: [.27, .5, .74, 1], rough: .14, lope: .004, tick: .35, bite: .4, open: .3, breath: .45, intake: 360, shift: .2, level: 1.2 },
    // the sport coupe: V6 with two turbos
    coupe: { fire: even(6), bank: [0, 1, 0, 1, 0, 1], idle: 800, red: 7000, pipe: [.0036, .0098], body: [[120, 2.2, 1.2], [350, 2.6, .9], [1050, 3, .45]], gears: [.25, .46, .7, 1], turbo: .8, breath: .7, open: .4, shift: .14, bang: { lift: .4, shift: .3, down: .3, from: .6, over: .35, size: .65, reach: .42, tint: [FIRE, GOLD], deep: 82, sharp: .75, metal: .5, tail: .1 }, rough: .24, level: 1.35 },
    // the 911: a flat six without a turbo, hoarse low down and a howl at 9000
    muscle: { fire: even(6), bank: [0, 1, 0, 1, 0, 1], idle: 950, red: 9000, pipe: [.0029, .0082], body: [[135, 2, 1.1], [430, 2.2, 1.2], [1250, 2.4, .85]], gears: [.22, .39, .58, .78, 1], rough: .3, lope: .008, bite: .65, grit: 2.2, raw: .6, open: .52, breath: 1, intake: 620, tick: .5, whine: 5.1, shift: .08, bang: { lift: .65, shift: .35, down: .6, from: .55, over: .8, size: .85, reach: .55, tint: [FIRE, GOLD], deep: 96, sharp: 1.15, metal: 1, tail: .11 }, level: 1.15 },
    // the Aventador: a V12, so many firings that they join into one rising scream
    sport: { fire: even(12), bank: [0, 1, 0, 1, 0, 1, 0, 1, 0, 1, 0, 1], idle: 900, red: 8700, pipe: [.0026, .0078], body: [[150, 2, 1.1], [520, 2.2, 1.15], [1500, 2.6, .8]], gears: [.22, .4, .6, .8, 1], rough: .32, lope: .007, bite: .6, grit: 2.3, raw: .6, open: .55, level: 1.15, breath: .9, intake: 640, tick: .25, shift: .07, bang: { lift: .8, shift: .7, down: .8, from: .5, over: .75, size: 1.25, reach: .95, tint: [FIRE, GOLD], deep: 68, sharp: 1.3, metal: .8, tail: .17 } },
    // the Chiron: sixteen cylinders and four turbos, deep and dense, with a rush of air
    chiron: { fire: even(16), bank: [0, 1, 0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1], idle: 760, red: 6900, pipe: [.0046, .0132], body: [[78, 1.8, 1.5], [230, 2.2, 1.1], [720, 2.4, .6]], gears: [.2, .37, .57, .78, 1], rough: .28, level: 1.1, grit: 2.4, raw: .6, open: .42, breath: .9, turbo: 1.5, shift: .08, bang: { lift: .4, shift: .3, down: .4, from: .6, over: .3, size: 1.05, reach: .6, tint: [BLUE, VIOLET], deep: 46, sharp: .8, metal: .35, tail: .24 } },
    // one small cylinder: put-put at idle, a buzz at speed
    b0: { fire: [0], idle: 1500, red: 9200, pipe: [.0028, .0066], body: [[165, 2.4, 1.1], [480, 3, .9], [1300, 3, .5]], gears: [.27, .5, .75, 1], rough: .14, lope: .02, tick: .8, bite: .7, open: .4, breath: .7, intake: 520, shift: .17 },
    // big V-twin: two firings close together, then a gap
    b1: { fire: [0, 270], bank: [0, 1], idle: 1150, red: 9000, pipe: [.0043, .0104], body: [[105, 2, 1.5], [265, 2.4, 1.1], [760, 2.8, .6]], gears: [.23, .43, .68, 1], rough: .16, lope: .022, tick: .6, bite: .6, grit: 2.2, raw: .6, open: .4, breath: .8, shift: .13, bang: { lift: .5, shift: .2, down: .45, from: .5, over: .5, size: .7, reach: .34, tint: [FIRE, FIRE], deep: 74, sharp: .7, metal: .45, tail: .12 } },
    // race-tuned inline four
    b2: { fire: even(4), idle: 1300, red: 14200, pipe: [.0021, .0058], body: [[210, 2, .9], [700, 2.2, 1.2], [2100, 2.4, .8]], gears: [.21, .39, .6, .8, 1], rough: .26, bite: .5, grit: 2, open: .65, breath: .9, intake: 850, tick: .35, whine: 7.3, shift: .07, limit: 1, bang: { lift: .45, shift: .55, down: .55, from: .6, over: .45, size: .7, reach: .36, tint: [GOLD, BLUE], deep: 138, sharp: 1.3, metal: .9, tail: .06 } },
    // V4 with an uneven beat and a supercharger
    b3: { fire: [0, 90, 290, 380], bank: [0, 1, 0, 1], idle: 1250, red: 14000, pipe: [.0026, .0074], body: [[150, 2, 1.3], [520, 2.2, 1.2], [1500, 2.4, .8]], gears: [.19, .36, .57, .78, 1], rough: .2, level: .65, bite: .55, grit: 2.4, raw: .6, open: .6, breath: .9, intake: 760, tick: .35, blow: 1, whine: 9.1, shift: .06, limit: 1, bang: { lift: .65, shift: .7, down: .65, from: .5, over: .7, size: 1, reach: .6, tint: [BLUE, FIRE], deep: 104, sharp: 1.25, metal: .7, tail: .1 } },
  };
  let node, loading, box, D; const url = document.currentScript.src.replace('engine.js', 'engine-worklet.js');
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
  /* The echo of a tunnel, worked out from its size and its walls. soak: the share of sound the walls swallow, traffic and open ends included; dull: how much faster the highs die away.
     How long it rings follows from that (Sabine: .161 x volume / swallowing surface), and the first echoes from the way to each wall and the roof. */
  const WALLS = { tile: { soak: .13, dull: 1.2 }, concrete: { soak: .18, dull: 2 }, old: { soak: .23, dull: 3.4 }, rock: { soak: .34, dull: 4.5 } };
  const ring = ({ w, h, walls }) => .161 * w * h / ((w + h) * 2 * WALLS[walls].soak);
  function echo(hall, rich) {
    const { w, h, walls } = hall, { soak, dull } = WALLS[walls], sr = ac.sampleRate, T = ring(hall) * (rich ? 1 : .5), b = ac.createBuffer(2, sr * Math.min(T * 1.1, 3.4) | 0, sr), first = Math.min(w, h) * 2 / SOUND;
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; lp += (Math.random() * 2 - 1 - lp) * (.55 * Math.exp(-t * dull) + .035); d[i] = lp * Math.exp(-6.9 * t / T) * Math.min(1, t / first) * .5; }
      for (let x = -4; x < 5; x++) for (let y = 0; y < 4; y++) if (x || y) { const way = Math.hypot(7, x * w, y * 2 * h * .8), k = (1 - soak) ** (Math.abs(x) + y) * 9 / way, at = (way - 7) / SOUND * sr | 0; if (at < d.length) d[at] += k * (x ? x > 0 == !!c ? 1 : .35 : .7) * (y & 1 ? -1 : 1); } // mirror images of the car behind every wall
    }
    return b;
  }
  const share = k => (S[k] ?? 100) / 100;
  /* One backfire, worked out from what happens in the pipe: unburnt fuel goes off, the blast runs back and forth between engine and opening, the metal rings along, and hot gas rolls out after it.
     Two channels: the left and the right pipe are never equally long. small: a crackle instead of a bang. Every take is different. */
  function blast(e, sr, small, R = Math.random) {
    const b = e.bang, tail = b.tail * (small ? .45 : 1), n = sr * (.1 + tail * 4.2) | 0, sharp = b.sharp, deep = b.deep * (small ? 1.7 : 1) * (.94 + R() * .12), push = small ? .3 : 1, t2 = .007 + R() * .016, second = small ? 0 : .25 + R() * .45, rise = (.9 + 60 / b.deep) / 1000;
    const shared = new Float32Array(n); for (let i = 0; i < n; i++) { const t = i / sr, w = (t, k) => t < 0 ? 0 : k * ((1 - t / rise) * Math.exp(-t / rise) * 2.4 + (R() * 2 - 1) * (Math.exp(-t / .0035) * 2.6 + Math.exp(-t / .02) * .5) * sharp); shared[i] = w(t, 1) + w(t - t2, second); }
    const out = [0, 1].map(c => {
      const o = new Float32Array(n), len = Math.max(8, (e.pipe[0] + e.pipe[1]) * (c ? 1.06 : 1) * (.97 + R() * .06) * sr | 0), line = new Float32Array(len), top = e.body[2][0], modes = [1, 1.52, 2.17, 3.1].map((k, i) => ({ f: Math.min(top * k * (.97 + R() * .06), 7600), q: 9 + i * 5, g: .5 / (1 + i * .5) * b.metal })).concat(e.body.slice(0, 2).map(([f, q]) => ({ f, q: q * 1.5, g: .8 }))).map(({ f, q, g }) => { const w = TAU * f / sr, a = Math.sin(w) / (2 * q); return { b: a / (1 + a), c: 2 * Math.cos(w) / (1 + a), d: (1 - a) / (1 + a), g, x1: 0, x2: 0, y1: 0, y2: 0 }; });
      let at = 0, lp = 0, ph = 0, air = 0, air2 = 0, hx = 0, hy = 0, gust = 1;
      for (let i = 0; i < n; i++) {
        const t = i / sr, old = line[at]; lp += (old - lp) * .5; const x = shared[i] - lp * .66; line[at] = x; if (++at == len) at = 0;
        let v = x * .8; for (const m of modes) { const y = m.b * (x - m.x2) + m.c * m.y1 - m.d * m.y2; m.x2 = m.x1; m.x1 = x; m.y2 = m.y1; m.y1 = y; v += y * m.g * 5; }
        ph += deep * (1 + 1.9 * Math.exp(-t / .011)) / sr; v += Math.tanh(Math.sin(ph * TAU) * 2.4 * Math.exp(-t / (tail * .55))) * Math.exp(-t / (tail * .8)) * Math.min(1, t / .003) * .8 * push; // the push in the chest
        if (!(i % 240)) gust += (R() * 1.5 - gust) * .5; const cut = .03 + .3 * Math.exp(-t / (tail * .5)); air += (R() * 2 - 1 - air) * cut; air2 += (air - air2) * cut; v += air2 * gust * Math.exp(-t / tail) * Math.min(1, t / .004) * 1.5; // the gas that rolls out after it
        v = Math.tanh(v * 1.25); hy = .9965 * (hy + v - hx); hx = v; o[i] = hy * Math.min(1, (n - i) / (sr * .03));
      }
      return o;
    });
    let peak = 0; for (const o of out) for (const x of o) peak = Math.max(peak, Math.abs(x)); for (const o of out) for (let i = 0; i < n; i++) o[i] *= .92 / peak; return out;
  }
  let takes, where = { pan: 0, far: 7, back: 0, cabin: 0 }; const bagged = { big: -1, small: -1 };
  function rehearse(e) { // the takes of this vehicle, worked out aside when its key is turned, so a slow computer does not stall
    takes = e.bang ? e.takes ||= { big: [], small: [] } : null; if (!takes || e.ready) return; e.ready = true;
    const mine = takes, src = URL.createObjectURL(new Blob(['const TAU=' + TAU + ',blast=' + blast + ';onmessage=({data:{e,sr,n}})=>{for(let i=0;i<n*2;i++){const l=blast(e,sr,i%2);postMessage({small:i%2,l},l.map(o=>o.buffer))}close()}'])), w = new Worker(src); w.onerror = () => URL.revokeObjectURL(src);
    w.onmessage = ({ data: { small, l } }) => { const b = ac.createBuffer(2, l[0].length, ac.sampleRate); l.forEach((d, c) => b.copyToChannel(d, c)); mine[small ? 'small' : 'big'].push(b); URL.revokeObjectURL(src); }; w.postMessage({ e: { pipe: e.pipe, body: e.body, bang: e.bang }, sr: ac.sampleRate, n: S.soundQ == 'light' ? 3 : 6 });
    if (e.bang.files) Promise.all(e.bang.files.map(f => fetch(new URL(f, url)).then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)))).then(l => { mine.big = l; }).catch(() => { }); // a missing recording: the worked-out sound stays
  }
  function bang(o) {
    const kind = o.size < .45 ? 'small' : 'big', l = takes?.[kind]; if (!l?.length || S.mute || !share('volBang')) return; const d = desk(), n = ac.currentTime; let i = Math.random() * l.length | 0; if (i == bagged[kind]) i = (i + 1) % l.length; bagged[kind] = i;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = l[i]; s.playbackRate.value = (1.06 - .07 * Math.min(1.5, o.size)) * (.97 + Math.random() * .06); g.gain.value = S.vol / 100 * (kind == 'big' ? .62 + .3 * Math.min(1.5, o.size) : .2 + .55 * o.size) * (.92 + Math.random() * .16); s.connect(g).connect(d.bang); s.start(n); s.onended = () => g.disconnect();
    d.duck.gain.cancelScheduledValues(n); d.duck.gain.setTargetAtTime(1 - .3 * Math.min(1, o.size), n, .004); d.duck.gain.setTargetAtTime(1, n + .05, .09); // the engine steps back for a moment, so the bang need not be louder to be heard
  }
  function desk() {
    if (D) return D; audio(); const gain = (v, to) => { const g = ac.createGain(); g.gain.value = v; to && g.connect(to); return g; }, out = gain(1, bus()), send = gain(0), wet = gain(1, out), conv = ac.createConvolver(), low = ac.createBiquadFilter();
    low.type = 'lowshelf'; low.frequency.value = 120; low.gain.value = 3; send.connect(conv).connect(wet); D = { out, send, conv, at: 0, cars: [] };
    for (const k of ['engine', 'road', 'env', 'fx']) { D[k] = gain(1, out); D[k].connect(send); } D.low = low; const tone = D.tone = ac.createBiquadFilter(); tone.type = 'highshelf'; tone.frequency.value = 1500; low.connect(tone).connect(D.duck = gain(1, D.engine));
    // backfires have their own channel: how loud, the walls of the cabin, where the pipes are, and a limiter so that several at once never clip
    D.bang = gain(1); const wall = D.wall = ac.createBiquadFilter(), side = D.side = ac.createStereoPanner(), top = ac.createDynamicsCompressor(); wall.type = 'lowpass'; wall.frequency.value = 18000; wall.Q.value = .4; top.threshold.value = -7; top.knee.value = 4; top.ratio.value = 16; top.attack.value = .001; top.release.value = .09; D.bang.connect(wall).connect(side).connect(top); top.connect(out); top.connect(send);
    const slap = D.slap = gain(0), wait = ac.createDelay(.1), again = gain(.38); wait.delayTime.value = .031; D.engine.connect(slap); D.env.connect(slap); slap.connect(wait).connect(out); wait.connect(again).connect(wait); return D; // the short slap of a bridge overhead
  }
  function start(v) {
    const e = engineOf(v); box = gearbox(v, e); rehearse(e); if (node) return node.port.postMessage(e);
    loading = loading || ac.audioWorklet.addModule(url).then(() => { node = new AudioWorkletNode(ac, 'engine', { numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 2], processorOptions: engineOf(box) }); const d = desk(); node.connect(d.low, 0); node.connect(d.road, 1); });
    loading.catch(() => { }); // no worklet support: the game stays playable without the engine
  }
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x)); let last = 0, due = [], lit = [], gas0 = false, gear0 = 0, shifted = 0, held = 0, over = 0, next = 0;
  /* Backfire: decided here, so the bang and the flame are one event. Each bang is played and handed to the game at the moment it leaves the speakers.
     It takes fuel in a hot pipe: the gas must have been held for a while at high revs, so tapping it does nothing. Braking alone never does it; changing down does. */
  function backfire(e, gas, now, dt) {
    const rev = box.rpm / e.red, b = e.bang, hot = Math.min(1, held * 1.4); held = gas ? Math.min(1, held + dt * (.3 + rev)) : Math.max(0, held - dt * .7); if (gas) over = 0; const put = (n, wait, k) => { for (let i = 0; i < n; i++) { due.push({ at: now + wait, size: b.size * k * (.6 + Math.random() * .7), mix: Math.random() }); wait += 45 + Math.random() * 110; } };
    if (box.gear != gear0) { const up = box.gear > gear0; gear0 = box.gear; shifted = now; node?.port.postMessage({ shift: up ? .7 : 1 }); if (b && hot > .25 && (up ? rev > b.from + .1 && Math.random() < b.shift : rev > b.from - .1 && Math.random() < b.down)) put(up ? 1 + (Math.random() < .25) : 1 + Math.random() * 2 | 0, 25, up ? 1 : .8); }
    if (b && gas0 && !gas && rev > b.from && hot > .25) { if (now - shifted > 250 && Math.random() < b.lift * hot * (.5 + rev * .6)) put(1 + Math.random() * 2.2 * rev | 0, 60, .55 + rev * .6); over = now + b.over * 1000 * hot * (.4 + rev); next = now + 130; } gas0 = gas;
    if (b && now < over && rev > b.from - .1 && now > next) { next = now + 55 + Math.random() * 190; due.push({ at: now, size: b.size * (.12 + Math.random() * .26), mix: Math.random() }); } // the crackle while the engine runs down
    if (!due.length) return; const late = ((ac.baseLatency || 0) + (ac.outputLatency || 0)) * 1000, [c, d] = b?.tint || [FIRE, FIRE];
    due = due.filter(o => { if (o.at > now) return true; bang(o); lit.push({ at: now + late, size: o.size, tint: c.map((v, i) => v + (d[i] - v) * o.mix) }); return false; }); if (lit.length > 12) lit.splice(0, lit.length - 12);
  }
  drive.flames = () => { const now = performance.now(), l = lit.filter(b => b.at <= now); if (l.length) lit = lit.filter(b => b.at > now); return l; };
  // turns the key: starter motor, first firings, idle. The first drive() takes over from there
  drive.start = v => { try { audio(); if (box?.id != v.id) start(v); const e = engineOf(v); due = []; lit = []; held = over = 0; gear0 = box.gear = 0; loading.then(() => { const n = ac.currentTime, set = (k, x) => { const p = node.parameters.get(k); p.cancelScheduledValues(n); p.setValueAtTime(x, n); return p; }; node.port.postMessage({ key: .55 }); set('rpm', e.idle); set('load', .06); set('speed', 0); set('skid', 0); D.engine.gain.value = share('volEngine'); set('gain', S.mute ? 0 : S.vol / 100 * .8).setTargetAtTime(0, n + 4, .3); }).catch(() => { }); } catch (e) { } };
  // sim: {rev (share of the red line), load, gear, skid} when the game works out its own engine; without it the gearbox here does
  function drive(v, bike, speed, top, gas, steer, sim) {
    try {
      audio(); if (box?.id != v.id) start(v); const n = ac.currentTime, now = performance.now(), dt = Math.min(.1, (now - last) / 1000), fresh = now - last > 400; if (dt < .004) return; last = now; // a frame can hold several game steps
      if (fresh) { box.speed = speed; if (speed < .05) { box.gear = 0; box.cut = 0; box.rpm = engineOf(v).idle; } } if (sim) { const e = engineOf(v); box.rpm = clamp(sim.rev * e.red, e.idle, e.red * 1.03); box.load = sim.load; box.gear = sim.gear; box.speed = speed; } else box.step(dt, speed, gas); backfire(engineOf(v), !!gas, now, dt); if (!node) return;
      const set = (k, x) => { const p = node.parameters.get(k); p.cancelScheduledValues(n); p.setTargetAtTime(x, n, .025); return p; };
      set('rpm', box.rpm); set('load', box.load); set('speed', Math.min(1.2, speed / 13)); set('skid', sim ? sim.skid * .6 : Math.abs(steer) > 1.6 && speed > 4 ? .5 : 0);
      if (D) { D.engine.gain.setTargetAtTime(share('volEngine'), n, .05); D.road.gain.setTargetAtTime(share('volRoad'), n, .05); }
      set('gain', S.mute ? 0 : S.vol / 100 * .8).setTargetAtTime(0, n + .2, .06); // fades by itself when the game stops calling
    } catch (e) { }
  }
  /* what is around you, called once per picture. s: {inside 0..1 (how far in a tunnel), hall {w, h, walls} its size and WALLS, end: metres to its nearest mouth, under 0..1: a bridge or walls close by, yaw: where you look, pipes: where the exhaust is, seen from the camera: {pan -1..1, far: meters, back 0..1: behind you, cabin 0..1: how much of the car is between}, rain 0..1, wet 0..1, cars: [{id, x, z, u, go, len}]}; x and z in metres from you, u: how fast it comes closer, go: its own speed, in m/s.
     Other cars: the hiss of their tires and a low note of the engine, louder when near, higher when coming and lower when leaving. */
  let rainy, pace = 0, hush;
  const loop = (len, f) => { const b = ac.createBuffer(1, ac.sampleRate * len | 0, ac.sampleRate), d = b.getChannelData(0), n = d.length, fade = ac.sampleRate * .2 | 0, r = new Float32Array(n + fade); f(r, ac.sampleRate); for (let i = 0; i < n; i++) d[i] = i < fade ? r[i] * i / fade + r[n + i] * (1 - i / fade) : r[i]; return b; };
  const sounds = () => drive.loops ||= {
    car: loop(2, (r, sr) => { let a = 0, b = 0, c = 0; for (let i = 0; i < r.length; i++) { const n = Math.random() * 2 - 1, t = i / sr; a += (n - a) * .13; b += (a - b) * .02; c += (n - c) * .015; r[i] = (a - b) * 1.5 + c * 1.6 + Math.sin(TAU * 92 * t + Math.sin(TAU * 46 * t)) * .07; } }),
    truck: loop(2, (r, sr) => { let a = 0, b = 0, c = 0; for (let i = 0; i < r.length; i++) { const n = Math.random() * 2 - 1, t = i / sr, ph = t * 78 % 1; a += (n - a) * .09; b += (a - b) * .012; c += (n - c) * .012; r[i] = (a - b) * 1.5 + c * 2.4 + Math.exp(-ph * 7) * (.24 + n * .16) - .035; } }),
    rain: loop(3, (r, sr) => { let a = 0, b = 0, hit = 0, f = 0; for (let i = 0; i < r.length; i++) { const n = Math.random() * 2 - 1; a += (n - a) * .55; b += (a - b) * .09; if (Math.random() < 260 / sr) { hit = .15 + Math.random() * .45; f = Math.random() * .5 + .3; } hit *= .985; r[i] = (a - b) * .32 + hit * n * f; } }),
  };
  const TAU = Math.PI * 2, SOUND = 343;
  drive.scene = s => {
    try {
      const now = performance.now(); if (now - pace < 30) return; const d = desk(), n = ac.currentTime, rich = S.soundQ != 'light', L = sounds(), loud = S.mute ? 0 : S.vol / 100; pace = now;
      const hall = s.hall || { w: 17, h: 6.5, walls: 'concrete' }, key = [rich, hall.w, hall.h, hall.walls].join(); if (d.key != key) { d.key = key; d.conv.buffer = echo(hall, rich); }
      if (d.rich !== rich) { d.rich = rich; while (d.cars.length) { const v = d.cars.pop(); v.s.stop(); v.s.disconnect(); v.g.disconnect(); } for (let i = 0; i < (rich ? 11 : 4); i++) { const heavy = i % 4 == 3, src = ac.createBufferSource(), g = ac.createGain(), lp = ac.createBiquadFilter(), p = ac.createStereoPanner(); src.buffer = heavy ? L.truck : L.car; src.loop = true; g.gain.value = 0; lp.frequency.value = 1200; src.connect(lp).connect(g).connect(p).connect(d.env); src.start(0, i * .3); d.cars.push({ s: src, g, lp, p, id: 0, heavy }); } }
      if (!rainy) { const src = ac.createBufferSource(), lp = ac.createBiquadFilter(), g = ac.createGain(); src.buffer = L.rain; src.loop = true; g.gain.value = 0; lp.type = 'lowpass'; src.connect(lp).connect(g).connect(d.env); src.start(); rainy = { g, lp }; }
      const to = (p, v, t = .06) => p.setTargetAtTime(v, n, t), { pan, far, back, cabin } = s.pipes || where; to(d.bang.gain, share('volBang') * Math.min(1.1, (8 / Math.max(5, far)) ** .8) * (1 - .3 * cabin)); to(d.wall.frequency, 18000 * (1 - .35 * back) * .06 ** cabin); to(d.side.pan, S.spatial === false ? 0 : pan * .8); d.env.gain.value = loud * share('volEnv'); d.fx.gain.value = share('volFx'); drive.fx = now; const turn = s.yaw || 0, cos = Math.cos(turn), sin = Math.sin(turn);
      to(d.send.gain, s.inside * (.34 + .3 * Math.min(1, (s.end ?? 90) / 90)), .12); to(d.slap.gain, (s.under || 0) * .5, .03); to(d.tone.gain, -4.5 * (1 - cos), .08); if (node) to(node.parameters.get('wet'), s.wet * (1 - s.inside * .8)); to(rainy.g.gain, s.rain * .5 * (1 - s.inside * .96), .15); to(rainy.lp.frequency, 7000 - 5600 * s.inside, .15);
      // the nearest cars each keep their own voice for as long as they stay near
      const big = c => c.len > 6, all = s.cars.filter(c => Math.abs(c.z) < 140).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), near = [false, true].flatMap(h => all.filter(c => big(c) == h).slice(0, d.cars.filter(v => v.heavy == h).length)); for (const v of d.cars) if (!near.some(c => c.id === v.id)) v.id = 0;
      for (const c of near) { let v = d.cars.find(v => v.id === c.id); if (!v) { v = d.cars.find(v => !v.id && v.heavy == big(c)); v.id = c.id; v.new = true; } v.c = c; }
      for (const v of d.cars) { if (!v.id) { to(v.g.gain, 0, .05); continue; } const c = v.c, r = Math.max(2.2, Math.hypot(c.x, c.z)), come = clamp(c.u * c.z / r, -90, 90), heavy = v.heavy, side = c.x * cos - c.z * sin, back = c.z * cos + c.x * sin < 0 ? .55 : 1, fade = clamp((140 - Math.abs(c.z)) / 50, 0, 1), rate = SOUND / (SOUND - come); if (v.new) { v.new = false; v.s.playbackRate.cancelScheduledValues(n); } to(v.s.playbackRate, rate * (heavy ? .78 + (c.id * .37 % 1) * .3 : .85 + (c.id * .37 % 1) * .4), .03); to(v.lp.frequency, clamp(22000 * back / (1 + r * .22), 380, 9000)); to(v.g.gain, fade * (heavy ? 1.5 : 1) * Math.min(1, Math.abs(c.go) / 26) * (1 + s.wet * .5) * 2.6 / r, .04); to(v.p.pan, S.spatial === false ? 0 : clamp(side / r, -1, 1) * .9, .03); }
      clearTimeout(hush); hush = setTimeout(drive.hush, 250); // a paused or closed game goes quiet, and so does the tunnel
    } catch (e) { }
  };
  drive.hush = () => { if (!D) return; clearTimeout(hush); drive.fx = 0; const n = ac.currentTime; D.env.gain.cancelScheduledValues(n); D.env.gain.value = 0; D.send.gain.cancelScheduledValues(n); D.send.gain.setTargetAtTime(0, n, .08); D.slap.gain.cancelScheduledValues(n); D.slap.gain.setTargetAtTime(0, n, .03); for (const v of D.cars) v.g.gain.setTargetAtTime(0, n, .05); rainy?.g.gain.setTargetAtTime(0, n, .05); node?.parameters.get('wet').setTargetAtTime(0, n, .05); };
  // crashes, pickups and passing cars go over the desk while a drive runs, so they ring in a tunnel too
  drive.out = () => D && drive.fx && performance.now() - drive.fx < 400 ? D.fx : null;
  drive.blast = blast; drive.ring = ring; drive.gearbox = gearbox; drive.engineOf = engineOf; return drive;
})();
