/* Loads the Blender models and turns them into a pack or card that a timeline can move. */
import { RARITIES } from './rarities.js';
import { packArt, cardArt, fontsReady } from './art.js';
const T = window.THREE, HERE = new URL('../models/', import.meta.url).href, files = {};
const lin = c => new T.Color(c).convertSRGBToLinear();

// the file is kept, but every scene gets its own copy, so freeing one scene never breaks another
export const fetchModel = name => files[name] = files[name] || fetch(HERE + name + '.glb').then(r => { if (!r.ok) throw new Error('Missing model ' + name); return r.arrayBuffer(); }).catch(e => { delete files[name]; throw e; });
const parse = async name => { const data = await fetchModel(name); return new Promise((ok, no) => new T.GLTFLoader().parse(data.slice(0), '', g => ok(g.scene), no)); };

/* Shared by foil and card faces: colours that shift with the viewing angle, and a highlight that sweeps across. */
export function shiny(mat, uniforms) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uniforms);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uHolo,uSweep,uShine,uTime;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{vec3 vw=normalize(vViewPosition);float nv=clamp(abs(dot(normal,vw)),0.,1.),q=vUv.x*.8+vUv.y*.55;vec3 ir=.5+.5*cos(6.2832*((1.-nv)*2.4+q*1.5+uTime*.06+normal.x*.6+vec3(0.,.33,.67)));
float band=smoothstep(.16,0.,abs(q-uSweep))+smoothstep(.04,0.,abs(q-uSweep+.2))*.6;totalEmissiveRadiance+=ir*uHolo*(.1+.9*pow(1.-nv,1.3))+(diffuseColor.rgb*.8+.2)*band*uShine;}`);
  };
  mat.customProgramCacheKey = () => 'arcadium-shiny'; return mat;
}
const shineUniforms = (holo, time) => ({ uHolo: { value: holo }, uSweep: { value: -1 }, uShine: { value: 0 }, uTime: time });

function materials(cfg, art, time) {
  const f = cfg.foil, u = shineUniforms(f.holo, time), foil = map => shiny(new T.MeshPhysicalMaterial({ map, bumpMap: art.bump, bumpScale: .012, metalness: f.metalness, roughness: f.roughness, clearcoat: f.clearcoat, clearcoatRoughness: .2, envMapIntensity: 1.15 }), u);
  const metal = (color, roughness) => new T.MeshStandardMaterial({ color: lin(color), metalness: 1, roughness, envMapIntensity: 1.3 });
  return { u, front: foil(art.front), back: foil(art.back), inside: new T.MeshStandardMaterial({ color: '#6d7080', metalness: .85, roughness: .45, emissive: lin(cfg.main), emissiveIntensity: 0, side: T.DoubleSide }), metal: metal(cfg.metal, .28), trim: metal(cfg.trim, .2), gem: new T.MeshPhysicalMaterial({ color: lin(cfg.gem), metalness: .1, roughness: .05, clearcoat: 1, emissive: lin(cfg.gem), emissiveIntensity: .35, envMapIntensity: 1.2 }) };
}
const dress = (root, mats, shadows) => root.traverse(o => { if (!o.isMesh) return; o.material.dispose(); o.material = mats[o.material.name] || mats.metal; o.castShadow = shadows; });

export async function createPack(rarity, category, time, shadows) {
  const cfg = RARITIES[rarity], [scene] = await Promise.all([parse('pack-' + rarity), fontsReady()]), mats = materials(cfg, packArt(rarity, cfg, category), time), group = new T.Group(), parts = {};
  dress(scene, mats, shadows);
  for (const o of [...scene.children]) { const base = o.position.clone(), out = new T.Vector3(base.x, base.y, Math.abs(base.z) > .05 ? base.z * 3 : 0); if (out.length() < .01) out.set(0, 0, .3); parts[o.name] = { node: o, base, out: out.normalize(), x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, seam: 1 }; group.add(o); }
  // light trapped inside; it shows through every gap as soon as parts move apart
  const coreMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, toneMapped: false, uniforms: { color: { value: new T.Color(0) } }, vertexShader: 'varying vec2 q;void main(){q=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform vec3 color;varying vec2 q;void main(){float k=max(0.,1.-length(q));gl_FragColor=vec4(color*(k*k*1.4+k*.25),1.);}' }), core = new T.Mesh(new T.SphereGeometry(1, 24, 16), coreMat), hot = lin(cfg.main).lerp(lin(cfg.hot), .22); core.scale.set(.9, 1.34, .1); group.add(core);
  const rig = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, s: 1, squash: 0, shake: 0, seam: 0, core: 0, coreSize: 1, breathe: 0, orbit: 0, gyro: 0, spin: 0 };
  return {
    group, parts, rig, shine: mats.u,
    update(t, dt) {
      const r = rig, k = r.shake; group.visible = r.s > .004;
      group.position.set(r.x + Math.sin(t * 71) * .04 * k, r.y + Math.sin(t * 1.3) * .05 * r.breathe + Math.sin(t * 93) * .024 * k, r.z); group.rotation.set(r.rx + Math.sin(t * .8) * .04 * r.breathe, r.ry + Math.sin(t * .6) * .12 * r.breathe, r.rz + Math.sin(t * 83) * .05 * k); group.scale.set(r.s * (1 + r.squash), r.s * (1 - r.squash), r.s * (1 + r.squash));
      core.visible = r.core > .01; core.scale.set(.9 * r.coreSize, 1.34 * r.coreSize, .1 * r.coreSize); coreMat.uniforms.color.value.copy(hot).multiplyScalar(r.core * 1.7); mats.inside.emissiveIntensity = r.core * .3; r.spin += r.gyro * dt; let i = 0;
      for (const n in parts) {
        const p = parts[n], o = p.node, ring = n.startsWith('ring'); i++; o.visible = p.s > .004; if (!o.visible) continue; const jig = r.seam * .045 * p.seam * (ring ? 0 : 1) * (1 + .35 * Math.sin(t * 40 + i * 2) * Math.min(1, k)); let x = p.base.x + p.x + p.out.x * jig, z = p.base.z + p.z + p.out.z * jig;
        if (r.orbit && !ring) { const a = r.orbit * (1 + (i % 3) * .12), c = Math.cos(a), s = Math.sin(a); [x, z] = [x * c - z * s, x * s + z * c]; }
        o.position.set(x, p.base.y + p.y + p.out.y * jig, z); o.rotation.set(p.rx, p.ry, p.rz); o.scale.setScalar(p.s); if (ring) { const q = +n.slice(-1); o.rotation.set(r.spin * [.9, .35, 0][q] + p.rx, r.spin * [.2, .8, .5][q] + p.ry, r.spin * .3 * (q - 1) + p.rz); }
      }
    },
  };
}

export async function createCard(rarity, item, time, shadows) {
  const cfg = RARITIES[rarity], [scene] = await Promise.all([parse('card-' + rarity), fontsReady()]), art = await cardArt(rarity, cfg, item), u = shineUniforms(cfg.foil.holo * .55, time), group = new T.Group();
  const face = map => shiny(new T.MeshPhysicalMaterial({ map, metalness: .12, roughness: .36, clearcoat: .9, clearcoatRoughness: .12, envMapIntensity: .32, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .2 }), u), metal = (c, r) => new T.MeshStandardMaterial({ color: lin(c), metalness: 1, roughness: r, envMapIntensity: .95 });
  dress(scene, { front: face(art.front), back: face(art.back), trim: metal(cfg.trim, .2), metal: metal(cfg.metal, .18), gem: new T.MeshPhysicalMaterial({ color: lin(cfg.gem), roughness: .05, clearcoat: 1, emissive: lin(cfg.gem), emissiveIntensity: .4, envMapIntensity: 1.2 }) }, shadows); group.add(...scene.children);
  const rig = { x: 0, y: 0, z: 0, rx: 0, ry: Math.PI, rz: 0, s: 0, float: 0 };
  return { group, rig, shine: u, drawn: art.drawn, update(t, turn) { const r = rig, f = r.float; group.visible = r.s > .004; group.position.set(r.x, r.y + Math.sin(t * 1.25) * .055 * f, r.z); group.rotation.set(r.rx + Math.sin(t * .9) * .05 * f + (turn?.x || 0), r.ry + Math.sin(t * .7) * .14 * f + (turn?.y || 0), r.rz + Math.sin(t * .55) * .018 * f); group.scale.setScalar(Math.max(r.s, .001)); } };
}
