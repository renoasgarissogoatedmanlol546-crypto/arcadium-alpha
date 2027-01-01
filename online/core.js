/* What every online page needs: asking the server, being online, live updates, notices from the server, events and the owner's changes.
   The rules are in supabase/migrations/20261228*. The page only asks and shows. See SOCIAL.md. Loaded before the main script. */
const Live = (() => {
  'use strict';
  let id = '', events = [], state = { unread: 0, asks: 0 }, joined = false, stopped = false, beatTimer, started = new Set(), sale = new Map(), edges = [];
  const tell = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));
  // Listens for as long as the node is on the page.
  // Listeners of pages that are gone are dropped at the next call: an event that never comes would keep the page in memory. A new node gets 10 s to appear.
  const heard = new Set(), hear = (node, name, f) => {
    const now = Date.now(); for (const h of heard) if (!h.node.isConnected && now - h.at > 1e4) { document.removeEventListener(h.name, h.g); heard.delete(h); }
    const h = { node, name, at: now, g: e => { if (node.isConnected) f(e.detail); } }; heard.add(h); document.addEventListener(name, h.g);
  };
  // Runs again and again for as long as the node is on the page. Slower when live updates work.
  const poll = (node, f, fast = 4000, slow = 20000) => { let t; const go = () => { t = setTimeout(async () => { if (!node.isConnected) return; if (!document.hidden) try { await f(); } catch (e) { } go(); }, joined ? slow : fast); }; go(); };
  async function call(fn, args = {}, ms) { const n = await Promise.race([net, new Promise(r => setTimeout(r, 12000))]); if (!n || !sb) throw new Error('offline'); return rpc(fn, args, ms); }
  // undefined: it failed, and the player has been told why.
  async function ask(fn, args) { try { return (await call(fn, args)) ?? null; } catch (e) { toast(explain(e)); } }

  /* ---------- being online ---------- */
  async function beat() {
    clearTimeout(beatTimer); if (stopped) return; beatTimer = setTimeout(beat, 45000); if (document.hidden && state.now) return; let r; const t = Wallet.turn; try { r = await call('beat', { playing: document.body.classList.contains('playing') ? voice : '' }); } catch (e) { if (e.message == 'signed out') { stopped = true; cloud = null; await sb.auth.signOut({ scope: 'local' }).catch(() => { }); localStorage.removeItem(KEY); location.reload(); } return; }
    if (r.state != 'active') { barred(r); return true; } state = r; Systems.take(r.off); Season.take(r.theme); Updates.take(r.updates); badges(); if (!beat.first) { beat.first = true; Flair.start(); Gifts.load(); } if (t == Wallet.turn && !asking) Wallet.take(r.bal); r.inbox.forEach(news); if (r.inbox.length) call('inbox_seen', { upto: r.inbox.at(-1).id }).catch(() => { }); tell('social');
  }
  function badges() { staff(); for (const [v, n] of [['net', state.asks], ['msgs', state.unread], ['mod', state.staff?.n], ['owner', state.cases]]) { const b = $(`header>[data-v=${v}]`); if (b) { b.dataset.n = n > 99 ? '99+' : n || ''; b.setAttribute('aria-label', b.textContent + (n ? ', ' + n + ' new' : '')); } } }
  // The Moderator button is only there while the server says so. The server checks every request again.
  function staff() {
    const b = $('header>[data-v=mod]'), on = !!state.staff && !state.owner; if (on && !b) { const x = el('button', $('header'), 'Moderator'); x.dataset.v = 'mod'; $('header').insertBefore(x, $('header .dock')); Menu.dress(x); }
    if (!on && b) { b.remove(); Menu.rows($('header')); if ($('.mod-desk')) { document.querySelectorAll('dialog[open]').forEach(d => d.close()); visit(home, 'home'); } }
  }
  function barred(r) {
    if (state.now) { stopped = true; return location.reload(); } // stopped while playing: load the newest page, so the notice is the newest too
    stopped = true; if (document.body.classList.contains('playing')) visit(home, 'home'); (r.state == 'device' ? deviceStopped : notice)(r, async () => { cloud = null; await sb.auth.signOut({ scope: 'local' }); localStorage.removeItem(KEY); location.reload(); });
    setInterval(() => call('beat', { playing: '' }).then(b => b.state == 'active' && location.reload(), () => { }), 30000); // let back in while this window is open
  }
  // Once after a suspension or ban, until they have pressed the button.
  async function welcome() {
    const was = await call('welcome_back'); if (!was || $('.barred')) return; const d = el('dialog', document.body); d.className = 'sheet barred back'; el('h2', d, 'This account has been ' + (was == 'banned' ? 'unbanned' : 'unsuspended')); el('p', d, 'Welcome back! You can play, chat and trade again.');
    el('p', d, 'Please follow the rules: be kind to others, do not cheat, and do not spam or scam. If it happens again, you can be suspended or banned again.'); const b = el('button', d, 'I understand'); b.className = 'go'; b.onclick = async () => { b.disabled = true; try { await call('welcome_back', { seen: true }); } catch (e) { } Motion.out(d, () => { }); }; d.oncancel = e => e.preventDefault(); d.showModal();
  }
  // It comes back on every visit until the player has closed it.
  const letters = new Set(); function letter(i) { if (letters.has(i.id)) return; letters.add(i.id); const n = { ...i.data, at: i.at, note: i.id }, show = () => document.body.classList.contains('playing') || $('#cine') ? setTimeout(show, 1500) : taken(n); show(); }
  function news(i) {
    const d = i.data, who = d.name, fresh = async () => { await pull().catch(() => { }); syncHub(); };
    const t = { friend_ask: [who + ' wants to be your friend.', 'friend'], friend_yes: [who + ' accepted your friend request.', 'friend'], trade_ask: [who + ' wants to trade with you.', 'trade'], trade_open: [who + ' opened the trade.', 'trade'], trade_no: ['The trade with ' + who + ' was cancelled.', 'trade'], trade_done: ['Your trade with ' + who + ' is complete.', 'trade'],
      gift: [who + ' sent you a gift. Open it under Friends, Gifts.', 'gift'], gift_opened: [who + ' opened your gift.', 'gift'], gift_owner: ['ARCADIUM sent you a gift: ' + giftList(d).slice(0, 6).join(', ') + (giftList(d).length > 6 ? ' and ' + (giftList(d).length - 6) + ' more' : '') + '.' + (d.message ? ' “' + d.message + '”' : '') + (Object.keys(d.packs || {}).length ? ' Open the packs under Friends, Gifts.' : ''), 'gift'], item: [(d.give ? 'You received ' : 'This item was removed from your account: ') + nameOf(d.item) + '.', 'cosmetic'], grant: ['The owner changed your balance: ' + [d.arc && d.arc.toLocaleString() + ' ARC', d.gems && d.gems.toLocaleString() + ' Gems', d.xp && d.xp.toLocaleString() + ' XP'].filter(Boolean).join(', ') + (d.why ? '. ' + d.why : '.'), 'arc'],
      warn: ['Warning from the owner: ' + d.reason, 'system'], report: d.gave ? ['Your report about ' + d.about + ' was right. ARCADIUM sent you a gift: ' + giftList(d.gave).join(', ') + '. Open it under Friends, Gifts.', 'gift'] : ['Your report was reviewed: ' + (REPORT_STATE[d.state] || 'Closed').toLowerCase() + '. See it under Report.', 'system'], report_need: ['There is a question about your report: ' + d.need + ' Answer it under Report.', 'system'], lifted: [(PENALTY[d.kind] ? penaltyName(d) : 'Restriction') + ' lifted from your record.', 'system'], appeal: ['Your appeal: ' + (APPEAL_STATE[d.state] || '').toLowerCase() + '.' + (d.answer ? ' ' + d.answer : ''), 'system'], assigned: ['The owner gave you a report to review. Open it under Moderator.', 'system'],
      role: [d.state == 'active' ? 'You are now ' + d.title + ' of ARCADIUM. Open Moderator in the menu.' : d.state == 'paused' ? 'Your moderator rights are paused.' : 'You are no longer a moderator. Thank you for your help.', 'system'], penalty: [(PENALTY[d.kind] ? penaltyName(d) : 'Notice') + ': ' + d.reason, 'system'], guard: [who + ' tried to ban you. Nothing happened to your account. ' + (d.devices == 1 ? 'Their browser was' : 'All ' + d.devices + ' browsers they used were') + ' banned permanently and their moderator rights are paused.', 'security'], play_ask: [who + ' invites you to play ' + (G.find(g => g.id == d.game)?.name || 'a game') + '.', 'invite'], login: [(d.odd ? 'New sign-in from a place and device we have not seen before: ' : 'New sign-in: ') + d.device + '. If this was not you, sign it out under Account.', 'security'] }[i.kind];
    if (i.kind == 'warn') sheet('A warning from the owner', (b, close) => { el('p', b, d.reason).className = 'said'; el('p', b, (d.n > 1 ? 'This is warning ' + d.n + '. ' : '') + 'If it happens again, your account can be suspended or banned.').className = 'sub'; const k = el('button', b, 'I understand'); k.className = 'go'; k.onclick = close; k.focus(); });
    if (i.kind == 'penalty' && d.kind in LIMIT && !told.has(d.id)) partBan(d);
    if (i.kind == 'penalty' && ['warning', 'rename'].includes(d.kind) && !told.has(d.id)) sheet(d.kind == 'warning' ? 'You have received a warning' : PENALTY[d.kind], (b, close) => { el('p', b, d.reason).className = 'said'; el('p', b, { warning: (d.n > 1 ? 'You have ' + d.n + ' warnings now. ' : '') + 'If it happens again, your account can be restricted, suspended or banned.', rename: 'Your name, username and profile text were removed. Choose new ones on your profile.' }[d.kind] + ' You can appeal under Report, Your record.').className = 'sub'; const k = el('button', b, 'I understand'); k.className = 'go'; k.onclick = close; k.focus(); if (d.kind == 'rename') fresh(); });
    const quiet = Gifts.come(i), note = i.kind == 'grant' && d.case && { ...d, at: i.at }; if (note) { if (d.items?.includes(S.title)) S.title = ''; if (d.items?.includes(S.av)) S.av = '🙂'; if (!d.read) letter(i); }
    if (i.kind == 'report' && d.gave && !document.body.classList.contains('playing')) thanks(d);
    if (note) notify('Account notice: ' + takenList(d.taken, d.items, d.pass).join(', ') + ' removed. Reason: ' + (d.reason == 'Another reason' ? d.why : d.reason) + '.', 'system', { important: true, notice: note }); else if (t) notify(t[0], t[1], { ...i.kind == 'play_ask' && Date.now() - Date.parse(i.at) < 18e5 && { duel: d.code }, important: !!d.gave || i.kind == 'play_ask' && Date.now() - Date.parse(i.at) < 18e5 || /^gift(_owner)?$/.test(i.kind) || ['trade_ask', 'guard'].includes(i.kind) || !!d.odd, quiet }); if (['trade_done', 'item', 'grant', 'gift_owner'].includes(i.kind)) fresh().then(() => note?.items?.length && $('#app .room') && character()); tell('news', i);
  }
  function join() {
    const seen = () => { clearTimeout(join.t); join.t = setTimeout(beat, 250); };
    sb.channel('me-' + id).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'inbox', filter: 'player_id=eq.' + id }, seen)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: 'recipient=eq.' + id }, p => { tell('message', p.new); if (p.eventType == 'INSERT') seen(); }).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages', filter: 'sender=eq.' + id }, p => tell('message', p.new))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'chats', filter: 'friend_id=eq.' + id }, p => tell('chat', p.new)).subscribe(s => joined = s == 'SUBSCRIBED');
    // A channel of its own, so the messages still arrive if this one is refused. The owner also hears when a sale changes their balance.
    const more = sb.channel('sys-' + id).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'systems' }, () => setTimeout(seen, Math.random() * 2000)); if (state.owner) more.on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'docs', filter: 'path=eq.saves/' + id }, p => { if (Math.floor(p.new?.data?.arc) != S.arc) seen(); }); more.subscribe();
  }

  /* ---------- events and the owner's changes ---------- */
  const running = () => events.filter(e => e.on && serverNow() < Date.parse(e.ends_at));
  async function loadEvents() {
    const r = await call('events_state'); events = r.events; edges = events.flatMap(e => [Date.parse(e.starts_at), Date.parse(e.ends_at)]).filter(t => t > r.now); sale = new Map(); for (const e of running()) for (const i of e.items) sale.set(i.item, Math.min(i.price, sale.get(i.item) ?? Infinity));
    for (const e of running()) { const k = 'e' + e.id.slice(0, 8); if (!started.has(k)) { started.add(k); if (!S.seen.includes(k)) { S.seen = [...S.seen, k].slice(-100); save(); notify(e.say || e.name + ' has started. See it under Events.', 'system'); } } } tell('events'); return events;
  }
  // A quest that was just finished, told once.
  const quests = () => new Set(running().flatMap(e => e.challenges.filter(k => k.have >= k.goal && !k.claimed).map(k => k.id)));
  async function questNews() { if (!running().some(e => e.challenges.length)) return; const was = quests(); await loadEvents(); const now = running().flatMap(e => e.challenges).filter(k => k.have >= k.goal && !k.claimed && !was.has(k.id)); now.forEach(k => notify('Event quest complete: ' + k.title + '. Collect your reward under Events.', 'reward', { important: true })); }
  const left = t => { const d = Date.parse(t) - serverNow(); return span(d); };
  setInterval(() => { document.querySelectorAll('[data-end]').forEach(e => { const x = left(e.dataset.end); if (e.textContent != x) e.textContent = x; }); if (edges.some(t => t <= serverNow())) { edges = []; setTimeout(() => { loadEvents().catch(() => { }); syncHub(); }, 1200); } }, 1000);
  function config(c) {
    if (!c) return; PREMIUM = +c.settings.premium_price; PACK_ODDS = c.settings.pack_odds || PACK_ODDS; c.packs.forEach(([price, sell], r) => Object.assign(PACKS[r], { price, sell }));
    for (const [k, v] of Object.entries(c.items)) { const i = byKey.get(k); if (!i) continue; i.r = v.r; i.off = !v.on; if (v.price != null) { if (i.price > 0) i.price = v.price; else i.cost = v.price; } if (v.gems) i.gems = v.gems; i.arcOn = v.arc !== false; i.gemOn = v.gem !== false; }
  }
  function banner(to) { for (const e of running()) { const b = el('button', to); b.className = 'evbar ev-' + e.look; el('strong', b, e.name); el('span', b, eventPerks(e)); const s = el('small', b, 'Ends in '); el('b', s).dataset.end = e.ends_at; b.onclick = () => visit(eventsPage, 'events'); } }

  /* This browser keeps a random number in three places, so clearing one of them does not lose it. Clearing all data of this site does. about: coarse things that are the same in every browser of one computer.
     No canvas, audio or font tricks: they hit innocent people with the same computer, and Brave and Firefox hide them anyway. */
  async function thisDevice() {
    const K = 'arcadiumDevice', good = v => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v || '') ? v : null, get = f => { try { return good(f()); } catch (e) { return null; } };
    const base = v => Promise.race([new Promise((ok, no) => { const o = indexedDB.open(K, 1); o.onupgradeneeded = () => o.result.createObjectStore('k'); o.onerror = no; o.onsuccess = () => { const db = o.result, t = db.transaction('k', v ? 'readwrite' : 'readonly'), q = v ? t.objectStore('k').put(v, 'id') : t.objectStore('k').get('id'); t.oncomplete = () => { ok(good(q.result)); db.close(); }; t.onerror = t.onabort = no; }; }), new Promise(r => setTimeout(r, 1500))]).catch(() => null);
    const had = await base(), v = get(() => localStorage[K]) || get(() => document.cookie.match(/(?:^|; )arcadiumDevice=([^;]+)/)?.[1]) || had || crypto.randomUUID();
    try { localStorage[K] = v; } catch (e) { } document.cookie = K + '=' + v + '; Max-Age=34560000; SameSite=Lax; Path=' + location.pathname.replace(/[^/]*$/, '') + (location.protocol == 'https:' ? '; Secure' : ''); if (had != v) base(v);
    const a = Math.round(screen.width / 10), b = Math.round(screen.height / 10); return { device: v, about: { screen: Math.max(a, b) + 'x' + Math.min(a, b), zone: Intl.DateTimeFormat().resolvedOptions().timeZone || '', touch: navigator.maxTouchPoints > 0, brave: !!navigator.brave } };
  }
  async function start(n) {
    if (!n || !sb) return; id = n.id; await thisDevice().then(d => call('hello', d)).catch(() => { }); await beat(); if (stopped || !state.now) return; join(); call('my_notices').then(l => l.forEach(letter)).catch(() => { }); loadEvents().then(() => tell('hub')).catch(() => { }); call('note_login').catch(() => { }); welcome().catch(() => { });
    new MutationObserver(() => { clearTimeout(join.p); join.p = setTimeout(beat, 1500); }).observe(document.body, { attributeFilter: ['class'] }); document.addEventListener('visibilitychange', () => { if (!document.hidden) beat(); });
  }
  addEventListener('DOMContentLoaded', () => net.then(start));
  return { call, ask, hear, poll, beat, config, banner, loadEvents, questNews, running, left, price: i => sale.size ? sale.get(Cosmetics.key(i)) : undefined, get id() { return id; }, get events() { return events; }, get state() { return state; }, get joined() { return joined; }, read: n => { state = { ...state, unread: Math.max(0, state.unread - n) }; badges(); } };
})();

/* ---------- small shared pieces ---------- */
Object.assign(window, {
  // A dialog over the page. The browser keeps the focus inside and closes it with Escape.
  sheet(title, build) { const d = el('dialog', document.body); d.className = 'sheet'; const top = el('div', d); top.className = 'sheet-top'; el('h2', top, title); const x = el('button', top, '✕'); x.setAttribute('aria-label', 'Close'); x.onclick = () => d.close(); d.onclose = () => d.remove(); d.onclick = e => { if (e.target == d) d.close(); }; const box = el('div', d); build(box, () => d.close()); d.showModal(); Motion.pop(d); return d; },
  // What is in a gift from the owner, as words.
  giftList(g) { return [g.all && 'All game items (' + g.all.toLocaleString() + ' new)', +g.arc && BigInt(g.arc).toLocaleString() + ' ARC', +g.gems && BigInt(g.gems).toLocaleString() + ' Gems', +g.xp && BigInt(g.xp).toLocaleString() + ' XP', g.premium && 'Premium Arcadium Pass', ...Object.entries(g.packs || {}).map(([r, n]) => (n > 1 ? n + ' ' : '') + RAR[r] + (n > 1 ? ' Packs' : ' Pack')), ...(g.items || []).map(nameOf)].filter(Boolean); },
  ago(t) { const s = Math.max(0, (serverNow() - Date.parse(t)) / 1000); return s < 90 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : s < 86400 * 14 ? Math.round(s / 86400) + (s < 129600 ? ' day ago' : ' days ago') : new Date(t).toLocaleDateString(); },
  segments(to, list, now, pick, key) { const p = el('p', to); p.className = 'set-tabs seg'; list.forEach(([k, n, badge]) => { const b = el('button', p, n); if (badge) el('i', b, badge).className = 'dotn'; if (k == now) b.className = 'go'; b.setAttribute('aria-pressed', k == now); b.onclick = () => { if (k != now) { Motion.fresh(); pick(k); } }; }); Motion.tabs(p, p.querySelector('.go'), key); return p; },
  wait(to, text = 'Loading…') { return Motion.loading(el('p', to, text)); },
  // Loads and draws, or says what went wrong and offers to try again.
  async load(to, fn, args, draw) { const w = wait(to); let r; try { r = await Live.call(fn, args); } catch (e) { if (!to.isConnected) return; w.remove(); const p = el('p', to, explain(e) + ' '); p.className = 'notice'; el('button', p, 'Try again').onclick = () => { p.remove(); load(to, fn, args, draw); }; return; } if (!to.isConnected) return; w.remove(); draw(r); },
  empty(to, title, text, label, go) { const d = el('div', to); d.className = 'empty'; el('strong', d, title); el('p', d, text); if (label) { const b = el('button', d, label); b.className = 'go'; b.onclick = go; } return d; },
  // One line icons for the online pages.
  icon(name) { return `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${{ chat: '<path d="M4 5h16v11h-8l-4.500 4v-4H4z"/>', add: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 20c0-4 2.800-6 6.500-6 1.400 0 2.700.3 3.700.9M18 14v6M15 17h6"/>', trade: '<path d="M4 8h13l-3.500-3.500M20 16H7l3.500 3.500"/>', gift: '<path d="M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7C11 3.500 6.500 3 6.500 5.300 6.500 7 9 7 12 7zM12 7c1-3.500 5.500-4 5.500-1.700C17.500 7 15 7 12 7z"/>', more: '<path d="M6 9.500l6 6 6-6"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c0-4.500 3.300-6.500 7.500-6.500s7.500 2 7.500 6.500"/>', draw: '<path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z"/>', remove: '<circle cx="10" cy="8" r="3.500"/><path d="M3.500 20c0-4 2.800-6 6.500-6 1.400 0 2.700.3 3.700.9M15 17h6"/>', block: '<circle cx="12" cy="12" r="8.500"/><path d="M6 6l12 12"/>', flag: '<path d="M5.500 21V4h12l-2.500 4.500 2.500 4.500h-12"/>', send: '<path d="M4 12L20.500 4 15 20.500l-3.500-7z"/>', smile: '<circle cx="12" cy="12" r="8.500"/><path d="M8.500 14c1.800 2.500 5.200 2.500 7 0M9 9.500v.2M15 9.500v.2"/>', brush: '<path d="M20 4L10.500 13.500M9 13c-3 0-2.500 4-5.500 5 3 2.500 8.500 2 8.500-2 0-1.700-1.300-3-3-3z"/>', back: '<path d="M14.500 5.500L8 12l6.500 6.500"/>', edit: '<path d="M4 20l1-4.500L16.500 4l3.500 3.500L8.500 19z"/>' }[name]}</svg>`; },
  act(to, name, text, run, cls = '') { const b = el('button', to); b.innerHTML = icon(name); el('span', b, text); b.className = 'act ' + cls; b.onclick = e => { e.stopPropagation(); run(b); }; return b; },
});
// The Owner Dashboard is only loaded when the server says this is the owner. The server checks again on every request.
const script = src => new Promise(r => { const s = document.createElement('script'); s.src = src; s.onload = s.onerror = r; document.head.append(s); });
async function dashboard() { stop(); const app = $('#app'); app.replaceChildren(); el('h2', app, 'Owner Dashboard'); const w = wait(app); if (!await checkOwner()) { w.remove(); el('p', app, 'Only the owner can open this page.').className = 'notice'; return; } if (!window.Desk) await script('online/moderation.js?v=8'); if (!window.ownerPage && window.Desk) await Promise.all([script('online/owner.js?v=19'), script('online/update-desk.js?v=1'), script('online/devices.js?v=1')]); if (!w.isConnected) return; window.ownerPage ? ownerPage() : w.replaceWith('The dashboard could not be loaded. Reload the page.'); }
async function modPage() { stop(); const app = $('#app'); app.replaceChildren(); el('h2', app, 'Moderator'); const w = wait(app); if (!window.Desk) await script('online/moderation.js?v=8'); if (!w.isConnected) return; w.remove(); window.Desk ? Desk.center(app) : el('p', app, 'This page could not be loaded. Reload the page.'); }
