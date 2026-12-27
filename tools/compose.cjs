// Composes the menu music in sound/ from the notes below: every instrument is made here, no samples and no outside music.
// Run: node tools/compose.cjs            One song: node tools/compose.cjs neon        Needs Google Chrome or Edge (it does the AAC encoding).
const fs = require('fs'), os = require('os'), path = require('path'), { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const SR = 44100, TAU = Math.PI * 2, out = path.join(__dirname, '..', 'sound');

/* ---------- songs: chords are [bass note, ...voicing] as MIDI numbers, one per bar. Melodies are [start in 16ths, note, length in 16ths]. ---------- */
const SONGS = {
  // synthwave: driving bass, wide pads, a singing lead
  neon: {
    bpm: 104, swing: 0, seed: 7,
    chords: [[33, 57, 60, 64, 67, 71], [29, 57, 60, 64, 65, 72], [36, 55, 60, 64, 67, 74], [31, 55, 59, 62, 67, 74]], // Am9 Fmaj7 Cadd9 G
    lift: [[29, 57, 60, 64, 69, 72], [31, 59, 62, 67, 69, 74], [33, 57, 60, 64, 71, 76], [28, 55, 59, 64, 67, 74]],
    melody: [[[0, 76, 6], [6, 74, 2], [8, 72, 4], [12, 71, 4]], [[0, 72, 6], [6, 69, 2], [8, 67, 8]], [[0, 67, 3], [3, 72, 3], [6, 76, 6], [12, 79, 4]], [[0, 78, 1], [1, 79, 5], [6, 74, 10]]],
    high: [[[0, 81, 6], [6, 79, 2], [8, 76, 4], [12, 74, 4]], [[0, 74, 6], [6, 76, 2], [8, 79, 8]], [[0, 76, 3], [3, 79, 3], [6, 83, 6], [12, 81, 4]], [[0, 79, 6], [6, 76, 10]]],
    plan: ['intro', 'intro', 'groove', 'groove', 'lead', 'lead', 'break', 'lift', 'lead', 'lead', 'outro'],
  },
  // slow and warm, for browsing: electric piano, soft beat, vinyl dust
  lounge: {
    bpm: 82, swing: .17, seed: 21,
    chords: [[38, 57, 60, 64, 65, 72], [31, 59, 62, 65, 69, 76], [36, 55, 59, 62, 64, 71], [33, 57, 61, 64, 67, 70]], // Dm9 G13 Cmaj9 A7b9
    lift: [[29, 57, 60, 64, 67, 72], [28, 56, 59, 62, 67, 71], [33, 55, 59, 60, 64, 71], [33, 57, 61, 64, 67, 70]],
    melody: [[[2, 69, 2], [4, 72, 3], [8, 76, 5], [14, 74, 2]], [[0, 71, 5], [6, 69, 2], [8, 67, 6]], [[2, 64, 2], [4, 67, 3], [7, 71, 5], [12, 74, 4]], [[0, 73, 6], [8, 70, 2], [10, 69, 6]]],
    high: [[[0, 81, 5], [6, 79, 2], [8, 76, 6]], [[0, 74, 3], [4, 76, 3], [8, 80, 6]], [[0, 79, 5], [6, 76, 2], [8, 72, 6]], [[0, 73, 4], [4, 76, 4], [8, 79, 8]]],
    plan: ['intro', 'groove', 'lead', 'lead', 'break', 'lift', 'lead', 'groove', 'outro'],
  },
  // bright and bouncy, the arcade one: chip arps over a house beat
  highscore: {
    bpm: 122, swing: .04, seed: 42,
    chords: [[29, 60, 65, 69, 72, 76], [31, 62, 67, 71, 74, 79], [28, 59, 64, 67, 71, 74], [33, 60, 64, 69, 72, 79]], // Fmaj7 G Em7 Am7
    lift: [[29, 60, 65, 69, 72, 79], [31, 62, 67, 71, 74, 81], [33, 60, 64, 69, 76, 83], [36, 60, 64, 67, 74, 79]],
    melody: [[[0, 72, 2], [3, 76, 2], [6, 79, 3], [10, 77, 2], [12, 76, 4]], [[0, 74, 2], [3, 79, 2], [6, 83, 3], [10, 81, 2], [12, 79, 4]], [[0, 76, 2], [3, 74, 2], [6, 71, 3], [10, 74, 6]], [[0, 72, 2], [3, 74, 2], [6, 76, 6], [12, 79, 4]]],
    high: [[[0, 84, 3], [3, 81, 3], [6, 79, 4], [12, 81, 4]], [[0, 83, 3], [3, 79, 3], [6, 74, 4], [12, 79, 4]], [[0, 84, 3], [3, 88, 3], [6, 83, 4], [12, 81, 4]], [[0, 79, 3], [3, 81, 3], [6, 84, 10]]],
    plan: ['intro', 'groove', 'groove', 'lead', 'lead', 'break', 'lift', 'lift', 'lead', 'lead', 'groove', 'outro'],
  },
};

function compose(name) {
  const s = SONGS[name], beat = 60 / s.bpm, s16 = beat / 4, bar = beat * 4, bars = s.plan.length * 4, len = Math.ceil((bars * bar + 5) * SR);
  let q = s.seed * 9973; const rnd = () => (q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, noise = () => rnd() * 2 - 1, hz = m => 440 * 2 ** ((m - 69) / 12);
  const track = () => [new Float32Array(len), new Float32Array(len)], T = { drums: track(), bass: track(), pad: track(), keys: track(), arp: track(), lead: track() }, kicks = [];
  const at = step => (step * s16 + (step % 2 ? s.swing * s16 : 0)); // step may run over the whole song
  const lerp = (a, b, t) => a + (b - a) * t;
  // one saw wave without the digital edge (polyBLEP)
  const blep = (p, d) => p < d ? (p /= d, p + p - p * p - 1) : p > 1 - d ? (p = (p - 1) / d, p * p + p + p + 1) : 0, saw = (p, d) => 2 * p - 1 - blep(p, d), pulse = (p, d, w) => saw(p, d) - saw((p + 1 - w) % 1, d);
  // writes one note. f(t, i) returns [left, right]
  const put = (tr, start, dur, f) => { const a = Math.max(0, Math.round(start * SR)), n = Math.min(len - a, Math.round(dur * SR)); for (let i = 0; i < n; i++) { const v = f(i / SR, i); tr[0][a + i] += v[0]; tr[1][a + i] += v[1]; } };
  const svf = () => { let a = 0, b = 0; return (x, f, k) => { const g = Math.tan(Math.PI * Math.min(f, SR * .45) / SR), d = 1 / (1 + g * (g + k)), v = (a + g * (x - b)) * d, w = b + g * v; a = 2 * v - a; b = 2 * w - b; return w; }; };
  const env = (t, dur, a, r) => Math.min(1, t / a) * (t > dur ? Math.exp(-(t - dur) / r) : 1);

  /* ---------- instruments ---------- */
  const kick = (t0, g = 1) => { kicks.push(t0); let p = 0; put(T.drums, t0, .42, t => { p += (46 + 190 * Math.exp(-t * 42) + 40 * Math.exp(-t * 11)) / SR; const v = Math.tanh(Math.sin(p * TAU) * 1.7 * Math.exp(-t * 8.5)) * .82 + noise() * Math.exp(-t * 420) * .22; return [v * g, v * g]; }); };
  const snare = (t0, g = 1, soft) => { const f = svf(), f2 = svf(); let p = 0; put(T.drums, t0, .5, t => { p += (185 + 70 * Math.exp(-t * 60)) / SR; const n = noise(), hi = n - f(n, soft ? 900 : 1500, 1.2), body = Math.sin(p * TAU) * Math.exp(-t * 24) * .55, v = f2(hi, soft ? 5200 : 9500, 1) * (Math.exp(-t * (soft ? 20 : 15)) * .5 + Math.exp(-t * 90) * .35) + body, w = noise() * .05 * Math.exp(-t * 11); return [(v + w) * g, (v - w) * g]; }); };
  const clap = (t0, g = 1) => { const f = svf(), h = svf(); put(T.drums, t0, .4, t => { const e = [0, .011, .021].reduce((s, d) => s + (t >= d ? Math.exp(-(t - d) * 170) : 0), 0) * .6 + (t > .024 ? Math.exp(-(t - .024) * 17) * .55 : 0), n = noise(), v = f(n - h(n, 850, 1.1), 3800, .8) * e, w = noise() * e * .07; return [(v + w) * g * .8, (v - w) * g * .8]; }); };
  const hat = (t0, g = 1, open, pan = .12) => { const f = svf(); put(T.drums, t0, open ? .34 : .09, t => { const n = noise(), v = (n - f(n, 7600, .9)) * Math.exp(-t * (open ? 11 : 62)) * .3 * g; return [v * (1 - pan), v * (1 + pan)]; }); };
  const rim = (t0, g) => put(T.drums, t0, .06, t => { const v = (Math.sin(t * 1720 * TAU) + .6 * Math.sin(t * 2480 * TAU)) * Math.exp(-t * 95) * .24 * g; return [v * .75, v * 1.2]; });
  const crash = (t0, g = 1) => { const f = svf(), h = svf(); put(T.drums, t0, 3.2, t => { const a = noise(), b = noise(), e = Math.exp(-t * 1.5) * .2 * g * Math.min(1, t * 300); return [(a - f(a, 4200, 1)) * e, (b - h(b, 4600, 1)) * e]; }); };
  const riser = (t0, dur) => { const f = svf(), h = svf(); put(T.drums, t0, dur, t => { const k = t / dur, e = k * k * .15; return [f(noise(), 500 + k * k * 8000, .5) * e, h(noise(), 520 + k * k * 8200, .5) * e]; }); };

  const bass = (t0, m, dur, g = 1, kind = 'pluck') => {
    const f = hz(m), d = f / SR, flt = svf(), flt2 = svf(); let p = rnd(), p2 = rnd(), o = 0;
    put(T.bass, t0, dur + .12, t => { p = (p + d * 1.003) % 1; p2 = (p2 + d * .997) % 1; o = (o + d) % 1; const e = env(t, dur, .004, .03), cut = kind == 'sub' ? 240 + 500 * Math.exp(-t * 9) : 220 + 2300 * Math.exp(-t * 11) * g, raw = kind == 'sub' ? Math.sin(o * TAU) * 1.1 + saw(p, d) * .22 : saw(p, d) * .5 + pulse(p2, d, .42) * .3 + Math.sin(o * TAU) * .6, v = Math.tanh(flt2(flt(raw, cut, .75), cut * 1.8, 1) * 1.35) * e * .42 * g; return [v, v]; });
  };
  const pad = (t0, notes, dur, g = 1, bright = 1) => notes.forEach((m, j) => {
    const f = hz(m), voices = Array.from({ length: 5 }, (_, i) => ({ p: rnd(), d: f * 2 ** ((i - 2) * 7.5 / 1200) / SR, pan: .5 + (i - 2) * .2 })), L = svf(), R = svf(), sp = rnd() * 6;
    put(T.pad, t0, dur + 1.6, t => { const e = Math.min(1, t / .5) ** 1.4 * (t > dur ? Math.exp(-(t - dur) * 2.8) : 1), cut = (650 + 900 * bright + 420 * Math.sin(t * .9 + sp)) * Math.min(1, .5 + t * .7); let l = 0, r = 0; for (const v of voices) { v.p = (v.p + v.d) % 1; const x = saw(v.p, v.d); l += x * (1 - v.pan); r += x * v.pan; } return [L(l, cut, 1.1) * e * .042 * g, R(r, cut, 1.1) * e * .042 * g]; });
  });
  // electric piano: two-operator FM with a bell on the attack
  const ep = (t0, m, dur, g = 1) => { const f = hz(m), pan = .5 + (m - 64) / 60; put(T.keys, t0, dur + .5, t => { const e = Math.min(1, t * 260) * Math.exp(-t * (1.05 + f / 900)) * (t > dur ? Math.exp(-(t - dur) * 9) : 1), wob = 1 + .1 * Math.sin(t * 5.1 * TAU), i = (1.5 * Math.exp(-t * 3.2) + .28) * g, v = (Math.sin(TAU * f * t + i * Math.sin(TAU * f * t)) + .22 * Math.exp(-t * 14) * Math.sin(TAU * f * 14 * t)) * e * .15 * g; return [v * (1 - pan * .55) * wob, v * (.45 + pan * .55) * (2 - wob)]; }); };
  const pluck = (t0, m, g = 1, pan = 0, chip) => { const f = hz(m), d = f / SR, F = svf(); let p = 0, p2 = .3; put(T.arp, t0, .42, t => { p = (p + d) % 1; p2 = (p2 + d * 1.004) % 1; const x = chip ? pulse(p, d, .25) * .8 : saw(p, d) * .5 + saw(p2, d) * .5, v = F(x, 350 + 5200 * Math.exp(-t * 13), .7) * Math.min(1, t * 700) * Math.exp(-t * (chip ? 11 : 8)) * .16 * g; return [v * (1 - pan), v * (1 + pan)]; }); };
  let glide = 0; const lead = (t0, m, dur, g = 1, kind) => { const f1 = hz(m), f0 = glide || f1, F = svf(), G = svf(); glide = f1; let p = rnd(), p2 = rnd(), p3 = rnd(); put(T.lead, t0, dur + .3, t => { const f = lerp(f1, f0, Math.exp(-t * 48)) * (1 + .0055 * Math.min(1, Math.max(0, t - .18) * 3.5) * Math.sin(t * 5.4 * TAU)), d = f / SR, e = env(t, dur, .012, .09) * (.78 + .22 * Math.exp(-t * 6)); p = (p + d * 1.004) % 1; p2 = (p2 + d * .996) % 1; p3 = (p3 + d) % 1; if (kind == 'flute') { const v = (Math.sin(p3 * TAU) + .22 * Math.sin(p3 * TAU * 2) + .07 * Math.sin(p3 * TAU * 3) + noise() * .025) * e * .17 * g; return [v, v]; } const a = kind == 'chip' ? pulse(p3, d, .5) * .55 + pulse(p, d, .25) * .35 : saw(p, d) * .6 + pulse(p3, d, .5) * .25, b = kind == 'chip' ? pulse(p3, d, .5) * .55 + pulse(p2, d, .25) * .35 : saw(p2, d) * .6 + pulse(p3, d, .5) * .25, cut = Math.min(9000, f * 3.2 + 1500 * Math.exp(-t * 5) + 500); return [F(a, cut, .8) * e * .15 * g, G(b, cut, .8) * e * .15 * g]; }); };

  /* ---------- arrangement ---------- */
  s.plan.forEach((part, k) => {
    const intro = part == 'intro', outro = part == 'outro', brk = part == 'break', lift = part == 'lift', sings = part == 'lead' || lift, beatOn = !intro && !outro && !brk, set = lift ? s.lift : s.chords, first = k * 4, again = s.plan[k - 1] == part, next = s.plan[k + 1];
    if (beatOn && !again && k) crash(first * bar, .8);
    if ((intro || brk) && next && next != part) riser((first + 2) * bar, bar * 2);
    for (let b = 0; b < 4; b++) {
      const B = (first + b) * 16, t = (first + b) * bar, [root, ...v] = set[b], w = i => at(B + i), fill = b == 3 && beatOn && next != part, human = () => .9 + rnd() * .2;
      if (name == 'neon') {
        pad(t, v, bar, intro && !k ? .8 : 1, brk || lift ? 1.5 : 1);
        if (beatOn) { for (let i = 0; i < 16; i += 4) kick(w(i)); snare(w(4)); snare(w(12)); if (fill) [13, 14, 15].forEach((i, j) => snare(w(i), .45 + j * .2)); for (let i = 0; i < 16; i += 2) hat(w(i), (i % 4 ? .95 : .5) * human(), i % 8 == 6 && !fill); for (let i = 1; i < 16; i += 2) hat(w(i), .28 * human()); } else if (outro && b < 2) for (let i = 0; i < 16; i += 8) kick(w(i), .7);
        if (!brk && !(intro && !k)) for (let i = 0; i < 16; i++) if (beatOn ? i % 4 || i == 0 : i % 2 == 0) bass(w(i), root + (i % 8 == 7 ? 12 : 0) + (i == 14 && b % 2 ? 7 : 0), s16 * .82, (i % 4 == 2 ? 1 : .8) * (beatOn ? 1 : .6)); if (brk) bass(t, root, bar * .95, .8, 'sub');
        const run = [0, 2, 4, 1, 3, 2, 4, 3]; if (!outro || b < 2) for (let i = 0; i < 16; i++) pluck(w(i), v[run[(i + b * 3) % 8]] + 12, (i % 4 ? .5 : .78) * (intro ? .5 + k * .2 : sings ? .55 : .85) * human(), i % 2 ? .45 : -.45);
      } else if (name == 'lounge') {
        const stab = [[0, 5], [6.5, 3], [10, 5]]; if (!outro || b < 3) stab.forEach(([i, l], j) => v.forEach((m, x) => ep(w(Math.floor(i)) + x * .011 + rnd() * .008, m, l * s16, (j ? .72 : .95) * human()))); pad(t, v.slice(1, 4), bar, brk ? .75 : .42, .5);
        if (beatOn) { kick(w(0), .85); kick(w(7), .5); kick(w(10), .72); snare(w(4), .62, true); snare(w(12), .66, true); if (fill) { snare(w(14), .3, true); snare(w(15), .4, true); } for (let i = 0; i < 16; i += 2) hat(w(i) + rnd() * .006, (i % 4 ? .55 : .36) * human(), i == 14 && b % 2); hat(w(5), .16); hat(w(13), .18); rim(w(3), b % 2 ? .5 : 0); rim(w(11), .45); }
        if (!intro) { bass(w(0), root, s16 * 5, .95, 'sub'); if (!brk) { bass(w(6), root + 7, s16 * 1.6, .62, 'sub'); bass(w(10), root + 12, s16 * 2.4, .7, 'sub'); bass(w(14), set[(b + 1) % 4][0] + (rnd() < .5 ? 1 : -1), s16 * 1.5, .6, 'sub'); } }
      } else {
        pad(t, v.slice(0, 4), bar, intro ? .7 : .6, brk ? 1.7 : 1.1); if (beatOn || (intro && b > 1)) for (let i = 0; i < 16; i += 4) kick(w(i), intro ? .6 : 1);
        if (beatOn) { clap(w(4)); clap(w(12)); if (fill) [10, 13, 14, 15].forEach((i, j) => clap(w(i), .4 + j * .15)); for (let i = 2; i < 16; i += 4) hat(w(i), .95 * human(), true); for (let i = 0; i < 16; i++) hat(w(i), (i % 2 ? .3 : .42) * human()); [2, 6, 8, 11, 14].forEach(i => v.slice(0, 4).forEach(m => pluck(w(i), m, .62 * human(), (m % 3 - 1) * .4))); }
        if (!brk) (beatOn ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 6]).forEach(i => bass(w(i), root + ([3, 11].includes(i) ? 12 : i == 14 ? 7 : 0), s16 * (i % 4 == 2 ? 1.5 : .85), beatOn ? .95 : .6)); else bass(t, root, bar * .9, .75, 'sub');
        if (!outro) for (let i = 0; i < 16; i++) if ((i * 5) % 16 < (sings ? 9 : 12)) pluck(w(i), v[(i * 2 + b) % 5] + 12, (sings ? .42 : .7) * human(), i % 2 ? .5 : -.5, true);
      }
      if (sings) for (const [i, m, l] of (lift ? s.high : s.melody)[b]) { if (m == 78) glide = 0; lead(w(i), m, l * s16 * .93, 1, { lounge: 'flute', highscore: 'chip' }[name]); }
      if (brk || (outro && !b)) for (const [i, m, l] of s.melody[b]) ep(w(i), m, l * s16, .8);
    }
  });

  /* ---------- mix ---------- */
  const duck = new Float32Array(len).fill(1), depth = name == 'lounge' ? .22 : .5; for (const k of kicks) for (let i = 0, a = Math.round(k * SR), n = beat * .9 * SR; i < n && a + i < len; i++) duck[a + i] = Math.min(duck[a + i], 1 - depth * Math.min(1, i / 130) * (1 - i / n) ** 2);
  const mix = track(), room = track(), echo = track(), level = { neon: { drums: .72, bass: .62, pad: 1.35, keys: 2.6, arp: 2.5, lead: 2 }, lounge: { drums: .95, bass: .5, pad: 1.5, keys: 1.7, arp: 0, lead: 1.35 }, highscore: { drums: .66, bass: .55, pad: 1.3, keys: 2.6, arp: 1.5, lead: 1.5 } }[name], wet = { drums: .055, bass: 0, pad: .32, keys: .26, arp: .24, lead: .3 }, dly = { arp: .3, lead: .26, keys: name == 'lounge' ? .14 : .22 }, pump = { bass: .9, pad: 1, arp: .5, keys: .4 };
  for (const n in T) for (const c of [0, 1]) for (let i = 0, x = T[n][c]; i < len; i++) { const v = x[i] * level[n] * (pump[n] ? 1 - (1 - duck[i]) * pump[n] : 1); mix[c][i] += v; room[c][i] += v * wet[n]; if (dly[n]) echo[c][i] += v * dly[n]; }
  { // ping-pong delay, three sixteenths, darker on every repeat
    const n = Math.round(beat * .75 * SR); let a = 0, b = 0; for (let i = n; i < len; i++) { a += (echo[1][i - n] - a) * .38; b += (echo[0][i - n] - b) * .38; echo[0][i] += a * .46; echo[1][i] += b * .46; mix[0][i] += a * .75; mix[1][i] += b * .75; room[0][i] += a * .2; room[1][i] += b * .2; }
  }
  { // reverb: eight damped delay lines feeding each other
    const D = [1557, 1787, 2017, 2251, 2549, 2851, 3169, 3491], B = D.map(d => new Float32Array(d)), I = D.map(() => 0), Z = D.map(() => 0), y = new Float64Array(8), g = D.map(d => 10 ** (-3 * d / SR / (name == 'highscore' ? 1.7 : 2.6))), pre = Math.round(.021 * SR), h = [0, 0];
    for (let i = pre; i < len; i++) { let sum = 0; for (let j = 0; j < 8; j++) { const o = B[j][I[j]]; Z[j] += (o - Z[j]) * .42; y[j] = Z[j] * g[j]; sum += y[j]; } sum /= 4; const l = room[0][i - pre], r = room[1][i - pre]; for (let j = 0; j < 8; j++) { B[j][I[j]] = y[j] - sum + (j % 2 ? r : l); if (++I[j] == D[j]) I[j] = 0; } const L = y[0] + y[2] - y[4] + y[6], R = y[1] - y[3] + y[5] + y[7]; h[0] += (L - h[0]) * .02; h[1] += (R - h[1]) * .02; mix[0][i] += (L - h[0]) * .6; mix[1][i] += (R - h[1]) * .6; }
  }
  if (name == 'lounge') { const f = svf(), h = svf(); for (let i = 0; i < len; i++) { const hiss = f(noise(), 3500, 1) * .0035; mix[0][i] += hiss; mix[1][i] += h(noise(), 3500, 1) * .0035; if (rnd() < .00009) { const g = rnd() * .05, c = rnd() < .5 ? 0 : 1; for (let j = 0; j < 40 && i + j < len; j++) mix[c][i + j] += noise() * g * Math.exp(-j / 9); } } }
  // master: remove rumble, glue with a slow compressor, warm up, then set the loudness
  let e = 0; const hp = [0, 0], hx = [0, 0], fadeAt = (bars * bar + 1.5) * SR; for (let i = 0; i < len; i++) { for (const c of [0, 1]) { const x = mix[c][i]; hp[c] = .9968 * (hp[c] + x - hx[c]); hx[c] = x; mix[c][i] = hp[c]; } const p = (hp[0] ** 2 + hp[1] ** 2) / 2; e += (p - e) * (p > e ? .0022 : .00009); const over = Math.max(0, 10 * Math.log10(e + 1e-9) + 17), g = 10 ** (-over * .45 / 20) * Math.min(1, i / 400) * (i > fadeAt ? Math.max(0, 1 - (i - fadeAt) / (len - fadeAt)) ** 2 : 1); mix[0][i] *= g; mix[1][i] *= g; }
  let sum = 0; for (const c of mix) for (const v of c) sum += v * v; const gain = 10 ** (-14.5 / 20) / Math.sqrt(sum / len / 2); let peak = 0; for (const c of mix) for (let i = 0; i < len; i++) { const x = c[i] * gain, a = Math.abs(x); c[i] = a < .6 ? x : Math.sign(x) * (.6 + .34 * Math.tanh((a - .6) / .34)); peak = Math.max(peak, Math.abs(c[i])); }
  return { pcm: mix, stems: Object.fromEntries(Object.entries(T).map(([n, x]) => { let r = 0; for (const v of x[0]) r += (v * level[n]) ** 2; return [n, Math.sqrt(r / len).toFixed(3)]; })), peak, seconds: len / SR };
}

if (!isMainThread) { const r = compose(workerData); parentPort.postMessage({ ...r, pcm: r.pcm.map(c => c.buffer) }, r.pcm.map(c => c.buffer)); }
else (async () => {
  const http = require('http'), { spawn } = require('child_process'), names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SONGS), done = {};
  await Promise.all(names.map(n => new Promise((ok, no) => new Worker(__filename, { workerData: n }).on('message', r => { done[n] = r; console.log(n, r.seconds.toFixed(0) + ' s, peak ' + r.peak.toFixed(2) + ', levels ' + JSON.stringify(r.stems)); ok(); }).on('error', no))));
  if (process.env.PCM) for (const n of names) done[n].pcm.forEach((b, c) => fs.writeFileSync(path.join(process.env.PCM, n + c + '.f32'), Buffer.from(b)));
  // the page below encodes to AAC and sends the file back
  const page = `<script>(async()=>{for(const n of ${JSON.stringify(names)}){const ch=await Promise.all([0,1].map(async c=>new Float32Array(await(await fetch('/pcm/'+n+c)).arrayBuffer()))),parts=[],enc=new AudioEncoder({output:c=>{const b=new Uint8Array(c.byteLength);c.copyTo(b);parts.push(b)},error:e=>fetch('/fail',{method:'POST',body:String(e)})});enc.configure({codec:'mp4a.40.2',aac:{format:'adts'},sampleRate:${SR},numberOfChannels:2,bitrate:128000});for(let i=0,N=4410;i<ch[0].length;i+=N){const k=Math.min(N,ch[0].length-i),d=new Float32Array(k*2);d.set(ch[0].subarray(i,i+k));d.set(ch[1].subarray(i,i+k),k);const a=new AudioData({format:'f32-planar',sampleRate:${SR},numberOfFrames:k,numberOfChannels:2,timestamp:i/${SR}*1e6,data:d});enc.encode(a);a.close()}await enc.flush();await fetch('/save/'+n,{method:'POST',body:new Blob(parts)})}fetch('/done',{method:'POST'})})().catch(e=>fetch('/fail',{method:'POST',body:String(e)}))</script>`;
  const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p)); if (!chrome) throw new Error('Chrome not found. Set CHROME to its path.');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'arcadium-')); let child;
  const error = await new Promise(end => { const srv = http.createServer(async (q, a) => { const pcm = q.url.match(/^\/pcm\/(\w+)([01])$/), save = q.url.match(/^\/save\/(\w+)$/); if (pcm && done[pcm[1]]) return a.end(Buffer.from(done[pcm[1]].pcm[pcm[2]])); if (q.method == 'POST') { const body = []; for await (const c of q) body.push(c); if (save && done[save[1]]) { const f = path.join(out, save[1] + '.aac'); fs.writeFileSync(f, Buffer.concat(body)); console.log('saved', f, (fs.statSync(f).size / 1e6).toFixed(1) + ' MB'); } a.end(); if (q.url == '/done') end(); if (q.url == '/fail') end(Buffer.concat(body).toString()); return; } a.setHeader('content-type', 'text/html'); a.end(page); }).listen(0, '127.0.0.1', () => { child = spawn(chrome, ['--headless=new', '--user-data-dir=' + profile, '--no-first-run', '--remote-debugging-port=0', 'http://127.0.0.1:' + srv.address().port], { stdio: 'ignore' }); }); setTimeout(() => end('Encoding took too long'), 90000).unref(); });
  child.kill(); setTimeout(() => { try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { } process.exit(error ? 1 : 0); }, 800); if (error) console.error(error);
})();
