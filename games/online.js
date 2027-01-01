/* Tic-Tac-Toe, Connect 4, Memory Match and Guess the Drawing against other players. The server has the board, the cards and the word, and makes every move
   (supabase/migrations/20270127010000_multiplayer.sql). These only draw what a.duel.view says and send what the player does. */
Games.net = (() => {
  'use strict';
  const { hud, sfx, spray } = GameKit, again = (e, cls) => { e.classList.remove(cls); void e.offsetWidth; e.classList.add(cls); }, name = (v, id) => v.people.find(p => p.id == id)?.name || 'The other player';

  /* One board, one turn after the other. draw(view, board, side): shows it. Returns act(n), which sends a move. */
  function table(a, names, draw, points) {
    const D = a.duel, h = hud(a, names), say = el('h3', a.box); say.setAttribute('aria-live', 'polite'); let busy = false, over = false, v, t = 0, turn;
    const side = () => v.board.p.indexOf(D.me) + 1, mine = () => !over && !busy && v.state == 'play' && v.board.turn == side(), other = () => v.board.p.find(id => id != D.me);
    const line = () => { if (over || !v) return; const left = Math.max(0, Math.ceil(60 - Math.max(0, D.since()))), text = v.board.turn == side() ? 'Your turn' : name(v, other()) + '’s turn'; if (say.textContent != text) say.textContent = text; h.Time(left + ' s'); };
    const api = { h, say, get side() { return side(); }, mine, async act(n) { if (!mine() || a.paused()) return; busy = true; try { await D.move(n); } catch (e) { toast(explain(e)); } finally { busy = false; if (v) draw(v, v.board, api); } } };
    return { api, go() {
      D.watch(x => { v = x; if (over || !v.board?.p) return; draw(v, v.board, api); if (v.state == 'done') { over = true; const won = v.winner == D.me, s = points(v, won); say.textContent = won ? 'You win!' : v.winner ? name(v, v.winner) + ' wins' : 'Draw'; h.Time('–'); won ? sfx.level() : sfx.bad(); a.score(s); return setTimeout(() => a.box.isConnected && a.end(say.textContent), v.why == 'done' ? 1700 : 300); } line(); if (turn != v.board.turn) { turn = v.board.turn; if (turn == side()) note(660, .1, 'triangle', 1.2); } });
      a.loop(dt => { if ((t -= dt) <= 0) { t = .25; line(); } });
    } };
  }

  function ttt(a) {
    const d = el('div', a.box), had = Array(9).fill(0); let T;
    const cells = had.map((_, i) => { const b = el('button', d); b.setAttribute('aria-label', 'Square ' + (i + 1)); b.onclick = () => T.api.act(i); return b; }), ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); ink.setAttribute('viewBox', '0 0 300 300'); ink.setAttribute('aria-hidden', 'true'); d.className = 'ttt'; d.append(ink); a.onKey = k => /^[1-9]$/.test(k) && T.api.act(+k - 1);
    T = table(a, ['You', 'Time', 'Against'], (v, b, t) => {
      t.h.You(t.side == 1 ? 'X' : 'O'); t.h.Against(name(v, b.p.find(id => id != a.duel.me)));
      b.cells.forEach((p, i) => { if (!p || had[i]) return; had[i] = p; cells[i].className = p == 1 ? 'px' : 'po'; cells[i].setAttribute('aria-label', 'Square ' + (i + 1) + ', ' + (p == 1 ? 'X' : 'O')); cells[i].innerHTML = p == 1 ? '<svg viewBox="0 0 60 60"><path pathLength="1" d="M14 14L46 46"/><path pathLength="1" d="M46 14L14 46"/></svg>' : '<svg viewBox="0 0 60 60"><circle pathLength="1" cx="30" cy="30" r="17"/></svg>'; note(p == 1 ? 523 : 330, .12, 'triangle', 1.15); });
      if (b.line && !ink.firstChild) { const l = [...b.line].sort((x, y) => x - y), at = i => [50 + i % 3 * 100, 50 + (i / 3 | 0) * 100], [x1, y1] = at(l[0]), [x2, y2] = at(l[2]), k = .14; ink.innerHTML = `<path pathLength="1" d="M${x1 - (x2 - x1) * k} ${y1 - (y2 - y1) * k}L${x2 + (x2 - x1) * k} ${y2 + (y2 - y1) * k}"/>`; l.forEach(i => { cells[i].classList.add('win'); if (v.winner == a.duel.me) spray(cells[i], ['spark', '⭐'], 8); }); }
    }, (v, won) => won ? 100 : v.winner ? 10 : 40); a.box.append(d); T.go();
  }

  function four(a) {
    const d = el('div', a.box), had = Array(42).fill(0); let T; d.className = 'cfour';
    const cols = Array.from({ length: 7 }, (_, c) => { const b = el('button', d); b.setAttribute('aria-label', 'Column ' + (c + 1)); for (let r = 0; r < 6; r++) el('i', b); b.onclick = () => T.api.act(c); return b; }); a.onKey = k => /^[1-7]$/.test(k) && T.api.act(+k - 1);
    T = table(a, ['You', 'Time', 'Against'], (v, b, t) => {
      t.h.You(t.side == 1 ? 'Yellow' : 'Red'); t.h.Against(name(v, b.p.find(id => id != a.duel.me))); d.classList.toggle('yours', t.mine());
      b.cells.forEach((p, i) => { if (!p || had[i]) return; had[i] = p; const r = i / 7 | 0, disc = el('b', cols[i % 7].children[r]); disc.className = p == 1 ? 'you' : 'cpu'; disc.style.setProperty('--r', r + 1); note(p == 1 ? 420 : 300, .1, 'triangle', .7, .16 + r * .03); if (!r) cols[i % 7].setAttribute('aria-label', 'Column ' + (i % 7 + 1) + ', full'); });
      if (b.line && !d.querySelector('.win')) b.line.forEach(i => { const c = cols[i % 7].children[i / 7 | 0]; c.classList.add('win'); if (v.winner == a.duel.me) spray(c, ['spark', '⭐'], 8); });
    }, (v, won) => won ? 150 + (21 - had.filter(Boolean).length / 2 | 0) * 5 : v.winner ? 10 : 40); a.box.append(d); T.go();
  }

  function memory(a) {
    const FACES = ['🍎', '🚀', '🐙', '⚽', '🎸', '🌵', '🦊', '🍩'], d = el('div', a.box); let T, hide, miss = '', pairs = 0; d.className = 'mem';
    const cards = Array.from({ length: 16 }, (_, i) => { const b = el('button', d); b.className = 'card'; b.style.setProperty('--i', i); b.innerHTML = '<span><i></i><em></em></span>'; b.setAttribute('aria-label', 'Hidden card ' + (i + 1)); b.onclick = () => T.api.act(i); return b; });
    const show = (i, f) => { const b = cards[i], on = f != null; if (on) b.querySelector('em').textContent = FACES[f]; if (on && !b.classList.contains('up')) note(520, .08, 'sine', 1.4); b.classList.toggle('up', on); b.setAttribute('aria-label', on ? FACES[f] : 'Hidden card ' + (i + 1)); };
    T = table(a, ['Your pairs', 'Time', 'Their pairs'], (v, b, t) => {
      const count = s => b.cells.filter(c => c == s).length / 2; t.h['Your pairs'](count(t.side)); t.h['Their pairs'](count(3 - t.side)); const key = b.up.length == 2 ? b.up.join() + ':' + count(1) + count(2) + b.turn : '';
      // two cards that do not match stay for a moment, then they turn back
      if (key && key != miss) { clearTimeout(hide); hide = setTimeout(() => { miss = key + '!'; b.up.forEach(i => show(i)); }, 1500); miss = key; sfx.bad(); } else if (!key) { clearTimeout(hide); miss = ''; }
      cards.forEach((c, i) => { if (!(miss == key + '!' && key)) show(i, b.faces[i]); if (b.cells[i] && !c.classList.contains('got')) { c.classList.add('got'); if (b.cells[i] == t.side) spray(c, ['spark', '✨'], 8); } }); const n = count(1) + count(2); if (n > pairs) { pairs = n; sfx.combo(n * 2); }
    }, v => v.people.find(p => p.id == a.duel.me).score * 90); a.box.append(d); T.go();
  }

  function drawing(a) {
    const D = a.duel, h = hud(a, ['Round', 'Time', 'Points']), word = el('h3', a.box), c = el('canvas', a.box), x = c.getContext('2d'), tools = el('div', a.box), form = el('form', a.box), guess = el('input', form), send = el('button', form, 'Guess'), board = el('ol', a.box), P = a.duel.link((_, m) => hear(m));
    c.className = 'nd-pad'; c.width = 800; c.height = 600; c.setAttribute('aria-label', 'The drawing'); tools.className = 'nd-tools'; form.className = 'nd-guess'; board.className = 'nd-board'; word.setAttribute('aria-live', 'polite'); guess.maxLength = 40; guess.placeholder = 'What is it?'; guess.autocomplete = 'off'; guess.setAttribute('aria-label', 'Your guess'); send.type = 'submit';
    let v, strokes = [], known = -1, round = 0, color = '#111111', size = 5, cur = null, dirty = false, t = 0, live = 0, saving = false, over = false, full = 0, said = 0;
    const paint = () => { x.fillStyle = '#fff'; x.fillRect(0, 0, 800, 600); x.lineCap = x.lineJoin = 'round'; for (const s of strokes) { if (!s) continue; const [col, w, pts] = s.split('|'), n = pts.split(' ').map(Number); x.strokeStyle = col; x.lineWidth = w * 2; x.beginPath(); x.moveTo(n[0] * 2, n[1] * 2); for (let i = 0; i < n.length; i += 2) x.lineTo(n[i] * 2, n[i + 1] * 2); x.stroke(); } };
    const drawer = () => v.board.drawer == D.me, on = () => !over && v.state == 'play' && v.board.phase == 'draw' && drawer() && D.clock() >= 0, chat = matchChat(a.box, 'D_' + v_().code); function v_() { return D.view; }
    const tell = () => { live = 0; P.send({ n: strokes.length, k: strokes.length - 1, s: strokes.at(-1), r: round }, !cur); }, changed = () => { dirty = true; paint(); };
    // another page only shows lines that look like lines
    const hear = m => { if (!v || drawer() || m.r != round || !Number.isInteger(m.n) || m.n < 0 || m.n > 200) return; strokes.length = Math.min(strokes.length, m.n); if (m.k >= 0 && m.k < 200 && typeof m.s == 'string' && m.s.length < 60000 && /^#[0-9a-f]{6}\|\d{1,2}\|-?\d+( -?\d+)*$/.test(m.s)) strokes[m.k] = m.s; paint(); };
    const at = e => { const r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) * 400 / r.width), Math.round((e.clientY - r.top) * 300 / r.height)].map(n => Math.max(-50, Math.min(450, n))); };
    c.onpointerdown = e => { if (!on()) return; if (strokes.length > 180) return toast('The paper is full. Undo something first.'); e.preventDefault(); try { c.setPointerCapture(e.pointerId); } catch (x) { } cur = at(e); strokes.push(color + '|' + size + '|' + cur.join(' ') + ' ' + cur.join(' ')); changed(); };
    c.onpointermove = e => { if (!cur || !on()) return; const q = at(e); if (Math.hypot(q[0] - cur[0], q[1] - cur[1]) < 4 || strokes.at(-1).length > 8000) return; cur = q; strokes[strokes.length - 1] += ' ' + q.join(' '); changed(); }; c.onpointerup = c.onpointercancel = () => { if (!cur) return; cur = null; changed(); tell(); };
    [['#111111', 'Black'], ['#e3212f', 'Red'], ['#1557d6', 'Blue'], ['#2faa55', 'Green'], ['#ffb300', 'Yellow'], ['#8b2fd0', 'Violet'], ['#ffffff', 'Eraser']].forEach(([k, n]) => { const b = el('button', tools, k == '#ffffff' ? 'Eraser' : ''); b.setAttribute('aria-label', n); b.className = k == '#ffffff' ? '' : 'nd-ink'; b.style.setProperty('--ink', k); b.onclick = () => { color = k; size = k == '#ffffff' ? 20 : Math.min(size, 14); mark(); }; b.is = () => color == k; }); [[3, 'Thin'], [6, 'Medium'], [14, 'Thick']].forEach(([w, n]) => { const b = el('button', tools, n); b.onclick = () => { size = w; mark(); }; b.is = () => size == w; });
    const mark = () => [...tools.children].forEach(b => b.is && b.setAttribute('aria-pressed', b.is())); mark(); el('button', tools, 'Undo').onclick = () => { if (on()) { strokes.pop(); changed(); tell(); } }; el('button', tools, 'Clear').onclick = () => { if (on()) { strokes = []; changed(); tell(); } };
    form.onsubmit = async e => { e.preventDefault(); const w = guess.value.trim(); if (!w || send.disabled) return; send.disabled = true; try { const r = await D.guess(w); if (r.hit) { sfx.power(); spray(c, ['spark', '⭐'], 16); } else { again(form, 'nope'); sfx.bad(); } guess.value = ''; } catch (e) { toast(explain(e)); } setTimeout(() => { send.disabled = false; if (!form.hidden) guess.focus(); }, 550); };
    const show = () => {
      const b = v.board, d = drawer(), ok = !!b.ok[D.me], draw = b.phase == 'draw', left = Math.max(0, Math.ceil((draw ? 75 : 5) - Math.max(0, D.since()))); h.Round(b.round + ' of ' + b.rounds); h.Time(left + ' s'); h.Points(v.people.find(p => p.id == D.me).score); tools.hidden = !(draw && d); form.hidden = !draw || d || ok; c.classList.toggle('mine', draw && d); chat.hush(!draw ? '' : d ? 'No chat while you draw' : ok ? 'You know the word. Chat opens after this round' : '');
      const text = !draw ? 'The word was ' + b.word : d ? 'Draw: ' + b.word : ok ? 'You got it! It is ' + b.word : name(v, b.drawer) + ' draws. Guess the word (' + b.len + ' letters)'; if (word.textContent != text) word.textContent = text;
      const key = JSON.stringify([b, v.people.map(p => [p.score, p.away])]); if (board.dataset.key != key) { board.dataset.key = key; board.replaceChildren(); [...v.people].sort((p, q) => q.score - p.score).forEach(p => el('li', board, p.name + (p.id == D.me ? ' (you)' : '') + ': ' + p.score + (p.left ? ', left' : p.away ? ', not connected' : draw && p.id == b.drawer ? ', drawing' : b.ok[p.id] ? ', guessed it' : ''))); }
    };
    D.watch(n => {
      v = n; if (over || !v.board?.p) return; const b = v.board; if (round != b.round) { const back = !round; round = b.round; strokes = []; known = -1; cur = null; dirty = false; guess.value = ''; if (drawer() && back && v.ink) strokes = [...v.ink]; paint(); if (!back) note(drawer() ? 880 : 620, .16, 'triangle'); }
      if (v.ink && !drawer() && v.ink_n > known) { known = v.ink_n; full = Date.now(); strokes = [...v.ink]; paint(); } const hits = Object.keys(b.ok).length; if (hits > said && !b.ok[D.me]) sfx.tick(); said = hits; a.score(Math.min(CAP.draw, v.people.find(p => p.id == D.me).score)); show();
      if (v.state == 'done') { over = true; setTimeout(() => a.box.isConnected && a.end(v.winner == D.me ? 'You win!' : v.winner ? name(v, v.winner) + ' wins' : 'Draw'), 900); }
    }, () => drawer() || P.ok && Date.now() - full < 6000 && known >= 0 ? 1e9 : known); // the whole drawing is only asked for now and then while the live channel works
    a.loop(dt => {
      if (over) return; if ((t -= dt) <= 0) { t = .25; show(); } live += dt; if (!on()) return; if (cur && live > P.gap) tell();
      if (dirty && !saving) { dirty = false; saving = true; D.ink(strokes).catch(() => { dirty = true; }).finally(() => setTimeout(() => saving = false, 700)); }
    });
  }
  return { ttt, four, memory, draw: drawing };
})();
