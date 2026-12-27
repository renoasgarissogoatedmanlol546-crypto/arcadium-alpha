/* Lights for the scene. Timelines animate the rig, and update() applies it every frame. */
const T = window.THREE;
export function createLighting(scene, cfg, shadows) {
  const L = cfg.light, key = new T.SpotLight(L.keyColor, 0, 30, .42, .7, 0), a = new T.PointLight(L.rimA, 0, 16, 2), b = new T.PointLight(L.rimB, 0, 16, 2), inner = new T.PointLight(cfg.main, 0, 10, 2), fill = new T.HemisphereLight(L.keyColor, cfg.deep, 0);
  key.position.set(-2.4, 7.5, 6.5); key.castShadow = shadows; if (shadows) { key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 3; key.shadow.camera.far = 18; key.shadow.radius = 5; key.shadow.bias = -.0006; key.shadow.normalBias = .02; }
  scene.add(key, key.target, a, b, inner, fill);
  return {
    rig: { key: 0, rim: 0, fill: 0, inner: 0, angle: 0, innerY: .6, innerZ: .3 },
    update(time, pack) {
      const r = this.rig; key.intensity = r.key * L.key; fill.intensity = r.fill * L.fill; a.intensity = b.intensity = r.rim * L.rim * .16; inner.intensity = r.inner * 1.7;
      a.position.set(Math.cos(r.angle + .5) * 4.2, 1.6 + Math.sin(time * .7) * .3, Math.sin(r.angle + .5) * 2.6 - 2.4); b.position.set(-Math.cos(r.angle + .2) * 4.2, -.6 + Math.cos(time * .6) * .3, -Math.sin(r.angle) * 2.6 - 1.8);
      inner.position.set(pack.x, pack.y + r.innerY, pack.z + r.innerZ); key.target.position.set(pack.x * .5, -.4, 0);
    },
    dispose() { key.shadow.map?.dispose(); },
  };
}
