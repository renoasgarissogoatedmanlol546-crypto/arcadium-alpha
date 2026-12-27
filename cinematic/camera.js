/* The camera. Timelines move the rig; shake is added on top and always dies away by itself. */
const T = window.THREE;
export function createCamera() {
  const camera = new T.PerspectiveCamera(35, 1, .1, 60), eye = new T.Vector3(), look = new T.Vector3(); let fit = 1, spin = 0;
  const wave = (t, k) => Math.sin(t * 31.7 + k * 9.1) * .6 + Math.sin(t * 53.3 + k * 4.7) * .4;
  return {
    camera, rig: { x: 0, y: .3, z: 9, tx: 0, ty: 0, tz: 0, fov: 35, roll: 0, shake: 0, drift: 1, track: 0 },
    resize(aspect) { camera.aspect = aspect; fit = aspect < 1 ? Math.min(1.5, 1 + (1 - aspect) * .85) : 1; camera.updateProjectionMatrix(); }, // narrow screens step back so nothing is cut off
    // track: 0 looks at the rig target, 1 follows the card
    update(time, dt, card) {
      const r = this.rig; r.shake = Math.max(0, r.shake - dt * 1.5); const s = r.shake * r.shake * .16; spin = time;
      look.set(r.tx + (card.x - r.tx) * r.track, r.ty + (card.y - r.ty) * r.track, r.tz + (card.z - r.tz) * r.track * .5);
      eye.set(r.x - look.x, r.y - look.y, r.z - look.z).multiplyScalar(fit).add(look); eye.x += Math.sin(time * .43) * .09 * r.drift + wave(spin, 1) * s; eye.y += Math.sin(time * .57 + 1) * .06 * r.drift + wave(spin, 2) * s;
      camera.position.copy(eye); camera.up.set(Math.sin(r.roll + wave(spin, 3) * s * .25), Math.cos(r.roll), 0); camera.lookAt(look);
      if (Math.abs(camera.fov - r.fov) > .01) { camera.fov = r.fov; camera.updateProjectionMatrix(); }
      return camera.position.distanceTo(look); // focus distance for the particles' depth of field
    },
  };
}
