/* The engine sound, worked out sample by sample on the audio thread. Nothing here is a plain musical tone.
   Each cylinder fires its own puff of exhaust, never twice the same. The puffs travel through pipes that ring at fixed
   notes, like a real exhaust, so the sound changes character with revs instead of only sliding in pitch.
   sound/engine.js chooses the vehicle and drives the revs. */
const TAU = Math.PI * 2, clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v;

// one puff of exhaust and what follows it, worked out once: PUFF over 16 steps of its own length, REST over the first .3 of a turn
const PUFF = Float32Array.from({ length: 1026 }, (_, i) => { const u = i / 64; return u * Math.exp(1 - u); }), REST = Float32Array.from({ length: 1026 }, (_, i) => Math.exp(-i * .3 / 1024 * 13));

// a pipe with an open end: the pressure wave comes back upside down and a little duller each time
class Pipe {
  constructor(seconds, back, dull) { this.n = Math.max(2, Math.round(seconds * sampleRate)); this.b = new Float32Array(this.n); this.i = 0; this.back = back; this.dull = dull; this.lp = 0; }
  run(x) { const old = this.b[this.i]; this.lp += (old - this.lp) * this.dull; const y = x - this.lp * this.back; this.b[this.i] = y; if (++this.i == this.n) this.i = 0; return y; }
}
// a resonance (band-pass filter) whose note can move while it runs
class Ring {
  constructor(f, q) { this.a = this.c = this.low = 0; this.k = 1 / q; this.tune(f); }
  tune(f) { this.g = Math.tan(Math.PI * Math.min(f, sampleRate * .45) / sampleRate); this.d = 1 / (1 + this.g * (this.g + this.k)); }
  run(x) { const v = (this.a + this.g * (x - this.c)) * this.d, w = this.c + this.g * v; this.a = 2 * v - this.a; this.c = 2 * w - this.c; this.low = w; return v * this.k; }
}

registerProcessor('engine', class extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm', 'load', 'speed', 'skid', 'wet', 'gain'].map(name => ({ name, defaultValue: 0, minValue: 0, maxValue: name == 'rpm' ? 20000 : 1.5, automationRate: 'k-rate' })); }
  constructor(o) { super(); this.set(o.processorOptions); this.port.onmessage = e => { const m = e.data; if (m.fire) this.set(m); else if (m.bang) { this.bang = Math.max(this.bang, m.bang); this.pop = Math.max(this.pop, m.bang * 1.4); } else if (m.shift) this.clunk = m.shift; else if (m.key) { this.key = m.key; this.flare = 0; } }; }
  set(p) {
    this.p = p; this.key = this.flare = this.bang = this.thud = this.clunk = this.beat = this.limit = this.crank = 0; this.crack = new Ring(2300, .7); this.turn = 0; this.rpm = 0; this.load = 0; this.was = 0; this.boost = 0; this.valve = 0; this.pop = 0; this.popAt = 0; this.over = 0; this.sway = 0; this.sway2 = 0; this.gust = 0; this.quiet = 0; this.spin = 0; this.whine = 0;
    this.cyl = p.fire.map((at, i) => ({ at: at / 720, bank: p.bank ? p.bank[i] : 0, ph: 0, amp: 1, slip: 0, own: 1 + (Math.random() - .5) * p.rough })); // own: no two cylinders are built exactly alike
    this.banks = [0, 1].slice(0, p.bank ? 2 : 1).map(b => ({ head: new Pipe(p.pipe[0] * (1 + b * .07), .62, .5), tail: new Pipe(p.pipe[1] * (1 + b * .045), .5, .32), x: 0 }));
    this.body = p.body.map(([f, q, gain]) => ({ r: new Ring(f, q), gain })); this.intake = new Ring(p.intake, 1.6); this.tick = new Ring(3600, 1.2); this.hiss = new Ring(5200, .8);
    this.windL = new Ring(500, .6); this.windR = new Ring(520, .6); this.tyre = new Ring(170, .9); this.spray = new Ring(3400, .7); this.screech = [new Ring(980, 14), new Ring(1430, 18), new Ring(2250, 12)]; this.hp = this.hx = this.soft = this.brown = 0; this.echo = new Float32Array(4096); this.e = 0;
  }
  process(_, [out, road], q) {
    const L = out[0], R = out[1] || L, A = road[0], B = road[1] || A, wet = q.wet[0], p = this.p, gain = q.gain[0], sr = sampleRate;
    if (gain < .0005) { if (++this.quiet > 40) { for (const c of [L, R, A, B]) c.fill(0); return true; } } else this.quiet = 0; // costs nothing while the game is paused
    const revs0 = this.rpm / p.red, rand = () => Math.random() * 2 - 1, block = L.length / sr;
    this.sway += (rand() * 1.6 - this.sway) * block * 2.2; this.sway2 += (rand() * 5 - this.sway2) * block * 9; this.gust += (rand() * 5 - this.gust) * block * 1.4;
    const idle = clamp(1 - (q.rpm[0] - p.idle) / (p.idle * 1.2), 0, 1), hunt = 1 + this.sway * .02 + this.sway2 * (.0025 + idle * p.lope), load = q.load[0], speed = q.speed[0], skid = q.skid[0];
    // the key: the starter motor turns the engine slowly, then it catches and races for a moment
    const start = this.key > 0; if (start) { this.key = load > .5 ? 0 : this.key - block; if (this.key <= 0) { this.key = 0; this.flare = 1; } } this.flare *= 1 - block * 2.6;
    // the limiter: at the red line the spark is cut again and again
    const over = load > .5 && q.rpm[0] > p.red * 1.005; this.limit = over ? (this.limit + block * 15) % 1 : 0; const spark = start ? .04 : this.limit > .55 ? 1 - p.limit * .85 : 1;
    const goal = start ? 240 * (1 + .25 * Math.sin(this.crank * TAU)) : q.rpm[0] * hunt * (1 + this.flare * .9);
    if (this.was > .5 && load < .25 && this.rpm > p.red * .45) { this.over = p.pops ? .5 + revs0 : 0; this.valve = this.boost; } this.was = load; this.over -= block; // throttle shut at high revs: crackles, and the turbo lets go
    this.boost += ((p.turbo || p.blow ? load * clamp(this.rpm / p.red * 1.5 - .3, 0, 1) : 0) - this.boost) * block * (load > .5 ? 2.6 : 7);
    this.windL.tune(260 + speed * 900 + this.gust * 90); this.windR.tune(280 + speed * 860 - this.gust * 80); this.screech.forEach((r, i) => r.tune([980, 1430, 2250][i] * (1 + this.sway * .05 + this.sway2 * .012)));
    const revs = clamp(this.rpm / p.red, 0, 1.1), open = (.3 + load * .7) * spark, bite = p.bite * (.35 + load * .65) * (.5 + revs * .5), trim = p.level * (.45 + .55 * Math.min(1, revs * 2.4)), sharp = .0065 + .014 * (1 - revs);
    for (let i = 0; i < L.length; i++) {
      this.rpm += (goal - this.rpm) * 28 / sr; this.load += (open - this.load) * 60 / sr; this.turn += this.rpm / 120 / sr; if (this.turn >= 1) this.turn -= 1;
      const n = rand(); let suck = 0, clack = 0; for (const b of this.banks) b.x = 0;
      for (const c of this.cyl) {
        let ph = this.turn + c.at + c.slip; if (ph >= 1) ph -= 1; else if (ph < 0) ph += 1;
        if (ph < c.ph - .5) { c.amp = c.own * (1 + (Math.random() - .5) * (.16 + p.rough * .8 + idle * .35)); c.slip = (Math.random() - .5) * .004 * (1 + idle * 2); } c.ph = ph; // a new firing: strength and timing vary a little every time
        if (ph < .3) { const u = ph / sharp, puff = u < 16 ? PUFF[u * 64 | 0] : 0, rest = REST[ph * 3413.3 | 0] * (u < 1 ? u : 1); this.banks[c.bank].x += (puff * (1 + n * bite) + rest * (.3 + n * bite * .35)) * c.amp * this.load; if (ph < .012) clack += 1; }
        else if (ph > .5 && ph < .75) { const k = (ph - .5) * 4; suck += 4 * k * (1 - k); }
      }
      if (this.over > 0 && --this.popAt < 0) { this.popAt = sr * (.018 + Math.random() * .11); this.pop = Math.max(this.pop, Math.random() < .75 ? .25 + Math.random() * .6 : 0); } if (this.pop > .001) { this.banks[0].x += this.pop * (1 + rand() * 1.4); this.pop *= 1 - 260 / sr; }
      let x = 0; for (const b of this.banks) x += b.tail.run(b.head.run(b.x)); x /= Math.sqrt(this.cyl.length) * .8;
      this.hp = .9965 * (this.hp + x - this.hx); const flow = this.hp + (x - this.hx) * p.edge; this.hx = x; let v = flow * p.raw; for (const b of this.body) v += b.r.run(flow) * b.gain; // the pipes' own fixed notes
      const drive = 1.1 + this.load * p.grit; v = Math.tanh(v * drive) / Math.sqrt(drive); this.soft += (v - this.soft) * Math.min(1, p.open * (.7 + this.load * .7)); v = this.soft * trim;
      v += this.intake.run((suck * .5 + n * suck) * this.load) * p.breath * (.3 + revs * .9) + this.tick.run(rand() * (clack + .05)) * p.tick * (.35 + revs * .65);
      if (this.bang > .002) { this.thud += (n - this.thud) * .05; v += Math.tanh((this.crack.run(n) * 1.5 + this.thud * 9) * this.bang) * .75; this.bang *= 1 - 26 / sr; } // the bang itself: a crack and a push of air
      if (this.clunk > .002) { this.beat += 74 / sr; v += (Math.sin(this.beat * TAU) * .22 + this.tick.low * .2) * this.clunk * (1 - .5 * revs); this.clunk *= 1 - 34 / sr; } else this.beat = 0; // the gear falls into place
      if (start) { this.crank += 5.2 / sr; this.spin += 610 / sr; this.spin -= Math.floor(this.spin); v += (this.spin - .5 + n * .35) * (.11 + .07 * Math.sin(this.crank * TAU)); }
      if (p.blow) { this.spin += this.rpm / 60 * 11 / sr; this.spin -= Math.floor(this.spin); const a = this.spin * TAU; v += (Math.sin(a) + .45 * Math.sin(a * 2 + n * .3)) * (.006 + load * .05) * revs * p.blow; if (this.valve > .01) { v += this.hiss.low * 1.7 * this.valve * (Math.sin(this.valve * 60) > 0 ? 1 : .15); this.hiss.run(rand()); this.valve *= 1 - 7 / sr; } } // tied to the revs; let go, it flutters
      if (p.whine) { this.whine += this.rpm / 60 * p.whine / sr; this.whine -= Math.floor(this.whine); v += Math.sin(this.whine * TAU + n * .35) * (.004 + load * .011) * revs * revs; }
      if (p.turbo) { this.spin += (2400 + this.boost * 6200) / sr; this.spin -= Math.floor(this.spin); v += (Math.sin(this.spin * TAU + n * .5) * .012 + this.hiss.run(rand()) * .16) * this.boost * p.turbo; if (this.valve > .01) { v += this.hiss.low * 1.6 * this.valve; this.hiss.run(rand()); this.valve *= 1 - 9 / sr; } }
      this.brown += (rand() - this.brown) * .06; const rumble = this.tyre.run(this.brown * 3.2) * Math.min(1, speed * 2.2) * .34, air = speed * speed * .5, hiss = wet > .02 ? this.spray.run(rand()) * wet * Math.min(1, speed * 1.3) * (.34 + .1 * this.sway) : 0; // water thrown up by the tires
      let slide = 0; if (skid > .01) { const s = rand() * (.6 + .4 * Math.sin(this.turn * TAU * 3)); for (const r of this.screech) slide += r.run(s); slide *= skid * .85; }
      // a short slap from the road on each side gives the sound width without a second engine
      const E = this.echo, at = this.e; E[at] = v; this.e = (at + 1) & 4095; const l = E[(at - (sr * .0113 | 0)) & 4095], r = E[(at - (sr * .0171 | 0)) & 4095];
      L[i] = (v * .5 + l * .17) * gain; R[i] = (v * .5 + r * .17) * gain; A[i] = (rumble + hiss + this.windL.run(rand()) * air + slide) * gain; B[i] = (rumble + hiss * .9 + this.windR.run(rand()) * air + slide * .85) * gain;
    }
    return true;
  }
});
