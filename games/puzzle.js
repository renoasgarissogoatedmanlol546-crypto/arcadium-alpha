/* Memory Match, Minesweeper, Slide Puzzle and Word Scramble. Made of real buttons, so they work with the keyboard. */
(() => {
  'use strict';
  const { clamp, rnd, any, shuffle, sfx, hud, spray, secs, swipe } = GameKit;
  const again = (e, name) => { e.classList.remove(name); void e.offsetWidth; e.classList.add(name); };

  Games.memory = a => {
    const FACES = ['🍎', '🚀', '🐙', '⚽', '🎸', '🌵', '🦊', '🍩', '🎧', '🦄', '🍉', '🛸', '🐳', '🎲', '🌻', '🧁'], PAIRS = [6, 8, 10], WORTH = [.22, .33, .45], h = hud(a, ['Round', 'Moves', 'Pairs', 'Streak']), d = el('div', a.box), HOLD = [0, 0, 8, 5.6][a.d];
    let round = 0, need, deck, cards, full, left, peek, open, wait, moves, pairs, streak, bonus, seen, sc = 0, pause = 0; d.className = 'mem';
    const show = (i, on) => { cards[i].classList.toggle('up', on); cards[i].setAttribute('aria-label', on ? deck[i] : 'Hidden card ' + (i + 1)); }, stats = () => { h.Round(round + 1 + '/3'); h.Moves(moves); h.Pairs(pairs + '/' + need); h.Streak(streak ? 'x' + streak : '–'); };
    const deal = () => { need = PAIRS[round]; const faces = shuffle(FACES).slice(0, need); deck = shuffle([...faces, ...faces]); full = left = HOLD * need; peek = 1.3 + need * .09; open = []; wait = moves = pairs = streak = bonus = 0; seen = new Map(); d.className = 'mem' + (need > 8 ? ' big' : '');
      d.replaceChildren(); cards = deck.map((face, i) => { const b = el('button', d); b.className = 'card up'; b.style.setProperty('--i', i); b.innerHTML = `<span><i></i><em>${face}</em></span>`; b.setAttribute('aria-label', face); b.onclick = () => flip(i); return b; }); stats(); };
    function flip(i) {
      if (a.paused() || pause > 0 || peek > 0 || open.length > 1 || open.includes(i) || cards[i].classList.contains('got')) return; note(520, .08, 'sine', 1.4); show(i, true); seen.set(i, deck[i]); open.push(i); if (open.length < 2) return; moves++;
      if (deck[open[0]] == deck[open[1]]) {
        streak++; pairs++; bonus += (streak - 1) * 15; sfx.combo(pairs * 2); for (const j of open) { cards[j].classList.add('got'); spray(cards[j], ['spark', '✨'], 8); } if (streak > 1) again(d, 'cheer'); open = [];
        // a round is worth its share of 1,000, less for every extra move
        if (pairs == need) { sfx.level(); a.score(sc += Math.round((Math.max(100, 1000 - (moves - need) * 160 / need - need * 20) + bonus) * WORTH[round])); if (++round == 3) { round = 2; stats(); return a.finish('All pairs found!', 1.1); } pause = 1.5; setTimeout(() => d.classList.add('leave'), 600); }
      } else { streak = 0; wait = .85; open.forEach(j => again(cards[j], 'nope')); note(180, .16, 'sine', .7); } stats();
    }
    a.loop(dt => { if (pause > 0) { if ((pause -= dt) <= 0) deal(); return; } if (peek > 0) { if ((peek -= dt) <= 0) { cards.forEach((_, i) => show(i, false)); sfx.tick(); } return; } if (full) { left -= dt; h.time(left / full); if (left <= 0) return a.finish('Out of time'); } if (wait > 0 && (wait -= dt) <= 0) { open.forEach(i => show(i, false)); open = []; } });
    let rest = 0; a.bot = dt => { if ((rest -= dt) > 0 || wait > 0 || peek > 0 || pause > 0) return; rest = .42; const hidden = deck.map((_, i) => i).filter(i => !cards[i].classList.contains('got') && !open.includes(i)), mate = open.length && hidden.find(i => deck[i] == deck[open[0]]); flip(open.length && (seen.has(mate) || Math.random() < .6) ? mate : any(hidden)); }; deal();
  };

  Games.mines = a => {
    const MINES = [8, 10, 17, 24][a.d], N = 9, h = hud(a, ['Mines', 'Time', 'Cleared']), row = el('p', a.box), tog = el('button', row, '⛏️ Dig'), d = el('div', a.box); let flag = false, m = null, time = 0, shown = 0, dead = false; d.className = 'mines';
    const near = i => { const l = []; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const X = i % N + x, Y = (i / N | 0) + y; if ((x || y) && X >= 0 && Y >= 0 && X < N && Y < N) l.push(Y * N + X); } return l; }, count = i => near(i).filter(j => m.has(j)).length, flags = () => cells.filter(b => b.classList.contains('flag')).length;
    const setFlag = v => { flag = v; tog.textContent = flag ? '🚩 Flag' : '⛏️ Dig'; tog.setAttribute('aria-pressed', flag); }; tog.title = 'Switch between digging and flagging (F)'; tog.onclick = () => setFlag(!flag); a.onKey = k => k == 'f' && setFlag(!flag);
    const mark = i => { const b = cells[i]; if (a.paused() || b.classList.contains('open')) return; b.classList.toggle('flag'); b.textContent = b.classList.contains('flag') ? '🚩' : ''; note(b.textContent ? 700 : 400, .08, 'square', 1.2, 0, .5); h.Mines(MINES - flags()); };
    const lose = i => { dead = true; boom(.8); cells.forEach((b, j) => { if (!m.has(j)) return; b.style.setProperty('--w', Math.hypot(j % N - i % N, (j / N | 0) - (i / N | 0)) * .07 + 's'); b.classList.add('bomb'); b.textContent = '💣'; }); cells[i].classList.add('first'); spray(cells[i], ['spark', '💥'], 26, ['#ff8a5c', '#ffd34d']); again(d, 'quake'); a.finish('Boom!', 1.4); };
    const open = start => { const q = [[start, 0]]; while (q.length) { const [i, far] = q.shift(), b = cells[i]; if (b.classList.contains('open') || b.classList.contains('flag')) continue; const n = count(i); b.classList.add('open', 'n' + n); b.style.setProperty('--w', Math.min(.5, far * .035) + 's'); b.textContent = n || ''; b.setAttribute('aria-label', n ? n + ' mines near' : 'Empty'); shown++; if (!n) near(i).forEach(j => q.push([j, far + 1])); } };
    const dig = i => {
      const b = cells[i]; if (a.paused() || dead) return; if (flag && !b.classList.contains('open')) return mark(i); if (b.classList.contains('flag')) return;
      if (!m) { m = new Set(); const safe = new Set([i, ...near(i)]); while (m.size < MINES) { const j = R(81); if (!safe.has(j)) m.add(j); } }
      if (b.classList.contains('open')) { const around = near(i); if (!count(i) || around.filter(j => cells[j].classList.contains('flag')).length != count(i)) return; const hit = around.find(j => m.has(j) && !cells[j].classList.contains('flag')); if (hit !== undefined) return lose(hit); around.forEach(open); } else { if (m.has(i)) return lose(i); const was = shown; open(i); if (shown - was > 6) sfx.power(); else beep(420); }
      h.Cleared(Math.round(shown / (81 - MINES) * 100) + '%'); if (shown == 81 - MINES) { m.forEach(j => { cells[j].textContent = '🌼'; cells[j].classList.add('safe'); }); sfx.level(); spray(d, ['spark', '🌼', 'confetti'], 40); a.score(Math.max(100, 1000 - (time * 5 | 0))); a.finish('Field cleared!', 1.2); }
    };
    const cells = Array.from({ length: 81 }, (_, i) => { const b = el('button', d); b.className = (i + (i / N | 0)) % 2 ? 'odd' : ''; b.setAttribute('aria-label', 'Covered'); let press, held; b.onpointerdown = e => { held = false; if (e.pointerType != 'mouse') press = setTimeout(() => { held = true; mark(i); }, 380); }; b.onpointerup = b.onpointerleave = b.onpointercancel = () => clearTimeout(press); b.onclick = () => held ? held = false : dig(i); b.oncontextmenu = e => { e.preventDefault(); if (!held) mark(i); }; return b; });
    d.onkeydown = e => { const at = cells.indexOf(document.activeElement), go = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -N, ArrowDown: N }[e.key]; if (at >= 0 && go && cells[at + go]) cells[at + go].focus(); }; h.Mines(MINES); h.Cleared('0%');
    a.loop(dt => { if (m) time += dt; h.Time(secs(time)); });
    let rest = .3; a.bot = dt => { if ((rest -= dt) > 0) return; rest = .4; if (!m) return dig(40); const sure = cells.findIndex((b, i) => m.has(i) && !b.classList.contains('flag') && near(i).some(j => cells[j].classList.contains('open'))); if (sure >= 0 && Math.random() < .45) return mark(sure); const next = shuffle([...cells.keys()].filter(i => !m.has(i) && !cells[i].classList.contains('open'))).sort((p, q) => near(q).some(j => cells[j].classList.contains('open')) - near(p).some(j => cells[j].classList.contains('open')))[0]; if (next !== undefined) dig(next); };
  };

  Games.slide = a => {
    const h = hud(a, ['Moves', 'Time', 'In place']), d = el('div', a.box), m = [1, 2, 3, 4, 5, 6, 7, 8, 0], goal = '123456780', steps = []; let moves = 0, time = 0, done = false; d.className = 'slideb'; const art = R(4); d.dataset.art = art;
    const col = i => i % 3, line = i => i / 3 | 0, swap = i => { const z = m.indexOf(0); if (Math.abs(col(i) - col(z)) + Math.abs(line(i) - line(z)) != 1) return false; m[z] = m[i]; m[i] = 0; steps.push(z); return true; };
    let last = -1; for (let i = 0; i < [14, 40, 120, 300][a.d] || m.join('') == goal; i++) { const z = m.indexOf(0), pick = any([z - 1, z + 1, z - 3, z + 3].filter(j => j >= 0 && j < 9 && j != last && Math.abs(col(j) - col(z)) + Math.abs(line(j) - line(z)) == 1)); if (swap(pick)) last = z; }
    const tilesOf = Array.from({ length: 8 }, (_, k) => { const b = el('button', d); b.style.setProperty('--px', k % 3); b.style.setProperty('--py', k / 3 | 0); el('b', b, k + 1); b.onclick = () => push(m.indexOf(k + 1)); return b; });
    const hole = el('i', d); hole.className = 'last'; hole.setAttribute('aria-hidden', 'true'); // the missing ninth piece, shown once it is solved
    const draw = () => { tilesOf.forEach((b, k) => { const i = m.indexOf(k + 1); b.style.setProperty('--x', col(i)); b.style.setProperty('--y', line(i)); b.classList.toggle('home', i == k); b.setAttribute('aria-label', 'Tile ' + (k + 1) + ', row ' + (line(i) + 1) + ', column ' + (col(i) + 1)); }); h.Moves(moves); h['In place'](m.filter((v, i) => v && v == i + 1).length + '/8'); };
    // a tile further away in the same row or column pushes the ones between
    function push(i) {
      if (a.paused() || done) return; const z = m.indexOf(0), same = line(i) == line(z) ? Math.sign(i - z) : col(i) == col(z) ? 3 * Math.sign(i - z) : 0; if (!same || i == z) return; for (let j = z + same; ; j += same) { swap(j); moves++; if (j == i) break; } note(300 + moves % 5 * 40, .07, 'triangle', .8); draw();
      if (m.join('') == goal) { done = true; d.classList.add('done'); sfx.level(); spray(d, ['spark', 'confetti', '⭐'], 40); a.score(Math.max(100, 1000 - moves * 5)); a.finish('Solved!', 1.4); }
    }
    a.onKey = k => { const z = m.indexOf(0), i = { ArrowLeft: col(z) < 2 && z + 1, a: col(z) < 2 && z + 1, ArrowRight: col(z) > 0 && z - 1, d: col(z) > 0 && z - 1, ArrowUp: z < 6 && z + 3, w: z < 6 && z + 3, ArrowDown: z > 2 && z - 3, s: z > 2 && z - 3 }[k]; if (typeof i == 'number') push(i); };
    draw(); a.loop(dt => { time += dt; h.Time(secs(time)); }); let rest = .3; a.bot = dt => { if ((rest -= dt) > 0) return; rest = .24; const back = steps.pop(); if (back !== undefined) { const n = steps.length; push(back); steps.length = n; } };
  };
})();
