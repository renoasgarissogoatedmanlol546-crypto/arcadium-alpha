/* Online matches in the 3D games: a lobby, the live scores inside the game and the result. The server keeps the time, the scores and the winner
   (supabase/migrations/20270112010000_arcade_3d.sql); this file asks it every second and a half.
   That is enough where everyone plays their own board. Games where players meet also open link(): a private channel of this match, where the pages tell each other
   where everybody is, a few times a second. It only carries what is seen; points and the winner still come from the server. */
const Duel = (() => {
  'use strict';
  let now = null, skew = 0, api = null, ear = null, sent = '', want = null, busy = false, loop = 0, page = null, ended = false, ready = false, line = null;
  const me = () => now?.people.find(p => p.id == Live.id), others = () => now?.people.filter(p => p.id != Live.id) || [], time = () => Date.now() + skew, left = () => Math.max(0, (Date.parse(now.ends) - time()) / 1000);
  Object.assign(SAY, { 'no such match': 'There is no match with that code.', 'match started': 'That match has already started.', 'match full': 'That match is full.', 'nobody else': 'Wait until someone else is here.', 'not in this match': 'You are not in this match any more.', 'odd score': 'The server did not accept that score.' });
  const take = r => { if (!r) return; const was = now; now = r; skew = Date.parse(r.now) - Date.now(); if (ear && was?.code == r.code) ear(others()); return was; };
  const memory = code => { try { code ? sessionStorage.setItem('arc.duel', code) : sessionStorage.removeItem('arc.duel'); } catch (e) { } }, kept = () => { try { return sessionStorage.getItem('arc.duel'); } catch (e) { return null; } };

  async function tick() {
    if (busy || !now) return; busy = true; const code = now.code, w = want; want = null;
    try { const r = await Live.call('duel_tell', { room: code, ...(w && { score: w.score, detail: w.detail, done: w.done }) }, 8000); if (now?.code == code) { const was = take(r); step(was); if (want?.done) setTimeout(tick, 50); } }
    catch (e) { if (w && now?.code == code && !e?.code) want = { ...w, ...want, done: w.done || !!want?.done }; else if (/not in this match/.test(e?.message) && now?.code == code) { drop(); if (page?.isConnected) lobby(page.game); toast(explain(e)); } } finally { busy = false; }
  }
  const run = () => { clearInterval(loop); loop = setInterval(() => { if (!now) return clearInterval(loop); tick(); }, 1500); };
  const drop = () => { line?.close(); clearInterval(loop); now = api = ear = want = null; ended = ready = false; memory(); };
  const leave = () => { const c = now?.code, s = now?.state; drop(); if (c && s != 'done') Live.call('duel_leave', { room: c }).catch(() => { }); };
  // What changed since the last answer
  function step(was) {
    if (now.state == 'play' && was?.state == 'lobby') { memory(now.code); ui(UI.nav); return begin(); }
    if (now.state == 'done' && ended) return result(); if (page?.isConnected) draw();
  }
  const begin = () => { ended = ready = false; const g = G.find(g => g.id == now.game); PICK = null; ready = true; visit(() => play(g), 'home'); };

  /* ---------- the lobby ---------- */
  async function lobby(g, code) {
    stop(); const app = $('#app'); app.replaceChildren(); const shut = Systems.game(g?.id) || Systems.first('games', 'online'); if (shut) return Systems.screen(app, shut, () => lobby(g, code)); page = el('section', app); page.className = 'duel'; page.game = g; barNote(app, 'match', () => { if (page && !now) lobby(g); }); if (g) page.style.setProperty('--c', g.c);
    stop = () => { if (now && !ready) leave(); page = null; stop = () => { }; };
    const old = !code && kept(); if (old && !now) { try { take(await Live.call('duel_open', { room: old })); if (now.state == 'play' && !me().done) { run(); return begin(); } drop(); } catch (e) { drop(); } if (!page?.isConnected) return; }
    if (code) return enter({ room: code }); draw();
  }
  async function enter(o) {
    if (barStop('match')) return draw();
    const p = page; p.replaceChildren(); wait(p, 'Connecting…'); try { const r = await Live.call('duel_open', o); if (p != page) return Live.call('duel_leave', { room: r.code }).catch(() => { }); now = null; take(r); page.game = G.find(g => g.id == r.game); Games.load(r.game).catch(() => { }); page.style.setProperty('--c', page.game.c); page.talk = null; run(); if (now.state == 'play') return begin(); draw(); } catch (e) { if (p != page) return; if (!page.game) return visit(home, 'home'), toast(explain(e)); draw(); toast(explain(e)); }
  }
  function draw() {
    const g = page.game, P = page; if (!now) {
      P.replaceChildren(); const h = el('div', P); h.className = 'duel-top'; h.insertAdjacentHTML('beforeend', thumb(g)); const t = el('div', h); el('h2', t, g.name + ' online'); el('p', t, g.race ? 'Everyone drives on the same track at the same time. The first across the line wins.' : 'Everyone plays at the same time, with the same luck. The highest score wins.').className = 'sub'; const c = el('div', P); c.className = 'duel-ways';
      const way = (title, text, label, f, cls) => { const d = el('div', c); d.className = 'panel'; el('h3', d, title); el('p', d, text).className = 'sub'; return f(d, label, cls); }, btn = run => (d, label, cls) => { const b = el('button', d, label); if (cls) b.className = cls; b.onclick = run; };
      way('Find an opponent', 'Plays the next person who is looking too. The match starts by itself.', 'Find an opponent', btn(() => enter({ game: g.id, quick: true })), 'go'); way('Play with friends', 'Opens a match for up to four and gives you a code to share.', 'Create a match', btn(() => enter({ game: g.id })));
      way('Join a match', 'Type the five characters you were sent.', '', d => { const f = el('form', d), i = el('input', f), b = el('button', f, 'Join'); i.maxLength = 5; i.placeholder = 'Code'; i.autocapitalize = 'characters'; i.setAttribute('aria-label', 'Match code'); b.type = 'submit'; f.onsubmit = e => { e.preventDefault(); const k = i.value.trim().toUpperCase(); /^[A-Z0-9]{5}$/.test(k) ? enter({ room: k }) : toast('Enter the 5-character code'); }; });
      el('button', P, 'Back to the game').onclick = () => play(g); return;
    }
    // the waiting room is drawn once, only the seats change
    if (P.dataset.code != now.code) {
      P.dataset.code = now.code; P.replaceChildren(); el('h2', P, g.name + ' online'); P.say = el('p', P); P.say.setAttribute('role', 'status'); if (!now.open) { const k = el('div', P); k.className = 'duel-code'; el('small', k, 'Match code'); el('b', k, now.code); const b = el('button', k, 'Copy invitation link'); b.onclick = () => navigator.clipboard.writeText(location.href.split('#')[0] + '#duel-' + now.code).then(() => toast('Link copied. Send it to your friends.'), () => toast('Copy the code instead: ' + now.code)); }
      P.seats = el('div', P); P.seats.className = 'duel-seats'; const bar = el('p', P); P.go = el('button', bar, 'Start the match'); P.go.className = 'go'; P.go.onclick = async () => { P.go.disabled = true; try { const was = take(await Live.call('duel_go', { room: now.code })); step(was); } catch (e) { P.go.disabled = false; toast(explain(e)); } }; el('button', bar, 'Leave').onclick = () => { leave(); delete P.dataset.code; draw(); }; P.talk = el('div', P);
    }
    const n = now.people.length, host = now.host == Live.id; P.go.hidden = now.open || !host; P.go.disabled = n < 2; P.say.textContent = now.open ? 'Looking for an opponent. You can keep this page open, the match starts by itself.' : n < 2 ? 'Share the code. The match can start when someone joins.' : host ? 'Start when everyone is here.' : 'Waiting for ' + (now.people.find(p => p.id == now.host)?.name || 'the host') + ' to start.';
    const key = JSON.stringify(now.people.map(p => [p.id, p.name, now.host == p.id])); if (P.seats.dataset.key != key) { P.seats.dataset.key = key; P.seats.replaceChildren(); for (let i = 0; i < now.seats; i++) { const p = now.people[i], d = el('div', P.seats); d.className = p ? 'on' : ''; if (p) { face(d, p, 72); el('strong', d, p.name + (p.id == Live.id ? ' (you)' : '')); el('small', d, p.id == now.host && !now.open ? 'Host' : 'Ready'); } else { el('i', d, '?'); el('small', d, 'Open seat'); } } if (n > 1) { note(660, .12, 'triangle'); note(880, .16, 'triangle', 1, .1); } if (!P.talk.firstChild) matchChat(P.talk, 'D_' + now.code); }
  }

  /* ---------- inside the game ---------- */
  // play() asks for this when a match is on. The game uses seed, detail, on(), tell() and over.
  function seat(id, a) {
    ready = false; api = a; ear = null; ended = false; sent = ''; const mine = me();
    return { seed: now.seed, detail: mine?.detail, starts: Date.parse(now.starts) - skew, get over() { return !now || now.state == 'done' || left() <= 0; }, on(f) { ear = f; f(others()); }, link, me: Live.id, people: now.people.map(p => ({ id: p.id, name: p.name })), clock: () => now ? (time() - Date.parse(now.starts)) / 1000 : 0, tell(detail, done) { this.detail = detail; push(this.points || 0, detail, done); },
      score(n) { this.points = n; push(n, this.detail || {}); },
      // live scores on the picture
      draw(g, W, H) { if (!now) return; const l = [...now.people].sort((p, q) => q.score - p.score), top = W < 400 ? 68 : 58, t = left(), w = W < 400 ? 96 : 118; l.forEach((p, i) => { const y = top + i * 24, on = p.id == Live.id; g.box(10, y, w, 21, on ? '#ffc53ddd' : '#0a0618b8', 7); g.text((i + 1) + ' ' + p.name.slice(0, W < 400 ? 7 : 9), 16, y + 11, 10, on ? '#1a1030' : p.away ? '#ffffff70' : '#fff', 'left'); g.text(on ? Math.max(p.score, this.points || 0) : p.score, 10 + w - 6, y + 11, 11, on ? '#1a1030' : '#fff', 'right'); }); g.chip(GameKit.secs(t), 10, top + l.length * 24 + 2, t < 11 ? '#ff6a5d' : '#fff'); } };
  }
  const push = (score, detail, done) => { const k = score + JSON.stringify(detail) + !!done; if (k == sent || !now) return; sent = k; want = { score, detail, done: !!done || !!want?.done }; if (done) tick(); };
  /* The live channel. The free plan of Supabase allows 100 messages a second for the whole site, and one message to three others counts as four:
     so a page sends at most 8 a second to one rival and 4 to three. shortcut: enough for a handful of full matches at once, a paid plan allows 25 times as many.
     Who may listen and speak is decided by the server (duel_here in 20270114010000_kart_clash.sql). Without it the games use what duel_tell brings. */
  function link(hear) {
    line?.close(); const code = now.code; let ch = null, ok = false, gone = false, last = 0;
    const l = line = { get ok() { return ok; }, get gap() { return { 2: .125, 3: .19 }[now?.people.length] || .25; },
      // sure: something that happens once. Everything else is dropped when it comes too fast.
      send(m, sure) { const t = performance.now(); if (!ok || !sure && t - last < this.gap * 990) return false; if (!sure) last = t; ch.send({ type: 'broadcast', event: 'm', payload: { ...m, i: Live.id } }); return true; },
      close() { if (gone) return; gone = true; ok = false; if (line == l) line = null; if (ch) sb.removeChannel(ch); } };
    (async () => { const { data } = await sb.auth.getSession(); if (gone || !data.session) return; sb.realtime.setAuth(data.session.access_token);
      ch = sb.channel('duel-' + code, { config: { private: true, broadcast: { self: false, ack: false } } }).on('broadcast', { event: 'm' }, ({ payload: m }) => { if (!gone && m && now?.code == code && others().some(p => p.id == m.i)) hear(m.i, m); }).subscribe(s => ok = !gone && s == 'SUBSCRIBED'); })().catch(() => { });
    return l;
  }
  // the game is over for me: hand in the last score, then show the table until everyone is done
  function finish(score, detail) { if (!now) return; ended = true; want = { score, detail: detail || me()?.detail || {}, done: true }; tick(); result(); }
  function result() {
    const o = $('#over'); if (!o || !now || o.hidden) return; let b = o.querySelector('.duel-end'); const fresh = !b; if (fresh) { b = el('div', o); b.className = 'duel-end'; } const l = now.people.map(p => p.id == Live.id && ended ? { ...p, done: true } : p).sort((p, q) => (p.away && !p.done) - (q.away && !q.done) || q.score - p.score), over = now.state == 'done', key = JSON.stringify([over, now.next, l.map(p => [p.id, p.score, p.done])]); if (b.dataset.key == key) return; b.dataset.key = key; b.replaceChildren();
    const won = now.winner == Live.id, g = G.find(g => g.id == now.game); if (over) { memory(); $('#over h3').textContent = won ? 'You won the match!' : now.winner ? (now.people.find(p => p.id == now.winner)?.name || 'Someone') + ' won the match' : 'The match is a draw'; if (!b.dataset.sung) { b.dataset.sung = 1; jingle(won); if (won) Flair.victory(o); } }
    l.forEach((p, i) => { const r = el('div', b); r.className = (p.id == Live.id ? 'me ' : '') + (over && p.id == now.winner ? 'won' : ''); el('b', r, over ? ['🥇', '🥈', '🥉', '4'][i] : i + 1); el('span', r, p.name); el('small', r, p.done || over ? (p.away ? 'Left' : '') : p.away ? 'Connection lost' : 'Still playing'); el('strong', r, g.race && p.done && !p.away ? (p.detail?.t ? (+p.detail.t).toFixed(2) + ' s' : 'Not finished') : p.score.toLocaleString()); }); el('p', b, over ? 'Online matches won: ' + (now.won || 0).toLocaleString() : 'The result comes when everyone is done.').className = 'sub';
    const bar = el('p', b); if (over) { const k = el('button', bar, now.next ? 'Join the rematch' : 'Rematch'); k.className = 'go'; k.onclick = async () => { k.disabled = true; const c = now.code, g = G.find(g => g.id == now.game); try { const r = await Live.call('duel_again', { room: c }); clearInterval(loop); now = null; ended = false; visit(async () => { await lobby(g, r.code); }, 'home'); } catch (e) { k.disabled = false; toast(explain(e)); } }; if (now.people.length > 1) el('button', bar, 'Report a player').onclick = () => reportSheet({ people: others(), match: 'D_' + now.code }); }
  }
  const off = () => { line?.close(); if (!api) return; api = null; ear = null; if (now && !ended) leave(); else if (now && !page) drop(); };
  return { page: lobby, seat, finish, off, ready: id => ready && now?.game == id, versus: () => 'You play against ' + others().map(p => p.name).join(', ') + (G.find(g => g.id == now.game)?.race ? '. The first across the line wins.' : '. The highest score wins.') };
})();
