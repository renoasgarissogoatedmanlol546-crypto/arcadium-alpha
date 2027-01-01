/* ARCADIUM cosmetics: the drawing kit, the item list and the character renderer.
   Every item is drawn by its own function in the other files of this folder. See COSMETICS.md. */
globalThis.Cosmetics = (() => {
  const INK = '#120c28', LINE = `stroke="${INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"`;
  let seq = 0, defs = [];
  const uid = () => 'k' + (++seq).toString(36), def = s => { defs.push(s); };

  /* Shapes. K has the ink outline, P has none, L is a line. */
  const P = (d, f, x = '') => `<path d="${d}" fill="${f}" ${x}/>`, K = (d, f, x = '') => `<path d="${d}" fill="${f}" ${LINE} ${x}/>`;
  const L = (d, c = INK, w = 2, x = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`;
  const C = (x, y, r, f, a = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${a}/>`, KC = (x, y, r, f, a = '') => C(x, y, r, f, LINE + ' ' + a);
  const E = (x, y, a, b, f, z = '') => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}" ${z}/>`, KE = (x, y, a, b, f, z = '') => E(x, y, a, b, f, LINE + ' ' + z);
  const R = (x, y, w, h, f, r = 2, a = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${a}/>`, KR = (x, y, w, h, f, r = 2, a = '') => R(x, y, w, h, f, r, LINE + ' ' + a);
  /* The same outlined shapes, but a stroke-width in the options really counts. (Above, the first width in the tag wins, and the older items were drawn that way.) */
  const own = z => /stroke-width/.test(z) ? LINE.replace(/stroke-width="[\d.]+" /, '') + ' ' + z : LINE + ' ' + z, fine = { K: (d, c, z = '') => P(d, c, own(z)), KC: (x, y, r, c, z = '') => C(x, y, r, c, own(z)), KE: (x, y, a, b, c, z = '') => E(x, y, a, b, c, own(z)), KR: (x, y, w, h, c, r = 2, z = '') => R(x, y, w, h, c, r, own(z)) };
  const T = (x, y, t, s, f, a = '') => `<text x="${x}" y="${y}" font-size="${s}" fill="${f}" text-anchor="middle" font-weight="700" font-family="Sora,sans-serif" ${a}>${t}</text>`;
  const I = (n, f) => { let o = ''; for (let i = 0; i < n; i++) o += f(i); return o; };
  const Mx = '<g transform="matrix(-1 0 0 1 200 0)">', mir = s => Mx + s + '</g>', both = s => s + mir(s), at = (x, y, s, k = 1, a = 0) => `<g transform="translate(${x} ${y}) scale(${k}) rotate(${a})">${s}</g>`;
  const star = (x, y, r, f, q = .42, n = 5, z = '') => { let d = ''; for (let i = 0; i < n * 2; i++) { const a = i * Math.PI / n - Math.PI / 2, k = i % 2 ? r * q : r; d += (i ? 'L' : 'M') + (x + Math.cos(a) * k).toFixed(1) + ' ' + (y + Math.sin(a) * k).toFixed(1); } return P(d + 'Z', f, z); };
  const spark = (x, y, r, f = '#fff', z = '') => star(x, y, r, f, .22, 4, z);
  const gear = (x, y, r, f, n = 9, hole = .42) => { let d = ''; for (let i = 0; i < n; i++) { const a = i * 2 * Math.PI / n, w = Math.PI / n, p = (t, k) => (x + Math.cos(t) * k).toFixed(1) + ' ' + (y + Math.sin(t) * k).toFixed(1); d += (i ? 'L' : 'M') + p(a - w * .55, r * .78) + 'L' + p(a - w * .4, r) + 'L' + p(a + w * .4, r) + 'L' + p(a + w * .55, r * .78); } return `<path d="${d}Z" fill="${f}" stroke="${INK}" stroke-width="${Math.min(2, r * .12)}" stroke-linejoin="round"/>` + C(x, y, r * hole, INK) + C(x, y, r * hole * .55, f); };
  const bolt = (x, y, k, f) => P(`M${x} ${y}l${-7 * k} ${11 * k}h${5 * k}l${-4 * k} ${10 * k}l${11 * k} ${-14 * k}h${-5 * k}l${4 * k} ${-7 * k}z`, f);

  /* Paints. A stop is 'colour' or 'colour offset'. G follows the shape, GU uses character coordinates. */
  const stops = a => a.map((s, i) => { const [c, o] = s.split(' '); return `<stop offset="${o ?? +(i / (a.length - 1)).toFixed(3)}" stop-color="${c}"/>`; }).join('');
  const G = (a, deg = 90) => { const i = uid(), t = deg * Math.PI / 180, x = Math.cos(t) / 2, y = Math.sin(t) / 2, f = v => v.toFixed(3); def(`<linearGradient id="${i}" x1="${f(.5 - x)}" y1="${f(.5 - y)}" x2="${f(.5 + x)}" y2="${f(.5 + y)}">${stops(a)}</linearGradient>`); return `url(#${i})`; };
  const GU = (a, x1, y1, x2, y2, z = '') => { const i = uid(); def(`<linearGradient id="${i}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${z}>${stops(a)}</linearGradient>`); return `url(#${i})`; };
  const RG = (a, x, y, r) => { const i = uid(); def(`<radialGradient id="${i}" gradientUnits="userSpaceOnUse" cx="${x}" cy="${y}" r="${r}">${stops(a)}</radialGradient>`); return `url(#${i})`; };
  /* Fabric: draws s only inside the shape d, so a moving pattern follows the garment. */
  const Q = (d, s) => { const i = uid(); def(`<clipPath id="${i}"><path d="${d}"/></clipPath>`); return `<g clip-path="url(#${i})">${s}</g>`; };

  /* The item being drawn. Worn items below Epic, and any item marked still, are drawn without motion. */
  let cur = {};
  const WEARABLE = ['hair', 'hc', 'top', 'hat', 'eyes', 'pants', 'shoes', 'back', 'makeup', 'beard', 'ear'], frozen = i => !!i.still || (i.r < 3 && WEARABLE.includes(i.slot));

  /* Motion. Kinds: m scroll, w swing, s turn, p fade, g grow, d dash flow, b sway, r drift away, h hue, k blink, f flicker, o step frames. */
  const A = (kind, s, o = {}) => { if (cur.slot && frozen(cur)) { const k = kind == 'r' && o.d ? o.d / (o.t || 4) % 1 : 0; return `<g${k ? ` transform="translate(${((o.x || 0) * k).toFixed(1)} ${((o.y || 0) * k).toFixed(1)})"` : ''}>${s}</g>`; } const v = []; if (o.t) v.push('--t:' + Math.abs(o.t) + 's'); if (o.d) v.push('--d:-' + (+o.d).toFixed(2) + 's'); if (o.x != null) v.push('--x:' + o.x + 'px'); if (o.y != null) v.push('--y:' + o.y + 'px'); if (o.a != null) v.push('--a:' + o.a + 'deg'); if (o.s != null) v.push('--s:' + o.s); if (o.o) { const [x, y] = o.o.split(' '); v.push('transform-origin:' + x + 'px ' + y + 'px'); } if (o.t < 0) v.push('animation-direction:reverse'); if (kind == 'r' && o.d) { const k = o.d / (o.t || 4) % 1; v.push(`transform:translate(${((o.x || 0) * k).toFixed(1)}px,${((o.y || 0) * k).toFixed(1)}px)`); /* where it rests when motion is off */ } return `<g class="ca ca-${kind}" style="${v.join(';')}">${s}</g>`; };

  /* Cloth finish, laid over the artwork and clipped to the garment: creases and shade bend the picture with the cloth.
     Epic gets creases. Legendary adds satin light and a bevelled edge. ARCADIUM adds a gilded edge and a slow sheen that crosses the cloth. */
  const finish = (d, folds = '') => { const r = cur.r || 0; if (r < 3) return '';
    const crease = folds && `<g transform="translate(1.6 .8)">${L(folds, '#fff', 1.5, 'opacity=".2"')}</g>` + L(folds, '#0a0618', 2.4, 'opacity=".26"');
    return Q(d, crease + (r > 3 ? P('M40 120H84Q78 180 70 260H40Z', '#ffffff', 'opacity=".05"') + P('M122 120H170V260H128Q132 180 122 120Z', '#0a0618', 'opacity=".15"') : '')
      + (r == 5 ? A('m', P('M-30 270L30 110H46L-14 270Z', '#fff6d8', 'opacity=".17"') + P('M-8 270L52 110H57L-3 270Z', '#fff', 'opacity=".3"'), { x: 210, t: 5.5 }) : '')
      + (r > 3 ? P(d, 'none', `stroke="${r == 5 ? '#ffe9a6' : '#ffffff'}" stroke-width="${r == 5 ? 4.6 : 4.4}" opacity="${r == 5 ? .62 : .2}"`) : '')); };
  const FOLDS = { torso: 'M71 158Q83 165 80 184M130 156Q117 164 121 186M86 198Q92 186 88 174M114 198Q108 188 113 176M75 150Q86 153 92 149M126 149Q115 153 109 149', arm: 'M52 164Q60 169 70 163M50 172Q60 178 71 171M54 186Q62 189 69 185', leg: 'M76 204Q86 209 97 203M75 212Q85 217 96 211M80 228Q88 225 96 228M90 190Q86 197 88 204' };

  /* Colour maths, for shading made from an item's own colour. */
  const mix = (a, b, t) => { const h = c => { c = c.slice(1); if (c.length < 5) c = [...c].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); }, p = h(a), q = h(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const dk = (c, t = .3) => mix(c, '#0a0618', t), lt = (c, t = .3) => mix(c, '#ffffff', t);

  const items = [], index = new Map(), first = {};
  /* Each row: id, name, rarity 0-5, main colour, draw function, options {price, lim, col, set, bp, prem, cover, view, over, air}. */
  const add = (slot, rows) => rows.forEach(([id, name, r, color, draw, o = {}]) => { const i = { slot, id, name, r, color, draw, ...o }; if (index.has(slot + ':' + id)) throw new Error('Two items called ' + slot + ':' + id); items.push(i); index.set(slot + ':' + id, i); first[slot] = first[slot] || i; });
  /* Who can wear an item: 'female', 'male', or undefined for everyone. An item can say it itself (body), else its category does. */
  const SLOT_BODY = { makeup: 'female', lip: 'female', ear: 'female', beard: 'male' }, bodyFor = i => i.body || SLOT_BODY[i.slot];
  // What the other body wears stays in the save, but it counts as not worn.
  const worn = (w, k) => { if (w?.blank && !(k in w)) return PLAIN[k]; const i = w && index.get(k + ':' + w[k]), b = i && bodyFor(i); return i && (!b || b == (w.body == 'female' ? 'female' : 'male')) ? i : first[k]; };

  /* Body shapes shared by the garments. */
  const TORSO = 'M66 149Q69 134 86 133H114Q131 134 134 149L130 198Q100 203 70 198Z', ARM = 'M70 139Q53 138 51 156L49 188Q49 195 56 195H65Q70 195 71 189L74 152Z', SHORT = 'M70 139Q53 138 51 156L49 168Q58 174 71 171L74 152Z';
  const flip = d => d.replace(/([MLQCTS])([^MLQCTSHVZ]*)|H([\d.]+)/g, (m, c, n, h) => h ? 'H' + (200 - h) : c + n.trim().split(/[ ,]+/).map((v, i) => i % 2 ? v : +(200 - v).toFixed(1)).join(' '));
  const HEAD = 'M55 84Q55 40 100 40Q145 40 145 84Q145 106 131 119Q117 132 100 132Q83 132 69 119Q55 106 55 84Z';

  /* Lips: one closed shape, so makeup can fill it with a gradient or a moving pattern. */
  const LIPS = 'M89.2 112.2Q94.6 108.4 98 110Q100 111.3 102 110Q105.4 108.4 110.8 112.2Q106.6 121.2 100 121.2Q93.4 121.2 89.2 112.2Z';
  const lips = (fill, inner = '') => P(LIPS, fill) + (inner ? Q(LIPS, inner) : '') + P('M91.6 112.6Q100 115.2 108.4 112.6Q104.4 117.8 100 117.8Q95.6 117.8 91.6 112.6Z', '#6b1833') + L('M96.5 119.5Q100 120.4 103.5 119.5', '#fff', 1.1, 'opacity=".6"');
  const MOUTH = P('M89 112Q100 124 111 112Q100 115 89 112Z', INK) + L('M88 111.5Q100 116 112 111.5', INK, 2.2);
  /* under: eye makeup, painted on the skin below the eyes. */
  function face(sk, fem, under, iris, lip) {
    const d = dk(sk, .22), eye = x => KE(x, 93, 9, 9.5, '#fff', 'stroke-width="2"') + C(x, 94, 6.4, iris.color) + C(x, 95, 4, '#1b1033') + P(`M${x - 6} 97a6.4 6.4 0 0 0 12 0q-6 3-12 0z`, iris.glow) + C(x + 2.6, 91, 2.5, '#fff') + C(x - 2.4, 97, 1.2, '#fff');
    const lash = fem ? both(L('M72.6 90Q74 82.6 82 82.4Q89 82.6 91.4 88.6', INK, 3) + L('M73.4 87.4L67.4 84.4M75.6 84.4L70.8 79.8M79 82.8L76.4 78', INK, 2)) : '', jaw = fem ? 'M55 84Q55 40 100 40Q145 40 145 84Q145.4 105 130.6 118.4Q117.5 132.5 100 132.5Q82.5 132.5 69.4 118.4Q54.6 105 55 84Z' : HEAD;
    return K('M88 122H112V142Q100 150 88 142Z', d) + both(KC(55, 92, 8.5, sk) + L('M52 90q4 2 3 6', d, 1.8)) + K(jaw, sk) + (fem ? Q(jaw, P('M145 84Q145 106 131 119Q117 132 100 132Q92 132 84 129Q124 124 134 70Q143 64 145 84Z', d, 'opacity=".45"')) : '') + (under || '')
      + A('k', eye(82) + eye(118) + lash, { o: '100 94' }) + (fem ? both(E(68, 108, 7, 4, '#ff5d7355')) : '') + L('M98 103q3 2 5 0', d, 2.2) + (fem ? lips(lip.paint || mix(sk, '#d8345f', .55)) : MOUTH);
  }
  /* The plain figure of a pack opening ({ blank: true }): no face, no hair, no clothes, so only the item that was won shows. A part is plain until the look names one. */
  const nothing = { draw: () => '' }, PLAIN = { skin: { color: '#aeb2c6' }, iris: { color: '#7b80a0', glow: '#a9aecb' }, lip: {}, hair: { draw: () => ({}) }, hc: { color: '#6f7390', draw: () => ({ fill: '#6f7390' }) }, hat: nothing, eyes: nothing, makeup: nothing, beard: nothing, ear: nothing, back: nothing, pet: nothing, aura: nothing,
    top: { draw: ({ sk }) => both(KC(60, 198, 8.5, sk, 'stroke-width="2.2"') + K(ARM, sk)) + K(TORSO, sk) }, pants: { draw: ({ sk }) => both(K('M72 186H100V200L97 234H78Z', sk)) }, shoes: { draw: ({ sk }) => both(K('M79 226H97V238Q97 241 94 241H68Q62 240 65 235Q70 230 77 231Z', sk)) },
    bg: { draw: () => P('M0 0H200V260H0Z', G(['#3a3d57', '#232539', '#171827'])) + E(100, 243, 74, 11, '#ffffff12') } };
  const blankHead = sk => { const d = dk(sk, .22); return K('M88 122H112V142Q100 150 88 142Z', d) + both(KC(55, 92, 8.5, sk)) + K(HEAD, sk) + Q(HEAD, P('M145 84Q145 106 131 119Q117 132 100 132Q92 132 84 129Q124 124 134 70Q143 64 145 84Z', d, 'opacity=".45"') + E(82, 62, 16, 9, '#fff', 'opacity=".25"')); };
  const brows = (c, fem) => both(fem ? L('M71.6 77.4Q80 71.6 90 76', c, 2.8) : L('M73 79Q81 74 90 78', c, 4.2));

  /* Hair is a list of shapes, painted by the hair colour item and clipped to each lock, so a moving colour moves with the hair. */
  function hairPaint(hc) { const p = hc.draw(), o = uid(); def(`<g id="${o}">${p.over || ''}</g>`); return { fill: p.fill, use: p.over ? `<use href="#${o}"/>` : '', dark: dk(hc.color, .45), light: lt(hc.color, .45), hc: hc.color }; }
  const lock = (s, p) => { const [d, m, k] = Array.isArray(s) ? s : [s], o = K(d, p.fill) + (p.use ? Q(d, p.use) : '') + K(d, 'none'); return m ? A(k || 'w', o, m) : o; };

  /* The character stands a little smaller than the frame, so tall hair, hats and wings fit. */
  const FIT = 'translate(11 29) scale(.89)', VIEW = { hair: '10 -30 180 234', hc: '10 -14 180 234', hat: '10 -30 180 234', eyes: '44 40 112 145.6', iris: '64 58 72 93.6', lip: '72 80 56 72.8', makeup: '50 48 100 130', beard: '40 58 120 156', ear: '34 48 132 171.6', top: '38 96 124 161.2', pants: '53 136 94 122.2', shoes: '61 158 78 101.4', pet: '72 80 132 171.6' };
  for (const k in VIEW) { const [x, y, a, b] = VIEW[k].split(' ').map(Number); VIEW[k] = [x * .89 + 11, y * .89 + 29, a * .89, b * .89].map(v => +v.toFixed(1)).join(' '); }
  /* Parts from back to front. depth is used by the 3D preview. */
  function parts(w) {
    const g = k => worn(w, k), draw = (i, ...a) => { cur = i; const o = i.draw ? i.draw(...a) : ''; cur = {}; return typeof o == 'string' ? { f: o } : o; }, as = (i, f) => { cur = i; const o = f(); cur = {}; return o; };
    const fem = w?.body == 'female', sk = g('skin').color, lip = g('lip'), hatItem = g('hat'), cover = hatItem.cover || 0, hp = as(g('hc'), () => hairPaint(g('hc'))), h = as(g('hair'), () => g('hair').draw(hp)), ctx = { sk, hp, w };
    const bg = draw(g('bg'), ctx), aura = draw(g('aura'), ctx), back = draw(g('back'), ctx), pants = draw(g('pants'), ctx), shoes = draw(g('shoes'), ctx), top = draw(g('top'), ctx), eyes = draw(g('eyes'), ctx), hat = draw(hatItem, ctx), pet = draw(g('pet'), ctx), mk = fem ? draw(g('makeup'), ctx) : {}, beard = fem ? {} : draw(g('beard'), ctx), ear = !fem || cover > 2 ? {} : draw(g('ear'), ctx);
    // The female build is slimmer: clothes, legs and shoes are the same drawings, drawn narrower around the same middle.
    const BODY = fem ? 'translate(15.5 13.4) scale(.845 .9)' : 'translate(10 13.4) scale(.9)', LEGS = fem ? 'translate(7 -33.8) scale(.93 1.16)' : 'translate(0 -33.8) scale(1 1.16)', FEET = fem ? 'translate(7 4) scale(.93 1)' : 'translate(0 4)';
    const hide = s => cover == 1 && s ? Q('M-20 ' + (hatItem.y || 62) + 'Q100 ' + ((hatItem.y || 62) - 26) + ' 220 ' + (hatItem.y || 62) + 'V280H-20Z', s) : s;
    const hb = as(g('hair'), () => cover > 2 ? '' : hide((h.b || []).map(s => lock(s, hp)).join('') + (h.xb || ''))), hf = as(g('hair'), () => cover > 1 ? '' : hide((h.f || []).map(s => lock(s, hp)).join('') + (h.s || []).map(d => L(d, hp.dark, 1.8, 'opacity=".55"')).join('') + (h.l || []).map(d => L(d, hp.light, 2.2, 'opacity=".6"')).join('') + (h.x || '')));
    const bob = s => s && `<g transform="${FIT}"><g class="bob">${s}</g></g>`;
    return [
      { k: 'bg', z: -60, s: Q('M18 0H182Q200 0 200 18V242Q200 260 182 260H18Q0 260 0 242V18Q0 0 18 0Z', bg.f + (bg.x || '')) },
      { k: 'aura', z: -34, s: (aura.b || '') + (w?.solo ? '' : E(100, 243, 46, 6, '#00000070')) },
      { k: 'back', z: -22, s: bob((back.b ?? back.f)) },
      { k: 'hairb', z: -2, s: bob((hat.b || '') + (ear.b || '') + `<g transform="${BODY}">${top.b || ''}</g>` + hb) }, // long hair hangs behind the body, in front of wings and capes
      { k: 'legs', z: 0, s: bob(`<g transform="${LEGS}">${top.legs ?? pants.f}</g><g transform="${FEET}">${top.feet ?? shoes.f}</g>`) },
      { k: 'body', z: 8, s: bob(`<g transform="${BODY}">${top.f}${back.b === undefined ? '' : back.f || ''}</g>`) },
      { k: 'head', z: 16, s: bob((w?.solo ? mk.u || '' : w?.blank && !['makeup', 'lip', 'iris'].some(k => k in w) ? blankHead(sk) : face(sk, fem, mk.u, g('iris'), lip) + brows(hp.dark, fem)) + (eyes.u || '') + (mk.f || '') + (fem && lip.paint && mk.f ? lips(lip.paint) : '') + (beard.f || '')) },
      { k: 'hair', z: 24, s: bob(hatItem.under ? hat.f + hf : hf) },
      { k: 'ear', z: 28, s: bob(ear.f) },
      { k: 'eyes', z: 32, s: bob(eyes.f) },
      { k: 'hat', z: 34, s: bob(hatItem.under ? '' : hat.f) },
      { k: 'pet', z: 44, s: pet.f && `<g transform="${FIT}">${pet.f}</g>` },
      { k: 'fx', z: 56, s: aura.f || '' }
    ];
  }
  /* Only the background, to fill a wide stage. */
  function backdrop(w) { start(); const i = worn(w, 'bg'); cur = i; const o = i.draw({}), s = typeof o == 'string' ? o : o.f + (o.x || ''), d = defs.join(''); cur = {}; defs = []; return `<svg viewBox="0 0 200 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>${d}</defs>${s}</svg>`; }
  const start = () => { defs = []; }, tag = (view, extra = '') => `<svg viewBox="${VIEW[view] || (/ /.test(view) ? view : '0 0 200 260')}" role="img" aria-label="Character" ${extra}>`;
  /* Only the item: the shop shows goods, not a person. Everything in the plain figure's skin color goes. crop: the part of the picture the item fills (crops.js). */
  const solo = i => i.slot && { blank: true, solo: true, body: bodyFor(i) || 'male', hc: 'brown', ...(i.slot == 'hc' && { hair: 'long' }), [i.slot]: i.id }, crop = i => Cosmetics.CROPS?.[i.id] || (i.slot == 'hc' ? '5 30 190 170' : 'full');
  const SKIN = PLAIN.skin.color, NAKED = new RegExp('<\\w+[^<>]*fill="(?:' + [SKIN, dk(SKIN, .3), dk(SKIN, .25)].join('|') + ')"[^<>]*/>', 'g'), bare = (w, s) => w?.solo ? s.replace(NAKED, '') : s;
  /* The character as one picture. view: a slot name zooms in on that part. */
  function hero(w, view) { start(); const p = parts(w).filter(x => !w?.solo || x.k != 'bg' || 'bg' in w), s = bare(w, p.map(x => x.s).join('')), d = defs.join(''); defs = []; return `${tag(view)}<defs>${d}</defs>${s}</svg>`; }
  /* The character as real layers at different depths, for the 3D preview. Every layer stays animated. */
  function layers(w, view) { start(); const p = parts(w), d = defs.join(''); defs = []; const list = p.filter(x => x.s); return `<div class="doll3d">${list.map((x, i) => `<div class="d3 d3-${x.k}${x.s.includes('class="bob"') ? ' sway' : ''}" style="--z:${x.z}px">${tag(view)}${i ? '' : `<defs>${d}</defs>`}${x.s}</svg></div>`).join('')}</div>`; }

  /* Does the item itself move? Used by the market, the build check and the tests. */
  function moving(i) { start(); const sk = '#e8ae7e', hp = { fill: '#000', use: '', dark: '#000', light: '#000', hc: '#000' }; cur = i; let o = i.draw ? i.draw(i.slot == 'hair' ? hp : { sk, hp, w: {} }) : ''; if (o && (o.b || o.f) && i.slot == 'hair') o = [...(o.b || []), ...(o.f || [])].map(s => lock(s, hp)).join('') + (o.x || '') + (o.xb || ''); cur = {}; const d = defs.join(''); defs = []; return /class="ca/.test((typeof o == 'string' ? o : JSON.stringify(o)).replace(/\\"/g, '"') + d); }

  return { moving, frozen, kit: { finish, FOLDS, INK, LINE, P, K, L, C, KC, E, KE, R, KR, T, I, mir, both, at, star, spark, gear, bolt, G, GU, RG, Q, A, mix, dk, lt, uid, TORSO, ARM, SHORT, flip, HEAD, def, lock, lips, LIPS, MOUTH, fine }, add, items, index, worn, bodyFor, hero, solo, crop, layers, backdrop };
})();
