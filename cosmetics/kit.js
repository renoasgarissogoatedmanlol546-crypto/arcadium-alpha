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

  /* Motion. Kinds: m scroll, w swing, s turn, p fade, g grow, d dash flow, b sway, r drift away, h hue, k blink, f flicker, o step frames. */
  const A = (kind, s, o = {}) => { const v = []; if (o.t) v.push('--t:' + Math.abs(o.t) + 's'); if (o.d) v.push('--d:-' + (+o.d).toFixed(2) + 's'); if (o.x != null) v.push('--x:' + o.x + 'px'); if (o.y != null) v.push('--y:' + o.y + 'px'); if (o.a != null) v.push('--a:' + o.a + 'deg'); if (o.s != null) v.push('--s:' + o.s); if (o.o) { const [x, y] = o.o.split(' '); v.push('transform-origin:' + x + 'px ' + y + 'px'); } if (o.t < 0) v.push('animation-direction:reverse'); if (kind == 'r' && o.d) { const k = o.d / (o.t || 4) % 1; v.push(`transform:translate(${((o.x || 0) * k).toFixed(1)}px,${((o.y || 0) * k).toFixed(1)}px)`); /* where it rests when motion is off */ } return `<g class="ca ca-${kind}" style="${v.join(';')}">${s}</g>`; };

  /* Colour maths, for shading made from an item's own colour. */
  const mix = (a, b, t) => { const h = c => { c = c.slice(1); if (c.length < 5) c = [...c].map(x => x + x).join(''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); }, p = h(a), q = h(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const dk = (c, t = .3) => mix(c, '#0a0618', t), lt = (c, t = .3) => mix(c, '#ffffff', t);

  const items = [], index = new Map(), first = {};
  /* Each row: id, name, rarity 0-5, main colour, draw function, options {price, lim, col, set, bp, prem, cover, view, over, air}. */
  const add = (slot, rows) => rows.forEach(([id, name, r, color, draw, o = {}]) => { const i = { slot, id, name, r, color, draw, ...o }; if (index.has(slot + ':' + id)) throw new Error('Two items called ' + slot + ':' + id); items.push(i); index.set(slot + ':' + id, i); first[slot] = first[slot] || i; });
  const worn = (w, k) => (w && index.get(k + ':' + w[k])) || first[k];

  /* Body shapes shared by the garments. */
  const TORSO = 'M66 149Q69 134 86 133H114Q131 134 134 149L130 198Q100 203 70 198Z', ARM = 'M70 139Q53 138 51 156L49 188Q49 195 56 195H65Q70 195 71 189L74 152Z', SHORT = 'M70 139Q53 138 51 156L49 168Q58 174 71 171L74 152Z';
  const flip = d => d.replace(/([MLQCTS])([^MLQCTSHVZ]*)|H([\d.]+)/g, (m, c, n, h) => h ? 'H' + (200 - h) : c + n.trim().split(/[ ,]+/).map((v, i) => i % 2 ? v : +(200 - v).toFixed(1)).join(' '));
  const HEAD = 'M55 84Q55 40 100 40Q145 40 145 84Q145 106 131 119Q117 132 100 132Q83 132 69 119Q55 106 55 84Z';

  function face(sk) {
    const d = dk(sk, .22), eye = x => KE(x, 93, 9, 9.5, '#fff', 'stroke-width="2"') + C(x, 94, 6.4, '#4b2a9e') + C(x, 95, 4, '#1b1033') + P(`M${x - 6} 97a6.4 6.4 0 0 0 12 0q-6 3-12 0z`, '#8f6bff') + C(x + 2.6, 91, 2.5, '#fff') + C(x - 2.4, 97, 1.2, '#fff');
    return K('M88 122H112V142Q100 150 88 142Z', d) + both(KC(55, 92, 8.5, sk) + L('M52 90q4 2 3 6', d, 1.8)) + K(HEAD, sk) + P('M145 84Q145 106 131 119Q117 132 100 132Q92 132 84 129Q124 124 134 70Q143 64 145 84Z', d, 'opacity=".45"')
      + A('k', eye(82) + eye(118), { o: '100 94' }) + E(68, 108, 7, 4, '#ff5d7355') + E(132, 108, 7, 4, '#ff5d7355') + L('M98 103q3 2 5 0', d, 2.2) + P('M89 112Q100 124 111 112Q100 115 89 112Z', '#7a1f3d') + L('M88 111.5Q100 116 112 111.5', INK, 2.2);
  }
  const brows = c => both(L('M73 79Q81 74 90 78', c, 4.2));

  /* Hair is a list of shapes, painted by the hair colour item and clipped to each lock, so a moving colour moves with the hair. */
  function hairPaint(hc) { const p = hc.draw(), o = uid(); def(`<g id="${o}">${p.over || ''}</g>`); return { fill: p.fill, use: p.over ? `<use href="#${o}"/>` : '', dark: dk(hc.color, .45), light: lt(hc.color, .45), hc: hc.color }; }
  const lock = (s, p) => { const [d, m, k] = Array.isArray(s) ? s : [s], o = K(d, p.fill) + (p.use ? Q(d, p.use) : '') + K(d, 'none'); return m ? A(k || 'w', o, m) : o; };

  /* The character stands a little smaller than the frame, so tall hair, hats and wings fit. */
  const FIT = 'translate(11 29) scale(.89)', VIEW = { hair: '10 -30 180 234', hc: '10 -14 180 234', hat: '10 -30 180 234', eyes: '44 40 112 145.6', top: '38 108 124 161.2', pants: '53 140 94 122.2', shoes: '61 162 78 101.4', pet: '72 80 132 171.6' };
  for (const k in VIEW) { const [x, y, a, b] = VIEW[k].split(' ').map(Number); VIEW[k] = [x * .89 + 11, y * .89 + 29, a * .89, b * .89].map(v => +v.toFixed(1)).join(' '); }
  /* Parts from back to front. depth is used by the 3D preview. */
  function parts(w) {
    const g = k => worn(w, k), draw = (i, ...a) => { const o = i.draw ? i.draw(...a) : ''; return typeof o == 'string' ? { f: o } : o; };
    const sk = g('skin').color, hatItem = g('hat'), cover = hatItem.cover || 0, hp = hairPaint(g('hc')), h = g('hair').draw(hp), ctx = { sk, hp, w };
    const bg = draw(g('bg'), ctx), aura = draw(g('aura'), ctx), back = draw(g('back'), ctx), pants = draw(g('pants'), ctx), shoes = draw(g('shoes'), ctx), top = draw(g('top'), ctx), eyes = draw(g('eyes'), ctx), hat = draw(hatItem, ctx), pet = draw(g('pet'), ctx);
    const hide = s => cover == 1 && s ? Q('M-20 ' + (hatItem.y || 62) + 'Q100 ' + ((hatItem.y || 62) - 26) + ' 220 ' + (hatItem.y || 62) + 'V280H-20Z', s) : s;
    const hb = cover > 2 ? '' : hide((h.b || []).map(s => lock(s, hp)).join('') + (h.xb || '')), hf = cover > 1 ? '' : hide((h.f || []).map(s => lock(s, hp)).join('') + (h.s || []).map(d => L(d, hp.dark, 1.8, 'opacity=".55"')).join('') + (h.l || []).map(d => L(d, hp.light, 2.2, 'opacity=".6"')).join('') + (h.x || ''));
    const bob = s => s && `<g transform="${FIT}"><g class="bob">${s}</g></g>`;
    return [
      { k: 'bg', z: -60, s: Q('M18 0H182Q200 0 200 18V242Q200 260 182 260H18Q0 260 0 242V18Q0 0 18 0Z', bg.f + (bg.x || '')) },
      { k: 'aura', z: -34, s: (aura.b || '') + E(100, 243, 46, 6, '#00000070') },
      { k: 'back', z: -22, s: bob((back.b ?? back.f)) },
      { k: 'hairb', z: -10, s: bob((hat.b || '') + (h.far || '')) },
      { k: 'legs', z: 0, s: bob(`<g transform="translate(0 -33.8) scale(1 1.16)">${pants.f}</g><g transform="translate(0 4)">${shoes.f}</g>`) },
      { k: 'body', z: 8, s: bob(`<g transform="translate(10 13.4) scale(.9)">${top.f}${back.b === undefined ? '' : back.f || ''}</g>`) },
      { k: 'head', z: 16, s: bob(hb + face(sk) + (eyes.u || '') + brows(hp.dark)) },
      { k: 'hair', z: 24, s: bob(hatItem.under ? hat.f + hf : hf) },
      { k: 'eyes', z: 32, s: bob(eyes.f) },
      { k: 'hat', z: 34, s: bob(hatItem.under ? '' : hat.f) },
      { k: 'pet', z: 44, s: pet.f && `<g transform="${FIT}">${pet.f}</g>` },
      { k: 'fx', z: 56, s: aura.f || '' }
    ];
  }
  const start = () => { defs = []; }, tag = (view, extra = '') => `<svg viewBox="${VIEW[view] || '0 0 200 260'}" role="img" aria-label="Character" ${extra}>`;
  /* The character as one picture. view: a slot name zooms in on that part. */
  function hero(w, view) { start(); const p = parts(w), s = p.map(x => x.s).join(''), d = defs.join(''); defs = []; return `${tag(view)}<defs>${d}</defs>${s}</svg>`; }
  /* The character as real layers at different depths, for the 3D preview. Every layer stays animated. */
  function layers(w, view) { start(); const p = parts(w), d = defs.join(''); defs = []; const list = p.filter(x => x.s); return `<div class="doll3d">${list.map((x, i) => `<div class="d3 d3-${x.k}" style="--z:${x.z}px">${tag(view)}${i ? '' : `<defs>${d}</defs>`}${x.s}</svg></div>`).join('')}</div>`; }

  return { kit: { INK, LINE, P, K, L, C, KC, E, KE, R, KR, T, I, mir, both, at, star, spark, gear, bolt, G, GU, RG, Q, A, mix, dk, lt, uid, TORSO, ARM, SHORT, flip, HEAD, def }, add, items, index, worn, hero, layers };
})();
