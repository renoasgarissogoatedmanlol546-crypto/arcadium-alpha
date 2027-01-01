/* The Account page for everyone who is signed in, guests included: an overview, shortcuts, security, what happened, and what you own.
   Passwords, devices and signing out are drawn by securityRoom in security.js. Everything else comes from account_state and my_activity. */
const Account = (() => {
  'use strict';
  let at = 'over', show = 'all';
  const TABS = [['over', 'Overview'], ['mine', 'Personalization'], ['safe', 'Security'], ['log', 'Activity'], ['own', 'Inventory & progress']];
  const num = n => (+n || 0).toLocaleString(), many = (n, one, more) => num(n) + ' ' + (n == 1 ? one : more);
  const card = (to, title, text, cls = '') => { const c = el('section', to); c.className = 'panel ac-card ' + cls; el('h3', c, title); if (text) el('p', c, text).className = 'sub'; return c; };
  const facts = (to, rows) => { const d = el('dl', to); d.className = 'ac-facts'; rows.filter(Boolean).forEach(([k, v]) => { const r = el('div', d); el('dt', r, k); const x = el('dd', r); v instanceof Node ? x.append(v) : x.append(v); }); return d; };
  const bar = (to, label, part, text) => { const m = el('div', to), i = el('i', m); m.className = 'meter'; m.setAttribute('role', 'progressbar'); m.setAttribute('aria-label', label); m.setAttribute('aria-valuemin', 0); m.setAttribute('aria-valuemax', 100); m.setAttribute('aria-valuenow', Math.round(part * 100)); m.setAttribute('aria-valuetext', text); i.style.width = part * 100 + '%'; return m; };
  const go = (to, label, fn, v, cls) => { const b = el('button', to, label); if (cls) b.className = cls; b.onclick = () => visit(fn, v); return b; };
  const room = k => () => { setTab = k; settings(); };

  /* ---------- the page ---------- */
  function page(to, u, saved) {
    const app = el('div', to); app.className = 'ac'; const head = el('section', app); head.className = 'panel ac-head'; const doll = el('div', head); doll.className = 'ac-doll'; picture(doll, S.wear, 'full', true); const t = el('div', head); t.className = 'ac-who'; el('h2', t, S.name); const line = el('p', t); line.className = 'ac-line'; level$(t);
    const chips = el('p', t); chips.className = 'ac-chips'; chip(chips, u.is_anonymous ? 'Guest' : 'Email confirmed', !u.is_anonymous); if (S.prem) chip(chips, 'Premium Arcadium Pass', true, 'gold');
    const b = el('div', app), body = el('div', app); b.className = 'ac-tabs'; body.className = 'ac-body'; if (u.new_email) at = 'safe';
    const open = k => { at = k; body.replaceChildren(); b.replaceChildren(); segments(b, TABS, at, open, 'account'); ({ over, mine: personal, safe: x => securityRoom(x, u, saved), log: activity, own: owned })[k](body, u, ask, saved); };
    const ask = Live.call('account_state'); ask.then(r => { if (!line.isConnected) return; line.textContent = r.username ? '@' + r.username + ', friend code ' + r.code : 'Friend code ' + r.code; const ok = r.standing == 'active' && !r.limits; if (!ok) chip(chips, r.standing == 'active' ? many(r.limits, 'restriction', 'restrictions') : r.standing, false, 'bad'); }, () => { if (line.isConnected) line.textContent = 'Friend code ' + codeOf(u.id); });
    open(at);
  }
  const chip = (to, text, ok, cls = '') => { const c = el('span', to, text); c.className = 'chip ' + (ok ? 'done ' : '') + cls; };
  function level$(to) {
    const all = Wallet.xp, { l, into, need } = levelStep(all), d = el('div', to); d.className = 'ac-level'; d.dataset.tier = Wallet.tier(l); const r = el('div', d), h = el('strong', r, 'Level '); levelNo(h, l); el('span', r, exact(all) + ' XP in total'); const left = num(Math.ceil(need - into)) + ' XP to level ' + num(l + 1); bar(d, 'Progress to the next level', into / need, left); el('small', d, left);
  }

  /* ---------- overview ---------- */
  function over(box, u, ask, saved) {
    const g = el('div', box); g.className = 'ac-grid'; if (u.is_anonymous) { const c = card(g, 'Keep your progress', 'You are playing as a guest. Add an email, so you can sign in on other devices and never lose your items.', 'ac-wide ac-call'), f = el('p', c); f.className = 'acts'; const b = el('button', f, 'Create an account or sign in'); b.className = 'go'; b.onclick = () => box.parentNode.querySelector('.ac-tabs').querySelectorAll('button')[2].click(); }
    const a = card(g, 'Your account'), w = el('p', a, 'Loading…'), p = card(g, 'Arcadium Pass'), s = card(g, 'At a glance'), n = passLevel(), max = Cosmetics.LEVELS; ask.then(async r => { if (!hub) await syncHub();
      if (!a.isConnected) return; w.remove(); const joined = new Date(r.joined);
      facts(a, [['Display name', S.name], ['Username', r.username ? '@' + r.username : 'Not chosen yet'], ['Friend code', r.code], ['Created', joined.toLocaleDateString('en-US', { dateStyle: 'long' })], ['Email', r.guest ? 'Not added' : 'Confirmed'], ['Status', r.standing != 'active' ? r.standing[0].toUpperCase() + r.standing.slice(1) : r.limits ? many(r.limits, 'restriction', 'restrictions') + ', see Report' : 'In good standing'], ['Saving', saved ? 'Only in this browser right now' : 'Online, automatically']]);
      facts(p, [['Version', r.pass || S.prem ? 'Premium' : 'Free'], r.pass && ['Premium since', new Date(r.pass).toLocaleDateString('en-US', { dateStyle: 'long' })], ['Pass level', num(n) + ' of ' + num(max)], ['Rewards claimed', num(r.claims)]]); bar(p, 'Pass progress', n / max, num(n) + ' of ' + num(max)); const f = el('p', p); f.className = 'acts'; go(f, 'Open the pass', pass, 'pass');
      facts(s, [['ARC Credits', num(S.arc)], ['Gems', num(hub?.gems ?? Wallet.gems)], ['Items owned', num(mine().length)], ['Games finished', num(r.games)], ['Packs opened', num(r.packs)], ['Gifts to open', num(r.gifts)], ['Signed-in devices', num(r.devices)]]); if (r.gifts) { const f = el('p', s); f.className = 'acts'; go(f, 'Open my gifts', () => friendsPage('gifts'), 'net', 'go'); }
    }, e => { if (!a.isConnected) return; w.textContent = explain(e); w.className = 'warn'; const f = el('p', a); f.className = 'acts'; el('button', f, 'Try again').onclick = () => visit(account, 'account'); facts(p, [['Version', S.prem ? 'Premium' : 'Free'], ['Pass level', num(n) + ' of ' + num(max)]]); facts(s, [['ARC Credits', num(S.arc)], ['Items owned', num(mine().length)]]); });
  }

  /* ---------- personalization ---------- */
  function links(to, title, text, acts) { const c = card(to, title, text), f = el('p', c); f.className = 'acts'; acts.forEach(a => go(f, ...a)); return c; }
  function personal(box) {
    const g = el('div', box); g.className = 'ac-grid'; links(g, 'Profile', 'Your name, username, text and what other players can see.', [['Edit my profile', me, 'me', 'go']]);
    links(g, 'Character', 'What you wear, your saved outfits and everything you own.', [['Open character', () => character(), 'char', 'go'], ['My collection', () => cosmetics(), 'cos'], ['Achievements', () => achievements(), 'ach']]);
    links(g, 'Theme and display', 'The background, graphics level, animations and sound of ARCADIUM.', [['Themes', room('look'), 'set', 'go'], ['Graphics', room('gfx'), 'set'], ['Animations', room('motion'), 'set'], ['Sound', room('sound'), 'set']]);
    const n = card(g, 'Notifications'); rocker(n, 'Do Not Disturb', 'No pop-ups or sounds for requests, invitations, gifts and rewards. Everything waits under Alerts.', S.dnd, v => { S.dnd = v; save(); badge(); if (!v) Gifts.look(); }); const f = el('p', n); f.className = 'acts'; go(f, 'Privacy and friend requests', room('social'), 'set'); go(f, 'Alerts', noteCenter, 'notes');
  }

  /* ---------- activity ---------- */
  const signed = (d, minus) => [['arc', 'ARC'], ['gems', 'Gems'], ['xp', 'XP']].filter(([k]) => d[k] && d[k] != '0').map(([k, t]) => { const n = BigInt(d[k]); return (n < 0n || minus ? '−' : '+') + (n < 0n ? -n : n).toLocaleString('en-US') + ' ' + t; });
  const list = (l = []) => l.slice(0, 4).map(nameOf).join(', ') + (l.length > 4 ? ' and ' + num(l.length - 4) + ' more' : '');
  // [title, details, amounts, catalog key of a picture]
  function tell({ kind, d }) {
    const key = k => byKey.has(k) ? k : byKey.has('w:' + k) ? 'w:' + k : '', cost = t => +d.price ? ['−' + num(d.price) + ' ' + t] : [], game = G.find(g => g.id == d.why)?.name;
    const T = {
      pack: () => [RAR[d.rarity] + ' Pack opened', nameOf(key(d.item) || d.item) + (d.sold ? ', sold back' : d.copies > 1 ? ', copy ' + d.copies : ', new'), cost('ARC'), key(d.item)], buy: () => ['Bought ' + nameOf(d.item), 'ARC Market', cost('ARC'), key(d.item)], buy_all: () => ['Bought ' + many(d.items.length, 'item', 'items'), list(d.items), cost('ARC')], premium: () => ['Bought the Premium Arcadium Pass', '', cost('ARC')], gems: () => ['Bought ' + list(d.items), 'Gem Exchange', cost('Gems'), key(d.items?.[0])], sell: () => ['Sold ' + nameOf(d.item), 'Pack item sold back', signed(d), key(d.item)],
      gift: () => ['Gift sent', d.ref ? nameOf(d.ref) : 'To a friend', cost('ARC')], gift_open: () => ['Gift opened', [list(d.items), d.premium && 'Premium Arcadium Pass'].filter(Boolean).join(', '), signed(d), key(d.items?.[0])], gift_owner: () => ['Gift from ARCADIUM', [d.all && 'All game items (' + num(d.all) + ' new)', list(d.items), d.premium && 'Premium Arcadium Pass', Object.keys(d.packs || {}).length && 'Packs to open'].filter(Boolean).join(', '), signed(d), key(d.items?.[0])],
      grant: () => [d.case ? 'Removed by ARCADIUM' : 'Balance changed by ARCADIUM', [d.reason && d.reason != 'Another reason' ? 'Reason: ' + d.reason : d.why, d.pass && 'Premium Arcadium Pass', d.items?.length && many(d.items.length, 'item', 'items')].filter(Boolean).join(', '), signed(d, !!d.case)], item: () => [d.give ? 'Item received' : 'Item removed', nameOf(d.item), [], key(d.item)], trade_done: () => ['Trade completed', d.name ? 'With ' + d.name : '', []],
      claim: () => ['Arcadium Pass rewards', list(d.items), signed(d), key(d.items?.[0])], game: () => [(game || 'Game') + ' finished', '', signed(d)], weekly: () => ['Weekly challenge', d.why, signed(d)], login: () => ['Daily login', d.why, signed(d), key(d.items?.[0])], event: () => ['Event quest', d.why, signed(d), key(d.items?.[0])], achievement: () => [d.names?.length > 1 ? num(d.names.length) + ' achievements' : 'Achievement', (d.names || []).slice(0, 3).join(', '), signed(d)], legend: () => ['All 300 achievements', list(d.items), signed(d)]
    }; return (T[kind] || (() => [(kind[0].toUpperCase() + kind.slice(1)).replace(/_/g, ' '), '', signed(d)]))();
  }
  function feed(to, kind, blank) {
    const rows = el('div', to), more = el('button', to, 'Show more'); rows.className = 'ac-feed'; more.hidden = true; let n = 0;
    const get = async () => {
      more.disabled = true; const w = Motion.loading(el('p', rows, 'Loading…')); let r; try { r = await Live.call('my_activity', { show: kind, page: n }); } catch (e) { if (!rows.isConnected) return; w.remove(); more.hidden = false; more.disabled = false; more.textContent = 'Try again'; toast(explain(e)); return; }
      if (!rows.isConnected) return; w.remove(); r.forEach(x => { const [title, text, sums, pic] = tell(x), c = el('article', rows), i = pic && byKey.get(pic), a = el('div', c), t = el('div', c), s = el('div', c); a.className = 'ac-pic'; if (i) { c.style.setProperty('--c', RCOL[i.r ?? 0]); itemArt(a, i); } else a.textContent = { pack: '📦', gift: '🎁', gift_open: '🎁', gift_owner: '🎁', game: '🎮', trade_done: '🔁', achievement: '🏆', legend: '🏆', grant: '⚖️', claim: '🎟️', premium: '🎟️' }[x.kind] || '⭐'; el('strong', t, title); if (text) el('span', t, text); el('small', t, new Date(x.at).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })); s.className = 'ac-sums'; sums.forEach(v => el('b', s, v).className = v[0] == '+' ? 'up' : 'down'); });
      if (!rows.children.length) empty(rows, ...blank); n++; more.textContent = 'Show more'; more.disabled = false; more.hidden = r.length < 20;
    }; more.onclick = get; get();
  }
  function activity(box) {
    const b = el('div', box), body = el('div', box), K = [['all', 'Everything'], ['buys', 'Purchases'], ['gifts', 'Gifts'], ['items', 'Items'], ['xp', 'XP'], ['notes', 'Notifications']]; b.className = 'ac-sub';
    const open = k => {
      show = k; b.replaceChildren(); segments(b, K, k, open, 'activity'); body.replaceChildren(); const c = card(body, K.find(x => x[0] == k)[1], { all: 'The newest first.', buys: 'What you spent ARC and Gems on.', gifts: 'Gifts you sent and received.', items: 'Every item that came into your account.', xp: 'Where your XP came from.', notes: 'The latest messages on this device.' }[k]);
      if (k != 'notes') return feed(c, k, ['Nothing here yet', 'It shows up as soon as something happens on your account.']);
      const r = el('div', c); r.className = 'ac-feed'; S.notes.slice(0, 20).forEach(x => { const a = el('article', r); el('div', a, CAT[x.cat]?.[0] || 'ℹ️').className = 'ac-pic'; const t = el('div', a); el('span', t, x.msg); el('small', t, new Date(x.t).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })); }); if (!S.notes.length) empty(r, 'No notifications yet', 'Messages about gifts, friends and rewards are kept here.'); const f = el('p', c); f.className = 'acts'; go(f, 'Open all alerts', noteCenter, 'notes');
    }; open(show);
  }

  /* ---------- inventory and progress ---------- */
  const every = () => [...new Set([...WEAR.filter(i => !isNone(i) && i.price !== 0), ...Cosmetics.extras, ...CARS, ...BIKES])].filter(i => i.price !== 0 && (!i.royal || hasIt(i))), mine = () => every().filter(i => S.own.includes(Cosmetics.key(i)));
  function owned(box) {
    const g = el('div', box), all = every(), have = mine(); g.className = 'ac-grid two'; const c = card(g, 'Your collection', num(have.length) + ' of ' + num(all.length) + ' items'); const spare = Object.values(S.dup).reduce((a, n) => a + (+n || 0), 0);
    RAR.forEach((name, r) => { const a = all.filter(i => (i.r ?? 0) == r).length, h = have.filter(i => (i.r ?? 0) == r).length, x = el('div', c); x.className = 'ac-rar'; x.style.setProperty('--c', RCOL[r]); tag(x, { r }); el('span', x, num(h) + ' of ' + num(a)); bar(x, name, a ? h / a : 0, num(h) + ' of ' + num(a)); }); if (spare) el('p', c, many(spare, 'spare copy', 'spare copies') + ' from packs.').className = 'sub'; const f = el('p', c); f.className = 'acts'; go(f, 'See all my items', () => cosmetics(), 'cos');
    const p = card(g, 'Progress'), { l, into, need } = levelStep(Wallet.xp), n = passLevel(), max = Cosmetics.LEVELS; p.dataset.tier = Wallet.tier(l); facts(p, [['Level', levelNo(document.createElement('span'), l)], ['XP in total', exact(Wallet.xp)], ['XP to the next level', num(Math.ceil(need - into))]]); bar(p, 'Progress to the next level', into / need, num(into) + ' of ' + num(need)); facts(p, [['Arcadium Pass', S.prem ? 'Premium' : 'Free'], ['Pass level', num(n) + ' of ' + num(max)], ['Pass rewards claimed', num(S.cl.length)]]); bar(p, 'Pass progress', n / max, num(n) + ' of ' + num(max));
    const w = card(g, 'Equipped now', '', 'ac-wide'), s = el('div', w); s.className = 'closet ac-worn'; const on = [...new Set([...Object.values(S.wear).map(id => byKey.get('w:' + id)), byKey.get(S.title), byKey.get(S.av), [...CARS, ...BIKES].find(i => i.id == S.car), [...CARS, ...BIKES].find(i => i.id == S.bike)])].filter(i => i && !isNone(i));
    on.forEach(i => { const x = el('div', s); x.className = 'item have'; x.style.setProperty('--c', RCOL[i.r ?? 0]); itemArt(x, i); el('strong', x, i.name); tag(x, i); }); if (!on.length) empty(s, 'Nothing special equipped', 'Dress your character to see it here.'); const e = el('p', w); e.className = 'acts'; go(e, 'Change my character', () => character(), 'char');
    feed(card(g, 'Packs you opened', '', 'ac-wide'), 'packs', ['No packs opened yet', 'Packs are in the menu under Packs.']);
  }
  return { page, go: k => { at = k; } };
})();
