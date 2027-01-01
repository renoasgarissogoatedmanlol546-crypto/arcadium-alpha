/* The ARC Market: the 30 items that are for sale right now, by category. The server picks them (market_roll).
   Prices come from prices() in checkout.js, purchases go through checkout(). Loaded after rewards.js. */
const AISLES = [ // id, name, what rackOf() says, icon on a 24 grid
  ['top', 'Outfits', ['top'], 'M9 3h6l1 4 3 5-3 1v8H8v-8l-3-1 3-5z'], ['shirt', 'Shirts', ['shirt'], 'M9 4L3 7l2 5 3-1v9h8v-9l3 1 2-5-6-3q-3 3-6 0z'],
  ['pants', 'Pants', ['pants'], 'M7 3h10l2 18h-5l-2-11-2 11H5z'], ['shoes', 'Shoes', ['shoes'], 'M3 8l5-1 4 5 7 2q2 1 2 4H3zM3 15h18'],
  ['hat', 'Hats', ['hat'], 'M6 16V9q0-4 6-4t6 4v7M2 17q10 4 20 0M6 13h12'], ['acc', 'Accessories', ['eyes', 'ear', 'back'], 'M2 9h20M3 9q0 7 4.500 7T12 10q0 6 4.500 6T21 9'],
  ['hair', 'Hair', ['hair', 'hc'], 'M5 20V11q0-7 7-7t7 7v9M9 20v-8q4 0 6-3v11'], ['face', 'Face', ['makeup', 'beard', 'skin', 'iris', 'lip'], 'M4 12q4-5 8-2 4-3 8 2-4 6-8 6t-8-6zM4 12h16'],
  ['pet', 'Pets', ['pet'], 'M12 12q5 3 4 6t-4 1-4-1 4-6zM5 11v1M9 6v1M15 6v1M19 11v1'], ['scene', 'Backgrounds', ['bg'], 'M3 5h18v14H3zM3 16l6-6 5 5 3-3 4 4M16 8v1'],
  ['aura', 'Auras', ['aura'], 'M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z'], ['name', 'Avatars and titles', ['av', 'title'], 'M12 4a4 4 0 1 0 .1 0M4 21q1-7 8-7t8 7z']
], STAR = 'M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z';
let aisle = 'now';
const kindOf = i => i.market == 'legend_moving' ? 'Animated ' + CATS[rackOf(i)].toLowerCase() : CATS[rackOf(i)];

function shop() {
  const app = $('#app'); app.replaceChildren(); const head = el('div', app), body = el('div', app); head.className = 'mk-head'; el('h2', head, 'ARC Market'); Wallet.boxes(head); if (hubState != 'ok' || !limited().length) syncHub();
  let shown, feet = [], deal; const again = () => { feet.forEach(f => f()); deal?.(); };
  // News from the server redraws the page only when the goods or the prices are different, so nobody loses their place.
  live(body, () => {
    if (hubState != 'ok') { shown = ''; body.replaceChildren(); el('p', body, hubText()).className = 'notice'; if (hubState == 'off') el('button', body, 'Try again').onclick = syncHub; return; }
    const goods = limited().filter(i => Object.keys(prices(i)).length).sort((a, b) => b.r - a.r || !!b.full - !!a.full || !!b.slot - !!a.slot), state = JSON.stringify([weekendOff(), goods.map(i => [i.id, i.r, prices(i)])]);
    if (state == shown) return again(); if (body.querySelector('.busy,.sure')) return; shown = state; feet = []; body.replaceChildren(); body.className = 'mk-page';
    const groups = AISLES.map(a => [a, goods.filter(i => a[2].includes(rackOf(i)))]).filter(([, l]) => l.length), at = groups.find(([a]) => a[0] == aisle), rail = el('nav', body), main = el('div', body); rail.className = 'mk-rail'; rail.setAttribute('aria-label', 'Market categories'); main.className = 'mk-main';
    for (const [k, name, n, icon] of [['now', 'All items', goods.length, STAR], ...groups.map(([a, l]) => [a[0], a[1], l.length, a[3]])]) { const b = el('button', rail), on = k == (at ? aisle : 'now'); b.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icon}"/></svg>`; el('span', b, name); el('small', b, n); if (on) { b.className = 'on'; b.setAttribute('aria-current', 'page'); rail.scrollLeft = b.offsetLeft - 60; } b.onclick = () => { aisle = k; Motion.fresh(); scrollTo(0, 0); shop(); $('.mk-rail .on')?.focus({ preventScroll: true }); }; }
    if (weekendOff()) { const s = el('div', main); s.className = 'wk-sale'; el('b', s, '−' + weekendOff() + '%').className = 'wk-pct'; const t = el('div', s); el('strong', t, 'Weekend sale'); el('p', t, 'Everything in this market costs ' + weekendOff() + '% less until Monday 00:00 UTC, in ARC and in Gems.'); el('b', s).dataset.until = 'x2'; }
    const top = el('div', main), words = el('div', top); top.className = 'mk-bar'; el('h3', words, at ? at[0][1] : 'Featured'); const p = el('p', words, 'New items in '); p.className = 'sub'; el('b', p).dataset.until = 'slot'; deal = buyAll(top, again);
    // The rarest ones first and large, the others under the name of their category.
    const grid = el('div', main), first = at ? at[1] : goods.slice(0, 7); grid.className = 'closet mk-grid'; first.forEach((i, n) => feet.push(marketTile(grid, i, again, !n && !at)));
    if (!at) { const rest = el('div', main); rest.className = 'mk-groups'; for (const [[, name], l] of groups) { const left = l.filter(i => !first.includes(i)); if (!left.length) continue; const s = el('section', rest); s.style.setProperty('--n', left.length); el('h3', s, name); const g = el('div', s); g.className = 'closet mk-grid'; left.forEach(i => feet.push(marketTile(g, i, again))); } }
    el('p', main, 'The server picks 30 new items every six hours: 00:00, 06:00, 12:00 and 18:00 UTC, the same for everyone. You keep what you buy. Chance per refresh: a Legendary 20%, of which an animated Legendary 10%. An ARCADIUM item 1%. These are market chances, not pack chances.').className = 'sub mk-note';
    const old = el('details', main); el('summary', old, 'Earlier markets'); old.ontoggle = async () => { if (!old.open || old.children.length > 1) return; const p = el('p', old, 'Loading…'); try { const { data, error } = await sb.from('market_refreshes').select('slot,items').order('slot', { ascending: false }).range(1, 8); if (error) throw error; p.remove(); data.forEach(m => el('p', old, new Date(m.slot * SLOT).toISOString().slice(0, 16).replace('T', ' ') + ' UTC: ' + m.items.map(nameOf).join(', '))); if (!data.length) el('p', old, 'This is the first one.'); } catch (e) { p.textContent = 'Could not load the list.'; } };
    const hist = el('details', main); el('summary', hist, 'Transaction history'); S.log.forEach(l => el('p', hist, `${l[0]}: ${l[1]}, ${l[2] > 0 ? '+' : ''}${(+l[2] || 0).toLocaleString()} ARC (balance ${(+l[3] || 0).toLocaleString()})`)); tickHub();
  });
}

/* One item. It returns what redraws the buttons after a purchase or a change of clothes. */
function marketTile(grid, i, again, big) {
  const c = el('article', grid), b = el('button', c), off = Object.values(prices(i)).some(p => p[1]); c.className = 'item mk r' + i.r + (big ? ' mk-big' : ''); c.style.setProperty('--c', RCOL[i.r]); b.className = 'mk-look'; goodsArt(b, i); b.onclick = () => marketLook(i, again);
  const t = el('span', b); t.className = 'mk-name'; el('strong', t, i.name); el('small', t, kindOf(i) + (fits(i) ? '' : ', ' + bodyFor(i) + ' characters')); tag(b, i); if (off && weekendOff()) el('span', b, '−' + weekendOff() + '%').className = 'mk-off';
  const pay = el('div', c); pay.className = 'mk-pay'; let was; const draw = () => {
    const state = [hasIt(i), isOn(i), fits(i)].join(); if (state == was) return; was = state; pay.replaceChildren(); c.classList.toggle('have', hasIt(i)); if (hasIt(i)) return getButton(pay, i, again);
    for (const [k, [now, before]] of Object.entries(prices(i))) { const x = el('button', pay); x.className = 'mk-price ' + k; x.innerHTML = CUR[k].svg(); el('span', x, 'Buy ' + i.name + ' for ').className = 'vh'; if (before) el('s', x, before.toLocaleString()).setAttribute('aria-hidden', 'true'); el('b', x, now.toLocaleString()); el('span', x, ' ' + CUR[k].name).className = 'vh'; x.onclick = () => checkout(i, k, again); }
  }; draw(); return draw;
}

// The item up close, with what belongs to it and both prices. The character only comes in when asked.
function marketLook(i, again) {
  sheet(i.name, (box, close) => {
    const v = el('div', box); v.className = 'mk-view'; v.style.setProperty('--c', RCOL[i.r]); const a = goodsArt(v, i, true);
    const t = el('div', v); tag(t, i); timed(t, i); el('p', t, kindOf(i) + (bodyFor(i) ? ' for ' + bodyFor(i) + ' characters' : '') + (i.set ? ', ' + Cosmetics.SETS[i.set][0] + ' collection' : '') + '.'); if (i.full) el('p', t, 'A full outfit: legs and shoes included.'); if (i.lore) el('p', t, i.lore).className = 'lore';
    if (i.slot) { const b = el('button', t, 'Try it on'); let on = false; b.onclick = () => { on = !on; b.textContent = on ? 'Show only the item' : 'Try it on'; a.replaceChildren(); if (on) picture(a, wearing(i), 'full', true); else picture(a, Cosmetics.solo(i), Cosmetics.crop(i), true); }; }
    getButton(t, i, () => { close(); again(); });
  }).classList.add('mk-sheet');
}

// Everything in the market that is not owned yet, in one purchase, paid in one currency. The server refuses it if the total is not the one shown here.
function buyAll(to, again) {
  const d = el('div', to), draw = () => {
    if (d.querySelector('.busy,.sure')) return; d.replaceChildren(); d.className = 'mk-deal'; const left = limited().filter(i => !hasIt(i)), other = left.filter(i => !fits(i)).length; if (!left.length) return el('p', d, 'You own everything in this market.');
    el('p', d, (left.length == 1 ? '1 item' : left.length + ' items') + (other ? ', ' + other + ' for ' + (bodyOf(S.wear) == 'male' ? 'female' : 'male') + ' characters' : ''));
    for (const k of ['arc', 'gem']) {
      const list = left.map(i => prices(i)[k]).filter(Boolean); if (!list.length) continue; const gift = free() && k == 'arc', cost = list.reduce((n, p) => n + p[0], 0), was = list.reduce((n, p) => n + (p[1] || p[0]), 0), b = buyButton(el('button', d), k, list.length == left.length ? 'Buy all' : 'Buy ' + list.length, gift ? 'free test' : cost);
      if (!gift && was > cost) b.lastChild.prepend(Object.assign(document.createElement('s'), { textContent: was.toLocaleString() }), ' ');
      const enough = () => gift || CUR[k].have() >= cost, short = () => { if (k == 'arc') broke({ name: 'Buying everything', price: cost }); else toast('You need ' + (cost - CUR.gem.have()).toLocaleString() + ' more Gems to buy everything.'); return false; };
      b.onclick = async () => {
        if (!enough()) return short(); if (!sure(b, 'Confirm: buy ' + list.length)) return;
        const mark = $('#app').firstElementChild; working(b, 'Buying…'); const r = k == 'gem' ? await serverAsk('buy_market_gems', { cost }, () => enough() || short()) : await serverAsk('buy_market', { cost, free: free() }, () => enough() || short()); b.classList.remove('busy', 'sure');
        if (r) { publish(); jingle(true); burst(...(Motion.middle(b) || center('#app')), ['spark', 'confetti'], 60); } await syncHub(); if (onPage(mark)) again();
      };
    }
  }; draw(); return draw;
}
