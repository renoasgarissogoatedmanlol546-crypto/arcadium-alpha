/* The player card in the top left corner: character, level, ARC and Gems.
   It only shows balances. They come from the server (bal in every answer, see 20270101010000_wallet_gift_center.sql), and counting up or down is just a picture of the change. */
const Wallet = (() => {
  'use strict';
  let turn = 0, gems = null, look = '', xpText = '', late = false, shown = 0; const goal = {}, timers = {};
  const hold = () => !$('#lv').getClientRects().length || $('#cine') || $('dialog[open]'); // in a game, a pack or a window: count when the player can see it
  function build(lv) {
    lv.innerHTML = `<button class="hud-me" data-v="char" aria-label="Your character. Change the look"></button><span class="hud-lv"><span>Level <b></b></span><small></small></span><span class="bar"><i></i></span>
      <button class="purse arc" data-v="shop">${COIN}<span><small>ARC Credits</small><b></b></span></button><button class="purse gem" data-v="rewards">${GEM}<span><small>Gems</small><b></b></span></button><button data-v="rewards" id="x2" hidden>X2 WEEKEND <b data-until="x2"></b></button>`;
  }
  // The color of the level number: 1 to 9 go with TIERS, 10 is the rainbow from level 200 on.
  const TIERS = [1, 11, 26, 51, 76, 101, 126, 151, 176, 200], tier = l => TIERS.findLastIndex(from => l >= from) + 1;
  function rank() {
    const lv = $('#lv'), l = level(), b = lv.querySelector('.hud-lv b'); if (shown && shown != l && hold()) { late = true; return; }
    if (shown != l) { shown = l; b.dataset.tier = tier(l); Motion.count(b, l, 'level', n => lvShort(Math.round(n))); lv.querySelector('.hud-lv').title = 'Level ' + l.toLocaleString(); } const x = exact(Wallet.xp) + ' XP', step = levelStep(Wallet.xp), s = lv.querySelector('.hud-lv small'); s.textContent = x.length > 18 ? lvShort(S.xp) + ' XP' : x; s.title = x;
    Motion.progress(lv.querySelector('.bar i'), l, step.into / step.need * 100);
  }
  // The width in letters picks the text size that fits.
  const fit = (b, wide) => b.style.setProperty('--w', wide.length * .66 - wide.split(',').length * .34 + .34);
  // The same two boxes for a page. amount() keeps them up to date.
  function boxes(to) {
    const d = el('div', to); d.className = 'balance'; d.innerHTML = [['arc', COIN, 'ARC Credits'], ['gem', GEM, 'Gems']].map(([k, icon, name]) => `<div class="purse ${k}">${icon}<span><small>${name}</small><b></b></span></div>`).join('');
    put(d, 'arc', S.arc); put(d, 'gem', hub ? hub.gems : gems);
  }
  // One box for a price. It returns a function that changes the number.
  function price(to) { const d = el('span', to); d.className = 'balance one'; d.innerHTML = `<span class="purse arc">${COIN}<span><small>ARC Credits</small><b></b></span></span>`; const b = d.querySelector('b'); return n => { d.hidden = n == null; if (n != null) fit(b, b.textContent = n.toLocaleString()); }; }
  const put = (to, key, n) => to.querySelectorAll('.balance:not(.one) .purse.' + key + ' b').forEach(b => { fit(b, b.textContent = n == null ? '–' : Math.floor(n).toLocaleString()); });
  function amount(key, to) {
    const b = $('#lv .purse.' + key + ' b'); if (to == null) { if (!b.textContent) b.textContent = '–'; return; } to = Math.floor(to); if (goal[key] === to) return;
    const from = +b.textContent.replace(/,/g, ''), first = goal[key] === undefined; if (!first && hold()) { late = true; return; }
    goal[key] = to; put(document, key, to); b.closest('button').setAttribute('aria-label', to.toLocaleString() + (key == 'arc' ? ' ARC Credits. Open the ARC Market' : ' Gems. Open Rewards'));
    fit(b, Math.max(from || 0, to).toLocaleString()); // the size that fits, chosen before counting so it does not jump
    const w = Motion.count(b, to, key); if (first || from == to) return; // a change during the count goes on from the number on screen
    b.classList.remove('up', 'down'); if (Motion.on('money')) b.classList.add(to > from ? 'up' : 'down'); clearTimeout(timers[key]); timers[key] = setTimeout(() => b.classList.remove('up', 'down'), (w ? w.duration() * 1000 : 900) + 350);
  }
  // Called on every save, so the card wears what the player wears.
  function dress() { const d = $('#lv .hud-me'), now = JSON.stringify(S.wear); if (d && now != look) { look = now; d.innerHTML = Cosmetics.hero(S.wear); } }
  function draw() {
    const lv = $('#lv'); if (!lv.firstChild) build(lv); late = false;
    dress(); rank(); const c = $('header>[data-v=char]'), n = Flair.News.list.length; if (c) { c.dataset.n = n > 99 ? '99+' : n || ''; c.setAttribute('aria-label', 'Character' + (n ? ', ' + n + ' new' : '')); } amount('arc', S.arc); amount('gem', hub ? hub.gems : gems);
  }
  // The balance the server confirmed. turn: an older answer that arrives late must not replace a newer one.
  function take(bal) { if (!bal) return; turn++; const changed = S.arc != bal.arc || (bal.xp ?? S.xp) != S.xp; S.arc = bal.arc; S.xp = bal.xp ?? S.xp; xpText = bal.xp_text || ''; gems = bal.gems; if (hub) hub.gems = gems; if (changed) save(); draw(); }
  addEventListener('DOMContentLoaded', () => new MutationObserver(() => { if (late && !hold()) draw(); }).observe(document.body, { childList: true, attributeFilter: ['class'] }));
  addEventListener('online', () => Live.beat());
  return { draw, boxes, price, dress, take, tier, get xp() { return xpText && +xpText === S.xp ? xpText : S.xp; }, get turn() { return turn; }, get gems() { return gems; } };
})();
