/* Artwork painted onto the pack and the card. The card front shows the exact item it is given. */
const T = window.THREE;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const texture = c => { const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; t.flipY = false; return t; }; // glTF texture coordinates start at the top
const TAU = Math.PI * 2, ART = 'ARCADIUM', RAINBOW = ['#ffd34d', '#ff4fd8', '#3ee6ff'];
export const fontsReady = () => Promise.race([Promise.all(['400 40px Bungee', '700 40px Sora', '700 40px Inter'].map(f => document.fonts?.load(f))).catch(() => { }), new Promise(r => setTimeout(r, 1200))]);

function emblem(x, cx, cy, s) { x.beginPath(); [[0, -1], [.84, 1], [.36, 1], [0, .1], [-.36, 1], [-.84, 1]].forEach(([a, b], i) => i ? x.lineTo(cx + a * s, cy + b * s) : x.moveTo(cx + a * s, cy + b * s)); x.closePath(); }
function fitText(x, text, cx, y, max, size, font, color) { do x.font = font.replace('$', size); while (x.measureText(text).width > max && (size -= 2) > 10); x.fillStyle = color; x.textAlign = 'center'; x.fillText(text, cx, y); }
const seeded = n => () => (n = n * 16807 % 2147483647) / 2147483647;

// one motif per rarity, used on both the pack and the card
function motif(x, w, h, r, cfg) {
  const rnd = seeded(77 + r), cx = w / 2, cy = h * .46; x.save(); x.lineCap = 'round';
  if (r == 0) { x.strokeStyle = '#ffffff'; x.globalAlpha = .09; x.lineWidth = w * .012; for (let i = -h; i < w + h; i += w * .07) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i - h * .5, h); x.stroke(); } }
  if (r == 1) for (let i = 0; i < 46; i++) { const a = rnd() * TAU, d = w * (.2 + rnd() * .75), s = w * (.05 + rnd() * .1); x.save(); x.translate(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 1.2); x.rotate(a); x.globalAlpha = .1 + rnd() * .28; x.fillStyle = rnd() < .3 ? cfg.accent : cfg.main; x.beginPath(); x.moveTo(-s, 0); x.quadraticCurveTo(0, -s * .7, s, 0); x.quadraticCurveTo(0, s * .7, -s, 0); x.fill(); x.restore(); }
  if (r == 2) for (let i = 0; i < 60; i++) { const px = rnd() * w, py = rnd() * h, s = w * (.05 + rnd() * .2); x.globalAlpha = .06 + rnd() * .2; x.fillStyle = rnd() < .5 ? cfg.accent : cfg.main; x.beginPath(); x.moveTo(px, py - s); x.lineTo(px + s * .34, py); x.lineTo(px, py + s); x.lineTo(px - s * .34, py); x.fill(); x.globalAlpha *= 1.4; x.fillStyle = '#fff'; x.beginPath(); x.moveTo(px, py - s); x.lineTo(px + s * .34, py); x.lineTo(px, py + s); x.fill(); }
  if (r == 3) { for (let k = 0; k < 9; k++) { x.strokeStyle = k % 3 ? cfg.main : cfg.accent; x.lineWidth = w * (.008 + k % 3 * .008); x.globalAlpha = .4; x.beginPath(); for (let i = 0; i < 70; i++) { const a = k / 9 * TAU + i * .07, d = w * .07 + i * w * .0135; x.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 1.15); } x.stroke(); } }
  if (r == 4) { for (let i = 0; i < 32; i++) { x.save(); x.translate(cx, cy); x.rotate(i / 32 * TAU); x.globalAlpha = i % 2 ? .34 : .16; x.fillStyle = cfg.main; x.beginPath(); x.moveTo(0, 0); x.lineTo(-w * .045, -h); x.lineTo(w * .045, -h); x.fill(); x.restore(); } x.globalAlpha = .7; x.strokeStyle = '#ffe9a8'; x.lineWidth = w * .008; for (const k of [.36, .385]) { x.beginPath(); x.arc(cx, cy, w * k, 0, TAU); x.stroke(); } }
  if (r == 5) { for (let i = 0; i < 48; i++) { x.save(); x.translate(cx, cy); x.rotate(i / 48 * TAU); x.globalAlpha = .1 + (i % 4) * .07; x.fillStyle = RAINBOW[i % 3]; x.beginPath(); x.moveTo(0, 0); x.lineTo(-w * .034, -h); x.lineTo(w * .034, -h); x.fill(); x.restore(); } for (let i = 0; i < 160; i++) { x.globalAlpha = .3 + rnd() * .7; x.fillStyle = '#fff'; x.beginPath(); x.arc(rnd() * w, rnd() * h, w * .001 + rnd() * w * .004, 0, TAU); x.fill(); } RAINBOW.forEach((q, i) => { x.globalAlpha = .8; x.strokeStyle = q; x.lineWidth = w * .007; x.beginPath(); x.ellipse(cx, cy, w * (.44 - i * .03), w * .15, -.5 + i * .52, 0, TAU); x.stroke(); }); }
  x.restore();
}
function backdrop(x, w, h, cfg, edge = 1) { const g = x.createLinearGradient(0, 0, w * .7, h); g.addColorStop(0, cfg.main); g.addColorStop(.28, cfg.deep); g.addColorStop(.74, cfg.deep); g.addColorStop(1, cfg.accent); x.fillStyle = cfg.deep; x.fillRect(0, 0, w, h); x.globalAlpha = edge; x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalAlpha = 1; }
function ink(x, w, h, r, cfg) { const g = x.createLinearGradient(w * .2, h * .2, w * .8, h * .7); if (r == 5) RAINBOW.forEach((q, i) => g.addColorStop(i / 2, q)); else { g.addColorStop(0, '#fff'); g.addColorStop(.5, cfg.hot); g.addColorStop(1, cfg.main); } return g; }

export function packArt(rarity, cfg, category) {
  const W = 768, H = 1097, front = canvas(W, H), back = canvas(W, H), bump = canvas(W, H);
  for (const [i, [, x]] of [front, back].entries()) {
    backdrop(x, W, H, cfg); motif(x, W, H, rarity, cfg);
    if (rarity != 4) { const foil = x.createLinearGradient(0, 0, W, 0); ['#8f96ab', '#eef1fb', '#a6acc0', '#f7f8ff', '#8f96ab'].forEach((q, k) => foil.addColorStop(k / 4, q)); x.fillStyle = foil; x.fillRect(0, 0, W, H * .056); x.fillRect(0, H * .944, W, H * .056); }
    if (i) { x.fillStyle = '#0008'; x.fillRect(W * .12, H * .36, W * .76, H * .26); fitText(x, ART, W / 2, H * .43, W * .6, 60, '400 $px Bungee,Sora,sans-serif', '#fff'); fitText(x, 'One ' + cfg.name + ' cosmetic', W / 2, H * .5, W * .66, 34, '700 $px Inter,sans-serif', cfg.hot); fitText(x, 'new, or a spare copy.', W / 2, H * .545, W * .66, 34, '700 $px Inter,sans-serif', cfg.hot); continue; }
    x.shadowColor = cfg.main; x.shadowBlur = 50; emblem(x, W / 2, H * .41, W * .27); x.fillStyle = ink(x, W, H, rarity, cfg); x.fill(); x.shadowBlur = 0; x.lineWidth = 9; x.strokeStyle = '#ffffffe0'; x.lineJoin = 'round'; x.stroke();
    fitText(x, ART, W / 2, H * .7, W * .8, 104, '400 $px Bungee,Sora,sans-serif', '#fff');
    x.fillStyle = cfg.main; x.beginPath(); x.roundRect(W * .2, H * .735, W * .6, H * .055, 30); x.fill(); fitText(x, (category == 'All' ? 'COSMETIC' : category.toUpperCase()) + ' PACK', W / 2, H * .775, W * .54, 38, '700 $px Sora,sans-serif', '#0c0a18');
    fitText(x, cfg.symbol + ' ' + cfg.name.toUpperCase(), W / 2, H * .845, W * .6, 34, '700 $px Inter,"Segoe UI Symbol",sans-serif', cfg.hot);
  }
  const x = bump[1]; x.fillStyle = '#808080'; x.fillRect(0, 0, W, H); if (rarity != 4) for (const top of [0, H * .944]) for (let y = 0; y < H * .056; y += 9) { x.fillStyle = '#e0e0e0'; x.fillRect(0, top + y, W, 4); } // crimped seals
  x.filter = 'blur(1px)'; emblem(x, W / 2, H * .41, W * .27); x.fillStyle = '#c8c8c8'; x.fill(); const b = texture(bump[0]); b.encoding = T.LinearEncoding; return { front: texture(front[0]), back: texture(back[0]), bump: b };
}

// turns the site's character drawing into an image, so the card always shows the real item
function picture(svg) {
  const box = document.createElement('div'); box.innerHTML = svg; const e = box.querySelector('svg'); e.setAttribute('width', 800); e.setAttribute('height', 1040); e.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  return new Promise(done => { const i = new Image(); i.onload = () => done(i); i.onerror = () => done(null); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(e)); });
}
export async function cardArt(rarity, cfg, { svg, name, slot }) {
  const W = 768, H = 1075, [fc, x] = canvas(W, H), [bc, y] = canvas(W, H), art = await picture(svg);
  backdrop(x, W, H, cfg, .8); motif(x, W, H, rarity, cfg); const ax = W * .095, ay = H * .062, aw = W * .81, ah = H * .68;
  x.save(); x.beginPath(); x.roundRect(ax, ay, aw, ah, 26); x.clip(); x.fillStyle = '#191233'; x.fillRect(ax, ay, aw, ah); if (art) { const k = Math.max(aw / 800, ah / 1040); x.drawImage(art, ax + (aw - 800 * k) / 2, ay + (ah - 1040 * k) / 2, 800 * k, 1040 * k); } x.restore();
  x.lineWidth = 7; x.strokeStyle = ink(x, W, H, rarity, cfg); x.beginPath(); x.roundRect(ax, ay, aw, ah, 26); x.stroke();
  x.fillStyle = '#07060fd8'; x.beginPath(); x.roundRect(W * .075, H * .765, W * .85, H * .17, 24); x.fill(); x.lineWidth = 3; x.strokeStyle = cfg.main; x.stroke();
  fitText(x, name, W / 2, H * .83, W * .76, 58, '700 $px Sora,sans-serif', '#fff'); fitText(x, cfg.symbol + ' ' + cfg.name.toUpperCase() + '  ·  ' + slot.toUpperCase(), W / 2, H * .895, W * .74, 32, '700 $px Inter,"Segoe UI Symbol",sans-serif', cfg.main);
  backdrop(y, W, H, cfg, .9); motif(y, W, H, rarity, cfg); y.lineWidth = 6; y.strokeStyle = cfg.main; y.beginPath(); y.roundRect(W * .08, H * .06, W * .84, H * .88, 30); y.stroke(); y.shadowColor = cfg.main; y.shadowBlur = 60; emblem(y, W / 2, H * .46, W * .24); y.fillStyle = ink(y, W, H, rarity, cfg); y.fill(); y.shadowBlur = 0; fitText(y, ART, W / 2, H * .8, W * .66, 66, '400 $px Bungee,Sora,sans-serif', '#fff');
  return { front: texture(fc), back: texture(bc), drawn: !!art };
}
