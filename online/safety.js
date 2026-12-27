/* What every player can use to stay safe: pictures as evidence, their own record, appeals and the Community Guidelines.
   The rules are in supabase/migrations/20270102010000_moderation.sql. */
const PENALTY = { warning: 'Warning', mute: 'Chat paused', restrict: 'Playing with others paused', rename: 'Name removed', suspend: 'Suspension', ban: 'Ban', hold: 'Waiting for a check' };
const REPORT_STATE = { submitted: 'Submitted', reviewing: 'Under review', ai_reviewed: 'AI reviewed', await_mod: 'Awaiting moderator review', await_owner: 'Awaiting owner review', action: 'Action taken', no_violation: 'No violation found', no_evidence: 'Insufficient evidence', closed: 'Closed' };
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
      const over = p.ended_at || p.until && Date.parse(p.until) < serverNow(), d = el('section', box); d.className = 'rec' + (over ? ' over' : ''); const h = el('p', d); el('strong', h, PENALTY[p.kind]); el('span', h, new Date(p.at).toLocaleDateString()); el('em', h, p.ended_at ? 'Lifted' : over ? 'Over' : p.until ? 'Until ' + new Date(p.until).toLocaleString() : 'Active'); el('p', d, 'Reason: ' + p.reason);
      const a = p.appeal; if (a) { const x = el('div', d); x.className = 'rec-appeal'; el('p', x, 'Your appeal: ' + APPEAL_STATE[a.state] + '.'); if (a.answer) el('p', x, 'Answer: ' + a.answer); if (a.state == 'more') write(x, 'Question: ' + a.need, 'Your answer', (w, f) => Live.call('appeal_more', { appeal: a.id, words: w, files: f }, 60000)); return; }
      if (!over) { const b = act(d, 'edit', p.kind == 'hold' ? 'Tell us why this is wrong' : 'Appeal this', () => { b.remove(); write(d, 'Say what is wrong with this decision. Someone reads every appeal, and you can appeal once. Appeals against bans are always decided by the owner.', 'Your appeal', (w, f) => Live.call('appeal_send', { penalty: p.id, words: w, files: f }, 60000)); }); }
    });
  }
  function write(to, text, label, send) {
    const f = el('form', to); f.className = 'rp-form'; el('p', f, text).className = 'sub'; const l = el('label', f, label), t = el('textarea', l); t.rows = 4; t.maxLength = 1500; const pics = pictures(f, 'Pictures (optional)'), err = el('p', f), b = el('button', f, 'Send'); err.className = 'warn'; err.setAttribute('role', 'alert'); b.className = 'go'; t.focus();
    f.onsubmit = async e => { e.preventDefault(); b.disabled = true; err.textContent = ''; try { await send(t.value, pics.list); again(); } catch (x) { err.textContent = explain(x); b.disabled = false; } };
  }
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
    try { await Live.call('save_profile', { username: name, bio: nameless.bio || '', privacy: {} }); } catch (x) { err.textContent = explain(x); b.disabled = false; return i.focus(); }
    nameless = null; if (/^Player\b/.test(S.name)) try { S.name = await Live.call('set_name', { name }); save(); publish(); } catch (x) { } // a player without a name of their own is called by the username
    hud(); d.close(); d.remove(); toast('Welcome, ' + S.name + '!');
  };
  d.oncancel = e => e.preventDefault(); d.onclose = () => { d.remove(); holdForName(view); }; d.showModal(); Motion.pop(d); i.focus(); return true;
}

function guidelines(to) {
  const G2 = [
    ['What is not allowed', ['Harassment and bullying: insults aimed at someone, unwanted contact again and again, or getting others to join in.', 'Hate speech: attacking people for where they come from, their religion, a disability, their gender or who they love.', 'Threats, or telling someone to hurt themselves.', 'Names, profile texts and looks with hate, sexual content or insults.', 'Cheating and exploiting: bots, impossible scores, or using a bug to win or earn.', 'Scams, pretending to be someone else, spam, and asking for or sharing private information.']],
    ['Reporting someone', ['Use Report on a profile, a message, in a match, or here. The player is never told who reported them.', 'Blocking is separate and works at once. A report does not block, and blocking does not report.', 'You can follow every report on this page. For privacy we say whether we took action, not which.', 'Many reports about one player do not make someone guilty. Reporting without a reason, or as a group, breaks these rules too.']],
    ['What counts as evidence', ['Reported messages, match chat and profiles are copied by the server, so you do not need a picture of them.', 'For names, profiles, looks, cheating and exploits, add a screenshot. If one is not possible, say why and describe what happened.', 'Show the whole situation. Edited or cut pictures count against a report.', 'What you send is stored safely. Only the owner and the moderators working on it can open it.']],
    ['How reports are reviewed', ['An AI service, Claude by Anthropic, can read a report first: the reason, your description, the copied messages and the pictures, without account details. It gives a recommendation.', 'It may close clear, small cases by rules the owner sets. Anything unclear goes to a person.', 'Suspensions and bans are never given by the AI.']],
    ['What can happen', ['Usually it goes step by step: a warning, then a pause from chat or from playing with others, then a suspension of up to seven days or longer, then a permanent ban.', 'Serious violations such as threats can skip steps.', 'Your items, ARC and progress are kept during a suspension. Playing on with another account during a suspension or ban is not allowed.']],
    ['Moderators', ['Moderators are players chosen by the owner. They cannot give out ARC or items, and cannot work on reports about themselves or that they sent.', 'Everything they do is recorded, and the owner can check and undo it.', 'If a moderator treats you unfairly, report them. The owner reads those reports.']],
    ['Appeals', ['You can appeal every warning, restriction, suspension or ban once, with your reason and pictures, also while you are suspended.', 'The person who gave a punishment never decides the appeal against it, unless it was the owner. The owner decides all appeals against bans.']]];
  const w = el('div', to); w.className = 'guide'; G2.forEach(([t, l]) => { const s = el('section', w); el('h3', s, t); const u = el('ul', s); l.forEach(x => el('li', u, x)); });
}
