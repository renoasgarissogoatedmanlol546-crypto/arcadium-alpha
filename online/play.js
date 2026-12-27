/* Chat in online matches, and reporting a player. The rules are in supabase/migrations/20261231010000_match_chat_reports.sql. */
const REASONS = { harassment: ['Harassment or hate', 'Insults, bullying or hateful words'], threats: ['Threats or danger', 'Threatening someone, or talk of hurting oneself or others'], cheating: ['Cheating', 'Impossible scores, bots or abusing a bug'], spam: ['Spam', 'The same message, request or invitation again and again'], scam: ['Scam or unfair trade', 'Lying to get ARC, Gems or items'], private: ['Private information', 'Sharing or asking for addresses, phone numbers or passwords'], posing: ['Pretending to be someone', 'Posing as the owner or another player'], name: ['Offensive name or profile', 'A name, username or profile text that is not okay'], other: ['Something else', 'Tell us what happened below'] };
const PLACES = { match: 'In an online match', chat: 'In private messages', profile: 'On their profile', trade: 'In a trade', gift: 'With a gift', elsewhere: 'Somewhere else' }, reasonName = r => REASONS[r]?.[0] || r;

/* o: p, the player; or people, to choose from. match: the match it happened in. message: the line it is about. */
function reportForm(to, o, done) {
  const f = el('form', to); f.className = 'rp-form'; let who = o.p, reason = '';
  const choose = (title, list, pick) => { const s = el('fieldset', f), key = 'rp' + crypto.randomUUID(); s.className = 'rp-set'; el('legend', s, title); list.forEach(([v, name, text]) => { const l = el('label', s), r = el('input', l), t = el('span', l); r.type = 'radio'; r.name = key; r.onchange = () => pick(v); el('b', t, name); if (text) el('small', t, text); if (list.length == 1) { r.checked = true; pick(v); } }); };
  if (!o.p) choose('Who is it about?', o.people.map(p => [p, p.name]), p => who = p);
  if (o.message) { el('p', f, 'About this message:').className = 'sub'; el('p', f, o.message.body).className = 'said'; }
  choose('What is wrong?', Object.entries(REASONS).map(([k, [n, t]]) => [k, n, t]), k => { reason = k; more(); });
  let place; if (!o.match && !o.message) { const l = el('label', f, 'Where did it happen?'); place = el('select', l); Object.entries(PLACES).forEach(([k, n]) => el('option', place, n).value = k); place.value = o.room ? 'match' : 'elsewhere'; }
  const l = el('label', f, 'What happened?'), text = el('textarea', l), n = el('small', l); text.rows = 4; text.maxLength = 1000; text.placeholder = 'When was it, and what did they do or write?';
  const more = () => n.textContent = text.value.length + ' of 1,000 characters.' + (reason == 'other' && text.value.trim().length < 10 ? ' Write at least 10 for “Something else”.' : ' Optional, but it helps a lot.'); text.oninput = more; more();
  const t = el('label', f), block = el('input', t); t.className = 'tick'; block.type = 'checkbox'; t.append('Also block this player, so they cannot message me or send requests');
  const note = el('p', f); note.className = 'sub'; const proof = () => note.textContent = (o.match || o.room && place?.value == 'match' ? 'The last messages of the match chat are sent with your report. ' : o.message ? 'The message is sent with your report. ' : '') + 'The owner of ARCADIUM reads every report. The player is not told who sent it.'; proof(); if (place) place.onchange = proof;
  const err = el('p', f); err.className = 'warn'; err.setAttribute('role', 'alert'); const b = el('button', f, 'Send report'); b.className = 'go';
  f.onsubmit = async e => {
    e.preventDefault(); err.textContent = !who ? 'Choose a player first.' : !reason ? 'Choose what is wrong first.' : reason == 'other' && text.value.trim().length < 10 ? 'Tell us what happened, in at least 10 characters.' : ''; if (err.textContent) return; b.disabled = true;
    try { await Live.call('report_player', { who: who.id, reason, detail: text.value, message: o.message?.id || null, place: place?.value || '', room: o.match || (place?.value == 'match' ? o.room : null) || null }); } catch (x) { err.textContent = x.message == 'slow down' ? 'You reported this player a moment ago, or reached 10 reports today. Try again later.' : explain(x); b.disabled = false; return; }
    if (block.checked) await Pal.block(who, true); toast('Report sent. Thank you.'); done();
  };
}
const reportSheet = o => sheet(o.p ? 'Report ' + o.p.name : 'Report a player', (box, close) => o.p || o.people.length ? reportForm(box, o, close) : el('p', box, 'Nobody else is in this match yet.'));

/* ---------- the Report page ---------- */
function reportPage() {
  stop(); const app = $('#app'); app.replaceChildren(); el('h2', app, 'Report a player'); el('p', app, 'Tell the owner of ARCADIUM when someone breaks the rules. Reports are private.').className = 'sub';
  const grid = el('div', app); grid.className = 'rp'; const main = el('section', grid), side = el('div', grid); main.className = 'panel';
  load(side, 'report_state', {}, st => {
    const start = () => {
      main.replaceChildren(); el('h3', main, 'Who do you want to report?'); const bar = el('form', main), q = el('input', bar), go = el('button', bar, 'Find player'), err = el('p', main); bar.className = 'rp-find'; q.type = 'search'; q.placeholder = 'Username or friend code'; q.setAttribute('aria-label', q.placeholder); err.className = 'warn'; err.setAttribute('role', 'alert');
      bar.onsubmit = async e => { e.preventDefault(); const v = q.value.trim(); if (!v) return; go.disabled = true; err.textContent = ''; try { const p = await Live.call('profile_of', { who: v }); if (p.relation == 'self') err.textContent = 'That is your own account.'; else pick(p); } catch (x) { err.textContent = explain(x); } go.disabled = false; };
      const list = (title, l, note) => { if (!l.length) return; el('h4', main, title); const g = el('div', main); g.className = 'rp-people'; l.forEach(p => { const b = el('button', g); face(b, p, 44); const t = el('span', b); el('strong', t, p.name); el('small', t, note(p)); b.onclick = () => pick(p); }); };
      const met = new Set(st.met.map(p => p.id)); list('Played with you lately', st.met, p => ago(p.met)); const friends = el('div', main); if (!st.met.length) el('p', friends, 'Players you meet in online matches appear here.').className = 'sub';
      Live.call('friends_state').then(d => { if (friends.isConnected) list('Friends', d.friends.filter(p => !met.has(p.id)).slice(0, 12), p => stateText(p) || 'Friend'); }, () => { });
    };
    const pick = p => { main.replaceChildren(); const h = el('div', main); h.className = 'rp-who'; face(h, p, 56); who$(h, p); act(h, 'back', 'Choose someone else', start); reportForm(main, { p, room: p.room }, () => { Motion.fresh(); reportPage(); }); scrollTo(0, 0); };
    if (st.left) start(); else el('p', main, 'You sent 10 reports in the last 24 hours. You can send more later. If you do not want to hear from someone, you can block them on their profile.');
    const R = el('section', side); R.className = 'panel'; el('h3', R, 'What happens next'); const ol = el('ol', R); ['The owner reads your report and the messages sent with it.', 'The owner can warn, suspend or ban the player.', 'You get an alert when your report was reviewed.'].forEach(x => el('li', ol, x)); el('p', R, 'You can send ' + st.left + ' more ' + (st.left == 1 ? 'report' : 'reports') + ' today. Please only report things that really happened.').className = 'sub';
    const M = el('section', side); M.className = 'panel'; el('h3', M, 'Your reports'); if (!st.mine.length) el('p', M, 'You have not reported anyone.').className = 'sub';
    st.mine.forEach(r => { const d = el('details', M), s = el('summary', d); d.className = 'rp-mine ' + r.state; el('strong', s, r.about); el('span', s, reasonName(r.reason)); el('em', s, { open: 'Waiting', resolved: 'Reviewed', dismissed: 'Closed' }[r.state]); el('p', d, 'Sent ' + new Date(r.at).toLocaleString() + (PLACES[r.place] ? '. ' + PLACES[r.place] : '') + '.').className = 'sub'; if (r.detail) el('p', d, r.detail).className = 'rp-text'; el('p', d, r.state == 'open' ? 'The owner has not reviewed this yet.' : (r.answer ? 'Answer: ' + r.answer : r.state == 'resolved' ? 'The owner reviewed this report.' : 'The owner found nothing against the rules.')); });
  });
}

/* ---------- chat in a match ---------- */
// match: the path without "matches/". Returns hush(text), which stops writing for a while and says why.
function matchChat(to, match) {
  const box = el('section', to), head = el('div', box), body = el('div', box), log = el('div', body), form = el('form', body), inp = el('input', form); box.className = 'mchat'; box.setAttribute('aria-label', 'Match chat'); head.className = 'mc-head'; body.className = 'mc-body'; log.className = 'mc-log'; log.tabIndex = 0; log.setAttribute('role', 'log'); log.setAttribute('aria-label', 'Messages in this match'); form.className = 'mc-form';
  let people = [], msgs = [], read = 0, open = true, first = true, live = false, was, turn = 0;
  const others = () => people.filter(p => p.id != Live.id), show = v => { open = v; body.hidden = !v; top.setAttribute('aria-expanded', v); count(); if (v) log.scrollTop = log.scrollHeight; }, count = () => { if (open) read = msgs.at(-1)?.n || read; const n = msgs.filter(m => m.sender != Live.id && m.n > read).length; badge.textContent = n || ''; badge.hidden = !n; };
  const top = act(head, 'chat', 'Match chat', () => show(!open), 'mc-top'), badge = el('i', top); badge.className = 'dotn'; badge.hidden = true; top.setAttribute('aria-expanded', true); act(head, 'flag', 'Report a player', () => reportSheet({ people: others(), match }), 'quiet');
  inp.maxLength = 200; inp.autocomplete = 'off'; inp.placeholder = 'Write to everyone in this match'; inp.setAttribute('aria-label', inp.placeholder); const send = act(form, 'send', 'Send', () => { }, 'go'); send.type = 'submit'; send.onclick = null; el('p', log, 'Connecting…').className = 'sub';
  const draw = () => {
    const low = first || log.scrollHeight - log.scrollTop - log.clientHeight < 50; log.replaceChildren(); if (!msgs.length) el('p', log, others().length ? 'Say hello! Everyone in this match can read it.' : 'Nobody else is here yet.').className = 'sub';
    msgs.forEach(m => { const me = m.sender == Live.id, p = el('p', log); p.className = 'mc-line' + (me ? ' me' : ''); el('b', p, me ? 'You' : m.name); el('span', p, m.body); if (!me) act(p, 'flag', 'Report this message', () => reportSheet({ p: { id: m.sender, name: m.name }, match, message: m }), 'iconic'); }); if (low) log.scrollTop = log.scrollHeight; count();
  };
  const get = async () => {
    const t = ++turn; let r; try { r = await Live.call('match_open', { room: match }); } catch (e) { if (first && box.isConnected && t == turn) { log.replaceChildren(); el('p', log, e.message == 'not in this match' ? 'You can chat after you join.' : explain(e)).className = 'sub'; } return; }
    if (t != turn || !box.isConnected) return; const key = JSON.stringify(r); if (key == was) return; was = key; const last = msgs.at(-1)?.n || 0; people = r.people; msgs = r.messages; if (!first && msgs.some(m => m.n > last && m.sender != Live.id)) ui(UI.tap); if (first) read = msgs.at(-1)?.n || 0; draw(); first = false;
  };
  form.onsubmit = async e => { e.preventDefault(); const text = inp.value.trim(); if (!text || inp.disabled) return; inp.value = ''; try { await Live.call('match_say', { id: crypto.randomUUID(), room: match, body: text }); log.scrollTop = log.scrollHeight; await get(); } catch (x) { if (!inp.value) inp.value = text; toast(explain(x)); } };
  for (const k of ['keydown', 'keyup']) box.addEventListener(k, e => e.stopPropagation()); // typing must not steer the game
  // New messages arrive live. Without a live connection the page asks every two seconds.
  let ch; const again = async () => { if (!box.isConnected) { ch && sb.removeChannel(ch); document.removeEventListener('fullscreenchange', full); return; } if (!document.hidden) await get(); setTimeout(again, live && !first ? 12000 : 2000); };
  const full = () => { if (document.fullscreenElement && open) show(false); }; document.addEventListener('fullscreenchange', full); // so it does not cover the game
  net.then(n => { if (!n || !sb || !box.isConnected) return; ch = sb.channel('match-' + match + '-' + crypto.randomUUID()).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'match_chat', filter: 'room=eq.' + match }, () => get()).subscribe(s => live = s == 'SUBSCRIBED'); }); again();
  return { hush(text) { if (inp.disabled == !!text) return; inp.disabled = send.disabled = !!text; inp.placeholder = text || 'Write to everyone in this match'; } };
}
