/* The slowly turning pack on the Packs page. Drag to spin it. */
import { RARITIES } from './rarities.js';
import { createPack } from './packs.js';
export async function showPack(host, { rarity, category }) {
  const cfg = RARITIES[rarity], time = { value: 0 }, pack = await createPack(rarity, category, time, false); if (!host.isConnected) return null;
  let turn; const st = window.Motion.kit.stage(host, { tint: cfg.main, update: (t, dt) => { time.value = t; turn.step(dt); pack.update(t, dt); pack.group.rotation.x += turn.x; pack.group.rotation.y += turn.y; pack.shine.uSweep.value = (t * .4) % 3.4 - .4; } });
  if (!st) return null; turn = window.Motion.kit.turntable(host, st.scope); Object.assign(pack.rig, { breathe: 1.6, s: .92, gyro: .7 }); pack.shine.uShine.value = .7; st.scene.add(pack.group); st.start(); return st;
}
