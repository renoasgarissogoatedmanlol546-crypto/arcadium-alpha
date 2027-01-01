/* Online matches of all fifteen online games: the waiting room, the live state inside the game and the result. The server keeps the exact game, the players, the time,
   the board and the winner (supabase/migrations/20270127010000_multiplayer.sql); this file asks it every second and a half.
   Each match also has a private channel. There the pages tell each other "something changed, ask now", and games where players meet (link) send where everybody is.
   Nothing on the channel counts: without it everything still works, only slower. */
const Duel = (() => {
  'use strict';
  let now = null, skew = 0, api = null, ear = null, eye = null, sent = '', want = null, busy = false, loop = 0, page = null, ended = false, ready = false, line = null, hear = null, serial = 0, taken_ = 0, fails = 0, okAt = 0, known = null, lastTick = 0, bar = null, idle = 0;
  const me = () => now?.people.find(p => p.id == Live.id), others = () => now?.people.filter(p => p.id != Live.id) || [], time = () => Date.now() + skew, left = () => Math.max(0, (Date.parse(now.ends) - time()) / 1000), gameOf = id => G.find(g => g.id == id);
  Object.assign(SAY, { 'no such match': 'There is no match with that code. It may have ended.', 'match started': 'That match has already started.', 'match full': 'That match is full.', 'nobody else': 'Wait until someone else is here.', 'not in this match': 'You are not in this match any more.', 'odd score': 'The server did not accept that score.', 'not your turn': 'It is not your turn.', 'odd move': 'That move is not possible.', 'not friends': 'You can only invite friends.', 'unknown game': 'This game cannot be played online.' });
  // n: when the question was asked. An answer that was overtaken by a newer one is dropped.
  const take = (r, n = ++serial) => { if (!r || n < taken_) return now; taken_ = n; const was = now; now = r; skew = Date.parse(r.now) - Date.now(); if (ear && was?.code == r.code) ear(others()); if (eye) eye(r); return was; };
  /* A reload comes back by itself (session). Another tab or a restarted browser offers to (local). */
  const memory = code => { try { if (code) { sessionStorage.setItem('arc.duel', code); localStorage.setItem('arcadium.duel', JSON.stringify({ code, game: now.game, at: Date.now() })); } else { const c = sessionStorage.getItem('arc.duel'); sessionStorage.removeItem('arc.duel'); if (c && localStorage.getItem('arcadium.duel')?.includes(c)) localStorage.removeItem('arcadium.duel'); } } catch (e) { } }, kept = () => { try { return sessionStorage.getItem('arc.duel'); } catch (e) { return null; } };

  // What the player sees while the server cannot be reached
  function signal() {
    const bad = now && now.state != 'done' && fails > 1; if (!bad) { if (bar) { bar.remove(); bar = null; if (now) toast('You are connected again.'); } return; }
    if (!bar) { bar = el('div', document.body); bar.className = 'duel-net'; bar.setAttribute('role', 'alert'); } bar.textContent = 'Connection lost. Trying again…' + (now.state == 'play' ? ' Your place is kept for 30 seconds.' : '');
  }
  async function tick() {
    if (busy || !now) return; if (ready && !wantGame && !document.body.classList.contains('playing')) return leave(); /* went away while the game was loading */ busy = true; lastTick = Date.now(); const code = now.code, w = want, n = ++serial, slept = Date.now() - okAt > 6e4; want = null;
    try {
      const r = await Live.call('duel_tell', { room: code, ...(w && { score: w.score, detail: w.detail, done: w.done }), ...(now.kind == 'draw' && { detail: { ink: known?.() ?? null } }) }, 8000); fails = 0; okAt = Date.now();
      if (now?.code == code) { const was = take(r, n); step(was); if (now?.state != 'done') memory(code); if (want?.done) setTimeout(tick, 50); }
    } catch (e) {
      if (w && now?.code == code && !e?.code) want = { ...w, ...want, done: w.done || !!want?.done };
      if (/not in this match/.test(e?.message) && now?.code == code) {
        const g = gameOf(now.game), room = now.state == 'lobby'; drop(); if (page?.isConnected) { if (room && slept) { busy = false; return enter({ room: code }); } draw(); } else if (!ended) visit(() => lobby(g), 'home'); toast(explain(e));
      } else if (!e?.code) fails++;
    } finally { busy = false; signal(); }
  }
  const run = () => { clearInterval(loop); okAt = Date.now(); connect(); loop = setInterval(() => { if (!now) return clearInterval(loop); if (now.state == 'done' && ++idle % 4) return; tick(); }, 1500); };
  // something changed: everyone else in the match asks the server now
  const nudge = () => line?.say({ go: 1 });
  const drop = () => { line?.close(); clearInterval(loop); now = api = ear = eye = known = want = hear = null; ended = ready = false; taken_ = serial; fails = 0; memory(); signal(); };
  const leave = () => { const c = now?.code, s = now?.state, l = line; line = null; drop(); if (c && s != 'done') Live.call('duel_leave', { room: c }).catch(() => { }).then(() => { l?.say({ go: 1 }); setTimeout(() => l?.close(), 400); }); else l?.close(); };
  // What changed since the last answer
  function step(was) {
    if (!now) return; const same = was?.code == now.code;
    if (same && now.state != 'done') {
      for (const p of was.people) { if (p.id == Live.id) continue; const q = now.people.find(x => x.id == p.id); if (!q || q.left && !p.left) toast(p.name + ' left the match.' + (now.state == 'play' && now.kind == 'score' && others().every(x => x.left) ? ' Finish your game to win.' : '')); else if (q.away != p.away && !q.left && !q.done) toast(q.away ? p.name + ' lost the connection.' : p.name + ' is back.'); }
      if (was.host != now.host && now.host == Live.id && now.state == 'lobby') toast('You are the host now.');
    }
    if (now.state == 'play' && (!same || was.state == 'lobby')) { memory(now.code); ui(UI.nav); return begin(); }
    if (now.state == 'done' && ended) return result(); if (page?.isConnected) draw();
  }
  const begin = () => { ended = false; const g = gameOf(now.game); if (!g) { drop(); return toast('This game needs the newest version of ARCADIUM. Reload the page.'); } PICK = null; ready = true; visit(() => play(g), 'home'); };

  /* ---------- the live channel ----------
     The free plan of Supabase allows 100 messages a second for the whole site, and one message to three others counts as four: so a page sends at most 8 a second to one
     rival and 4 to three. shortcut: enough for a handful of full matches at once, a paid plan allows 25 times as many.
     Who may listen and speak is decided by the server (duel_here in 20270114010000_kart_clash.sql). */
  function connect() {
    if (line?.code == now.code) return; line?.close(); const code = now.code; let ch = null, ok = false, gone = false;
    const l = line = { code, get ok() { return ok; }, say(m) { if (ok) ch.send({ type: 'broadcast', event: 'm', payload: { ...m, i: Live.id } }); return ok; }, close() { if (gone) return; gone = true; ok = false; if (line == l) line = null; if (ch) sb.removeChannel(ch); } };
    (async () => { const { data } = await sb.auth.getSession(); if (gone || !data.session) return; sb.realtime.setAuth(data.session.access_token);
      ch = sb.channel('duel-' + code, { config: { private: true, broadcast: { self: false, ack: false } } }).on('broadcast', { event: 'm' }, ({ payload: m }) => { if (gone || !m || now?.code != code) return; if (m.go) { clearTimeout(connect.t); connect.t = setTimeout(tick, Math.max(0, 250 - (Date.now() - lastTick))); } else if (hear && others().some(p => p.id == m.i)) hear(m.i, m); }).subscribe(s => { const was = ok; ok = !gone && s == 'SUBSCRIBED'; if (ok && !was) l.say({ go: 1 }); }); })().catch(() => { });
  }
  function link(f) {
    hear = f; let last = 0;
    return { get ok() { return !!line?.ok; }, get gap() { const n = now?.people.length || 2; return n > 4 ? .5 : { 2: .125, 3: .19 }[n] || .25; },
      // sure: something that happens once. Everything else is dropped when it comes too fast.
      send(m, sure) { const t = performance.now(); if (!line?.ok || !sure && t - last < this.gap * 990) return false; if (!sure) last = t; return line.say(m); }, close() { if (hear == f) hear = null; } };
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && now) tick(); }); addEventListener('online', () => now && tick());

  /* ---------- the waiting room ---------- */
  async function lobby(g, code) {
    stop(); const app = $('#app'); app.replaceChildren(); const shut = Systems.game(g?.id) || Systems.first('games', 'online'); if (shut) return Systems.screen(app, shut, () => lobby(g, code)); page = el('section', app); page.className = 'duel'; page.game = g; barNote(app, 'match', () => { if (page && !now) lobby(g); }); if (g) page.style.setProperty('--c', g.c);
    stop = () => { if (now && !ready) leave(); page = null; stop = () => { }; };
    if (code) return enter({ room: code }); draw();
  }
  // o: what duel_open takes. then: runs once the player is in the waiting room.
  async function enter(o, then) {
    if (barStop('match')) return page.game ? draw() : visit(home, 'home');
    const p = page; p.replaceChildren(); delete p.dataset.code; if (p.game) el('h2', p, p.game.name + ' online'); wait(p, 'Connecting…');
    try {
      const r = await Live.call('duel_open', o); if (p != page) return Live.call('duel_leave', { room: r.code }).catch(() => { }); const g = gameOf(r.game); if (!g) throw { message: 'unknown game' };
      now = null; take(r); page.game = g; Games.load(r.game).catch(() => { }); page.style.setProperty('--c', g.c); page.talk = null; if (r.state == 'done' || me()?.done) { drop(); draw(); return toast('That match is over.'); } memory(r.code); run(); if (now.state == 'play') return begin(); draw(); then?.(r.code);
    } catch (e) {
      if (p != page) return; if (o.room) memory(); const other = e?.message == 'other game' && gameOf(e.details);
      if (!page.game) return visit(home, 'home'), toast(e?.code || /unknown/.test(e?.message) ? explain(e) : 'The match could not be reached. Check your connection and open the link again.'); draw(); if (!other) return toast(explain(e));
      const a = el('div', null_()); a.className = 'panel duel-other'; a.setAttribute('role', 'alert'); page.prepend(a); el('h3', a, 'That code is for ' + other.name + ', not ' + page.game.name); const t = el('p', a); t.className = 'acts'; const b = el('button', t, 'Join ' + other.name); b.className = 'go'; b.onclick = () => enter({ room: o.room }); el('button', t, 'Stay with ' + page.game.name).onclick = () => a.remove(); b.focus();
    }
  }
  const null_ = () => document.createDocumentFragment(), WAYS = { score: g => g.race ? 'Everyone drives on the same track at the same time. The first across the line wins.' : 'Everyone plays at the same time, with the same luck. The highest score wins.', turn: () => 'Two players, one board. You take turns, with up to a minute for each move.', draw: () => 'One player draws, the others guess. Everyone draws twice.' }, KIND = { ttt: 'turn', four: 'turn', memory: 'turn', draw: 'draw' }, about = g => WAYS[KIND[g.id] || 'score'](g), most = g => ({ turn: 2, draw: 8 }[KIND[g.id]] || 4);
  const top = (P, g, text) => { const h = el('div', P); h.className = 'duel-top'; h.insertAdjacentHTML('beforeend', thumb(g)); const t = el('div', h); el('h2', t, g.name + ' online'); el('p', t, text).className = 'sub'; return t; };
  const codeForm = (to, go) => { const f = el('form', to), i = el('input', f), b = el('button', f, 'Join'); f.className = 'duel-join'; i.maxLength = 5; i.placeholder = 'Code'; i.autocapitalize = 'characters'; i.setAttribute('aria-label', 'Match code'); b.type = 'submit'; f.onsubmit = e => { e.preventDefault(); const k = i.value.trim().toUpperCase(); /^[A-Z0-9]{5}$/.test(k) ? go(k) : toast('Enter the 5-character code'); }; };
  function draw() {
    const g = page.game, P = page; if (!now) {
      delete P.dataset.code; P.replaceChildren(); top(P, g, about(g)); const c = el('div', P); c.className = 'duel-ways';
      const way = (title, text, label, f, cls) => { const d = el('div', c); d.className = 'panel'; el('h3', d, title); el('p', d, text).className = 'sub'; return f(d, label, cls); }, btn = run => (d, label, cls) => { const b = el('button', d, label); if (cls) b.className = cls; b.onclick = run; };
      way('Find an opponent', 'Plays ' + g.name + ' with the next person who is looking too. The match starts by itself.', 'Find an opponent', btn(() => enter({ game: g.id, quick: true })), 'go'); way('Play with friends', most(g) > 2 ? 'Opens a match for up to ' + { 4: 'four', 8: 'eight' }[most(g)] + '. Invite friends or share the code.' : 'Opens a match for two. Invite a friend or share the code.', 'Create a match', btn(() => enter({ game: g.id })));
      way('Join a match', 'Type the five characters you were sent.', '', d => codeForm(d, k => enter({ room: k, game: g.id })));
      el('button', P, 'Back to the game').onclick = () => play(g); return;
    }
    // the waiting room is drawn once, only the seats change
    if (P.dataset.code != now.code) {
      P.dataset.code = now.code; P.replaceChildren(); const T = top(P, g, (now.open ? 'Quick match for two' : 'Match with friends, up to ' + now.seats + ' players') + '. ' + about(g)); P.say = el('p', T); P.say.className = 'duel-say'; P.say.setAttribute('role', 'status'); if (!now.open) { const k = el('div', P); k.className = 'duel-code'; el('small', k, 'Match code'); el('b', k, now.code); const b = el('button', k, 'Copy invitation link'); b.onclick = () => { const no = () => toast('Copy the code instead: ' + now.code), c = navigator.clipboard; c ? c.writeText(location.href.split('#')[0] + '#duel-' + now.code).then(() => toast('Link copied. Send it to your friends.'), no) : no(); }; }
      P.seats = el('div', P); P.seats.className = 'duel-seats'; const bar = el('p', P); P.go = el('button', bar, 'Start the match'); P.go.className = 'go'; P.go.onclick = async () => { P.go.disabled = true; const n = ++serial; try { const r = await Live.call('duel_go', { room: now.code }); nudge(); if (now) step(take(r, n)); } catch (e) { P.go.disabled = false; toast(explain(e)); } }; el('button', bar, now.open ? 'Stop looking' : 'Leave').onclick = () => { leave(); draw(); }; if (!now.open) friends(el('div', P)); P.talk = el('div', P);
    }
    const here = now.people.filter(p => !p.away).length, n = now.people.length, host = now.host == Live.id; P.go.hidden = now.open || !host; P.go.disabled = here < 2; P.say.textContent = now.open ? 'Looking for an opponent. You can keep this page open, the match starts by itself.' : n < 2 ? 'Share the code. The match can start when someone joins.' : here < 2 ? 'Waiting for the others to come back.' : host ? 'Start when everyone is here.' : 'Waiting for ' + (now.people.find(p => p.id == now.host)?.name || 'the host') + ' to start.';
    const key = JSON.stringify(now.people.map(p => [p.id, p.name, now.host == p.id, p.away])), had = P.seats.children.length ? P.seats.querySelectorAll(':scope>.on').length : n; if (P.seats.dataset.key != key) { P.seats.dataset.key = key; P.seats.replaceChildren(); for (let i = 0; i < now.seats; i++) { const p = now.people[i], d = el('div', P.seats); d.className = p ? 'on' + (p.away ? ' away' : '') : ''; if (p) { face(d, p, 72); el('strong', d, p.name + (p.id == Live.id ? ' (you)' : '')); el('small', d, p.away ? 'Not connected' : p.id == now.host && !now.open ? 'Host' : 'Ready'); } else { el('i', d, '?'); el('small', d, 'Open seat'); } } if (n > had) { note(660, .12, 'triangle'); note(880, .16, 'triangle', 1, .1); } if (!P.talk.firstChild) matchChat(P.talk, 'D_' + now.code); }
  }

  /* ---------- inviting friends ---------- */
  const ask = async (who, code) => (await Live.ask('duel_invite', { room: code, who: who.id })) !== undefined && (toast('Invitation sent to ' + who.name + '.'), true);
  async function friends(to) {
    let d; try { d = await Live.call('friends_state'); } catch (e) { return; } if (!to.isConnected || !d.friends.length) return; to.className = 'duel-pals'; el('h3', to, 'Invite a friend'); const r = el('div', to);
    d.friends.sort((a, b) => !!b.online - !!a.online).slice(0, 12).forEach(p => { const x = el('div', r); face(x, p, 40); const t = el('span', x); el('strong', t, p.name); el('small', t, stateText(p)); const b = el('button', x, 'Invite'); b.setAttribute('aria-label', 'Invite ' + p.name); b.onclick = async () => { if (!now || barStop('chat')) return; b.disabled = true; if (await ask(p, now.code)) b.textContent = 'Invited'; setTimeout(() => { b.disabled = false; b.textContent = 'Invite'; }, 20000); }; });
  }
  const list = () => G.filter(g => g.net).sort((a, b) => a.name.localeCompare(b.name));
  const grid = (to, pick) => { const r = el('div', to); r.className = 'duel-games'; list().forEach(g => { const b = el('button', r); b.dataset.game = g.id; b.style.setProperty('--c', g.c); b.insertAdjacentHTML('beforeend', thumb(g)); el('strong', b, g.name); el('small', b, most(g) > 2 ? 'Up to ' + most(g) + ' players' : '2 players'); b.onclick = () => pick(g); }); };
  function invite(p) { if (barStop('match') || barStop('chat')) return; sheet('Play with ' + p.name, (box, close) => { el('p', box, 'Choose the game. ' + p.name + ' gets an invitation to exactly that game.').className = 'sub'; grid(box, g => { close(); visit(async () => { await lobby(g); enter({ game: g.id }, c => ask(p, c)); }, 'net'); }); }); }
  // Friends, Play together
  function hall(to) { const A = el('section', to); A.className = 'panel'; el('h3', A, 'Join with a code'); el('p', A, 'You see which game it is before it starts.').className = 'sub'; codeForm(A, k => visit(() => lobby(null, k), 'net')); el('h3', to, 'Choose an online game'); grid(to, g => visit(() => lobby(g), 'net')); }

  /* ---------- coming in by link, and coming back ---------- */
  // The code of a link is kept until there is a username, and while the page reloads.
  const fromLink = () => { const m = location.hash.match(/^#(?:duel|draw)-([A-Za-z0-9]{5})$/); if (!m) return false; history.replaceState(null, '', location.pathname + location.search); try { sessionStorage.setItem('arc.invite', m[1].toUpperCase()); } catch (e) { } return true; };
  const waiting = () => { try { return sessionStorage.getItem('arc.invite'); } catch (e) { return null; } };
  function arrive() {
    if (nameless || $('.barred')) return; const c = waiting(); if (c) { sessionStorage.removeItem('arc.invite'); return visit(() => lobby(null, c), 'home'); } if (now) return; const k = kept(); if (k) return visit(() => lobby(null, k), 'home');
    let o; try { o = JSON.parse(localStorage.getItem('arcadium.duel')); } catch (e) { } const g = o && gameOf(o.game); if (g && Date.now() - o.at < 3e5) notify('Your match in ' + g.name + ' may still be open.', 'invite', { important: true, duel: o.code });
  }
  addEventListener('hashchange', () => { if (fromLink()) arrive(); });

  /* ---------- inside the game ---------- */
  const send$ = async (fn, args) => { const n = ++serial, r = await Live.call(fn, { room: now.code, ...args }, 8000); nudge(); if (r && typeof r == 'object' && now?.code == r.code) step(take(r, n)); return r; };
  // play() asks for this when a match is on. Score games use seed, detail, on(), tell() and over. Games on one board use view, watch() and move(), see games/online.js.
  function seat(id, a) {
    ready = false; api = a; ear = eye = hear = null; ended = false; sent = ''; const mine = me();
    return { seed: now.seed, detail: mine?.detail, starts: Date.parse(now.starts) - skew, get over() { return !now || now.state == 'done' || left() <= 0; }, on(f) { ear = f; f(others()); }, link, me: Live.id, people: now.people.map(p => ({ id: p.id, name: p.name })), clock: () => now ? (time() - Date.parse(now.starts)) / 1000 : 0, tell(detail, done) { this.detail = detail; push(this.points || 0, detail, done); },
      get view() { return now; }, watch(f, ink) { eye = f; known = ink; f(now); }, since: () => now ? (time() - Date.parse(now.moved)) / 1000 : 0, move: n => send$('duel_move', { move: n }), guess: w => send$('duel_guess', { word: w }), ink: l => Live.call('duel_ink', { room: now.code, strokes: l }, 8000),
      score(n) { this.points = n; push(n, this.detail || {}); },
      // live scores on the picture
      draw(g, W, H) { if (!now) return; const l = [...now.people].sort((p, q) => q.score - p.score), top = W < 400 ? 68 : 58, t = left(), w = W < 400 ? 96 : 118; l.forEach((p, i) => { const y = top + i * 24, on = p.id == Live.id; g.box(10, y, w, 21, on ? '#ffc53ddd' : '#0a0618b8', 7); g.text((i + 1) + ' ' + p.name.slice(0, W < 400 ? 7 : 9), 16, y + 11, 10, on ? '#1a1030' : p.away ? '#ffffff70' : '#fff', 'left'); g.text(on ? Math.max(p.score, this.points || 0) : p.left ? 'Left' : p.score, 10 + w - 6, y + 11, 11, on ? '#1a1030' : '#fff', 'right'); }); g.chip(GameKit.secs(t), 10, top + l.length * 24 + 2, t < 11 ? '#ff6a5d' : '#fff'); } };
  }
  const push = (score, detail, done) => { if (!now || now.kind != 'score') return; const k = score + JSON.stringify(detail) + !!done; if (k == sent) return; sent = k; want = { score, detail, done: !!done || !!want?.done }; if (done) tick(); };
  // the game is over for me: hand in the last score, then show the table until everyone is done
  function finish(score, detail) { if (!now) return; ended = true; if (now.kind == 'score') want = { score, detail: detail || me()?.detail || {}, done: true }; tick(); result(); }
  const WHY = { left: ' left the match.', lost: ' lost the connection.', slow: ' took too long.' };
  function result() {
    const o = $('#over'); if (!o || !now || o.hidden) return; let b = o.querySelector('.duel-end'); const fresh = !b; if (fresh) { b = el('div', o); b.className = 'duel-end'; } const l = now.people.map(p => p.id == Live.id && ended ? { ...p, done: true } : p).sort((p, q) => (p.away && !p.done) - (q.away && !q.done) || q.score - p.score), over = now.state == 'done', key = JSON.stringify([over, now.next, l.map(p => [p.id, p.score, p.done, p.away])]); if (b.dataset.key == key) return; b.dataset.key = key; b.replaceChildren();
    const won = now.winner == Live.id, g = gameOf(now.game), loser = WHY[now.why] && now.winner && (now.people.length == 2 ? now.people.find(p => p.id != now.winner) : null); if (over) { memory(); nudge(); $('#over h3').textContent = won ? 'You won the match!' : now.winner ? (now.people.find(p => p.id == now.winner)?.name || 'Someone') + ' won the match' : 'The match is a draw'; if (!b.dataset.sung) { b.dataset.sung = 1; jingle(won); if (won) Flair.victory(o); } if (loser) el('p', b, loser.id == Live.id ? { left: 'You left the match.', lost: 'Your connection was lost.', slow: 'You took too long.' }[now.why] : loser.name + WHY[now.why]).className = 'sub'; }
    l.forEach((p, i) => { const r = el('div', b); r.className = (p.id == Live.id ? 'me ' : '') + (over && p.id == now.winner ? 'won' : ''); el('b', r, over ? ['🥇', '🥈', '🥉'][i] || i + 1 : i + 1); el('span', r, p.name); el('small', r, p.left ? 'Left' : p.done || over ? '' : p.away ? 'Connection lost' : 'Still playing'); el('strong', r, g.race && p.done && !p.away ? (p.detail?.t ? (+p.detail.t).toFixed(2) + ' s' : 'Not finished') : KIND[g.id] == 'turn' && g.id != 'memory' ? (p.id == now.winner ? 'Won' : '') : p.score.toLocaleString()); }); el('p', b, over ? 'Online matches won: ' + (now.won || 0).toLocaleString() : 'The result comes when everyone is done.').className = 'sub';
    const bar = el('p', b); if (over) { const k = el('button', bar, now.next ? 'Join the rematch' : 'Rematch'); k.className = 'go'; k.onclick = async () => { k.disabled = true; const c = now.code; try { const r = await Live.call('duel_again', { room: c }); nudge(); drop(); visit(() => lobby(g, r.code), 'home'); } catch (e) { k.disabled = false; toast(explain(e)); } }; if (now.people.length > 1) el('button', bar, 'Report a player').onclick = () => reportSheet({ people: others(), match: 'D_' + now.code }); }
  }
  const off = () => { if (!api) return; api = null; ear = eye = known = hear = null; if (now && !ended) leave(); else if (now && !page) drop(); };
  // A match is only ever shown as the game it belongs to. Starting any other game ends it.
  const isReady = id => { if (!ready || !now) return false; if (now.game == id && now.state == 'play') return true; ready = false; leave(); return false; };
  return { page: lobby, seat, finish, off, hall, invite, arrive, fromLink, about, ready: isReady, versus: () => 'You play ' + gameOf(now.game).name + ' with ' + others().map(p => p.name).join(', ') + '. ' + ({ score: gameOf(now.game).race ? 'The first across the line wins.' : 'The highest score wins.', turn: now.board?.p?.[now.board.turn - 1] == Live.id ? 'You begin.' : others()[0]?.name + ' begins.', draw: now.board?.drawer == Live.id ? 'You draw first.' : 'You guess first.' })[now.kind] };
})();
