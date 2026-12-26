/* Sound for the pack opening. Everything is generated here, so there are no files to load and nothing arrives late.
   All of it runs through one volume control; stop() silences and frees every sound at once. */
const KITS = [ // root note, chord for the reveal, colour of the tones, texture of the tear
  { root: 196, chord: [1, 1.25, 1.5], wave: 'sine', tear: [2600, .5], air: 900, tail: .5 },
  { root: 220, chord: [1, 1.25, 1.5, 2], wave: 'triangle', tear: [3200, .6], air: 1400, tail: .7 },
  { root: 293.7, chord: [1, 1.5, 1.875, 2.25, 3], wave: 'sine', tear: [6200, .8], air: 4200, tail: 1.1 },
  { root: 146.8, chord: [1, 1.189, 1.498, 1.782, 2.378], wave: 'sawtooth', tear: [1500, .7], air: 500, tail: 1.3 },
  { root: 196, chord: [1, 1.25, 1.5, 2, 2.5, 3], wave: 'square', tear: [900, .4], air: 1200, tail: 1.6 },
  { root: 130.8, chord: [1, 1.5, 2, 2.52, 3, 3.78, 4.5], wave: 'sine', tear: [5200, .9], air: 2600, tail: 2.2 },
];
let hiss, room; // built once, then shared

export function createAudio({ ctx, out, volume }, rarity) {
  const k = KITS[rarity], master = ctx.createGain(), wet = ctx.createGain(), live = new Set(), lasting = new Set(); let dead = false, hushed = false;
  if (!hiss || hiss.sampleRate != ctx.sampleRate) {
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    room = ctx.createBuffer(2, ctx.sampleRate * 2.4, ctx.sampleRate); for (let c = 0; c < 2; c++) { const e = room.getChannelData(c); for (let i = 0; i < e.length; i++) e[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / e.length, 3.2); }
  }
  const reverb = ctx.createConvolver(); reverb.buffer = room; wet.gain.value = .2 + k.tail * .12; wet.connect(reverb).connect(master); master.gain.value = 0; master.connect(out);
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
  const chime = (list, gap, dur, vol = .1, extra = {}) => list.forEach((r, i) => { tone(k.root * 2 * r, dur, { vol, at: i * gap, wave: 'sine', ...extra }); tone(k.root * 4.01 * r, dur * .6, { vol: vol * .28, at: i * gap, wave: 'triangle' }); });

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
    enter: () => { air(1, { f: 240, to: k.air * 1.4, q: .8, vol: .16, attack: .45 }); tone(k.root / 4, 1.2, { to: k.root / 2, wave: 'sine', vol: .16, attack: .3 }); },
    land: heavy => { thump(heavy ? 48 : 80, heavy ? .95 : .4, heavy ? 1.2 : .4); if (heavy) { air(.9, { type: 'lowpass', f: 1400, to: 90, vol: .4, attack: .003 }); [523, 811, 1237].forEach(f => tone(f, 1.1, { wave: 'triangle', vol: .035 })); } else air(.16, { f: 1900, vol: .1, attack: .003 }); },
    // one knock of the shaking pack; p goes from 0 to 1 as it builds
    knock: p => { tone(k.root * (.5 + p * .6), .11, { to: k.root * .3, wave: 'triangle', vol: .12 + p * .16, echo: .2 }); air(.07, { f: 1500 + p * 2800, q: 1.4, vol: .06 + p * .1, attack: .002 }); if (rarity == 4) tone(1400 + p * 500, .09, { wave: 'square', vol: .05 }); if (rarity == 2) tone(k.root * 8 * (1 + p), .16, { vol: .04 }); },
    charge: dur => { tone(k.root / 2, dur, { to: k.root * 4, wave: 'sawtooth', vol: .16, attack: dur * .8, cut: 1500 }); tone(k.root / 2 * 1.007, dur, { to: k.root * 4.04, wave: 'triangle', vol: .12, attack: dur * .85 }); air(dur, { f: 300, to: 5200, q: 2, vol: .15, attack: dur * .85 }); swell(.24, 900, dur); },
    tear: dur => { crackle(dur, .16 * k.tear[1] + .05); air(dur, { f: k.tear[0] * .5, to: k.tear[0] * 1.5, q: .9, vol: .2, attack: dur * .3 }); },
    slash: i => { air(.26, { f: 7000, to: 700, q: 1.2, vol: .3, attack: .004 }); tone(k.root * (6 - i), .3, { to: k.root, wave: 'sawtooth', vol: .16, cut: 3200 }); thump(70, .3, .3); },
    click: i => { tone(900 + i * 240, .07, { wave: 'square', vol: .16, echo: .5 }); air(.05, { f: 3200, vol: .16, attack: .001 }); thump(130, .25, .16); },
    creak: dur => { for (let i = 0; i < dur * 16; i++) tone(95 + Math.random() * 40 + i * 2, .07, { wave: 'sawtooth', vol: .07, at: i / 16, cut: 700, echo: .6 }); },
    ice: n => { for (let i = 0; i < n; i++) { tone(k.root * (5 + Math.random() * 7), .3, { vol: .035, at: Math.random() * .22, wave: 'sine' }); air(.04, { f: 5000 + Math.random() * 4000, q: 3, vol: .12, at: Math.random() * .2, attack: .001 }); } },
    heartbeat: v => { thump(52, .55 * v, .24); thump(44, .4 * v, .3, .17); },
    burst: () => { thump([96, 84, 70, 52, 46, 34][rarity], .5 + rarity * .09, .5 + k.tail * .4); air(.5 + k.tail * .5, { type: 'highpass', f: 600, to: 3800, vol: .15 + rarity * .025, attack: .004, echo: .7 }); if (rarity == 4) [1, 1.25, 1.5].forEach(r => tone(k.root * r, .9, { wave: 'sawtooth', vol: .13, cut: 2400, attack: .03 })); },
    implode: dur => { air(dur, { f: 6000, to: 90, q: 1.4, vol: .34, attack: dur * .7, echo: .1 }); tone(k.root * 4, dur, { to: 28, wave: 'sine', vol: .3, attack: dur * .5, echo: .1 }); swell(.0001, 80, dur); },
    emerge: () => { air(.8, { f: 500, to: k.air * 1.8, q: .9, vol: .13, attack: .35 }); tone(k.root, .9, { to: k.root * 2, vol: .09, attack: .3, wave: 'sine' }); },
    // a tick for each half turn of the card
    turn: p => { air(.13, { f: 900 + p * 1500, to: 2600, q: 1.2, vol: .1, attack: .03 }); tone(k.root * (2 + p * 2), .1, { vol: .05, wave: 'sine' }); },
    flip: () => { air(.2, { f: 1400, to: 4200, q: 1, vol: .16, attack: .05 }); tone(k.root * 3, .14, { to: k.root * 4.5, vol: .06, wave: 'triangle' }); },
    reveal: () => {
      if (rarity == 0) chime(k.chord, .09, .7, .13);
      if (rarity == 1) { chime(k.chord, .075, .9, .13); chime(k.chord.slice().reverse(), .06, .5, .04); }
      if (rarity == 2) { chime(k.chord, .055, 1.6, .11); [8, 9, 12].forEach((r, i) => tone(k.root * r, 1.8, { vol: .02, at: .1 + i * .13, wave: 'sine' })); }
      if (rarity == 3) { k.chord.forEach(r => tone(k.root * r, 2, { wave: 'sawtooth', vol: .12, cut: 1800, attack: .02 })); chime(k.chord, .1, 1.3, .07); thump(50, .6, .9); }
      if (rarity == 4) { [[1, 0, .16], [1, .17, .16], [1, .34, .16], [1.333, .5, .5], [1.2, .5, .5], [1.5, .98, 1.7], [1.25, .98, 1.7], [2, .98, 1.7]].forEach(([r, at, d]) => { tone(k.root * 2 * r, d, { wave: 'sawtooth', vol: .17, at, cut: 3000, attack: .015 }); tone(k.root * r, d, { wave: 'square', vol: .1, at, cut: 1600 }); }); thump(55, .7, 1); chime([2, 2.5, 3, 4], .08, 1.2, .04, { attack: .01 }); }
      if (rarity == 5) { k.chord.forEach((r, i) => { tone(k.root * r, 3.4, { vol: .11, at: i * .05, attack: .06 }); tone(k.root * r * 1.004, 3.4, { wave: 'sawtooth', vol: .07, at: i * .05, cut: 2600, attack: .25 }); }); [4, 5.04, 6, 7.55, 8, 10.08, 12, 16].forEach((r, i) => tone(k.root * r, 1.4, { vol: .045, at: .35 + i * .09, wave: 'sine', echo: 1 })); thump(36, .95, 1.6); }
      swell(.1, 420, 1.2);
    },
    showcase: () => { swell(.055, 340, 2); chime(k.chord.slice(-2), .12, 1.1, .045); },
    // after skip: drop everything that is still queued, but keep the atmosphere
    cut() { live.forEach(s => { try { s.stop(); } catch (e) { } }); swell(.1, 420, .3); },
    stop() { if (dead) return; dead = true; master.gain.cancelScheduledValues(ctx.currentTime); master.gain.setTargetAtTime(0, ctx.currentTime, .035); setTimeout(() => { [...live, ...lasting].forEach(s => { try { s.stop(); } catch (e) { } }); live.clear(); lasting.clear(); [master, wet, reverb].forEach(n => n.disconnect()); }, 260); },
    get live() { return live.size + lasting.size; },
  };
}
