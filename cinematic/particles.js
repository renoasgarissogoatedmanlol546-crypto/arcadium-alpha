/* All particles live in one buffer with a hard limit. Each kind below has its own shape and way of moving. */
const T = window.THREE;
const rnd = (a, b) => a + Math.random() * (b - a), pick = l => l[Math.random() * l.length | 0];
const SOFT = 0, STREAK = 1, CRYSTAL = 2, STAR = 3, LEAF = 4, COIN = 5, RING = 6, EMBER = 7;

// Drawn as shapes in the shader, so there are no textures to load. Particles away from the focus blur like a real lens.
const VERT = `attribute float size,shape,rot;attribute vec4 tint;uniform float scale,focus;varying vec4 c;varying float sh,ro,bl;
void main(){vec4 p=modelViewMatrix*vec4(position,1.);float d=-p.z;bl=clamp(abs(d-focus)*.2-.12,0.,1.);float s=size*(1.+bl*1.6);c=tint;c.a*=1./(1.+bl*2.6);sh=shape;ro=rot;gl_Position=projectionMatrix*p;gl_PointSize=min(180.,s*scale/max(.3,d));}`;
const FRAG = `varying vec4 c;varying float sh,ro,bl;void main(){vec2 p=gl_PointCoord*2.-1.;p.y=-p.y;float s=sin(ro),k=cos(ro);p=mat2(k,s,-s,k)*p;float r=length(p),a;vec3 q=c.rgb;
if(sh<.5)a=pow(max(0.,1.-r),2.2);
else if(sh<1.5){a=max(0.,1.-abs(p.y)*9.)*max(0.,1.-abs(p.x));a+=pow(max(0.,1.-r*1.6),3.)*.7;q=mix(q,vec3(max(q.r,max(q.g,q.b))),a*.55);}
else if(sh<2.5){float d=abs(p.x)*1.9+abs(p.y);a=smoothstep(1.,.86,d)*(.35+.65*smoothstep(.05,0.,abs(p.x))+.35*step(0.,p.x));}
else if(sh<3.5){a=pow(max(0.,1.-abs(p.x)*abs(p.y)*22.-r*.85),2.)+pow(max(0.,1.-r*2.4),2.);}
else if(sh<4.5){float w=.42*(1.-p.x*p.x);a=smoothstep(w,w-.12,abs(p.y))*(.6+.4*smoothstep(.0,.06,abs(p.y)))*step(abs(p.x),1.);}
else if(sh<5.5){float w=abs(cos(ro*2.7))*.8+.08;vec2 e=vec2(p.x/w,p.y);float d=length(e);a=smoothstep(.92,.82,d);q*=.55+.9*smoothstep(.5,.86,d)+.5*smoothstep(.3,0.,length(e-vec2(-.3,.35)));}
else if(sh<6.5)a=smoothstep(.16,0.,abs(r-.8));
else a=smoothstep(.62,.35,max(abs(p.x),abs(p.y)))+pow(max(0.,1.-r),3.)*.6;
a=mix(a,smoothstep(1.,.55,r)*.5,bl*.8);a*=c.a;if(a<.004)discard;gl_FragColor=vec4(q*a,1.);}`;

// place: where the reward is. o: options given by the timeline.
const KINDS = {
  dust: () => ({ x: rnd(-5, 5), y: rnd(-2.4, 3), z: rnd(-4, 4.5), vx: rnd(-.08, .08), vy: rnd(.02, .12), vz: rnd(-.05, .05), life: rnd(5, 9), size: rnd(.03, .07), shape: SOFT, alpha: .55, soft: true }),
  leaves: () => ({ x: rnd(-4.5, 4.5), y: -2.6, z: rnd(-3.5, 3.5), vx: rnd(-.3, .3), vy: rnd(.5, 1.1), life: rnd(4, 6), size: rnd(.12, .26), shape: LEAF, spin: rnd(-2, 2), sway: rnd(.6, 1.4), alpha: .7, soft: true }),
  snow: () => ({ x: rnd(-5, 5), y: 3.6, z: rnd(-4, 4.5), vx: rnd(-.12, .12), vy: rnd(-.75, -.3), life: rnd(6, 9), size: rnd(.05, .15), shape: Math.random() < .35 ? CRYSTAL : SOFT, spin: rnd(-1.5, 1.5), sway: rnd(.2, .5), alpha: .75, soft: true }),
  void: () => { const a = rnd(0, 6.28), r = rnd(3, 5.5); return { x: Math.cos(a) * r, y: Math.sin(a) * r * .8, z: rnd(-3, 2.5), vx: -Math.sin(a) * 1.1, vy: Math.cos(a) * 1.1, life: rnd(2.6, 4), size: rnd(.05, .16), shape: Math.random() < .3 ? CRYSTAL : SOFT, spin: rnd(-3, 3), pull: rnd(.7, 1.4), drag: .2, alpha: .85, soft: true }; },
  embers: () => ({ x: rnd(-4.5, 4.5), y: rnd(-2.6, -1.8), z: rnd(-3.5, 3.5), vx: rnd(-.2, .2), vy: rnd(.5, 1.5), life: rnd(2.6, 4.6), size: rnd(.03, .09), shape: EMBER, spin: rnd(-3, 3), sway: rnd(.4, 1.1), alpha: 1, soft: true, flicker: true }),
  galaxy: () => { const a = rnd(0, 6.28), r = rnd(2.2, 5.2); return { x: Math.cos(a) * r, y: rnd(-1.6, 1.8), z: Math.sin(a) * r - .5, orbit: rnd(.25, .6) * (3 / r), life: rnd(4, 7), size: rnd(.04, .15), shape: pick([SOFT, SOFT, STAR, STAR, CRYSTAL]), spin: rnd(-1, 1), alpha: .95, soft: true, flicker: true }; },
  // bursts
  sparks: o => ({ ...ball(o, 2.4, 7.5), g: o.g ?? 3.2, drag: 1.7, life: rnd(.5, 1.15), size: rnd(.1, .3), shape: STREAK, aim: true }),
  puff: o => ({ ...ball(o, .3, 1.7), drag: 1.5, life: rnd(.7, 1.6), size: rnd(.25, .7), shape: SOFT, alpha: .28, soft: true }),
  petals: o => ({ ...ball(o, 1.6, 4.4), g: 1.1, drag: 1.3, life: rnd(1.6, 3), size: rnd(.14, .3), shape: LEAF, spin: rnd(-7, 7), sway: rnd(.8, 2), alpha: .9 }),
  shards: o => ({ ...ball(o, 2, 6.5), g: 4.4, drag: .8, life: rnd(.9, 1.9), size: rnd(.12, .34), shape: CRYSTAL, spin: rnd(-9, 9), alpha: 1 }),
  inhale: o => { const a = rnd(0, 6.28), b = rnd(-1, 1), r = rnd(2.4, 4.4), c = Math.sqrt(1 - b * b) * r; return { x: o.at[0] + Math.cos(a) * c, y: o.at[1] + b * r, z: o.at[2] + Math.sin(a) * c * .7, to: o.at, life: rnd(.55, 1.1), size: rnd(.08, .24), shape: pick([STREAK, SOFT]), aim: true, alpha: 1 }; },
  coins: o => { const a = rnd(0, 6.28), v = rnd(.5, 2.4); return { x: o.at[0] + rnd(-.3, .3), y: o.at[1], z: o.at[2], vx: Math.cos(a) * v, vy: rnd(3.6, 7), vz: Math.sin(a) * v + .6, g: 7.5, drag: .25, life: rnd(1.6, 2.6), size: rnd(.16, .27), shape: COIN, spin: rnd(4, 9), alpha: 1, floor: true }; },
  stars: o => ({ ...ball(o, 1.4, 8.5), drag: 2.3, life: rnd(1.2, 3.2), size: rnd(.1, .4), shape: pick([STAR, STAR, SOFT, CRYSTAL]), spin: rnd(-3, 3), alpha: 1, flicker: true }),
  rings: o => ({ x: o.at[0], y: o.at[1], z: o.at[2], life: rnd(.7, 1.1), size: .3, grow: rnd(4, 9), shape: RING, alpha: .6 }),
  helix: (o, i, n) => { const a = i / n * 12.56 + (i % 2) * Math.PI; return { x: o.at[0] + Math.cos(a), y: o.at[1] - 1.5 + i / n * 3, z: o.at[2] + Math.sin(a), orbit: 2.4, vy: .5, wait: i / n * .7, life: rnd(1, 1.6), size: rnd(.08, .2), shape: pick([STAR, SOFT]), alpha: 1 }; },
};
function ball(o, lo, hi) { const a = rnd(0, 6.283), b = Math.acos(rnd(-1, 1)), v = rnd(lo, hi) * (o.speed ?? 1), d = o.dir || [0, 0, 0]; return { x: o.at[0] + rnd(-1, 1) * (o.wide ?? .1), y: o.at[1] + rnd(-1, 1) * (o.tall ?? .05), z: o.at[2], vx: Math.sin(b) * Math.cos(a) * v + d[0] * v, vy: Math.cos(b) * v + d[1] * v, vz: Math.sin(b) * Math.sin(a) * v * .8 + d[2] * v }; }

export function createParticles(scene, cfg, max, amount) {
  const geo = new T.BufferGeometry(), attr = (n, k) => { const a = new T.BufferAttribute(new Float32Array(max * k), k); a.setUsage(T.DynamicDrawUsage); geo.setAttribute(n, a); return a.array; };
  const pos = attr('position', 3), tint = attr('tint', 4), size = attr('size', 1), shape = attr('shape', 1), rot = attr('rot', 1), uniforms = { scale: { value: 600 }, focus: { value: 8 } };
  const points = new T.Points(geo, new T.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false })); points.frustumCulled = false; points.renderOrder = 8; scene.add(points);
  const list = [], hues = (cfg.name == 'ARCADIUM' ? ['#ff4fd8', '#3ee6ff', '#ffd34d', '#ffffff', '#a78bfa'] : [cfg.main, cfg.main, cfg.accent, cfg.hot]).map(c => new T.Color(c).convertSRGBToLinear()), rig = { rate: 0, pullY: 0 }; let debt = 0;
  const add = p => { if (list.length < max) list.push({ vx: 0, vy: 0, vz: 0, g: 0, drag: 0, rot: rnd(0, 6.28), spin: 0, age: 0, wait: 0, alpha: 1, seed: rnd(0, 6.28), color: pick(hues), ...p }); };
  return {
    rig, uniforms, get count() { return list.length; }, clear() { list.length = 0; },
    emit(kind, n, o = {}) { n = Math.round(n * amount); o = { at: [0, 0, 0], ...o }; for (let i = 0; i < n; i++) add(KINDS[kind](o, i, n)); },
    update(t, dt) {
      debt += rig.rate * cfg.ambient.rate * amount * dt; while (debt > 1) { debt--; if (list.length < max * .6) add(KINDS[cfg.ambient.kind]({ at: [0, 0, 0] })); }
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i]; if ((p.wait -= dt) > 0) continue; p.age += dt; const k = p.age / p.life; if (k >= 1) { list[i] = list[list.length - 1]; list.pop(); continue; }
        if (p.to) { const e = 1 - Math.pow(1 - Math.min(1, dt * (1.5 + k * k * 16)), 1), a = dt * 2.4 * k, dx = p.x - p.to[0], dy = p.y - p.to[1]; p.vx = -dx; p.vy = -dy; p.x = p.to[0] + (dx * Math.cos(a) - dy * Math.sin(a)) * (1 - e); p.y = p.to[1] + (dx * Math.sin(a) + dy * Math.cos(a)) * (1 - e); p.z += (p.to[2] - p.z) * e; }
        else {
          const f = Math.exp(-p.drag * dt); p.vx *= f; p.vz *= f; p.vy = p.vy * f - p.g * dt; if (p.pull) { p.vx -= p.x * p.pull * dt; p.vy -= (p.y - rig.pullY) * p.pull * dt; }
          if (p.orbit) { const a = p.orbit * dt, c = Math.cos(a), s = Math.sin(a), x = p.x; p.x = x * c - p.z * s; p.z = x * s + p.z * c; }
          p.x += (p.vx + (p.sway ? Math.sin(t * 1.6 + p.seed) * p.sway * .5 : 0)) * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.floor && p.y < -2.45 && p.vy < 0) { p.y = -2.45; p.vy *= -.38; p.vx *= .6; p.vz *= .6; }
        }
        p.rot = p.aim ? Math.atan2(p.vy, p.vx) : p.rot + p.spin * dt; const fade = p.soft ? Math.min(1, k * 5, (1 - k) * 3) : k > .55 ? (1 - k) / .45 : 1, blink = p.flicker ? .65 + .35 * Math.sin(t * 9 + p.seed) : 1, j = n * 3, q = n * 4;
        pos[j] = p.x; pos[j + 1] = p.y; pos[j + 2] = p.z; tint[q] = p.color.r * 1.5; tint[q + 1] = p.color.g * 1.5; tint[q + 2] = p.color.b * 1.5; tint[q + 3] = p.alpha * fade * blink; size[n] = p.size + (p.grow || 0) * k; shape[n] = p.shape; rot[n] = p.rot; n++;
      }
      geo.setDrawRange(0, n); for (const a in geo.attributes) { const b = geo.attributes[a]; b.updateRange.count = n * b.itemSize; b.needsUpdate = true; }
    },
  };
}
