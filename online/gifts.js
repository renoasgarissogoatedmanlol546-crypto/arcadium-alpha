/* Opening gifts, and the card that says a gift has arrived. The card only shows what the server has stored: unopened gifts (gifts_waiting) come back at every visit until they are opened.
   Every gift is opened with a receipt of its own, so pressing twice or losing the connection never gives it twice. */
const Gifts = (() => {
  'use strict';
  let busy = false, shut = [], news = [], bundles = [], total = 0, timer = 0; const later = new Set();
  const say = (x, n) => x.premium && !n ? 'Premium Arcadium Pass' : n + (n == 1 ? ' gift' : ' gifts');

  /* ---------- opening ---------- */
  // What was inside, all at once. more: lines without a picture (ARC, Gems, XP).
  function reveal(title, r, { message, more = [], after = () => { } } = {}) {
    const things = r.items.map(itemOf).filter(Boolean);
    sheet(title, (o, close) => {
      const s = el('div', o), bx = el('div', s), got = el('div', s); s.className = 'unwrap'; bx.className = 'gb big'; bx.innerHTML = BOX; got.className = 'goods'; got.hidden = true;
      things.slice(0, 80).forEach(i => { const c = el('span', got); c.className = 'good'; c.style.setProperty('--c', RCOL[i.r ?? 0]); itemArt(c, i, things.length < 13); el('strong', c, i.name); tag(c, i); copyTag(c, i); if (i.slot) { const e = el('button', c, 'Equip'); e.onclick = () => { equip(i, () => { e.textContent = 'Equipped'; e.disabled = true; }); }; } });
      if (things.length > 80) el('p', got, 'And ' + (things.length - 80).toLocaleString() + ' more. All of them are under Character, Owned.').className = 'sub';
      if (r.premium) giftArt(got, 'premium'); more.forEach(t => { const c = el('span', got); c.className = 'good sum'; c.style.setProperty('--c', RCOL[4]); el('strong', c, t); });
      if (r.arc) el('p', got, 'You already owned some of this, so you received ' + r.arc.toLocaleString() + ' ARC for it.'); if (message) el('p', s, '“' + message + '”').className = 'gift-note'; const done = el('button', o, 'Close'); done.className = 'go'; done.onclick = close;
      const show = () => { bx.classList.add('open'); got.hidden = false; Motion.pop([...got.children].slice(0, 24), { kind: 'reward' }); jingle(true); const m = Motion.on('reward') && Motion.middle(bx); if (m) burst(...m, ['spark', 'confetti'], 46, false, [RCOL[Math.max(0, ...things.map(i => i.r ?? 0))], '#fff', '#ffc53d']); };
      if (Motion.quiet('reward')) show(); else { Motion.anim(bx, [0, -9, 9, -12, 12, -6, 0].map(a => ({ transform: `rotate(${a}deg)` })), 850); setTimeout(show, 900); }
    }).classList.add('gift-sheet', things.length > 2 && 'wide' || 'gift-sheet'); publish(); after();
  }
  const gone = id => { shut = shut.filter(x => x.id != id); total = Math.max(0, total - 1); };
  // One after the other. If one fails, the rest stay closed and what was opened is shown. extra: what has already arrived and is only shown.
  async function open(list, { step = () => { }, after = () => { }, extra = [] } = {}) {
    if (busy) return; busy = true; hide(); const all = { items: [], arc: 0, premium: false }, more = []; let n = 0, last;
    try { for (const x of list) { step(n + 1, list.length); const r = await serverAsk('gift_open', { gift: x.id }); if (!r) break; n++; last = r; gone(x.id); all.items.push(...r.items); all.arc += r.arc || 0; all.premium ||= r.premium; } } finally { busy = false; }
    extra.forEach(d => { all.items.push(...d.items || []); all.premium ||= d.premium; more.push(...giftList({ ...d, items: [], packs: {}, premium: false })); }); news = news.filter(d => !extra.includes(d));
    if (n + extra.length) { const many = list.length + extra.length, one = list[0] || extra[0]; reveal(many == 1 ? 'A gift from ' + (one.name || 'ARCADIUM') : n == list.length ? many + ' gifts opened' : n + extra.length + ' of ' + many + ' gifts opened', all, { message: many == 1 && one.message, more, after }); } else { after(); look(); }
    return last;
  }

  /* ---------- the card ---------- */
  const card = () => $('.gcard'), hide = () => card()?.remove();
  // Never over a game, a pack opening or a window, and not with Do Not Disturb. It waits for its turn.
  const free = () => !busy && !asking && !S.dnd && !document.hidden && !document.body.classList.contains('playing') && !$('#cine') && !$('dialog[open]');
  function look() { clearTimeout(timer); if (!shut.some(x => !later.has(x.id)) && !news.length) return hide(); if (free()) draw(); else timer = setTimeout(look, 1200); }
  const rarity = x => x.what == 'item' ? itemOf(x.ref)?.r ?? 0 : x.what == 'pack' ? +x.ref : x.what == 'premium' ? 5 : 4;
  const best = d => Math.max(0, d.premium || d.all ? 5 : 0, ...(d.items || []).map(k => itemOf(k)?.r ?? 0));
  function row(to, r, from, art, press, label) {
    const c = el('div', to); c.className = 'gcard-row'; c.style.setProperty('--c', RCOL[r] || RCOL[4]); const a = el('div', c); a.className = 'gcard-art'; art(a); const t = el('div', c), head = el('strong', t, a.querySelector('.good>strong')?.textContent || ''); a.querySelectorAll('.good>:not(.art)').forEach(e => e.remove());
    const line = el('span', t); line.className = 'gcard-by'; if (r >= 0) tag(line, { r }); line.append((r >= 0 ? ' from ' : 'From ') + from); const b = el('button', c, label); b.onclick = press; return { head, b };
  }
  function draw() {
    hide(); const list = shut.filter(x => !later.has(x.id)), many = list.length + news.length, count = total > shut.length && !news.length && list.length == shut.length ? total : many, c = el('section', document.body); c.className = 'gcard'; c.setAttribute('role', 'region'); c.setAttribute('aria-label', 'New gifts'); c.style.setProperty('--c', RCOL[Math.max(...list.map(rarity), ...news.map(best))]);
    const h = el('div', c), bx = el('span', h), t = el('div', h); h.className = 'gcard-top'; bx.className = 'gb'; bx.innerHTML = BOX; const title = el('h3', t, many == 1 ? 'You received a gift' : 'You received ' + count.toLocaleString() + ' gifts'); title.setAttribute('role', 'status'); el('p', t, many > 1 ? 'They are yours. Open them now or keep them for later.' : list.length ? 'It is yours. Open it now or keep it for later.' : 'It is already in your account.');
    const rows = el('div', c); rows.className = 'gcard-list';
    news.slice(0, 3).forEach(d => { const first = (d.items || [])[0], words = giftList({ ...d, packs: {} }), x = row(rows, d.premium || first ? best(d) : -1, 'ARCADIUM', a => d.premium && !first ? giftArt(a, 'premium') : first ? giftArt(a, 'item', first) : a.insertAdjacentHTML('beforeend', +d.arc ? COIN : +d.gems ? GEM : BOX), () => open([], { extra: [d] }), 'View'); x.head.textContent = words.slice(0, 2).join(', ') + (words.length > 2 ? ' and ' + (words.length - 2).toLocaleString() + ' more' : ''); });
    list.slice(0, 3 - Math.min(3, news.length)).forEach(x => { const y = row(rows, rarity(x), x.username ? x.name + ' @' + x.username : x.name, a => giftArt(a, x.what, x.ref, bundles), () => open([x], { after: look }), 'Open'); if (x.message) y.b.previousSibling.append(Object.assign(document.createElement('q'), { textContent: x.message })); });
    if (many > 3) el('p', c, 'And ' + (count - 3).toLocaleString() + ' more.').className = 'sub'; const f = el('div', c); f.className = 'gcard-foot';
    if (many > 1) { const b = el('button', f, 'OPEN ALL ' + count.toLocaleString()); b.className = 'go'; b.onclick = () => all(b, list); } else rows.querySelector('button').className = 'go';
    const l = el('button', f, 'Later'); l.onclick = () => { shut.forEach(x => later.add(x.id)); news = []; Motion.out(c, () => { }); };
    if (!Motion.quiet('notes')) c.classList.add('in'); noteSound('gift');
  }
  // The card stays and counts along, then makes room for what was inside.
  async function all(b, list) { const c = card(), keep = hide; if (busy) return; c.querySelectorAll('button').forEach(x => x.disabled = true); c.classList.add('busy'); const extra = [...news]; const p = open(list, { step: (n, of) => { b.textContent = 'Opening ' + n + ' of ' + of + '…'; if (!c.isConnected) document.body.append(c); }, after: () => { c.remove(); load(); }, extra }); await p; c.remove(); }

  async function load() { const r = await Live.call('gifts_waiting').catch(() => null); if (!r) return; shut = r.list; total = r.n; bundles = r.bundles; look(); }
  // From the inbox. True: the card tells it, so no plain message is needed.
  function come(i) {
    const d = i.data; if (i.kind == 'gift_owner' && (+d.arc || +d.gems || +d.xp || d.premium || d.all || d.items?.length)) news.push(d);
    if (i.kind == 'gift' || i.kind == 'gift_owner' || d.gave) { clearTimeout(load.t); load.t = setTimeout(load, 300); return !S.dnd && i.kind != 'report'; }
  }
  return { open, come, load, look, get busy() { return busy; } };
})();
