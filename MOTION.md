# ARCADIUM motion system

All interface animation goes through these files. Add new animation here, not in one-off code.

| File | Holds |
|---|---|
| `motion.js` | Timing, springs, particles, page changes, tabs, dialogs, notices, cleanup |
| `motion.css` | The look of the pieces that move (highlight, light sweeps, 3D frames) |
| `motion3d.js` | The 3D pack and the Blender model viewer. Loaded only when first needed |

When you change one of these files, raise its `?v=` number (`motion.css` and `motion.js` in `index.html`, `motion3d.js` in `motion.js`) so browsers fetch the new copy.

## Tools

- **GSAP 3.15.1** runs timelines. The built-in **spring solver** runs hover, press, tilt and drag, because springs keep their speed when interrupted.
- **Three.js r128** (already used by the racing game) draws the pack.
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

## Rules

- `Motion.still()` is true on Low graphics, with reduced motion, or if GSAP did not load. Every call then goes straight to its end state, so never put game logic inside an animation.
- `motion.js` owns `transform` on buttons and cards. Don't add CSS transform transitions to them.
- Particle limits and 3D per graphics level are in `GFX` in `index.html`.
- `Motion.stats()` in the browser console shows what is running. An idle page should show zeros.

## Blender models

Export with **File > Export > glTF 2.0**, format **glTF Binary (.glb)**, with **Apply Modifiers** on. Draco compression is supported. Aim for under 50,000 triangles, 1024 px textures and 2 MB. Then:

```js
await Motion.load3d();
await Motion.model?.(element, 'models/trophy.glb');  // null or undefined when 3D is off: show a picture instead
```

The element needs a height. The model is centred, scaled to fit, lit, and can be dragged to spin; its animations play. Only one interface 3D scene runs at a time, and a new one replaces the old.
