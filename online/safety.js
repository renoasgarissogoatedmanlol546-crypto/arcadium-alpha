/* What every player can use to stay safe: pictures as evidence, their own record, appeals and the Community Guidelines.
   The rules are in supabase/migrations/20270102010000_moderation.sql. */
const PENALTY = { warning: 'Warning', mute: 'Chat ban', social: 'Social ban', trade: 'Trade ban', ranked: 'Leaderboard ban', restrict: 'Online ban', rename: 'Name removed', suspend: 'Suspension', ban: 'Ban', hold: 'Waiting for a check' };
// Bans for one part only: what stops. The owner can also call one a suspension. The server decides in need_player().
const LIMIT = { social: 'You cannot chat, send friend requests or invitations, trade, send gifts or change your profile text and status.', mute: 'You cannot send messages, write in match chat or change your status.', trade: 'You cannot trade or send gifts.', restrict: 'You cannot join online matches, chat, send friend requests, trade or send gifts.', ranked: 'You are not shown on the leaderboard.' };
const penaltyName = p => p.soft ? PENALTY[p.kind].replace('ban', 'suspension') : PENALTY[p.kind];
const REPORT_STATE = { submitted: 'Submitted', reviewing: 'Under review', await_mod: 'Awaiting moderator review', await_owner: 'Awaiting owner review', action: 'Action taken', no_violation: 'No violation found', no_evidence: 'Insufficient evidence', closed: 'Closed' };
const APPEAL_STATE = { submitted: 'Submitted', reviewing: 'Under review', more: 'More information requested', accepted: 'Accepted', rejected: 'Rejected', closed: 'Closed' };

// Up to three pictures with previews. They are drawn again before sending, which also removes the place a photo was taken.
function pictures(to, label = 'Screenshots') {
  const l = el('label', to, label), i = el('input', l), note = el('small', l, 'Up to 3 pictures. Cut out things that have nothing to do with it.'), row = el('div', to), list = []; row.className = 'shots'; i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
  const shrink = file => new Promise((ok, no) => { const p = new Image(), src = URL.createObjectURL(file); p.onerror = () => { URL.revokeObjectURL(src); no(); }; p.onload = () => { URL.revokeObjectURL(src); for (const w of [1800, 1300, 900]) { const k = Math.min(1, w / Math.max(p.width, p.height)), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = p.width * k; c.height = p.height * k; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(p, 0, 0, c.width, c.height); for (const q of [.88, .7]) { const s = c.toDataURL('image/jpeg', q); if (s.length < 1.15e6) return ok(s); } } no(); }; p.src = src; });
  const draw = () => { row.replaceChildren(); list.forEach((s, n) => { const f = el('figure', row), g = el('img', f), b = el('button', f, 'Remove'); g.src = s; g.alt = 'Picture ' + (n + 1); b.type = 'button'; b.onclick = () => { list.splice(n, 1); draw(); }; }); i.disabled = list.length > 2; l.dispatchEvent(new Event('change')); };
  i.onchange = async e => { e.stopPropagation(); const files = [...i.files]; i.value = ''; note.className = ''; for (const f of files) { if (list.length > 2) { note.textContent = 'You can send 3 pictures.'; break; } try { list.push(await shrink(f)); } catch (x) { note.className = 'warn'; note.textContent = f.name + ' cannot be used. Try a JPG or PNG picture.'; } } draw(); };
  return { node: l, note, get list() { return list.map(s => s.split(',')[1]); } };
}

// One's own punishments, with appeals. Also works while suspended or banned.
function record(to) {
  const box = el('div', to), again = () => { box.replaceChildren(); load(box, 'my_record', {}, draw); }; again();
  function draw(r) {
    if (!r.penalties.length) return void empty(box, 'Nothing on your record', 'Warnings and restrictions would appear here.');
    r.penalties.forEach(p => {
      const over = p.ended_at || p.until && Date.parse(p.until) < serverNow(), d = el('section', box); d.className = 'rec' + (over ? ' ended' : ''); const h = el('p', d); el('strong', h, penaltyName(p)); el('span', h, new Date(p.at).toLocaleDateString()); el('em', h, p.ended_at ? 'Lifted' : over ? 'Over' : p.until ? 'Until ' + new Date(p.until).toLocaleString() : p.kind in LIMIT || p.kind == 'suspend' || p.kind == 'ban' ? 'Permanent' : 'Active'); if (LIMIT[p.kind]) el('p', d, LIMIT[p.kind]); el('p', d, 'Reason: ' + p.reason);
      const a = p.appeal; if (a) { const x = el('div', d); x.className = 'rec-appeal'; el('p', x, 'Your appeal: ' + APPEAL_STATE[a.state] + '.'); if (a.answer) el('p', x, 'Answer: ' + a.answer); if (a.state == 'more') write(x, 'Question: ' + a.need, 'Your answer', (w, f) => Live.call('appeal_more', { appeal: a.id, words: w, files: f }, 60000)); return; }
      if (!over) { const b = act(d, 'edit', p.kind == 'hold' ? 'Tell us why this is wrong' : 'Appeal this', () => { b.remove(); write(d, 'Say what is wrong with this decision. Someone reads every appeal, and you can appeal once. Appeals against bans are always decided by the owner.', 'Your appeal', (w, f) => Live.call('appeal_send', { penalty: p.id, words: w, files: f }, 60000)); }); }
    });
  }
  function write(to, text, label, send) {
    const f = el('form', to); f.className = 'rp-form'; el('p', f, text).className = 'sub'; const l = el('label', f, label), t = el('textarea', l); t.rows = 4; t.maxLength = 1500; const pics = pictures(f, 'Pictures (optional)'), err = el('p', f), b = el('button', f, 'Send'); err.className = 'warn'; err.setAttribute('role', 'alert'); b.className = 'go'; t.focus();
    f.onsubmit = async e => { e.preventDefault(); b.disabled = true; err.textContent = ''; try { await send(t.value, pics.list); again(); } catch (x) { err.textContent = explain(x); b.disabled = false; } };
  }
}

// The number a player and the owner can both name.
const caseNo = id => 'ARC-' + id.slice(0, 8).toUpperCase();
// What a suspended or banned player sees instead of the page. It is there at once with what beat() knows, and my_record() adds the rest.
function notice(r, leave) {
  const d = el('dialog', document.body), head = el('div', d), seal = el('span', head), t = el('div', head), body = el('div', d), foot = el('p', d), long = x => new Date(x).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }), kind = p => p?.kind || (r.state == 'banned' ? 'ban' : 'suspend');
  head.className = 'nt-head'; seal.className = 'nt-seal'; seal.innerHTML = '<svg viewBox="0 0 48 56" aria-hidden="true"><path d="M24 2 45 9v18c0 13-8.500 22-21 27C11.500 49 3 40 3 27V9Z" fill="currentColor" opacity=".18" stroke="currentColor" stroke-width="3" stroke-linejoin="round"/><path d="M24 15v15M24 37.500v.5" stroke="currentColor" stroke-width="5" stroke-linecap="round"/></svg>';
  el('p', t, 'A decision by ARCADIUM Moderation'); const title = el('h2', t); title.id = 'nt-title'; d.setAttribute('aria-labelledby', 'nt-title'); body.className = 'nt-body'; foot.className = 'acts';
  const draw = rec => {
    const p = rec?.penalties.find(x => x.id == rec.main), k = kind(p), until = p ? p.until : r.until, a = p?.appeal, n = p && rec.took?.find(x => x.penalty == p.id); d.className = 'sheet barred verdict nt-' + k; body.replaceChildren(); foot.replaceChildren();
    title.textContent = { ban: 'Your account is ' + (until ? 'temporarily' : 'permanently') + ' banned', suspend: 'Your account is ' + (until ? 'temporarily' : 'permanently') + ' suspended', hold: 'Your account is waiting for a check' }[k];
    const now = el('section', body); now.className = 'nt-time';
    if (until) { el('strong', now, Live.left(until)).dataset.end = until; el('span', now, 'until you can play again'); if (p) { const m = el('progress', now), from = Date.parse(p.at); m.max = 1; m.value = Math.min(1, Math.max(0, (serverNow() - from) / (Date.parse(until) - from))); m.setAttribute('aria-label', 'Time served'); } el('p', now, 'It ends by itself on ' + long(until) + '.'); }
    else { el('strong', now, k == 'hold' ? 'Under review' : 'No end date'); el('p', now, k == 'ban' ? 'The ban stays until the owner lifts it. You can appeal once.' : k == 'suspend' ? 'The suspension stays until ARCADIUM lifts it. You can appeal once.' : 'You cannot play until someone has looked at this account.'); }
    if (n) {
      const list = takenList(n.taken, n.items, n.pass), one = loneThing(n), say = el('section', body); say.className = 'nt-say'; el('p', say, (n.name || 'Player') + ',');
      el('p', say, until ? 'The owner of ARCADIUM has stopped this account for now. Something happened here that we do not accept, and it has two results: ' + andList(list) + (one ? ' was' : ' were') + ' removed, and the doors stay closed to you until the date above.' : 'This is where the road ends for this account. The owner of ARCADIUM has decided that it can no longer be part of the game. ' + andList(list) + (one ? ' was' : ' were') + ' removed, and the account is closed to you with no end date.');
      el('p', say, 'We do not decide this lightly. Below you can read exactly what was removed, why, and what you can still do.');
      const r = el('section', body); el('h3', r, 'What was removed'); removed(r, n); const y = el('section', body); el('h3', y, 'Why this happened'); whyTaken(y, n);
      const h = el('section', body); el('h3', h, 'Where things stand'); const ol = el('ol', h); ol.className = 'nt-steps'; [['Removed from the account', 'Done on ' + long(n.at) + '.'], [until ? 'Banned for a time' : 'Banned permanently', until ? 'Ends by itself on ' + long(until) + '.' : 'No end date. Only the owner can lift it.'], ['Off the leaderboard', 'Open trades were cancelled too.'], ['Your appeal', a ? APPEAL_STATE[a.state] + '.' : 'Not sent yet. You have one, and the owner decides about it.']].forEach(([x, y], i) => { const l = el('li', ol); if (i == 3 && !a) l.className = 'open'; el('strong', l, x); el('span', l, y); });
      if (!n.read) { n.read = true; Live.call('my_notices', { done: n.note }).catch(() => { }); }
    }
    const dl = el('dl', body), row = (n, v, sub) => { if (!v) return; const x = el('div', dl); el('dt', x, n); const y = el('dd', x, v); if (sub) el('small', y, sub); };
    if (!n) row('Reason', p?.reason || r.reason); const rule = p?.rule && REASONS[p.rule]; row('Rule', rule?.[0], rule?.[1]); row('Account', rec?.name);
    if (p) { const h = Math.round((Date.parse(p.until) - Date.parse(p.at)) / 36e5); row('Decision', k == 'hold' ? 'Paused until it is checked' : !until ? 'Permanent ' + (k == 'ban' ? 'ban' : 'suspension') : 'Temporary ' + (k == 'ban' ? 'ban' : 'suspension') + ', ' + (h < 48 ? h + (h == 1 ? ' hour' : ' hours') : Math.round(h / 24).toLocaleString() + ' days')); row('Decided on', long(p.at)); row('Decided by', { owner: 'The owner of ARCADIUM', moderator: 'An ARCADIUM moderator' }[p.by] || 'Automatic check'); row('Case number', caseNo(p.id)); row('Your appeal', a && APPEAL_STATE[a.state], a?.answer); }
    const w = el('section', body); el('h3', w, 'What this means'); const ul = el('ul', w); ['You cannot play, chat, trade or send gifts with this account.', k == 'hold' ? '' : 'Your player is off the leaderboard for now.', ...(n ? ['What was removed does not come back when the ban ends or is lifted.', 'Everything that is not listed above stays on the account, but you cannot use it while you are banned.', 'Using another account to get around this ban can get that account stopped too.'] : ['Your cosmetics, ARC, Gems and progress are kept. Nothing is deleted.'])].filter(Boolean).forEach(x => el('li', ul, x));
    const own = el('details', body); own.className = 'barred-more'; el('summary', own, 'Your record and appeal'); record(own); const rules = el('details', body); rules.className = 'barred-more'; el('summary', rules, 'Community Guidelines'); guidelines(rules);
    if (p && !a) { const b = el('button', foot, k == 'hold' ? 'Tell us why this is wrong' : 'Appeal this decision'); b.className = 'go'; b.onclick = () => { own.open = true; const x = own.querySelector('.rec:not(.ended) .act'); if (x) x.click(); own.scrollIntoView({ block: 'start', behavior: Motion.quiet('page') ? 'auto' : 'smooth' }); }; }
    el('button', foot, k == 'hold' ? 'I already have an account' : 'Sign out').onclick = leave;
  };
  draw(); d.oncancel = e => e.preventDefault(); d.showModal(); Live.call('my_record').then(x => x.main && draw(x)).catch(() => { });
}
// This browser is banned, not the account. One message to the owner is possible. Leaving leads to the sign-in form.
function deviceStopped(r, leave) {
  const d = el('dialog', document.body), head = el('div', d), t = el('div', head), body = el('div', d), foot = el('p', d), h = el('h2', t, 'This device is ' + (r.until ? 'temporarily' : 'permanently') + ' banned'); d.className = 'sheet barred verdict nt-ban'; head.className = 'nt-head'; body.className = 'nt-body'; foot.className = 'acts'; h.id = 'nt-title'; d.setAttribute('aria-labelledby', h.id);
  const now = el('section', body); now.className = 'nt-time'; if (r.until) { el('strong', now, Live.left(r.until)).dataset.end = r.until; el('p', now, 'It ends by itself on ' + longDate(r.until) + '.'); } else { el('strong', now, 'No end date'); el('p', now, 'The ban stays until the owner lifts it.'); }
  const dl = el('dl', body); [['Reason', r.reason], ['What stops', 'Nobody can play, chat, trade or buy in this browser.'], ['What stays', 'Accounts that are not banned themselves keep everything and work on other devices.'], ['Case number', caseNo(r.id)]].forEach(([n, v]) => { const x = el('div', dl); el('dt', x, n); el('dd', x, v); });
  const w = el('section', body); el('h3', w, 'Is this a mistake?'); const sent = () => { w.replaceChildren(); el('h3', w, 'Is this a mistake?'); el('p', w, 'A message about this device was sent. The owner decides about it, and this page opens again by itself if the ban is lifted.'); };
  if (r.asked) sent(); else { const f = el('form', w); f.className = 'rp-form'; el('p', f, 'If several people use this device, or someone else did it, write to the owner. You can do this once.').className = 'sub'; const l = el('label', f, 'Your message'), i = el('textarea', l), err = el('p', f), b = el('button', f, 'Send'); i.rows = 4; i.maxLength = 1000; err.className = 'warn'; err.setAttribute('role', 'alert'); b.className = 'go'; f.onsubmit = async e => { e.preventDefault(); b.disabled = true; try { await Live.call('device_appeal', { words: i.value }); sent(); } catch (x) { err.textContent = explain(x); b.disabled = false; } }; }
  el('button', foot, 'Sign in to another account').onclick = leave; d.oncancel = e => e.preventDefault(); d.showModal();
}
/* ---------- a part that is stopped for this player ----------
   beat() sends what is stopped (bars_now). The server refuses it by itself, this only says why before someone tries. */
const STOPS = { chat: ['social', 'mute', 'restrict'], status: ['social', 'mute', 'restrict'], ask: ['social', 'restrict'], bio: ['social'], trade: ['social', 'trade', 'restrict'], gift: ['social', 'trade', 'restrict'], match: ['restrict'] };
// The one that lasts longest. It ends on time, also when the server has not been asked again yet.
const barFor = what => (Live.state.bars || []).find(b => b.kind == 'off' ? b.part == (what == 'status' ? 'chat' : what) : STOPS[what].includes(b.kind) && !(Date.parse(b.until) <= serverNow()));
const longDate = t => new Date(t).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }), forLong = h => h % 24 ? h + (h == 1 ? ' hour' : ' hours') : h / 24 + (h == 24 ? ' day' : ' days');
function barSay(b, what) {
  const thing = { chat: 'Sending messages', talk: 'Match chat', status: 'Changing your status', ask: 'Sending friend requests', bio: 'Changing your profile text', trade: 'Trading', gift: 'Sending gifts', match: 'Playing with others' }[what];
  if (b.kind == 'off') return thing + ' is switched off for your account by the owner of ARCADIUM.';
  if (b.device) return (thing || 'This') + ' is stopped in this browser ' + (b.until ? 'until ' + longDate(b.until) : 'with no end date') + '. Your account is not banned and works on other devices.';
  const is = b.soft ? 'suspended' : 'banned', noun = b.soft ? 'suspension' : 'ban', from = { social: 'social interactions', mute: 'chatting', trade: 'trades and gifts', restrict: 'everything with other players' }[b.kind];
  return (what == 'chat' ? 'You are currently ' + is + ' from ' + from + ' for violating Arcadium\'s Community Guidelines.' : what == 'talk' ? 'You cannot participate in chat while your ' + { social: 'social', mute: 'chat', restrict: 'online' }[b.kind] + ' ' + noun + ' is active.' : thing + ' is unavailable because your account is currently ' + is + ' from ' + from + '.') + (b.until ? ' Your ' + noun + ' ends on ' + longDate(b.until) + '.' : ' Your ' + noun + ' has no end date.');
}
const toRecord = () => { safeTab = 'record'; visit(reportPage, 'report'); };
// The notice at the top of a page. again() draws the page anew when it is over, or when it begins while the page is open.
function barNote(to, what, again) {
  const b = barFor(what == 'talk' ? 'chat' : what), mark = b?.id || b?.kind; if (again) { const w = el('span', to); w.hidden = true; Live.hear(w, 'social', () => { const n = barFor(what == 'talk' ? 'chat' : what); if ((n?.id || n?.kind) != mark) again(); }); } if (!b) return null;
  const n = el('section', to); n.className = 'barnote' + (b.soft ? ' soft' : ''); n.setAttribute('role', 'status'); el('strong', n, b.device ? 'Restricted on this device' : b.kind == 'off' ? 'Switched off for your account' : penaltyName(b)); el('p', n, barSay(b, what)); if (b.device) el('p', n, 'Reason: ' + b.reason).className = 'sub'; if (b.device || b.kind == 'off') return n;
  el('p', n, 'Reason: ' + b.reason).className = 'sub'; el('p', n, 'What is restricted: ' + LIMIT[b.kind]).className = 'sub'; const a = el('p', n); a.className = 'acts'; el('button', a, 'See details').onclick = () => partBan(b, barSay(b, what)); el('button', a, b.appealed ? 'See your appeal' : 'Appeal this decision').onclick = toRecord; return n;
}
// For a button that leads to something stopped: explains it and says true.
function barStop(what) {
  const b = barFor(what); if (!b) return false; if (b.kind != 'off' && !b.device) return partBan(b, barSay(b, what)), true;
  sheet(b.device ? 'Restricted on this device' : 'Switched off for your account', (x, close) => { el('p', x, barSay(b, what)); const k = el('button', x, 'OK'); k.className = 'go'; k.onclick = close; }); return true;
}
// The server stopped a message (message_check). told: the page has shown this one, so the alert does not open a second window.
const told = new Set();
function notSent(r, what = 'message') {
  if (r.penalty) told.add(r.penalty); Live.beat(); const cost = what == 'gift' ? ' You were not charged.' : '';
  if (r.kind == 'social' && !r.again) return partBan({ id: r.penalty, kind: 'social', soft: true, until: r.until, reason: r.reason }, 'Your ' + what + ' was not sent.' + cost + ' Because of repeated violations, your account is suspended from social interactions for ' + forLong(r.hours) + '.');
  const d = sheet('Your ' + what + ' was not sent', (b, close) => {
    el('p', b, 'It contains language that is not allowed on ARCADIUM, so nobody received it.' + cost); const dl = el('dl', b); [['Reason', r.label || 'Language that breaks the Community Guidelines'], r.again ? ['Warning', 'This is the same ' + what + ' as before, so it does not count again.'] : r.n ? ['Warning', 'Number ' + r.n + ' of ' + (r.max - 1)] : null].filter(Boolean).forEach(([k, v]) => { const x = el('div', dl); el('dt', x, k); el('dd', x, v); });
    if (r.n && !r.again) { const m = el('p', b); m.className = 'strikes'; m.setAttribute('aria-hidden', true); for (let i = 1; i <= r.max; i++) el('i', m).className = i <= r.n ? 'on' : i == r.max ? 'end' : ''; el('p', b, 'Violation ' + r.max + ' within ' + r.days + (r.days == 1 ? ' day' : ' days') + ' stops chat, friend requests, trading and gifts for ' + forLong(r.hours) + '.').className = 'sub'; }
    const g = el('details', b); g.className = 'barred-more'; el('summary', g, 'Community Guidelines'); guidelines(g); const f = el('p', b); f.className = 'acts'; const k = el('button', f, 'I understand'); k.className = 'go'; k.onclick = close; if (r.penalty && !r.again) el('button', f, 'This is a mistake').onclick = () => { close(); toRecord(); }; setTimeout(() => k.focus({ preventScroll: true }));
  }); d.classList.add('verdict', 'part', 'nt-suspend');
}
// Saves a name or a text on the profile. words: [place, text], so the server can note what was refused.
async function askWords(fn, args, words, say = toast) {
  try { return await Live.call(fn, args); } catch (e) { if (/^(name|words) not allowed$/.test(e.message)) words.filter(w => /name/.test(w[0]) == (e.message == 'name not allowed')).forEach(([place, txt]) => Live.call('text_refused', { place, txt }).catch(() => { })); say(explain(e)); }
}

// A ban for one part. The player can close it and play on.
function partBan(p, say) {
  const name = penaltyName(p), check = /^(One more check|This account looks connected)/.test(p.reason), d = sheet(check ? 'Your account needs a check' : 'You have a ' + (p.until ? 'temporary ' : 'permanent ') + name.toLowerCase(), (b, close) => {
    if (say) el('p', b, say).className = 'pb-say'; const now = el('section', b); now.className = 'nt-time'; if (p.until) { el('strong', now, Live.left(p.until)).dataset.end = p.until; el('span', now, 'left'); } else el('strong', now, check ? 'Under review' : 'No end date');
    el('p', now, check ? 'It ends as soon as the check is done.' : p.until ? 'It ends by itself on ' + new Date(p.until).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' }) + '.' : 'It stays until ARCADIUM lifts it.');
    const dl = el('dl', b); [['What stops', LIMIT[p.kind]], ['What stays', 'You can play' + (p.kind == 'restrict' ? ' alone' : '') + ' and keep your cosmetics, ARC, Gems and progress.'], ['Reason', p.reason], ['Case number', caseNo(p.id)]].forEach(([n, v]) => { const x = el('div', dl); el('dt', x, n); el('dd', x, v); });
    const f = el('p', b); f.className = 'acts'; const k = el('button', f, 'I understand'); k.className = 'go'; k.onclick = close; el('button', f, p.appealed ? 'See your appeal' : 'Appeal this decision').onclick = () => { close(); toRecord(); }; setTimeout(() => k.focus({ preventScroll: true }));
  }); d.classList.add('verdict', 'part'); if (p.soft) d.classList.add('nt-suspend');
}
// Why the owner took something away: [kind, what the player reads]. The server knows the same names (owner_take).
const TAKEN = {
  'Added by mistake': ['fix', 'This was added to your account by mistake and was not meant for it. We have put your account right.'],
  'Technical error': ['fix', 'A technical error gave your account more than it should have received. We have put your account right.'],
  'Account correction': ['fix', 'Your account did not match what it should have had. We have corrected it.'],
  'You asked for it': ['ask', 'This was removed from your account because you asked for it.'],
  'Using a bug': ['rule', 'This came from using a bug instead of from normal play. What was gained that way cannot be kept.'],
  'Cheating or unfair play': ['rule', 'This came from cheating or unfair play. Every player should earn rewards in the same fair way.'],
  'Misuse of trades or gifts': ['rule', 'Trades or gifts were used in a way that breaks the rules, for example with extra accounts to collect rewards.'],
  'Breaking the Community Guidelines': ['rule', 'This was removed because the Community Guidelines were not followed.'],
  'Another reason': ['own', ''],
};
const takenList = (took, items = [], pass) => [...giftList(took), pass && 'Premium Arcadium Pass', items.length && items.length.toLocaleString() + (items.length == 1 ? ' cosmetic' : ' cosmetics')].filter(Boolean);
const loneThing = n => { const v = [...Object.values(n.taken), n.items?.length, n.pass ? 1 : 0].filter(x => +x); return v.length == 1 && v[0] == 1; };
// What was removed, with the amounts before and after. Returns the level before and after.
function removed(b, n) {
  const num = v => BigInt(v).toLocaleString('en-US'), items = n.items || [], now = k => BigInt(n.had[k]) - BigInt(n.taken[k]), lv = [level(n.had.xp), level(String(now('xp')))], list = el('div', b); list.className = 'lt-rows'; const row = (icon, name, minus, from, to) => { const r = el('div', list); const i = el('span', r); i.className = 'lt-icon'; i.innerHTML = icon; el('strong', r, name); el('b', r, minus).className = 'lt-minus'; const p = el('p', r); [['Before ', from], ['Now ', to]].forEach(([t, v]) => { const s = el('span', p, t); el('em', s, v); }); };
  [['arc', COIN, 'ARC Credits'], ['gems', GEM, 'Gems'], ['xp', '<b>XP</b>', 'XP']].filter(([k]) => +n.taken[k]).forEach(([k, icon, t]) => row(icon, t, '−' + num(n.taken[k]), num(n.had[k]), num(now(k)))); if (lv[0] != lv[1]) row('<b>LV</b>', 'Level', '−' + num(lv[0] - lv[1]), num(lv[0]), num(lv[1])); if (items.length) row($('header>[data-v=cos] svg')?.outerHTML || '✦', 'Cosmetics', '−' + num(items.length), num(n.had.items ?? items.length), num((n.had.items ?? items.length) - items.length)); if (n.pass) row(CREST, 'Arcadium Pass', 'Removed', 'Premium', 'Free');
  if (items.length) { const x = el('details', b); x.className = 'barred-more'; el('summary', x, 'Everything that was removed'); el('p', x, items.map(nameOf).join(', ') + '.'); }
  return lv;
}
const andList = l => l.reduce((a, x, i) => a + (i == l.length - 1 ? ' and ' : ', ') + x);
function whyTaken(b, n) { const words = (TAKEN[n.reason] || TAKEN['Another reason'])[1], w = el('div', b); w.className = 'lt-why'; if (words) { el('strong', w, n.reason); el('p', w, words); } if (n.why) { el('small', w, 'Message from the owner'); el('blockquote', w, n.why); } }
// The letter a player gets when the owner took ARC, Gems, XP or their cosmetics away. It opens by itself, and again from Alerts.
function taken(n) {
  const [kind] = TAKEN[n.reason] || TAKEN['Another reason'], parts = [['arc', COIN, 'ARC Credits'], ['gems', GEM, 'Gems'], ['xp', '<b>XP</b>', 'XP']].filter(([k]) => +n.taken[k]), money = parts.some(([k]) => k != 'xp'), xp = parts.some(([k]) => k == 'xp'), items = n.items || [], about = [money && 'balance', xp && 'XP', items.length && 'cosmetics', n.pass && 'Arcadium Pass'].filter(Boolean), full = n.all ?? true; // older notices were always a full reset
  const d = sheet('Your ' + andList(about) + (about.length > 1 || items.length ? ' have' : ' has') + ' changed', (b, close) => {
    b.className = 'lt-body'; el('p', b, 'Hello ' + (n.name || 'player') + ','); el('p', b, 'We are writing to tell you about a change to your ARCADIUM account. ' + andList(takenList(n.taken, items, n.pass)) + (loneThing(n) ? ' was' : ' were') + ' removed. Here is exactly what changed, and why.');
    el('h3', b, 'What changed'); const lv = removed(b, n);
    el('h3', b, 'Why'); whyTaken(b, n);
    el('h3', b, 'What this means for you'); const ul = el('ul', b); [kind == 'fix' && 'This is a correction, not a punishment. It is not on your record.', kind == 'rule' && 'If the rules are broken again, your account can be restricted, suspended or banned.', items.length && !full ? 'Only what is listed here was removed. Everything else you own, your achievements and your best scores were not changed.' : items.length ? 'Your character now wears the free basics. Your cars, motorcycles, achievements and best scores were not changed.' : 'Your cosmetics, items, achievements and best scores were not changed.', n.pass && 'Your account uses the free Arcadium Pass now, so premium rewards can no longer be claimed. Rewards you collected before stay yours, unless they are listed above.', xp && lv[0] != lv[1] && 'Your level comes from your XP, so it is lower now. You can earn it again by playing.', 'You do not need to do anything.'].filter(Boolean).forEach(x => el('li', ul, x));
    el('h3', b, 'Details'); const dl = el('dl', b); [['Case number', caseNo(n.case)], ['Date', new Date(n.at).toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' })], ['Account', n.name], ['Decided by', 'The owner of ARCADIUM']].forEach(([k, v]) => { if (!v) return; const x = el('div', dl); el('dt', x, k); el('dd', x, v); });
    if (kind == 'rule') { const g = el('details', b); g.className = 'barred-more'; el('summary', g, 'Community Guidelines'); guidelines(g); }
    const by = el('p', b, 'Thank you for playing,'); by.className = 'lt-by'; el('strong', by, 'ARCADIUM'); el('p', b, 'You can read this notice again under Alerts.').className = 'sub';
    const f = el('p', b); f.className = 'acts'; const k = el('button', f, 'I understand'); k.className = 'go'; k.onclick = close; setTimeout(() => k.focus({ preventScroll: true }));
  }); d.classList.add('verdict', 'part', 'letter'); if (n.note) d.addEventListener('close', () => Live.call('my_notices', { done: n.note }).catch(() => { })); const head = document.createElement('div'); head.className = 'lt-head'; el('strong', head, 'ARCADIUM'); el('span', head, 'Account notice'); d.prepend(head); d.scrollTop = 0;
}
// For someone whose report was right.
function thanks(d) {
  sheet('Your report helped', (b, close) => {
    b.className = 'thanks'; const a = el('div', b); a.className = 'gb'; a.innerHTML = BOX; const t = el('div', b); el('p', t, 'You reported ' + d.about + '. We looked into it, found that the rules were broken, and took action.'); el('p', t, 'As a thank-you, ARCADIUM sent you a gift:'); el('strong', t, giftList(d.gave).join(', '));
    const f = el('p', b); f.className = 'acts'; const o = el('button', f, 'Open my gift'); o.className = 'go'; o.onclick = () => { close(); visit(() => friendsPage('gifts'), 'net'); }; el('button', f, 'Later').onclick = close; setTimeout(() => o.focus({ preventScroll: true }));
  });
}

// Once in each browser, on the first visit.
const firstVisit = () => new Promise(done => {
  const KEY2 = 'arcadium.guidelines'; try { if (localStorage.getItem(KEY2)) return done(); } catch (e) { return done(); }
  sheet('Welcome to ARCADIUM', (b, close) => {
    b.className = 'welcome'; el('p', b, 'These are the Community Guidelines. Everyone who plays here follows them. You can read them again under Report.'); const box = el('div', b); box.className = 'welcome-rules'; box.tabIndex = 0; box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Community Guidelines'); guidelines(box);
    const k = el('button', b, 'I understand'); k.className = 'go'; k.onclick = close; setTimeout(() => k.focus({ preventScroll: true }));
  }).addEventListener('close', () => { try { localStorage.setItem(KEY2, '1'); } catch (e) { } done(); });
});

/* Everyone chooses a username before playing. nameless is the own profile while there is none. visit() and play() ask holdForName() first; only the account page stays open, to sign in to an account that already has one.
   shortcut: this is a rule of the page, not of the server. Add it to need_player() if someone gets around it and it matters. */
let nameless = null;
async function askUsername() {
  for (let k = 0; k < 3; k++) try { const n = await net; if (!n || !sb) return; const p = await Live.call('profile_of', { who: S.uid }); if (p && !p.username) { nameless = p; holdForName(view); } return; } catch (e) { if (e.code) return; await new Promise(r => setTimeout(r, 4000)); } // offline: ask again, but never lock the page without a server
}
function holdForName(to) {
  if (!nameless || to == 'account' || $('.barred')) return false; if ($('.pickname')) return true; if (document.body.classList.contains('playing')) { const p = nameless; nameless = null; visit(home, 'home'); nameless = p; }
  const d = el('dialog', document.body), f = el('form', d); d.className = 'sheet pickname'; el('h2', f, 'Choose your username'); el('p', f, 'You need one before you can play. Other players see it, and friends can add you with it.');
  const l = el('label', f, 'Username'), i = el('input', l), hint = el('p', f, '3 to 16 letters, numbers or underscores.'), err = el('p', f), a = el('p', f), b = el('button', a, 'Start playing'), old = el('button', a, 'I already have an account');
  i.maxLength = 16; i.autocomplete = 'username'; i.spellcheck = false; i.autocapitalize = 'off'; hint.className = 'sub'; hint.id = 'nameHint'; i.setAttribute('aria-describedby', hint.id); err.className = 'warn'; err.setAttribute('role', 'alert'); a.className = 'acts'; b.className = 'go'; old.type = 'button';
  old.onclick = () => { d.remove(); visit(account, 'account'); };
  f.onsubmit = async e => {
    e.preventDefault(); const name = i.value.trim(); if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) { err.textContent = explain({ message: 'odd username' }); return i.focus(); } b.disabled = true; err.textContent = '';
    if (!await askWords('save_profile', { username: name, bio: nameless.bio || '', privacy: {} }, [['username', name]], t => err.textContent = t)) { b.disabled = false; return i.focus(); }
    nameless = null; if (await Live.beat()) return; // the server looks at a new account once it has a username, and the page then loads again with the notice
    if (/^Player\b/.test(S.name)) try { S.name = await Live.call('set_name', { name }); save(); publish(); } catch (x) { } // a player without a name of their own is called by the username
    hud(); d.close(); d.remove(); toast('Welcome, ' + S.name + '!'); Duel.arrive();
  };
  d.oncancel = e => e.preventDefault(); d.onclose = () => { d.remove(); holdForName(view); }; d.showModal(); Motion.pop(d); i.focus(); return true;
}

function guidelines(to) {
  const G2 = [
    ['What is not allowed', ['Harassment and bullying: insults aimed at someone, unwanted contact again and again, or getting others to join in.', 'Hate speech: attacking people for where they come from, their religion, a disability, their gender or who they love.', 'Threats, or telling someone to hurt themselves.', 'Names, profile texts and looks with hate, sexual content or insults.', 'Swearing at others or in names. Every name and message is checked automatically before it is delivered.', 'Cheating and exploiting: bots, impossible scores, or using a bug to win or earn.', 'Scams, pretending to be someone else, spam, and asking for or sharing private information.']],
    ['Reporting someone', ['Use Report on a profile, a message, in a match, or here. The player is never told who reported them.', 'Blocking is separate and works at once. A report does not block, and blocking does not report.', 'You can follow every report on this page. For privacy we say whether we took action, not which.', 'If your report was right, ARCADIUM sends you a gift. Reports made up to get one break these rules.', 'Many reports about one player do not make someone guilty. Reporting without a reason, or as a group, breaks these rules too.']],
    ['What counts as evidence', ['Reported messages, match chat and profiles are copied by the server, so you do not need a picture of them.', 'For names, profiles, looks, cheating and exploits, add a screenshot. If one is not possible, say why and describe what happened.', 'Show the whole situation. Edited or cut pictures count against a report.', 'What you send is stored safely. Only the owner and the moderators working on it can open it.']],
    ['How reports are reviewed', ['A moderator or the owner reads every report: the reason, your description, the copied messages and the pictures.', 'A person decides what happens. Serious cases go to the owner.']],
    ['What we remember about your browser', ['To stop banned players from coming back, ARCADIUM gives each browser a random number and remembers which accounts used it. It also compares the kind of device, the screen size, the time zone and the network.', 'Network and device details are stored scrambled, so they can be compared but not read. We do not read your files, other websites, location or hardware numbers.', 'Network details are erased after about 30 days, a browser that is not used after 180 days, and its history after a year.', 'Sharing a computer or a network is not a reason for a ban. Only the owner can ban, and you can always say that it was a mistake.']],
    ['What can happen', ['A message that breaks the rules is not delivered, and you get a warning. After several of them, chat, trading and gifts stop for a while by themselves. If the check was wrong, appeal it.', 'Usually it goes step by step: a warning, then a ban for one part, then a suspension or ban of the whole account. All of them can end by themselves or be permanent.', 'A ban for one part can be a chat ban, a social ban, a trade ban, an online ban or a leaderboard ban. You can still play.', 'Serious violations such as threats can skip steps.', 'Your items, ARC and progress are kept during a suspension. Playing on with another account during a suspension or ban is not allowed.']],
    ['Moderators', ['Moderators are players chosen by the owner. They cannot give out ARC or items, and cannot work on reports about themselves or that they sent.', 'Everything they do is recorded, and the owner can check and undo it.', 'If a moderator treats you unfairly, report them. The owner reads those reports.']],
    ['Appeals', ['You can appeal every warning, restriction, suspension or ban once, with your reason and pictures, also while you are suspended.', 'The person who gave a punishment never decides the appeal against it, unless it was the owner. The owner decides all appeals against bans.']]];
  const w = el('div', to); w.className = 'guide'; G2.forEach(([t, l]) => { const s = el('section', w); el('h3', s, t); const u = el('ul', s); l.forEach(x => el('li', u, x)); });
}
