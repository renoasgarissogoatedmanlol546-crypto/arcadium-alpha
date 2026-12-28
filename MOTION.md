# ARCADIUM motion system

All interface animation goes through these files. Add new animation here, not in one-off code.

| File | Holds |
|---|---|
| `motion.js` | Timing, springs, particles, page changes, tabs, dialogs, notices, cleanup |
| `motion.css` | The look of the pieces that move (highlight, light sweeps, 3D frames) |
| `motion3d.js` | 3D stage, drag-to-turn and the Blender model viewer. Loaded only when first needed |
| `cinematic/` | The 3D pack opening, one file per job (see below). Loaded when the Packs page opens |

When you change one of these files, raise its `?v=` number (`motion.css` and `motion.js` in `index.html`, `motion3d.js` in `motion.js`) so browsers fetch the new copy.

## Tools

- **GSAP 3.15.1** runs timelines. The built-in **spring solver** runs hover, press, tilt and drag, because springs keep their speed when interrupted.
- **Three.js r128** (already used by the racing game) draws the packs and cards.
- **Not used:** React Three Fiber needs React. Motion would repeat what GSAP does. Rive and Lottie need artwork files that don't exist yet. Howler plays sound files, while ARCADIUM's sounds are generated in code; the pack opening triggers them from the same timeline as the picture.

## Common calls

```js
Motion.reveal(elements)                 // staggered entrance
Motion.pop(elements)                    // springy entrance for small groups
Motion.modal(box, panel)                // open a dialog
Motion.out(element, done)               // animate out, then remove
Motion.tabs(bar, activeButton, 'name')  // sliding highlight
Motion.shuffle('#list', keyOf, render)  // re-render a list; items glide to new places
Motion.count(element, value, 'name')    // rolling number
Motion.burst(x, y, ['spark', '⭐'], 20) // particles: spark, coin, confetti or any emoji
Motion.coins(fromElement, toElement)    // coins fly and the target bounces
Motion.inspect(element)                 // drag to turn in 3D
visit(render, 'page')                   // change page (in index.html)
```

For a longer sequence, use a scope. It stops itself when its element leaves the page:

```js
const s = Motion.scope(box);
s.timeline().to(box, { y: -20, ease: 'arcSpring' }).call(playSound);
s.add(() => cleanUp());
```

Curves: `arcOut`, `arcIn`, `arcInOut`, `arcSoft` (slight overshoot), `arcSpring` (bouncy), `arcWind` (pulls back first). Speeds, spring strengths and rarity effects are in `Motion.config`.

## Switches in Settings

Each kind of animation has its own switch under Settings, Appearance & Animations. The list is `KINDS` in `settings.js`. The choices are saved with the account as `S.off`, Reduced Motion as `S.calm`, and `Motion.prefs(S.off, S.calm)` applies them.

- In JavaScript, ask `Motion.quiet('pack')` before starting that kind, or pass the kind: `Motion.count(e, v, 'name', format, 'money')`, `Motion.pop(list, { kind: 'reward' })`.
- In CSS, use `:root[data-off~=pack]`. The rules are at the end of `motion.css`.
- A new kind needs a line in `KINDS` and one of the two checks above. Without a check the switch does nothing.

## Rules

- `Motion.still()` is true on Low graphics, with reduced motion (from the device or from Settings), or if GSAP did not load. Every call then goes straight to its end state, so never put game logic inside an animation.
- `motion.js` owns `transform` on buttons and cards. Don't add CSS transform transitions to them.
- Particle limits and 3D per graphics level are in `GFX` in `index.html`.
- `Motion.stats()` in the browser console shows what is running. An idle page should show zeros.

- Pause cosmetic art with `--play: paused` on its container (see `cosmetics/cosmetics.css`). Mirrored halves are `<use>` copies, which ordinary selectors cannot reach.

## Themes, menu, Settings and sound

| File | Holds |
|---|---|
| `seasons/` | Holiday themes the owner puts on for everyone. A new one needs an entry in `LIST` (`seasons.js`) and a list of parts in `SET` (`scenes.js`) |
| `themes.js` | Every theme and the WebGL pictures behind the live ones. Add an entry (and a picture in `ART`) and it shows up in Settings |
| `menu.js`, `menu.css` | Pictures, colours and layout of the left tabs |
| `settings.js`, `settings.css` | The Settings page |
| `sound/engine.js`, `sound/engine-worklet.js` | Which engine each vehicle has, its gearbox, and the sound itself |
| `sound/music.js`, `tools/compose.cjs` | Plays the menu songs; the script that composes them. After changing a song, run it and raise `?v=` in `sound/music.js` |

## Blender models

Export with **File > Export > glTF 2.0**, format **glTF Binary (.glb)**, with **Apply Modifiers** on. Draco compression is supported. Aim for under 50,000 triangles, 1024 px textures and 2 MB. Then:

```js
await Motion.load3d();
await Motion.model?.(element, 'models/trophy.glb');  // null or undefined when 3D is off: show a picture instead
```

The element needs a height. The model is centred, scaled to fit, lit, and can be dragged to spin; its animations play. Only one interface 3D scene runs at a time, and a new one replaces the old.

## Pack opening

The server picks and records the reward first (`open_pack` in `supabase/migrations/20261227024749_server_shop.sql`). Only then does `cinematic/` show it. Nothing in that folder can choose, change or save a reward, and Skip only jumps to the last picture.

| File | Job |
|---|---|
| `rarities.js` | Colours, foil, lights and particle amounts of the six rarities |
| `choreography.js` | One timeline per rarity: movement, camera, light, particles and sound cues |
| `packs.js`, `art.js` | Models from `models/`, their materials and the painted artwork |
| `audio.js` | All sounds, generated in code, behind one volume control |
| `camera.js`, `lighting.js`, `environment.js`, `particles.js`, `post.js` | Camera, lights, background, particles, glow |
| `index.js` | Starts and frees the scene, buttons, skip, slower devices |
| `showcase.js` | The turning pack on the Packs page |

- **New pack item:** add it to `WEAR` in `index.html` and to `pack_items` in the database. The two lists must match.
- **Models:** edit `models/source/build_packs.py`, then run it with `blender --background --factory-startup --python models/source/build_packs.py`.
- **Low graphics, reduced motion or no 3D:** `cinemaFlat` in `index.html` shows the same reward in 2D.
