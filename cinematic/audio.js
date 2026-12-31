/* Sound for the pack opening. Everything is generated here, so there are no files to load and nothing arrives late.
   Every rarity has its own instrument: wood, thumb piano, glass, dark synth, brass, and a choir with an arcade machine.
   All of it runs through one volume control and a limiter; stop() silences and frees every sound at once. */
const KITS = [ // root note, texture of the tear, air of the place, length of the echo
  { root: 196, chord: [1, 1.5], wave: 'sine', tear: [2600, .5], air: 900, tail: .3 },
  { root: 261.6, chord: [1, 1.125, 1.25, 1.5, 1.667, 2], wave: 'triangle', tear: [3200, .6], air: 1400, tail: .7 },
  { root: 293.7, chord: [1, 1.25, 1.406, 1.5, 1.875, 2], wave: 'sine', tear: [6200, .8], air: 4200, tail: 1.2 },
  { root: 110, chord: [1, 1.189, 1.498, 1.782, 2.245], wave: 'sawtooth', tear: [1500, .7], air: 500, tail: 1.4 },
  { root: 146.8, chord: [1, 1.25, 1.5, 2], wave: 'square', tear: [900, .4], air: 1200, tail: 1.6 },
  { root: 130.8, chord: [1, 1.5, 2, 2.52, 3, 3.78], wave: 'sine', tear: [5200, .9], air: 2600, tail: 2.2 },
];
let hiss, room; // built once, then shared

export function createAudio({ ctx, out, volume }, rarity) {
  const k = KITS[rarity], master = ctx.createGain(), wet = ctx.createGain(), live = new Set(), lasting = new Set(); let dead = false, hushed = false;
  if (!hiss || hiss.sampleRate != ctx.sampleRate) {
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    room = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate); for (let c = 0; c < 2; c++) { const e = room.getChannelData(c); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / e.length, 3.2); }
  }
  const reverb = ctx.createConvolver(); reverb.buffer = room; wet.gain.value = .12 + k.tail * .15; wet.connect(reverb).connect(master); master.gain.value = 0; const limit = ctx.createDynamicsCompressor(); Object.assign(limit.threshold, { value: -9 }); limit.knee.value = 8; limit.ratio.value = 14; limit.attack.value = .003; limit.release.value = .18; master.connect(limit).connect(out); // many sounds at once never get too loud
  const level = () => master.gain.setTargetAtTime(dead || hushed ? 0 : volume(), ctx.currentTime, .025);
  const keep = (src, end, ...nodes) => { live.add(src); src.onended = () => { live.delete(src); nodes.forEach(n => n.disconnect()); }; src.stop(end); };
  const env = (g, t, v, dur, attack) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + Math.max(dur, attack + .02)); };
  // one pitched sound: f slides to `to`
  function tone(f, dur, { to = f, wave = k.wave, vol = .1, at = 0, attack = .008, echo = .5, cut } = {}) {
    if (dead) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = wave; o.frequency.setValueAtTime(f, t); if (to != f) o.frequency.exponentialRampToValueAtTime(to, t + dur); env(g, t, vol * (wave == 'sine' ? 1 : wave == 'triangle' ? .9 : .32), dur, attack);
    let tail = g; if (cut) { tail = ctx.createBiquadFilter(); tail.frequency.value = cut; g.connect(tail); } o.connect(g); tail.connect(master); const s = ctx.createGain(); s.gain.value = echo; tail.connect(s).connect(wet); o.start(t); keep(o, t + dur + .05, o, g, s, tail);
  }
  // one breath of filtered noise
  function air(dur, { type = 'bandpass', f = 1000, to = f, q = 1, vol = .12, at = 0, attack = .01, echo = .3 } = {}) {
    if (dead) return; const t = ctx.currentTime + at, n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), s = ctx.createGain(); n.buffer = hiss; n.loop = true; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to != f) b.frequency.exponentialRampToValueAtTime(to, t + dur); env(g, t, vol, dur, attack); s.gain.value = echo;
    n.connect(b).connect(g).connect(master); g.connect(s).connect(wet); n.start(t, Math.random()); keep(n, t + dur + .05, n, b, g, s);
  }
  const thump = (f = 90, vol = .5, dur = .5, at = 0) => { tone(f * 1.9, dur, { to: f * .5, wave: 'sine', vol, at, echo: .25, attack: .003 }); air(.12, { type: 'lowpass', f: 700, to: 120, vol: vol * .5, at, attack: .002 }); };
  const crackle = (dur, vol = .13) => { const n = Math.round(dur * 34); for (let i = 0; i < n; i++) air(.02 + Math.random() * .035, { f: k.tear[0] * (.6 + Math.random() * .9), q: 1.6, vol: vol * (.4 + Math.random() * .8), at: i / n * dur + Math.random() * .015, attack: .002, echo: .15 }); };

  /* ---------- the six instruments: a frequency, a length ---------- */
  // one tone that shakes another: bells, metal, struck keys
  function fm(f, dur, { ratio = 2, depth = 2, vol = .1, at = 0, attack = .003, echo = .5, fall = .4 } = {}) {
    if (dead) return; const t = ctx.currentTime + at, c = ctx.createOscillator(), m = ctx.createOscillator(), md = ctx.createGain(), g = ctx.createGain(), s = ctx.createGain(); c.frequency.value = f; m.frequency.value = f * ratio; md.gain.setValueAtTime(f * depth, t); md.gain.exponentialRampToValueAtTime(f * .01, t + dur * fall); env(g, t, vol, dur, attack); s.gain.value = echo;
    m.connect(md).connect(c.frequency); c.connect(g).connect(master); g.connect(s).connect(wet); m.start(t); c.start(t); m.stop(t + dur + .05); keep(c, t + dur + .05, c, m, md, g, s);
  }
  // voices: two rough tones through three narrow filters, the shape of an open mouth
  function choir(f, dur, { vol = .1, at = 0, attack = .25, mouth = [700, 1150, 2700] } = {}) {
    if (dead) return; const t = ctx.currentTime + at, g = ctx.createGain(), s = ctx.createGain(), a = ctx.createOscillator(), b = ctx.createOscillator(), forms = mouth.map((hz, i) => { const q = ctx.createBiquadFilter(), v = ctx.createGain(); q.type = 'bandpass'; q.frequency.value = hz; q.Q.value = 5; v.gain.value = [1, .6, .28][i]; q.connect(v).connect(g); a.connect(q); b.connect(q); return [q, v]; }).flat();
    a.type = b.type = 'sawtooth'; a.frequency.value = f * .997; b.frequency.value = f * 1.004; env(g, t, vol, dur, attack); s.gain.value = .9; g.connect(master); g.connect(s).connect(wet); a.start(t); b.start(t); b.stop(t + dur + .05); keep(a, t + dur + .05, a, b, g, s, ...forms);
  }
  const wood = (f, dur, o = {}) => { tone(f, Math.min(dur, .34), { wave: 'sine', vol: .3, echo: .15, attack: .002, ...o }); tone(f * 3.95, .05, { wave: 'sine', vol: (o.vol ?? .3) * .4, at: o.at, echo: .1, attack: .001 }); };
  const thumb = (f, dur, o = {}) => fm(f, dur, { ratio: 3.01, depth: .9, vol: .2, fall: .12, echo: .45, ...o });
  const glass = (f, dur, { vol = .1, at = 0 } = {}) => [[1, 1, 1], [2.76, .5, .55], [5.4, .3, .3], [8.93, .16, .16]].forEach(([r, v, d]) => f * r < 14000 && tone(f * r, dur * d, { wave: 'sine', vol: vol * v, at, attack: .001, echo: .9 }));
  const synth = (f, dur, { vol = .2, at = 0, cut = 1500, attack = .02 } = {}) => [.992, 1, 1.009].forEach(r => tone(f * r, dur, { wave: 'sawtooth', vol, at, cut, attack, echo: .4 }));
  const brass = (f, dur, { vol = .22, at = 0, attack = .035, cut = 2300 } = {}) => { tone(f, dur, { wave: 'sawtooth', vol, at, cut, attack }); tone(f * 1.004, dur, { wave: 'sawtooth', vol: vol * .7, at: at + .012, cut: cut * 1.4, attack: attack * 1.5 }); tone(f / 2, dur, { wave: 'square', vol: vol * .4, at, cut: 900, attack }); };
  const coin = (f, dur = .09, { vol = .16, at = 0 } = {}) => tone(f, dur, { wave: 'square', vol, at, attack: .001, echo: .35 }); // the arcade machine
  const crash = (dur, vol = .2, at = 0) => { air(dur, { type: 'highpass', f: 5200, to: 7600, q: .4, vol, at, attack: .003, echo: .6 }); [3140, 4170, 5480].forEach(f => fm(f, dur * .5, { ratio: 1.41, depth: 1.2, vol: vol * .07, at })); };
  const drums = (n, dur, vol, at = 0) => { for (let i = 0; i < n; i++) { const p = i / n; thump(64 + (i % 2) * 5, vol * (.25 + p * .75), .2, at + p * dur); } };
  const PLAY = [wood, thumb, glass, synth, brass, (f, dur, o = {}) => { choir(f, dur * 1.5, { attack: .06, ...o }); glass(f * 2, dur, { ...o, vol: (o.vol ?? .1) * .5 }); }], play = PLAY[rarity];

  let bed; // the long atmospheric sound under the whole scene
  function atmosphere() {
    if (dead || bed) return; const t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter(), sway = ctx.createOscillator(), depth = ctx.createGain(), srcs = []; f.type = 'lowpass'; f.frequency.value = 260; f.Q.value = 3; g.gain.value = .0001; g.gain.linearRampToValueAtTime(.13, t + 1.2); sway.frequency.value = .16; depth.gain.value = 70; sway.connect(depth).connect(f.frequency); sway.start(); srcs.push(sway);
    for (const r of [.25, .2515, rarity == 3 ? .3 : .375, rarity >= 4 ? .5 : .125]) { const o = ctx.createOscillator(); o.type = rarity % 2 ? 'sawtooth' : 'triangle'; o.frequency.value = k.root * r; o.connect(f); o.start(); srcs.push(o); }
    const n = ctx.createBufferSource(), nf = ctx.createBiquadFilter(), ng = ctx.createGain(); n.buffer = hiss; n.loop = true; nf.type = 'bandpass'; nf.frequency.value = k.air; nf.Q.value = .8; ng.gain.value = .05; n.connect(nf).connect(ng).connect(g); n.start(); srcs.push(n); f.connect(g).connect(master); g.connect(wet); srcs.forEach(s => lasting.add(s)); bed = { g, f };
  }
  const swell = (v, cut, time) => { if (!bed || dead) return; const t = ctx.currentTime; for (const [p, x] of [[bed.g.gain, v], [bed.f.frequency, cut]]) { p.cancelScheduledValues(t); p.setTargetAtTime(x, t, time / 3); } };
  level();

  return {
    level, atmosphere, swell, thump,
    hush(v) { hushed = v; level(); },
    enter: () => {
      if (rarity == 0) return air(.5, { f: 500, to: 1300, q: .8, vol: .1, attack: .2 });
      air(1, { f: 240, to: k.air * 1.4, q: .8, vol: .16, attack: .45 });
      [, () => [1, 1.5].forEach((r, i) => thumb(k.root * r, .7, { vol: .1, at: .1 + i * .16 })), () => [2, 3].forEach((r, i) => glass(k.root * r, 1.6, { vol: .04, at: .1 + i * .2 })), () => synth(k.root / 2, 1.5, { vol: .22, cut: 320, attack: .8 }), () => drums(3, .7, .4, .1), () => { choir(k.root, 2, { vol: .12, attack: .9 }); tone(k.root / 4, 1.8, { wave: 'sine', vol: .2, attack: .6 }); }][rarity]();
    },
    land: heavy => { thump(heavy ? 48 : [120, 100, 90, 60, 48, 70][rarity], heavy ? .95 : .4, heavy ? 1.2 : .4); if (heavy) { air(.9, { type: 'lowpass', f: 1400, to: 90, vol: .4, attack: .003 }); [523, 811, 1237].forEach(f => fm(f, 1.3, { ratio: 1.41, depth: 1.6, vol: .035 })); } else air(.16, { f: 1900, vol: .1, attack: .003 }); if (rarity == 2) glass(k.root * 6, .5, { vol: .035 }); },
    // one knock of the shaking pack; p goes from 0 to 1 as it builds
    knock: p => [
      () => { wood(k.root * (1 + p * .5), .1, { vol: .14 + p * .08 }); air(.04, { f: 1800, q: 1, vol: .06, attack: .001 }); },
      () => { thumb(k.root * k.chord[Math.min(5, Math.floor(p * 6))] / 1, .3, { vol: .1 + p * .08 }); air(.09, { f: 5200, q: .8, vol: .05 + p * .06, attack: .02 }); },
      () => { glass(k.root * 4 * (1 + p * .5), .3, { vol: .05 + p * .04 }); air(.03, { f: 6800, q: 2, vol: .1, attack: .001 }); thump(110, .1 + p * .12, .12); },
      () => { thump(58 + p * 14, .28 + p * .3, .22); synth(k.root / 2 * (1 + p * .12), .14, { vol: .1 + p * .1, cut: 380 + p * 700 }); },
      () => { thump(74, .2 + p * .25, .18); fm(620 + p * 160, .22, { ratio: 1.41, depth: 2.6, vol: .05 + p * .05 }); },
      () => { const f = k.root * 2 * k.chord[Math.min(5, Math.floor(p * 6))]; coin(f, .07, { vol: .1 + p * .08 }); choir(f / 2, .3, { vol: .05 + p * .06, attack: .03 }); thump(50, .14 + p * .3, .2); }][rarity](),
    charge: dur => {
      const run = (n, note) => { for (let i = 0; i < n; i++) note(i / n, dur * (1 - (1 - i / n) ** 1.7)); }; // notes that come closer and closer together
      [() => air(dur, { f: 500, to: 2600, q: 1.4, vol: .1, attack: dur * .85 }),
        () => { air(dur, { f: 900, to: 5200, q: 1.2, vol: .1, attack: dur * .85 }); run(8, (p, at) => thumb(k.root * k.chord[Math.floor(p * 6)], .3, { vol: .05 + p * .06, at })); },
        () => { air(dur, { f: 2600, to: 9000, q: 2, vol: .12, attack: dur * .9 }); run(14, (p, at) => glass(k.root * (3 + p * 5), .25, { vol: .015 + p * .03, at })); tone(k.root, dur, { to: k.root * 4, wave: 'sine', vol: .08, attack: dur * .85 }); },
        () => { synth(k.root / 4, dur, { vol: .34, cut: 700, attack: dur * .85 }); tone(k.root / 2, dur, { to: k.root * 2.83, wave: 'sawtooth', vol: .2, attack: dur * .9, cut: 1300 }); air(dur, { f: 160, to: 1800, q: 3, vol: .24, attack: dur * .92 }); },
        () => { drums(Math.round(dur * 13), dur, .5); [1, 1.5].forEach(r => brass(k.root * r, dur, { vol: .13, attack: dur * .85, cut: 1200 })); air(dur, { type: 'highpass', f: 3500, to: 7000, vol: .09, attack: dur * .93 }); },
        () => { [1, 1.5, 2].forEach(r => tone(k.root * r, dur, { to: k.root * r * 2, wave: 'sawtooth', vol: .1, attack: dur * .88, cut: 2600 })); choir(k.root * 2, dur, { vol: .12, attack: dur * .85 }); run(18, (p, at) => coin(k.root * 2 * k.chord[Math.floor(p * 18) % 6] * (p > .6 ? 2 : 1), .05, { vol: .03 + p * .07, at })); air(dur, { f: 300, to: 7000, q: 2, vol: .15, attack: dur * .9 }); }][rarity]();
      swell(.12 + rarity * .025, 500 + rarity * 120, dur);
    },
    tear: dur => { crackle(dur, .16 * k.tear[1] + .05); air(dur, { f: k.tear[0] * .5, to: k.tear[0] * 1.5, q: .9, vol: .2, attack: dur * .3 }); },
    slash: i => { air(.26, { f: 7000, to: 700, q: 1.2, vol: .3, attack: .004 }); synth(k.root * (6 - i), .3, { vol: .12, cut: 3200 }); thump(70, .3, .3); },
    click: i => { fm(900 + i * 240, .12, { ratio: 1.41, depth: 2, vol: .16 }); air(.05, { f: 3200, vol: .16, attack: .001 }); thump(130, .25, .16); },
    creak: dur => { for (let i = 0; i < dur * 16; i++) tone(95 + Math.random() * 40 + i * 2, .07, { wave: 'sawtooth', vol: .07, at: i / 16, cut: 700, echo: .6 }); },
    ice: n => { for (let i = 0; i < n; i++) { tone(k.root * (5 + Math.random() * 7), .3, { vol: .035, at: Math.random() * .22, wave: 'sine' }); air(.04, { f: 5000 + Math.random() * 4000, q: 3, vol: .12, at: Math.random() * .2, attack: .001 }); } },
    heartbeat: v => { thump(52, .55 * v, .24); thump(44, .4 * v, .3, .17); },
    burst: () => [
      () => { wood(k.root * 2, .2, { vol: .3 }); thump(150, .28, .16); air(.14, { f: 2200, q: .8, vol: .14, attack: .002 }); },
      () => { thump(110, .4, .3); air(.5, { f: 4800, to: 1600, q: .7, vol: .17, attack: .004 }); [1, 1.5, 2].forEach((r, i) => thumb(k.root * r, .8, { vol: .13, at: i * .03 })); },
      () => { thump(80, .5, .5); air(.6, { type: 'highpass', f: 3000, to: 8000, vol: .2, attack: .002, echo: .9 }); for (let i = 0; i < 9; i++) glass(k.root * (4 + Math.random() * 8), .5, { vol: .035, at: Math.random() * .18 }); },
      () => { tone(190, 1.2, { to: 27, wave: 'sine', vol: .85, attack: .003, echo: .2 }); synth(k.root / 2, .9, { vol: .4, cut: 900, attack: .004 }); air(.8, { type: 'lowpass', f: 2400, to: 90, vol: .3, attack: .003, echo: .7 }); },
      () => { thump(46, .95, 1.1); crash(1.7, .24); [1, 1.25, 1.5].forEach(r => brass(k.root * 2 * r, .7, { vol: .17 })); },
      () => { tone(150, 2, { to: 24, wave: 'sine', vol: .95, attack: .003, echo: .3 }); thump(36, .8, 1.6); crash(2.2, .2); air(1.4, { type: 'bandpass', f: 7000, to: 300, q: .6, vol: .28, attack: .004, echo: 1 }); k.chord.forEach(r => choir(k.root * r, 1.4, { vol: .06, attack: .02 })); }][rarity](),
    implode: dur => { air(dur, { f: 6000, to: 90, q: 1.4, vol: .34, attack: dur * .7, echo: .1 }); tone(k.root * 4, dur, { to: 28, wave: 'sine', vol: .3, attack: dur * .5, echo: .1 }); swell(.0001, 80, dur); },
    emerge: () => { air(.8, { f: 500, to: k.air * 1.8, q: .9, vol: .06 + rarity * .015, attack: .35 }); if (rarity) play(k.root * (rarity == 3 ? 1 : 2), .9, { vol: [0, .1, .04, .1, .08, .07][rarity], attack: .25 }); },
    // a tick for each half turn of the card
    turn: p => { air(.13, { f: 900 + p * 1500, to: 2600, q: 1.2, vol: .09, attack: .03 }); play(k.root * (rarity < 3 ? 2 : 1) * (1 + p), .16, { vol: [.1, .1, .04, .1, .07, .06][rarity] }); },
    flip: () => { air(.2, { f: 1400, to: 4200, q: 1, vol: .16, attack: .05 }); play(k.root * (rarity < 3 ? 3 : 1.5), .18, { vol: [.1, .1, .04, .12, .08, .06][rarity] }); },
    reveal: () => { const f = k.root; [
      // two taps on wood
      () => { wood(f * 4, .3, { vol: .32 }); wood(f * 6, .34, { vol: .34, at: .13 }); },
      // a run up the thumb piano over a shaker, ending on an open chord
      () => { k.chord.forEach((r, i) => thumb(f * 2 * r, .9, { vol: .16, at: i * .075 })); [0, .15, .3, .45].forEach(at => air(.07, { f: 6400, q: .8, vol: .07, at, attack: .015 })); [1, 1.5, 2.5].forEach(r => thumb(f * 2 * r, 1.4, { vol: .13, at: .52 })); thump(95, .28, .3, .52); },
      // glass falls, then rings
      () => { thump(62, .5, .7); [4, 3.75, 3, 2.81, 2.5, 2].forEach((r, i) => glass(f * 2 * r, .9, { vol: .07, at: i * .05 })); [1, 1.5, 1.875, 2.81].forEach((r, i) => glass(f * 2 * r, 2.8, { vol: .1, at: .36 + i * .012 })); air(1.6, { f: 9000, to: 5000, q: 2.5, vol: .06, at: .36, attack: .25, echo: 1 }); },
      // the floor drops out, a wide dark chord opens, a high voice answers
      () => { tone(130, 1.6, { to: 27.5, wave: 'sine', vol: .9, attack: .003, echo: .2 }); [.5, 1, 1.498].forEach(r => synth(f * r, 2.3, { vol: .26, cut: 1500, attack: .05 })); k.chord.slice(1).forEach(r => synth(f * 2 * r, 1.9, { vol: .12, cut: 2600, attack: .4, at: .1 })); [[8, .62], [9.51, .8], [11.98, .98]].forEach(([r, at]) => tone(f * r, 1.5, { wave: 'triangle', vol: .12, at, echo: 1 })); },
      // drum roll, fanfare, cymbals, and coins that keep falling
      () => { drums(5, .4, .5); [[1, 0, .13], [1, .15, .13], [1, .3, .13], [1.333, .45, .42], [1.5, .9, 2.1]].forEach(([r, at, d]) => [1, 1.25, 1.5].forEach(c => brass(f * 2 * r * c, d, { vol: .15, at }))); brass(f, 2.2, { vol: .3, at: .9, cut: 1100 }); thump(44, .95, 1.4, .9); crash(2.6, .26, .9); for (let i = 0; i < 16; i++) fm(2300 + Math.random() * 1900, .3, { ratio: 2.76, depth: .7, vol: .035, at: 1.15 + i * .075 + Math.random() * .04 }); },
      // a star goes off, the arcade machine plays its tune, and the choir lifts the whole thing one step higher
      () => { tone(170, 3, { to: 22, wave: 'sine', vol: 1, attack: .003, echo: .3 }); thump(34, .9, 2); crash(3, .22); [1, 1.5, 2, 2.52, 3].forEach(r => choir(f * r, 1.7, { vol: .13, attack: .04 }));
        [1, 1.26, 1.5, 2, 1.5, 2, 2.52, 3, 2.52, 3, 4, 5.04].forEach((r, i) => coin(f * 4 * r, .1, { vol: .13, at: .28 + i * .085 })); thump(40, .9, 1.6, 1.38); crash(3, .22, 1.38); [1.122, 1.682, 2.245, 2.828, 3.364, 4.49].forEach((r, i) => { choir(f * r, 4, { vol: .14, at: 1.38, attack: .08 }); glass(f * 4 * r, 2.4, { vol: .03, at: 1.45 + i * .09 }); }); tone(f * .561, 3.6, { wave: 'sine', vol: .4, at: 1.38, attack: .03 }); }][rarity](); swell(.1, 420, 1.2); },
    showcase: () => { swell(.055, 340, 2); if (rarity) [1, 1.5].forEach((r, i) => play(k.root * (rarity < 3 ? 4 : 2) * r, 1.1, { vol: [0, .06, .03, .04, .04, .04][rarity], at: i * .14, attack: .1 })); },
    // after skip: drop everything that is still queued, but keep the atmosphere
    cut() { live.forEach(s => { try { s.stop(); } catch (e) { } }); swell(.1, 420, .3); },
    stop() { if (dead) return; dead = true; master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, .035); setTimeout(() => { [...live, ...lasting].forEach(s => { try { s.stop(); } catch (e) { } }); live.clear(); lasting.clear(); [master, limit, wet, reverb].forEach(n => n.disconnect()); }, 260); },
    get live() { return live.size + lasting.size; },
  };
}
