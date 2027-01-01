/* What things cost right now, the buttons that say so, the purchase window, and how an ARCADIUM item presents itself.
   prices() follows sale_price() and gem_price() on the server (supabase/migrations/20270109020000_market_currencies.sql and 20270129010000_market.sql). The server charges its own price and refuses a purchase if the one shown here is different.
   Loaded before the main script; the functions use its globals only when they are called. */
const weekendOff = () => weekend().on ? +(hub?.config?.settings?.weekend_off ?? 0) : 0, lessOff = n => Math.max(1, Math.ceil(n * (100 - weekendOff()) / 100));
/* { arc: [now, before], gem: [now, before] }. before is only there when it is cheaper than usual. A currency is missing when the item cannot be bought with it. */
function prices(i) {
  const out = {}, base = i.price > 0 ? i.price : i.cost, shown = !!i.slot && limited().includes(i) || !!i.kind && limited().includes(i), event = Live.price(i), sale = n => shown ? lessOff(n) : n, put = (k, now, was) => out[k] = now < was ? [now, was] : [now];
  if (event) put('arc', !i.off && i.arcOn !== false && shown && weekendOff() ? Math.min(event, sale(base)) : event, base || event); else if (!i.off && i.arcOn !== false && base > 0 && (i.price > 0 || i.r == 4 || shown)) put('arc', sale(base), base);
  if (i.gems && i.gemOn !== false && !i.off && !i.bp && !i.prem && !i.ev && (i.r == 4 || i.price > 0 || event || shown)) put('gem', sale(i.gems), i.gems);
  return out;
}
const CUR = { arc: { name: 'ARC', svg: () => COIN, have: () => S.arc }, gem: { name: 'Gems', svg: () => GEM, have: () => gemCount() ?? 0 } };
function amount(to, k, [now, was]) {
  const b = el('span', to); b.className = 'amount'; if (was) { const s = el('s', b); el('span', s, 'Before: ').className = 'vh'; s.append(was.toLocaleString()); el('span', b, 'Now: ').className = 'vh'; } el('strong', b, now.toLocaleString()); b.append(' ' + CUR[k].name); return b;
}
// One button for each currency the item can be bought with, next to each other. Nothing is chosen for the player.
function buyRow(to, i, again) {
  const p = prices(i), kinds = Object.keys(p); if (!kinds.length) return null; const row = el('div', to); row.className = 'buyrow' + (kinds.length > 1 ? ' two' : '');
  for (const k of kinds) { const b = el('button', row); b.className = 'buy ' + (k == 'gem' ? 'buy-gem' : i.r == 5 ? 'buy-exclusive' : 'buy-arc'); b.innerHTML = CUR[k].svg(); const t = el('span', b); t.className = 'buy-t'; el('span', t, kinds.length > 1 ? 'Buy with ' + CUR[k].name : 'Buy'); if (free() && k == 'arc') el('span', t, 'free test').className = 'amount'; else amount(t, k, p[k]); b.onclick = () => checkout(i, k, again); }
  return row;
}
const timed = (to, i) => { if (i.ev) { const t = el('span', to, 'Limited time'); t.className = 'timed'; } };
function goodsArt(to, it, now) {
  const art = el('div', to); art.className = 'art'; if (it.slot) picture(art, Cosmetics.solo(it), Cosmetics.crop(it), now); else if (it.top) { const c = el('canvas', art); c.width = 200; c.height = 160; drawRide(c.getContext('2d'), 100, 150, 1.15, it); } else { const p = el('span', art); p.className = 'pic flat'; p.innerHTML = plaque(it); } if (it.r == 5 && !it.top) Aura.wrap(art, it); return art;
}
/* The purchase window: what, how rare, which currency, the exact price, what you have and what stays. With too little of one currency it says so and offers the other one, if that is enough. */
function checkout(i, k, again) {
  const p = prices(i), other = k == 'arc' ? 'gem' : 'arc'; if (!p[k] || ownsIt(i)) { syncHub(); return again(); } const mark = $('#app').firstElementChild, cost = free() && k == 'arc' ? 0 : p[k][0], have = CUR[k].have(), short = cost - have;
  const d = sheet(short > 0 ? 'Not enough ' + CUR[k].name : 'Confirm your purchase', (box, close) => {
    const top = el('div', box); top.className = 'co-top'; const a = goodsArt(top, i, true), t = el('div', top); a.style.setProperty('--c', i.top ? i.color : RCOL[i.r]); el('h3', t, i.name); if (!i.top) tag(t, i); timed(t, i); el('p', t, i.top ? 'Vehicle' : CATS[rackOf(i)] + (bodyFor(i) ? ' for ' + bodyFor(i) + ' characters' : '')).className = 'sub';
    const list = el('dl', box); list.className = 'co-list'; const row = (n, make, cls) => { const r = el('div', list); r.className = cls || ''; el('dt', r, n); make(el('dd', r)); }, sum = n => dd => { dd.innerHTML = CUR[k].svg(); dd.append(n.toLocaleString() + ' ' + CUR[k].name); };
    row('Price', dd => { dd.innerHTML = CUR[k].svg(); if (cost) amount(dd, k, p[k]); else dd.append('Free in test mode'); }); row('You have', sum(have)); if (short > 0) row('Missing', sum(short), 'bad'); else row('You have left', sum(have - cost), 'sum');
    const foot = el('div', box); foot.className = 'acts';
    if (short > 0) {
      const alt = p[other], enough = alt && CUR[other].have() >= alt[0]; const say = el('p', null || box, enough ? 'You do have enough ' + CUR[other].name + ' for this item: it costs ' + alt[0].toLocaleString() + ' and you have ' + CUR[other].have().toLocaleString() + '.' : alt ? 'It also costs ' + alt[0].toLocaleString() + ' ' + CUR[other].name + ', and you have ' + CUR[other].have().toLocaleString() + '. Neither is enough yet. Games, weekly challenges and login rewards give both.' : 'This item can only be bought with ' + CUR[k].name + '. ' + (k == 'arc' ? 'Every finished game earns some.' : 'Login days, weekly challenges and full-score games give Gems.')); foot.before(say);
      if (enough) { const b = el('button', foot, 'Look at the ' + CUR[other].name + ' price'); b.className = 'go'; b.onclick = () => { close(); checkout(i, other, again); }; } const c = el('button', foot, 'Close'); c.onclick = close; (foot.querySelector('.go') || c).focus(); return;
    }
    const b = el('button', foot); b.className = 'buy big ' + (k == 'gem' ? 'buy-gem' : 'buy-arc'); b.innerHTML = CUR[k].svg(); el('span', b, cost ? 'Buy for ' + cost.toLocaleString() + ' ' + CUR[k].name : 'Take it for free'); const no = el('button', foot, 'Cancel'); no.onclick = close; b.focus();
    b.onclick = async () => {
      working(b, 'Buying…'); no.disabled = true; const enough = () => !ownsIt(i) && CUR[k].have() >= cost, args = { item: Cosmetics.key(i), cost: p[k][0] };
      const r = k == 'gem' ? await serverAsk('buy_gems', args, enough) : await serverAsk('buy_item', { ...args, free: free() }, enough); b.classList.remove('busy'); close(); if (!r) { await syncHub(); if (mark && onPage(mark)) again(); return; }
      if (i.slot) S.wear = wearItem(S.wear, i); else S[i.kind] = i.id; save(); publish(); syncHub(); if (mark && onPage(mark)) again(); if (i.r == 5 && !i.top) return Aura.unveil(i); jingle(true); burst(...center('#app'), ['spark'], Motion.config.rarity[i.top ? 2 : i.r].sparks, false, [i.top ? i.color : RCOL[i.r], '#fff', '#ffd34d']);
    };
  }); d.classList.add('checkout'); return d;
}

/* ---------- ARCADIUM items: every one has an element (fx) that surrounds it in the shop, when it is put on and when it is won ---------- */
const Aura = (() => {
  // way: how the pieces move. d: one piece on a 24 grid. fill: solid or a line. notes: its sound.
  const EL = {
    bolt: { way: 'strike', d: 'M13 1L4 14h6l-2 9L20 9h-7z', c: ['#ffe97a', '#7fd4ff'], notes: [1760, 1320, 880, 1760] }, star: { way: 'orbit', d: 'M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z', c: ['#fff3b0', '#ff9be8'], notes: [784, 988, 1175, 1568] },
    ghost: { way: 'rise', d: 'M4 22V11q0-9 8-9t8 9v11l-3-3-2.500 3-2.500-3-2.500 3L7 19zM9 9v3h1V9zM14 9v3h1V9z', c: ['#d9d4ff', '#8ff0e0'], notes: [440, 415, 523, 494] }, leaf: { way: 'fall', d: 'M3 21Q2 6 21 3 20 20 6 18z', c: ['#8fe07a', '#ffb84a'], notes: [523, 587, 784, 880] },
    drop: { way: 'fall', d: 'M12 2q7 9 7 14a7 7 0 0 1-14 0q0-5 7-14z', c: ['#7fd0ff', '#c8f2ff'], notes: [1047, 784, 1319, 1047] }, ember: { way: 'rise', d: 'M12 2q7 7 6 13-1 7-6 7t-6-6q0-5 4-7 0 3 2 4 2-4 0-11z', c: ['#ff8a3c', '#ffd34d'], notes: [330, 392, 494, 659] },
    bubble: { way: 'rise', d: 'M12 2a10 10 0 1 0 .1 0M7 9q1-3 4-4', line: 1, c: ['#9beaff', '#ff9be8'], notes: [880, 1109, 1319, 1760] }, gem: { way: 'orbit', d: 'M6 3h12l5 7-11 12L1 10z', c: ['#7fe0fa', '#ff8fd8'], notes: [1175, 1480, 1760, 2349] },
    petal: { way: 'fall', d: 'M12 2q11 9 3 20-3 1-6 0Q1 11 12 2z', c: ['#ff9ec4', '#ffe0ec'], notes: [659, 784, 988, 1319] }, hex: { way: 'orbit', d: 'M12 1l10 5.500v11L12 23 2 17.500v-11zM12 7l-5 3v5l5 3 5-3v-5z', line: 1, c: ['#3ee6ff', '#3ee6b0'], notes: [698, 1047, 1397, 2093] },
    page: { way: 'fall', d: 'M4 2h12l4 4v16H4zM8 10h8M8 14h8M8 18h5', line: 1, c: ['#fff0cf', '#e8b96a'], notes: [494, 587, 740, 988] }, gear: { way: 'orbit', d: 'M10 1h4l.500 3 3 1.300L20 3.500 22.500 6l-1.800 2.500L22 11.500h1v2l-2.500 1L19 18l1.500 2.500-2.500 2-2.500-1.500-3 1h-2l-3-1L5 22.500l-2-2L4.500 18 3 14.500l-2-1v-3L4 9.500 5 7 3.500 4.500 6 2l2.500 2zM12 8a4 4 0 1 0 .1 0', c: ['#e0a860', '#fff0c0'], notes: [220, 330, 440, 660] },
    flake: { way: 'fall', d: 'M12 1v22M2.500 6.500l19 11M21.500 6.500l-19 11M9 3l3 3 3-3M9 21l3-3 3 3', line: 1, c: ['#e6faff', '#9fdcff'], notes: [1319, 1568, 1976, 2637] }, note: { way: 'rise', d: 'M9 18a4 3 0 1 1-3-3q2 0 3 1V3l12-2v14a4 3 0 1 1-3-3q2 0 3 1M9 7l12-2', line: 1, c: ['#ff8fd8', '#ffd34d'], notes: [523, 659, 784, 1047] },
  };
  const of = i => EL[i.fx] || EL.star, piece = (e, k) => `<svg viewBox="0 0 24 24" style="color:${e.c[k % 2]}"><path d="${e.d}" ${e.line ? 'fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"' : 'fill="currentColor" fill-rule="evenodd"'}/></svg>`;
  // Pieces spread by the golden ratio, so they never line up.
  const swarm = (e, n) => { const s = document.createElement('span'); s.className = 'fx fx-' + e.way; s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--n', n); s.innerHTML = Array.from({ length: n }, (_, k) => `<i style="--k:${k};--x:${(k * 61.8 + 9) % 100}%;--y:${(k * 38.2 + 20) % 100}%;--s:${(.65 + (k * .37 % .7)).toFixed(2)};--d:${(-(k * 1.7) % 6).toFixed(2)}s">${piece(e, k)}</i>`).join(''); return s; };
  function wrap(node, i, n = 7) { if (i.r == 5 && !Motion.quiet('bits')) { node.classList.add('has-fx'); node.append(swarm(of(i), n)); } return node; }
  // Once around the character when it is put on.
  function gust(node, i) { if (i.r != 5 || !node || Motion.quiet('equip') || Motion.quiet('bits')) return; const s = swarm(of(i), 14); s.classList.add('gust'); node.append(s); setTimeout(() => s.remove(), 1700); }
  const chord = e => ui(() => { note(e.notes[0] / 4, 1.400, 'triangle', 1, 0, .7); e.notes.forEach((f, k) => { note(f, .5, 'sine', 1, .3 + k * .13, .8); note(f * 1.500, .4, 'sine', 1, .34 + k * .13, .25); }); note(e.notes[3] / 2, 1.600, 'sine', 1, .9, .5); });
  /* A new ARCADIUM item: its element fills the screen, a curtain opens, the item turns into the light with the line that belongs to it. */
  function unveil(i, over) {
    const e = of(i), rest = Motion.quiet('reward'), o = el('dialog', document.body); o.className = 'unveil way-' + e.way + (rest ? ' rest' : ''); o.style.setProperty('--e1', e.c[0]); o.style.setProperty('--e2', e.c[1]); o.setAttribute('aria-label', 'New ARCADIUM item: ' + i.name);
    const sky = el('div', o); sky.className = 'uv-sky'; sky.setAttribute('aria-hidden', 'true'); if (!rest) sky.append(swarm(e, Math.round(14 + 16 * Math.min(1.4, Motion.level.bits)))); const veil = el('div', o); veil.className = 'uv-veil'; veil.setAttribute('aria-hidden', 'true'); veil.innerHTML = '<i></i><i></i>';
    const c = el('div', o); c.className = 'uv-in'; const art = el('div', c); art.className = 'uv-art'; if (['pet', 'bg', 'aura', 'back'].includes(i.slot)) picture(art, wearing(i), undefined, true); else itemArt(art, i, true); el('h2', c, i.name); tag(c, i); timed(c, i); if (i.lore) el('p', c, i.lore).className = 'uv-lore'; const a = el('div', c); a.className = 'acts'; const shut = () => o.close();
    if (!isOn(i)) { const b = el('button', a, fits(i) ? 'Put it on' : 'Switch to ' + bodyFor(i) + ' and put it on'); b.className = 'go'; b.onclick = () => { shut(); equip(i, () => { }); if (view == 'char') character(rackOf(i)); }; } const x = el('button', a, 'Continue'); if (isOn(i)) x.className = 'go'; x.onclick = shut;
    o.onclose = () => { o.remove(); over?.(); }; o.showModal(); (a.querySelector('.go') || x).focus(); chord(e);
  }
  return { wrap, gust, unveil, EL };
})();
