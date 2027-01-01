/* The Packs page and the Owned section of the Character tab.
   A pack holds one item of its rarity from every category. The server picks it (pack_pick) with the same rule as packPool.
   S.own lists what a player has, S.dup counts the spare copies. Both only change through a receipt from the server. */
const copiesOf = i => hasIt(i) ? 1 + (S.dup[Cosmetics.key(i)] || 0) : 0;
const copyTag = (to, i) => { const n = copiesOf(i); if (n < 2) return; const t = el('b', to, '×' + n.toLocaleString()); t.className = 'copies'; t.title = n + ' copies'; t.setAttribute('aria-label', n + ' copies'); };

/* ---------- packs ---------- */
// The chance of a duplicate, as the server counts it (pack_pool): the more of the pack a player owns, the higher. The owner sets [highest chance in percent, curve] per rarity.
let PACK_ODDS = [[80, 1], [78, 1.1], [75, 1.2], [72, 1.3], [68, 1.4], [65, 1.5]];
const dupChance = (r, had, n, [most, curve] = PACK_ODDS[r]) => !had ? 0 : had == n ? 1 : most / 100 * (had / n) ** curve;
const percent = x => x > 0 && x < .01 ? 'under 1%' : x < 1 && x > .99 ? 'over 99%' : Math.round(x * 100) + '%';
let packRar = 5;
const packPool = r => WEAR.filter(i => i.pack && !i.off && i.r == r && fits(i)); // never something this character cannot wear
// The hardest to find: not always in the shop, then the animated ones. One per category first, so the row shows what kinds there are.
const packBest = (pool, n = 6) => {
  const hard = i => (i.price > 0 ? 0 : 2) + (Cosmetics.moving(i) ? 1 : 0), l = [...pool].sort((a, b) => hard(b) - hard(a)), racks = new Set(), first = l.filter(i => !racks.has(rackOf(i)) && racks.add(rackOf(i)));
  return [...first, ...l.filter(i => !first.includes(i))].slice(0, n).sort((a, b) => hard(b) - hard(a));
};
const PACK_SAY = ['A simple start for a new look.', 'A little more color, a little more character.', 'Cool pieces that people notice.', 'Bold designs with a dark side.', 'Gold standard. Most of these move.', 'The top of ARCADIUM. Every item is alive.'];
function packs() {
  const app = $('#app'), kept = $('#app .show3d'), r = packRar, name = RAR[r], pool = packPool(r), n = pool.length, had = pool.filter(ownsIt).length, dup = dupChance(r, had, n), { price, sell } = PACKS[r]; app.replaceChildren();
  el('h2', app, 'Packs'); el('p', app, 'Pick a rarity. Each pack holds one cosmetic of that rarity, and it can be anything from a hat to a pet.' + (free() ? ' TEST MODE: free.' : '')).className = 'sub';
  const shelf = el('div', app); shelf.className = 'packs'; shelf.setAttribute('role', 'group'); shelf.setAttribute('aria-label', 'Pack rarity');
  RAR.forEach((t, k) => { const b = el('button', shelf); b.className = 'pack r' + k + (k == r ? ' sel' : ''); b.setAttribute('aria-pressed', k == r); b.style.setProperty('--c', RCOL[k]); b.insertAdjacentHTML('beforeend', packIcon(k)); el('strong', b, t); const p = el('b', b); p.innerHTML = COIN; p.append(PACKS[k].price.toLocaleString()); b.onclick = () => { if (asking || k == packRar) return; packRar = k; Motion.fresh(); packs(); $('#app .pack.sel').focus({ preventScroll: true }); }; });
  const won = S.pend.id && WEAR.find(i => i.id == S.pend.item); if (won) cinema(won); else recover().then(x => { if (x && $('#openPack')) packs(); });

  const st = el('section', app), show = el('div', st), info = el('div', st); st.className = 'pk-stage r' + r; st.style.setProperty('--c', RCOL[r]); st.setAttribute('aria-label', name + ' Pack'); show.className = 'pk-view'; info.className = 'pk-info'; show.innerHTML = packIcon(r);
  tag(info, { r }); el('h3', info, name + ' Pack'); el('p', info, PACK_SAY[r]);
  const dl = el('dl', info); [['Inside', '1 ' + name + ' item'], ['Possible items', n.toLocaleString()], ['You own', had.toLocaleString() + ' of ' + n.toLocaleString()], ['Chance of something new', n ? percent(1 - dup) : 'None']].forEach(([k, v]) => { const d = el('div', dl); el('dt', d, k); el('dd', d, v); });
  const b = buyButton(el('button', info), 'pack', 'Open pack', free() ? 'free test' : price); b.id = 'openPack'; b.style.setProperty('--ac', RCOL[r]); b.disabled = !n || asking; b.onclick = () => buyPack();
  el('p', info, n ? 'You can get something you already have. Keep it as a spare, trade it, or sell it back for ' + sell.toLocaleString() + ' ARC right after opening.' : 'There is nothing in this pack right now.').className = 'sub';
  if (!Motion.quiet('pack') && Motion.level.webgl) { if (kept?.dataset.rar == r) show.append(kept); else { const h = el('div', show); h.className = 'show3d'; h.dataset.cat = 'All'; h.dataset.rar = r; el('small', h, 'Drag to spin'); } showcase(kept ? 0 : 650); }
  else if (!Motion.calm() && !Motion.level.webgl) { const p = el('p', app, 'The 3D packs and opening animations are off because graphics are set to ' + GFX[S.gfx].name + '. '); p.className = 'notice'; el('button', p, 'Turn them on').onclick = () => { setGfx('high'); Motion.fresh(); packs(); }; }
  import('./cinematic/audio.js').catch(() => { }); // ready before the simple opening needs it

  if (n) {
    el('h3', app, 'The rarest things inside'); el('p', app, 'Possible rewards, not guaranteed. These are the hardest to find anywhere else. The more of this rarity you own, the higher the chance of a duplicate: ' + percent(dup) + ' for you right now.' + (had && had < n ? ' Every item you do not own has the same chance, 1 in ' + Math.round((n - had) / (1 - dup)).toLocaleString() + '.' : n ? ' Every item has the same chance, 1 in ' + n.toLocaleString() + '.' : '')).className = 'sub';
    const top = el('div', app); top.className = 'pk-top'; packBest(pool).forEach(i => { const c = el('button', top); c.className = 'item r' + r; c.style.setProperty('--c', RCOL[r]); const pic = itemArt(c, i, true); if (r == 5) Aura.wrap(pic, i, 5); el('strong', c, i.name); tag(c, i); el('small', c, CATS[rackOf(i)] + (ownsIt(i) ? ', you own it' : '')); copyTag(c, i); c.onclick = () => visit(() => character(rackOf(i), i.id), 'char'); });
    const all = el('details', app); all.className = 'pk-all'; el('summary', all, 'See all ' + n.toLocaleString() + ' possible items'); all.ontoggle = () => {
      if (!all.open || all.children.length > 1) return; let at = 'all'; const racks = Object.keys(CATS).filter(k => pool.some(i => rackOf(i) == k)), bar = el('div', all), grid = el('div', all); grid.className = 'closet';
      const paint = () => { bar.replaceChildren(); chips(bar, [['all', 'Everything', n], ...racks.map(k => [k, CATS[k], pool.filter(i => rackOf(i) == k).length])], at, k => { at = k; paint(); }); grid.replaceChildren(); grow(grid, pool.filter(i => at == 'all' || rackOf(i) == at), i => { const c = el('div', grid); c.className = 'item r' + r + (ownsIt(i) ? ' have' : ''); c.style.setProperty('--c', RCOL[r]); itemArt(c, i); el('strong', c, i.name); el('small', c, ownsIt(i) ? '✓ Owned' : CATS[rackOf(i)]); copyTag(c, i); }); }; paint();
    };
  }
  const pv = el('details', app); el('summary', pv, 'Preview the six reveal styles (no purchase, no reward)'); RAR.forEach((t, k) => el('button', pv, t).onclick = () => cinema(WEAR.find(i => i.slot == 'back' && rarity(i) == k && !isNone(i)), true));
}
const chips = (to, list, at, go) => { to.className = 'chip-row'; to.setAttribute('role', 'group'); list.forEach(([k, t, n]) => { const b = el('button', to, t); el('small', b, n.toLocaleString()); b.setAttribute('aria-pressed', k == at); if (k == at) b.className = 'go'; b.onclick = () => { go(k); to.querySelector('.go')?.focus({ preventScroll: true }); }; }); };
async function buyPack(r = packRar) {
  const { price } = PACKS[r], b = $('#openPack'); if (b) { working(b, 'Opening…'); }
  await serverAsk('open_pack', { pack: 'All', rarity: r, free: free() }, () => { if (S.pend.id) return false; if (!free() && S.arc < price) return broke({ name: RAR[r] + ' Pack', price }), false; return true; });
  if ($('#openPack')) packs();
}
async function settlePack(item, id, sell) {
  if (sell) return serverAsk('sell_pack', { pack: id }, () => S.pend.id == id);
  await packLock(() => { freshSave(); if (S.pend.id != id) return; S.pend = {}; save(); notify(item.name + ' added to your inventory', 'cosmetic'); });
}

/* ---------- owned: a section of the Character tab ---------- */
const ow = { cat: 'all', sort: 'rar', q: '', miss: false, key: '' };
const charTabs = (to, at) => { const b = el('div', to); segments(b, [['room', 'Dressing room'], ['owned', 'Owned']], at, k => visit(k == 'owned' ? owned : () => character(), 'char'), 'chartabs'); };
function owned() {
  const app = $('#app'), order = Object.keys(CATS), { key } = Cosmetics; app.replaceChildren(); charTabs(app, 'owned');
  const every = [...WEAR.filter(i => !isNone(i) && !['skin', 'iris', 'lip'].includes(i.slot)), ...Cosmetics.extras].filter(i => !i.royal || hasIt(i)), mine = every.filter(hasIt), spare = mine.reduce((n, i) => n + copiesOf(i) - 1, 0), age = new Map(S.own.map((k, n) => [k, n]));
  const head = el('div', app); head.className = 'ow-head'; el('h2', head, 'Owned'); el('p', head, mine.length.toLocaleString() + ' of ' + every.length.toLocaleString() + ' cosmetics' + (spare ? ', and ' + spare.toLocaleString() + (spare == 1 ? ' spare copy' : ' spare copies') : '')).className = 'sub';
  const cols = el('div', app), side = el('aside', cols), main = el('div', cols), cat = el('div', main), bar = el('div', main), grid = el('div', main); cols.className = 'ow'; side.className = 'ow-side panel'; side.setAttribute('aria-live', 'polite'); bar.className = 'ow-bar'; grid.className = 'closet ow-grid'; let cards = [];
  const q = el('input', bar); q.type = 'search'; q.placeholder = 'Search what you own'; q.setAttribute('aria-label', q.placeholder); q.value = ow.q; q.oninput = () => { ow.q = q.value; paint(); };
  const s = el('select', bar); s.setAttribute('aria-label', 'Sort'); [['rar', 'Rarest first'], ['new', 'Newest first'], ['cat', 'By category'], ['name', 'A to Z'], ['dup', 'Most copies']].forEach(([v, t]) => el('option', s, t).value = v); s.value = ow.sort; s.onchange = () => { ow.sort = s.value; paint(); };
  const l = el('label', bar), m = el('input', l); l.className = 'tick'; m.type = 'checkbox'; m.checked = ow.miss; l.append(' Show what is missing'); m.onchange = () => { ow.miss = m.checked; paint(); };
  // Marks only, so putting something on does not rebuild the grid.
  const marks = () => cards.forEach(([c, note, i]) => { const own = hasIt(i), on = isOn(i); c.classList.toggle('sel', on); c.classList.toggle('picked', key(i) == ow.key); note.textContent = on ? '★ Equipped' : own ? fits(i) ? '✓ Owned' : '✓ Owned, for ' + bodyFor(i) : '🔒 Not owned'; });
  const detail = () => {
    side.replaceChildren(); const i = every.find(x => key(x) == ow.key); stage3d(side, i?.slot ? wearing(i) : S.wear); const d = el('div', side); if (!i) { el('h3', d, 'Your look'); el('p', d, 'Pick an item to see it on your character.').className = 'sub'; return; }
    el('h3', d, i.name); tag(d, i); copyTag(d, i); if (i.lore) el('p', d, i.lore).className = 'lore'; const own = hasIt(i), n = copiesOf(i); el('p', d, CATS[rackOf(i)] + (bodyFor(i) ? ' for ' + bodyFor(i) + ' characters' : '') + '. ' + (own ? n > 1 ? 'You have ' + n.toLocaleString() + ' copies.' : 'You own it.' : 'You do not own this. ' + howTo(i) + '.')).className = 'sub'; const a = el('div', d); a.className = 'acts'; getButton(a, i, () => { if (!side.isConnected) return; if (own) { marks(); detail(); } else owned(); });
    if (n > 1 && canTrade(i)) el('button', a, 'Trade a spare').onclick = () => visit(() => friendsPage('trades'), 'net');
  };
  function paint() {
    const t = ow.q.trim().toLowerCase(), base = ow.miss ? every : mine, racks = order.filter(k => base.some(i => rackOf(i) == k)); if (ow.cat != 'all' && !racks.includes(ow.cat)) ow.cat = 'all';
    cat.replaceChildren(); chips(cat, [['all', 'Everything', mine.length], ...racks.map(k => [k, CATS[k], mine.filter(i => rackOf(i) == k).length])], ow.cat, k => { ow.cat = k; paint(); });
    const by = { rar: (a, b) => b.r - a.r || order.indexOf(rackOf(a)) - order.indexOf(rackOf(b)), new: (a, b) => (age.get(key(b)) ?? -1) - (age.get(key(a)) ?? -1), cat: (a, b) => order.indexOf(rackOf(a)) - order.indexOf(rackOf(b)) || b.r - a.r, name: (a, b) => a.name.localeCompare(b.name), dup: (a, b) => copiesOf(b) - copiesOf(a) || b.r - a.r }[ow.sort];
    const list = base.filter(i => (ow.cat == 'all' || rackOf(i) == ow.cat) && i.name.toLowerCase().includes(t)).sort((a, b) => hasIt(b) - hasIt(a) || by(a, b)); grid.replaceChildren(); Motion.fresh(); cards = [];
    grow(grid, list, i => { const c = el('button', grid), own = hasIt(i); c.className = 'item r' + i.r + (own ? '' : ' locked'); c.style.setProperty('--c', RCOL[i.r]); const pic = itemArt(c, i); if (i.r == 5) Aura.wrap(pic, i, 5); el('strong', c, i.name); tag(c, i); copyTag(c, i); cards.push([c, el('small', c), i]); c.onclick = () => { ow.key = key(i); detail(); marks(); if (innerWidth < 900) side.scrollIntoView({ block: 'start', behavior: Motion.calm() ? 'auto' : 'smooth' }); }; }, marks);
    if (!list.length) empty(grid, t ? 'Nothing matches' : 'Nothing here yet', t ? 'Try another name or category.' : 'Open a pack or visit the ARC Market to get your first cosmetics.', t ? '' : 'Go to Packs', () => visit(packs, 'packs'));
  }
  detail(); paint(); const had = JSON.stringify([S.own.length, S.dup]); Live.hear(grid, 'social', () => { if (JSON.stringify([S.own.length, S.dup]) != had) owned(); });
}
