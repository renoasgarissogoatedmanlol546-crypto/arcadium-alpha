/* Six separate directions, one per rarity. Each is a GSAP timeline that moves the pack, card, camera, lights,
   particles and lens together and fires every sound at its exact moment. The reward is fixed before any of this runs. */
const late = { immediateRender: false }, PI = Math.PI;

// Where everything ends up. Skipping jumps straight here.
export const SHOW = { card: { x: 0, y: .42, z: 0, rx: 0, ry: 0, rz: 0, s: 1, float: 1 }, cam: { x: 0, y: .3, z: 6.9, tx: 0, ty: -.12, tz: 0, fov: 35, roll: 0, track: 0, drift: 1 } };

function toolkit(d) {
  const { t, P, C, cam, light, env, fx, part, snd, emit, parts } = d, at = (sec, fn) => t.call(fn, null, sec);
  const to = (o, vars, sec) => t.to(o, vars, sec), from = (o, a, b, sec) => t.fromTo(o, a, { ...late, ...b }, sec);
  const k = {
    at, to, from,
    // A: darkness lifts, the place appears
    open(rate = 1) { at(.02, () => { snd.atmosphere(); snd.enter(); }); to(env, { dim: 1, duration: 1.4, ease: 'power2.out' }, .1); to(light, { key: 1, rim: 1, fill: 1, duration: 1.3, ease: 'power2.out' }, .15); to(fx, { vignette: d.cfg.post.vignette, edge: d.cfg.post.edge * .55, duration: 1.2 }, .1); to(d.dust, { rate, duration: 1 }, .1); },
    // B: shaking that grows, with knocks that come faster and faster
    charge(start, dur, { shake = 1, seam = .7, core = .8, knock, squash = .035, cone = 0 } = {}) {
      at(start, () => snd.charge(dur)); from(P, { shake: .06 }, { shake, duration: dur, ease: 'power2.in' }, start); to(P, { seam, core, duration: dur, ease: 'power2.in' }, start); to(light, { inner: .7, rim: 1.7, key: .45, fill: .5, duration: dur, ease: 'power1.in' }, start); to(env, { energy: .85, cone, duration: dur, ease: 'power2.in' }, start); to(fx, { edge: d.cfg.post.edge * 1.25, split: .22, duration: dur, ease: 'power2.in' }, start);
      for (let q = 0, i = 0; q < dur - .06; i++) { const p = q / dur, sec = start + q; at(sec, () => { snd.knock(p); emit('sparks', 3 + p * 9, { at: [P.x, P.y + .5 * P.s, .25], speed: .35 + p * .4, wide: 1, tall: 1 }); cam.shake = Math.max(cam.shake, .12 + p * .3); knock?.(i, p); }); from(P, { squash: squash * (.5 + p) }, { squash: 0, duration: .26, ease: 'arcSpring' }, sec); q += .44 - p * .34; }
    },
    // one flash of light with a lens kick
    impact(sec, { flash = .8, shock = 1, shake = .8, split = .9, bloom = 1.7, dur = .8 } = {}) { from(fx, { flash }, { flash: 0, duration: dur * .8, ease: 'power2.out' }, sec); if (shock) from(fx, { shock: .02 }, { shock: 1, duration: dur * 1.2, ease: 'power2.out' }, sec); from(fx, { split }, { split: 0, duration: dur, ease: 'power2.out' }, sec); from(fx, { bloom: d.cfg.post.bloom * bloom }, { bloom: d.cfg.post.bloom, duration: dur * 1.3, ease: 'power2.out' }, sec); at(sec, () => { cam.shake = Math.max(cam.shake, shake); }); },
    // the light inside dies down once the pack is empty
    empty(sec, dur = .7) { to(P, { core: 0, shake: 0, duration: dur, ease: 'power2.out' }, sec); to(env, { cone: 0, duration: dur * 1.3, ease: 'power2.in' }, sec); to(light, { inner: 0, duration: dur }, sec); },
    // spins the card, with one tick per half turn
    spin(sec, dur, half, ease = 'power2.inOut', axis = 'ry') { const a = C, base = PI; t.fromTo(a, { [axis]: axis == 'ry' ? base + half * PI : -half * PI }, { [axis]: axis == 'ry' ? base : 0, duration: dur, ease, ...late }, sec); for (let i = 1; i <= half; i++) at(sec + dur * (.1 + .8 * i / (half + 1)), () => snd.turn(i / half)); },
    // F: card faces the player, lights settle
    settle(sec, dur = .9) { to(C, { ...SHOW.card, duration: dur, ease: 'arcSoft' }, sec); to(cam, { ...SHOW.cam, duration: dur * 1.25, ease: 'power2.inOut' }, sec); to(light, { key: 1.05, rim: 1.15, fill: 1, inner: 0, duration: dur }, sec); to(env, { energy: .38, duration: dur * 1.5 }, sec); to(fx, { edge: d.cfg.post.edge, duration: dur }, sec); },
    shine(sec, power = 1.4, dur = 1) { t.fromTo(d.cardShine.uSweep, { value: -.3 }, { value: 1.7, duration: dur, ease: 'power1.inOut', ...late }, sec); t.fromTo(d.cardShine.uShine, { value: power }, { value: power * .5, duration: dur, ...late }, sec); },
    glint(sec, dur = .9) { t.fromTo(d.packShine.uSweep, { value: -.3 }, { value: 1.7, duration: dur, ease: 'power1.inOut', ...late }, sec); t.set(d.packShine.uShine, { value: 1.1 }, sec); },
    // the front of the card arrives: flash, sound, particles, all on one frame
    reveal(sec, fn, o = {}) { k.impact(sec, { flash: .55, shake: .4, ...o }); at(sec, () => { snd.reveal(); fn(); }); k.shine(sec + .12); },
    hidePack(sec) { at(sec, () => { P.s = 0; }); },
  };
  return k;
}

/* ● Common: calm studio, one clean tear, one turn of the card. */
function common(d) {
  const k = toolkit(d), { t, P, C, cam, env, snd, emit, part } = d, T0 = 2.35, strip = part('strip');
  k.open(); k.from(cam, { x: 0, y: .7, z: 8.4, ty: -.2 }, { x: .5, y: .35, z: 7.2, ty: 0, duration: 2.3, ease: 'power2.inOut' }, 0);
  k.from(P, { y: 3.8, ry: -.7, s: 1 }, { y: -.05, ry: .18, duration: 1, ease: 'arcSoft' }, .15); k.at(.62, () => { snd.land(); emit('puff', 12, { at: [0, -1.6, .3] }); }); k.to(P, { breathe: 1, duration: .4 }, 1.1); k.glint(.95);
  k.charge(1.3, 1, { shake: .35, seam: .35, core: .32, squash: .018 });
  k.at(T0 - .02, () => snd.tear(.5)); k.to(P, { shake: 0, breathe: 0, ry: 0, duration: .3 }, T0); // the strip peels from left to right
  k.to(strip, { rz: -.5, x: .1, y: .16, duration: .45, ease: 'power1.in' }, T0).to(strip, { ry: 1.1, duration: .5, ease: 'power1.in' }, T0); k.to(strip, { x: 3.4, y: -2.6, z: 1.2, rz: -3.4, rx: 2.2, duration: .95, ease: 'power2.in' }, T0 + .45); k.to(strip, { s: 0, duration: .01 }, T0 + 1.4);
  k.at(T0 + .42, () => { snd.burst(); emit('puff', d.cfg.burst * .6, { at: [0, 1.1, .2], dir: [0, .8, .2] }); emit('sparks', d.cfg.burst * .5, { at: [0, 1.1, .1], speed: .5, dir: [0, .8, 0], wide: .8 }); }); k.impact(T0 + .42, { flash: .16, shock: 0, shake: .22, split: .2, bloom: 1.3 }); k.to(env, { cone: .4, duration: .25 }, T0 + .4);
  const E = T0 + .75; k.at(E, () => { snd.emerge(); C.s = .86; }); t.fromTo(C, { y: -.05, z: 0, ry: PI }, { y: 2.15, duration: .85, ease: 'power2.out', ...late }, E); k.to(cam, { x: 0, y: .8, z: 7, track: .45, duration: .9, ease: 'power2.inOut' }, E); k.empty(E + .5);
  k.to(P, { y: -4.6, rx: .5, duration: .85, ease: 'power2.in' }, E + .62); k.to(C, { y: .42, z: .8, s: 1, duration: .75, ease: 'power2.inOut' }, E + .8); k.hidePack(E + 1.5);
  const R = E + 1.75; k.at(R - .22, () => snd.flip()); t.to(C, { ry: 0, duration: .55, ease: 'power2.inOut' }, R - .3); k.reveal(R, () => emit('puff', 14, { at: [0, .4, .4] }), { flash: .12, shock: 0, shake: .12, split: .1, bloom: 1.25 }); k.settle(R + .25, .8);
  return R + 1.1;
}

/* ◆ Uncommon: a living forest. The pack twirls in, bounces, and the top springs open both ways in a gust of leaves. */
function uncommon(d) {
  const k = toolkit(d), { t, P, C, cam, env, snd, emit, part } = d, T0 = 2.75, l = part('strip_l'), r = part('strip_r');
  k.open(1.2); k.from(cam, { x: -2.6, y: 0, z: 7.8, tx: -.5 }, { x: 0, y: .3, z: 7, tx: 0, duration: 1.9, ease: 'power3.out' }, 0);
  k.from(P, { x: -5, y: -.6, ry: -7.4, rz: .5, s: .85 }, { x: 0, y: 0, ry: 0, rz: 0, s: 1, duration: 1.35, ease: 'arcSoft' }, .15); k.at(.3, () => emit('petals', 24, { at: [-3, -.4, 0], dir: [1, .2, 0] })); k.at(1.05, () => snd.land()); k.glint(1.05);
  k.charge(1.45, 1.25, { shake: .65, seam: .6, core: .55, squash: .07, knock: i => emit('petals', 5, { at: [(i % 2 ? 1 : -1) * .7, 1.1, .2], speed: .5, dir: [0, 1, 0] }) }); [0, .42, .8].forEach((q, i) => k.from(P, { y: .22 + i * .1 }, { y: 0, duration: .36, ease: 'arcSpring' }, 1.5 + q));
  k.from(P, { squash: .16 }, { squash: 0, duration: .5, ease: 'arcSpring' }, T0); k.at(T0, () => { snd.tear(.22); snd.burst(); emit('petals', d.cfg.burst, { at: [0, 1.1, .1], dir: [0, 1, .15], wide: .7 }); emit('sparks', d.cfg.burst * .6, { at: [0, 1.1, .1], speed: .8, dir: [0, 1, 0], wide: .6 }); }); k.impact(T0, { flash: .4, shake: .5, shock: 1 }); k.to(P, { shake: 0, duration: .1 }, T0); k.to(env, { cone: .85, duration: .15 }, T0);
  for (const [s, p] of [[-1, l], [1, r]]) { k.to(p, { x: s * 1.9, rz: -s * 3.6, ry: s * 1.4, z: .9, duration: 1.2, ease: 'power1.out' }, T0); k.to(p, { y: .9, duration: .36, ease: 'power2.out' }, T0).to(p, { y: -4, duration: .9, ease: 'power2.in' }, T0 + .36); k.to(p, { s: 0, duration: .01 }, T0 + 1.26); }
  const E = T0 + .32; k.at(E, () => { snd.emerge(); C.s = .86; emit('helix', 46, { at: [0, .9, 0] }); }); t.fromTo(C, { y: 0, z: 0 }, { y: 2.5, duration: .75, ease: 'power3.out', ...late }, E); t.fromTo(C, { rz: 0 }, { rz: .3, duration: .7, ease: 'power2.out', ...late }, E); k.to(cam, { y: 1.1, z: 7.4, track: .6, duration: .8, ease: 'power2.out' }, E); k.empty(E + .55);
  k.to(P, { y: -4.8, rz: -.4, ry: 1.4, duration: .85, ease: 'power2.in' }, E + .55); k.hidePack(E + 1.45); k.to(C, { y: .42, z: 1, rz: 0, s: 1, duration: 1, ease: 'arcSoft' }, E + .75); k.spin(E + .1, 1.7, 2, 'power2.out');
  const R = E + 2.15; k.at(R - .24, () => snd.flip()); t.to(C, { ry: 0, duration: .5, ease: 'power3.inOut' }, R - .3); k.reveal(R, () => { emit('petals', d.cfg.burst * .7, { at: [0, .4, .2] }); emit('rings', 1, { at: [0, .4, -.3] }); }, { flash: .3, shake: .25, bloom: 1.5 }); k.to(env, { wheel: .32, duration: .4 }, R); k.settle(R + .3);
  return R + 1.25;
}

/* ▲ Rare: frozen. The camera circles while a crack climbs the pack, then two halves open like doors and the card glides out toward you. */
function rare(d) {
  const k = toolkit(d), { t, P, C, cam, light, env, snd, emit, part } = d, T0 = 3.45, l = part('door_l'), r = part('door_r');
  k.open(1.3); k.from(cam, { x: 4.6, y: -1.2, z: 6.4, ty: -.6 }, { x: -1.7, y: .5, z: 6.9, ty: 0, duration: 3.1, ease: 'power1.inOut' }, 0); k.from(light, { angle: -1 }, { angle: .8, duration: 3.3, ease: 'none' }, 0);
  k.from(P, { y: -5.2, ry: 1.2, s: 1 }, { y: 0, ry: -.15, duration: 1.7, ease: 'power3.out' }, .1); k.at(.35, () => emit('snow', 60)); k.glint(1.2, 1.2);
  k.charge(1.75, 1.55, { shake: .5, seam: .2, core: .95, squash: .02, knock: (i, p) => { snd.ice(2 + p * 5); emit('shards', 3 + p * 8, { at: [0, -1.1 + p * 2.3, .35], speed: .4, dir: [0, 0, .8] }); } });
  [[.35, .012], [.75, .03], [1.1, .06], [1.4, .1]].forEach(([q, g]) => { k.to(l, { x: -g, duration: .1, ease: 'power3.out' }, 1.75 + q); k.to(r, { x: g, duration: .1, ease: 'power3.out' }, 1.75 + q); });
  k.to(cam, { x: 0, y: .15, z: 5.6, duration: .5, ease: 'power3.in' }, T0 - .5); k.to(P, { ry: 0, shake: 0, duration: .25 }, T0 - .2); // hold, then open
  k.at(T0, () => { snd.ice(18); snd.burst(); emit('shards', d.cfg.burst, { at: [0, 0, .4], dir: [0, 0, .6], wide: .3, tall: 1.4 }); emit('puff', 30, { at: [0, 0, .3], dir: [0, 0, 1] }); }); k.impact(T0, { flash: .6, shake: .65 }); k.from(env, { wheel: 0 }, { wheel: .7, duration: .4 }, T0); k.to(light, { rim: .45, duration: .35 }, T0);
  k.to(l, { ry: -2.15, x: -.3, z: .2, duration: 1.25, ease: 'power3.out' }, T0); k.to(r, { ry: 2.15, x: .3, z: .2, duration: 1.25, ease: 'power3.out' }, T0); k.to(cam, { z: 7.6, duration: 1.2, ease: 'power3.out' }, T0);
  k.at(T0 + .02, () => { C.s = .92; }); const E = T0 + .55; k.at(E, () => snd.emerge()); t.fromTo(C, { y: 0, z: 0 }, { z: 2.3, y: .15, duration: 1.3, ease: 'power2.inOut', ...late }, E); t.fromTo(C, { rx: 0 }, { rx: -.22, duration: .8, ease: 'sine.inOut', yoyo: true, repeat: 1, ...late }, E); k.empty(E + .5, 1); k.to(P, { z: -4.5, y: -.2, duration: 1.4, ease: 'power2.in' }, E + .5); k.to([l, r], { s: 0, duration: .35, ease: 'power2.in' }, E + 1.55); k.hidePack(E + 1.95);
  const R = E + 2.1; // turns over the top edge instead of sideways
  k.at(R - .45, () => snd.turn(.3)); k.at(R - .22, () => snd.flip()); t.fromTo(C, { rx: 0, ry: PI, rz: 0 }, { rx: PI, duration: .72, ease: 'power3.inOut', ...late }, R - .4); k.at(R + .33, () => { C.rx = 0; C.ry = 0; C.rz = PI; }); t.fromTo(C, { rz: PI }, { rz: 0, duration: .55, ease: 'arcSoft', ...late }, R + .34);
  k.reveal(R, () => { snd.ice(12); emit('shards', d.cfg.burst * .8, { at: [0, .3, .6] }); emit('rings', 2, { at: [0, .3, 0] }); }, { flash: .5, shake: .35 }); k.to(env, { wheel: .42, duration: .8 }, R + .1); k.settle(R + .9);
  return R + 1.85;
}

/* ★ Epic: a rift. Three cuts slice the pack apart, everything is pulled inward, and the card is thrown back out. */
function epic(d) {
  const k = toolkit(d), { t, P, C, cam, light, env, fx, snd, emit, part } = d, T0 = 3.2, S = [0, 1, 2, 3, 4, 5, 6].map(i => part('slice_' + i));
  k.open(1.4); k.from(cam, { x: 1.4, y: -1.3, z: 8.6, roll: -.28 }, { x: -.7, y: .2, z: 6.8, roll: .1, duration: 2.9, ease: 'power2.inOut' }, 0);
  k.at(.25, () => emit('inhale', 60, { at: [0, .1, -1] })); k.from(P, { x: .3, y: .5, z: -9, s: .1, ry: 5, rz: 2.4 }, { x: 0, y: 0, z: 0, s: 1, ry: .1, rz: -.08, duration: 1.45, ease: 'power3.out' }, .3); k.at(.95, () => snd.land()); k.to(P, { breathe: 1.4, duration: .5 }, 1.4); k.glint(1.4);
  k.charge(1.75, 1.35, { shake: .85, seam: .5, core: .8, squash: .03, knock: (i, p) => emit('inhale', 8 + p * 12, { at: [0, 0, 0] }) }); k.to(cam, { roll: -.14, x: .5, duration: 1.3, ease: 'sine.inOut' }, 1.8);
  const nx = .482, ny = .876; // the cutting direction built into the model
  [0, .42, .78].forEach((q, i) => { const sec = T0 + q, side = i % 2 ? 1 : -1; k.at(sec, () => { snd.slash(i); emit('sparks', 50, { at: [0, (1 - i) * .7, .3], wide: 1.1, speed: 1.1, g: 0 }); }); k.impact(sec, { flash: .32, shock: 0, shake: .7, split: 1, dur: .35 }); k.to(cam, { roll: side * .16, x: -side * .8, duration: .16, ease: 'power4.out' }, sec); S.forEach((p, j) => { const g = (j - 3) * .11 * (i + 1), slip = (j % 2 ? 1 : -1) * side * .1 * (i + 1); k.to(p, { x: nx * g + ny * slip, y: ny * g - nx * slip, duration: .22, ease: 'power4.out' }, sec); }); });
  k.to(P, { shake: 0, core: 1.1, duration: .2 }, T0 + .8); const V = T0 + 1.25; // pieces spiral into the rift
  k.at(V, () => { snd.implode(1.05); emit('inhale', 150, { at: [0, .1, 0] }); }); S.forEach((p, j) => { const a = j * 1.9; k.to(p, { x: Math.cos(a) * 2.1, y: Math.sin(a) * 1.7, z: -.4 + (j % 3) * .5, rx: a, ry: 2 + j, rz: j - 3, duration: .5, ease: 'power2.out' }, V); k.to(p, { x: 0, y: -p0(p), z: 0, rx: a + 5, ry: 7 + j, s: 0, duration: .52, ease: 'power3.in' }, V + .5 + j * .012); });
  function p0(p) { return p.base.y; } k.to(P, { core: 0, coreSize: .1, duration: .95, ease: 'power3.in' }, V + .1); k.to(env, { dim: .12, energy: 1.5, duration: 1, ease: 'power2.in' }, V); k.to(light, { key: .05, rim: .15, fill: .15, inner: 0, duration: .95, ease: 'power2.in' }, V); k.to(cam, { z: 5.3, x: 0, roll: 0, fov: 44, duration: 1.05, ease: 'power3.in' }, V);
  const B = V + 1.3; k.hidePack(B); k.at(B, () => { snd.burst(); snd.emerge(); C.s = .2; emit('sparks', d.cfg.burst, { at: [0, .1, 0], speed: 1.4, g: 0 }); emit('shards', d.cfg.burst * .5, { at: [0, .1, 0] }); emit('rings', 2, { at: [0, .1, 0] }); }); k.impact(B, { flash: .6, shake: 1.05, dur: 1 }); k.to(env, { dim: 1, energy: 1, wheel: .8, duration: .3 }, B); k.to(light, { key: .8, rim: 1.8, fill: .8, duration: .35 }, B); k.to(cam, { z: 7.8, fov: 35, duration: 1, ease: 'power3.out' }, B);
  t.fromTo(C, { x: 0, y: .1, z: -3, s: .2, rz: 1.2 }, { z: 1, s: 1, rz: 0, duration: 1.5, ease: 'power3.out', ...late }, B); k.to(C, { x: .9, y: .9, duration: .5, ease: 'sine.out' }, B + .05).to(C, { x: -.5, y: .2, duration: .55, ease: 'sine.inOut' }, B + .55).to(C, { x: 0, y: .42, duration: .5, ease: 'sine.inOut' }, B + 1.1); k.spin(B, 1.75, 4, 'power2.out');
  const R = B + 2.1; k.at(R - .24, () => snd.flip()); t.to(C, { ry: 0, duration: .52, ease: 'power4.inOut' }, R - .3); k.reveal(R, () => { emit('sparks', d.cfg.burst * .8, { at: [0, .4, .2], g: 0 }); emit('stars', 40, { at: [0, .4, .2] }); }, { flash: .6, shake: .75 }); k.to(env, { wheel: .5, duration: 1 }, R + .1); k.settle(R + .35);
  return R + 1.35;
}

/* ♛ Legendary: a golden vault slams down. Three turns of the lock, the lid lifts, the doors swing, coins fly and the card rises to a fanfare. */
function legendary(d) {
  const k = toolkit(d), { t, P, C, cam, light, env, snd, emit, part } = d, L = 1.05, T0 = 4.55, lid = part('lid'), lock = part('lock'), gem = part('lock_gem'), dl = part('door_l'), dr = part('door_r'), tl = part('trim_l'), tr = part('trim_r');
  k.open(1); k.from(cam, { x: -1.9, y: -2.1, z: 7.4, ty: .3 }, { x: -1.1, y: -1.5, z: 6.6, ty: -.4, duration: L, ease: 'power1.in' }, 0);
  k.from(P, { y: 7, ry: -.5, rz: .05, s: 1 }, { y: -1, ry: -.24, rz: 0, duration: .55, ease: 'power3.in' }, L - .55); k.at(L, () => { snd.land(true); emit('puff', 70, { at: [0, -2.35, .3], wide: 1.6, dir: [0, .1, 0], speed: 1.8 }); emit('sparks', 80, { at: [0, -2.4, .4], wide: 1.1, dir: [0, .5, .2] }); }); k.impact(L, { flash: .22, shake: 1.25, shock: 1, split: .7 }); k.from(P, { squash: .07 }, { squash: 0, duration: .6, ease: 'arcSpring' }, L); k.from(env, { floor: 1.6 }, { floor: .3, duration: 1.4, ease: 'power2.out' }, L);
  k.to(cam, { x: .3, y: -.6, z: 6.3, ty: -.72, duration: 1.4, ease: 'power2.inOut' }, L + .35); k.glint(L + .4, 1.3); k.to(P, { ry: 0, duration: 1.3, ease: 'power2.inOut' }, L + .3);
  [0, .5, .95].forEach((q, i) => { const sec = L + 1.2 + q; k.at(sec, () => { snd.click(i); emit('sparks', 14 + i * 8, { at: [0, -1.12, .45], speed: .5, dir: [0, 0, .5] }); cam.shake = Math.max(cam.shake, .3); }); k.to([lock, gem], { rz: -(i + 1) * PI / 3 * 2, duration: .3, ease: 'arcSpring' }, sec); }); // the lock turns
  k.charge(L + 2.25, 1.2, { shake: .5, seam: .25, core: .9, squash: .012, cone: .25, knock: (i, p) => emit('embers', 8 + p * 16) }); k.to(cam, { x: 0, z: 6.6, y: -.9, ty: -.5, duration: 1.2, ease: 'power2.inOut' }, L + 2.25);
  k.at(T0, () => { snd.click(3); snd.creak(.55); }); k.to([lock, gem], { z: 1.3, y: -.4, duration: .5, ease: 'power2.out' }, T0).to([lock, gem], { y: -3.4, rx: 4, duration: .6, ease: 'power2.in' }, T0 + .4).to([lock, gem], { s: 0, duration: .05 }, T0 + 1); k.to(P, { shake: 0, duration: .1 }, T0);
  k.to(lid, { rx: -1.95, duration: .85, ease: 'power3.inOut' }, T0 + .15); k.to(env, { cone: 1.1, duration: .5, ease: 'power2.in' }, T0 + .25); const O = T0 + .7; // doors
  k.to([dl, tl], { ry: -2.05, duration: .95, ease: 'power3.out' }, O); k.to([dr, tr], { ry: 2.05, duration: .95, ease: 'power3.out' }, O); k.at(O, () => { snd.burst(); C.s = .88; emit('coins', d.cfg.burst * .5, { at: [0, -.6, .2] }); emit('sparks', d.cfg.burst * .7, { at: [0, -.4, .3], dir: [0, .9, .4], wide: .7 }); }); k.impact(O, { flash: .8, shake: .95, dur: 1 }); k.to(env, { wheel: 1, energy: 1.3, duration: .5 }, O); k.to(light, { rim: .5, duration: .4 }, O); [.35, .7, 1.05].forEach(q => k.at(O + q, () => emit('coins', d.cfg.burst * .24, { at: [0, .2, .1] })));
  const E = O + .6; k.at(E, () => snd.emerge()); t.fromTo(C, { x: 0, y: -1.1, z: 0, ry: PI }, { y: 1.15, duration: 2, ease: 'power2.inOut', ...late }, E); k.to(cam, { y: .1, z: 7.2, track: .75, duration: 2, ease: 'power2.inOut' }, E); k.from(cam, { x: 0 }, { x: 1.5, duration: 1, ease: 'sine.inOut' }, E).to(cam, { x: 0, duration: 1.2, ease: 'sine.inOut' }, E + 1); k.to(C, { z: 1.1, s: 1, duration: 1.2, ease: 'power2.inOut' }, E + .9); k.empty(E + 1.2, 1); k.to(P, { y: -6.4, duration: 1.3, ease: 'power2.in' }, E + 1.3); k.hidePack(E + 2.7);
  const R = E + 2.95; k.at(R - .95, () => snd.turn(.2)); t.to(C, { ry: PI * .56, duration: .7, ease: 'power2.out' }, R - .95); k.at(R - .22, () => snd.flip()); t.to(C, { ry: 0, duration: .5, ease: 'power4.inOut' }, R - .25); // it hesitates edge-on, then turns
  k.reveal(R, () => { emit('coins', d.cfg.burst * .7, { at: [0, -.8, -.4] }); emit('stars', d.cfg.burst * .4, { at: [0, .8, .1] }); emit('rings', 2, { at: [0, .8, -.4] }); }, { flash: .5, shake: .8, dur: 1.1 }); k.at(R + .95, () => emit('sparks', 90, { at: [0, .5, -.3], g: 1.5 })); k.settle(R + .5, 1.2); k.to(env, { wheel: .6, duration: 1.4 }, R + .5);
  return R + 1.8;
}

/* ✺ ARCADIUM: the singularity. Rings wake, the crystal breaks into orbit, time stops, everything falls to one point, and a universe opens around the card. */
function arcadium(d) {
  const k = toolkit(d), { t, P, C, cam, light, env, fx, snd, emit, part, parts } = d, rings = [0, 1, 2].map(i => part('ring_' + i)), shards = Object.keys(parts).filter(n => n.startsWith('shard')).map(part), T0 = 4.5;
  k.open(1.2); k.from(cam, { x: 0, y: 3.4, z: 13, fov: 48 }, { x: 0, y: .1, z: 8.6, fov: 38, duration: 2.6, ease: 'power2.inOut' }, 0);
  [.5, 1.35, 2.15].forEach((q, i) => k.at(q, () => { snd.heartbeat(.6 + i * .2); cam.shake = .25 + i * .1; emit('rings', 1, { at: [0, 0, -.5] }); })); [.5, 1.35, 2.15].forEach(q => k.from(env, { energy: .75 }, { energy: .2, duration: .7, ease: 'power2.out' }, q));
  t.set(P, { s: 1, y: 0 }, 0); shards.forEach((p, i) => { const a = i * 2.4, b = p.base; t.fromTo(p, { x: Math.cos(a) * 7, y: Math.sin(a * 1.3) * 5, z: -5 + (i % 5), rx: a, ry: a * 2, s: 1 }, { x: 0, y: 0, z: 0, rx: 0, ry: 0, duration: 1.7, ease: 'power3.inOut' }, .25 + (b.y + 1.5) * .12); }); // it assembles itself out of the dark
  rings.forEach((p, i) => t.fromTo(p, { s: 0, rx: 1.2, ry: i }, { s: 1, rx: 0, ry: 0, duration: 1.3, ease: 'arcSoft' }, 1.6 + i * .16)); k.from(P, { gyro: 0 }, { gyro: 1, duration: 1.4 }, 1.6); k.at(2.2, () => { snd.land(); snd.ice(10); emit('stars', 50, { at: [0, 0, .3] }); }); k.impact(2.2, { flash: .25, shake: .4, shock: 1 }); k.glint(2.35, 1.1);
  k.charge(2.75, 1.7, { shake: .8, seam: .8, core: 1, squash: .025, knock: (i, p) => { emit('inhale', 10 + p * 22, { at: [0, 0, 0] }); if (i % 3 == 0) snd.ice(3); } }); k.to(P, { gyro: 7, duration: 1.7, ease: 'power2.in' }, 2.75); k.to(cam, { x: -1.5, y: -.5, z: 6.4, roll: .1, duration: 1.7, ease: 'power2.in' }, 2.75);
  // the shell breaks and hangs in orbit
  k.at(T0, () => { snd.burst(); snd.ice(22); emit('shards', d.cfg.burst * .5, { at: [0, 0, .2] }); emit('stars', d.cfg.burst * .5, { at: [0, 0, 0] }); }); k.impact(T0, { flash: .7, shake: 1, dur: 1 }); k.to(P, { shake: 0, gyro: 1.4, duration: .5 }, T0); shards.forEach((p, i) => { const r = 1.15 + (i % 4) * .28; k.to(p, { x: p.out.x * r, y: p.out.y * r * .75, z: p.out.z * r + (p.base.z >= 0 ? .5 : -.5), rx: (i % 5 - 2) * .6, ry: (i % 7 - 3) * .5, rz: (i % 3 - 1) * .7, duration: 1.1, ease: 'expo.out' }, T0); });
  t.fromTo(P, { orbit: 0 }, { orbit: 2.6, duration: 1.75, ease: 'power1.in', ...late }, T0 + .1); k.to(cam, { x: 1.2, y: .7, z: 7.6, roll: -.06, duration: 1.7, ease: 'sine.inOut' }, T0 + .05); k.to(env, { wheel: .4, duration: .8 }, T0);
  // collapse to a point, then silence
  const V = T0 + 1.75; k.at(V, () => { snd.implode(1); emit('inhale', 220, { at: [0, .1, 0] }); }); shards.forEach((p, i) => k.to(p, { x: -p.base.x, y: -p.base.y, z: -p.base.z, rx: 8, ry: i, s: 0, duration: .75, ease: 'power4.in' }, V + (i % 6) * .035)); rings.forEach((p, i) => k.to(p, { s: 0, duration: .6, ease: 'power4.in' }, V + .25 + i * .08)); k.to(P, { gyro: 16, orbit: 7, core: 2.4, coreSize: .06, duration: .95, ease: 'power3.in' }, V);
  k.to(env, { dim: 0, wheel: 0, energy: 0, floor: 0, duration: .9, ease: 'power2.in' }, V); k.to(light, { key: 0, rim: 0, fill: 0, inner: .2, duration: .9, ease: 'power2.in' }, V); k.to(fx, { edge: 0, split: 1.3, duration: .9, ease: 'power2.in' }, V); k.to(d.dust, { rate: 0, duration: .5 }, V); k.to(cam, { x: 0, y: .1, z: 5.4, fov: 50, roll: 0, duration: 1, ease: 'power3.in' }, V); k.to(P, { core: 0, duration: .1 }, V + 1.08); k.to(light, { inner: 0, duration: .1 }, V + 1.08);
  const B = V + 1.65; k.at(B - .3, () => snd.heartbeat(.5)); // a held breath in the dark
  k.at(B, () => { snd.burst(); snd.emerge(); snd.swell(.3, 1800, .5); C.s = .05; P.coreSize = 1; P.orbit = 0; emit('stars', d.cfg.burst * 1.3, { at: [0, .1, -.5], speed: 1.25 }); emit('sparks', d.cfg.burst * .8, { at: [0, .1, -.5], speed: 1.5, g: 0 }); emit('rings', 3, { at: [0, .1, -.5] }); }); k.impact(B, { flash: 1.1, shake: 1.35, split: 1.6, bloom: 2.3, dur: 1.4 });
  k.to(env, { dim: 1.1, energy: 1.1, wheel: .8, floor: .4, duration: .35 }, B); k.to(light, { key: .9, rim: 2, fill: 1, duration: .4 }, B); k.to(fx, { edge: .85, duration: .4 }, B); k.to(d.dust, { rate: 2.2, duration: .3 }, B); k.to(cam, { z: 8.8, fov: 35, duration: 1.8, ease: 'expo.out' }, B); k.from(light, { angle: 0 }, { angle: 6.28, duration: 4, ease: 'power2.out' }, B);
  t.fromTo(C, { x: 0, y: .1, z: -9, s: .05, rx: .9, rz: -.8 }, { z: 1, y: .42, s: 1.05, rx: 0, rz: 0, duration: 2.5, ease: 'power3.out', ...late }, B); k.spin(B, 2.9, 7, 'power2.out'); rings.forEach((p, i) => k.to(p, { s: 1.05, duration: 1.6, ease: 'arcSoft' }, B + .5 + i * .16)); k.to(P, { gyro: 1.1, y: .42, z: -3, duration: 1.4 }, B + .1); k.at(B + 1.2, () => emit('helix', 120, { at: [0, .42, 0] }));
  const R = B + 3.35; k.at(R - .4, () => snd.heartbeat(.8)); k.at(R - .24, () => snd.flip()); t.to(C, { ry: PI * 1.12, duration: .4, ease: 'power2.out' }, R - .75).to(C, { ry: 0, duration: .55, ease: 'power4.inOut' }, R - .3); // pulls back, then turns
  k.reveal(R, () => { emit('stars', d.cfg.burst, { at: [0, .42, .2] }); emit('sparks', d.cfg.burst * .6, { at: [0, .42, .2], g: 0, speed: 1.2 }); emit('rings', 3, { at: [0, .42, 0] }); }, { flash: .6, shake: .95, split: 1.2, bloom: 2, dur: 1.4 }); [.7, 1.25].forEach(q => k.at(R + q, () => emit('stars', 80, { at: [(q > 1 ? 1 : -1) * 1.4, 1, -.6], speed: .7 }))); k.settle(R + .6, 1.4); k.to(env, { wheel: .5, dim: 1, duration: 2 }, R + .6); k.to(d.dust, { rate: 1.3, duration: 2 }, R + 1); k.shine(R + 1.3, 1.8, 1.3);
  return R + 2.1;
}

export const DIRECTIONS = [common, uncommon, rare, epic, legendary, arcadium];
// parts that stay on stage around the finished card
export const KEEP = { 5: ['ring_0', 'ring_1', 'ring_2'] };
export const WHEEL = [0, .32, .42, .5, .6, .5];
