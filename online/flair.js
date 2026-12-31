/* What makes a player recognisable: status, nameplate, badges, saved outfits, marks on new items, friend anniversaries, the level-up moment and the owner's Emperor showcase.
   What a player has earned is decided by the server (earned() in 20270106040000_flair_news.sql). This file draws it. */
const Flair = (() => {
  'use strict';
  /* ---------- badges: one shape per family, one sign per badge ---------- */
  const SHAPE = { medal: 'M20 3L34 9V21Q34 31 20 37Q6 31 6 21V9Z', gem: 'M20 2L36 14L30 35H10L4 14Z', round: 'M20 3A17 17 0 1 0 20 37A17 17 0 1 0 20 3Z', star: 'M20 1L25 10L35 8L32 18L39 25L29 27L27 37L20 31L13 37L11 27L1 25L8 18L5 8L15 10Z' };
  const BADGE = {
    rookie: ['round', '#7ee787', 'M13 20l5 5 9-10'], regular: ['round', '#54c8ff', 'M12 25V17M20 25V13M28 25V20'], veteran: ['round', '#c79bff', 'M11 25V20M17 25V16M23 25V12M29 25V9'],
    winner: ['medal', '#ffc53d', 'M13 11H27V17Q27 24 20 24Q13 24 13 17ZM20 24V29M15 29H25'], champion: ['star', '#ffb52e', 'M14 13H26V18Q26 24 20 24Q14 24 14 18ZM20 24V28M16 28H24'], streak: ['medal', '#ff7a4d', 'M22 9L13 21H20L18 31L27 18H20Z'],
    explorer: ['round', '#3ee6b0', 'M20 9L24 20L20 31L16 20ZM9 20H31'], complete: ['star', '#3ee6ff', 'M12 12h6v6h-6zM22 12h6v6h-6zM12 22h6v6h-6zM22 22h6v6h-6z'], lvl10: ['gem', '#7ee787', '10'], lvl25: ['gem', '#54c8ff', '25'], lvl50: ['gem', '#c79bff', '50'], lvl100: ['gem', '#ffb52e', '100'],
    achiever: ['medal', '#8ea2ff', 'M20 10L22.500 17H30L24 21.500L26 29L20 24.500L14 29L16 21.500L10 17H17.500Z'], master: ['star', '#ff8fd0', 'M20 11L22.200 17H28.500L23.500 21L25.300 27.500L20 23.500L14.700 27.500L16.500 21L11.500 17H17.800Z'],
    friendly: ['round', '#ff8fd0', 'M20 29Q9 21 11 15Q14 10 20 16Q26 10 29 15Q31 21 20 29Z'], trader: ['round', '#ffc53d', 'M11 16H28L24 12M29 24H12L16 28'], stylist: ['medal', '#ff8fd0', 'M15 10L10 14L13 18V28H27V18L30 14L25 10Q20 15 15 10Z'], year: ['round', '#ffb52e', 'M20 10V20L27 24M20 6V8M20 32V34M6 20H8M32 20H34'],
    premium: ['gem', '#ffd34d', 'M11 15H29L20 29ZM15 15L20 29L25 15'], guard: ['medal', '#5fb0ff', 'M20 10L28 13V20Q28 26 20 30Q12 26 12 20V13Z'], founder: ['star', '#ffd34d', 'M11 25L10 13L16 18L20 10L24 18L30 13L29 25Z'],
    legend: ['star', '#ff4fd8', '300'],
  }, NAME = {};
  const badge = (id, name = NAME[id] || id) => { const [s, c, d] = BADGE[id] || BADGE.rookie, text = /^\d+$/.test(d); return `<svg class="badge" viewBox="0 0 40 40" role="img" aria-label="${name}"><title>${name}</title><path d="${SHAPE[s]}" fill="#161032" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>` + (text ? `<text x="20" y="25" text-anchor="middle" font-size="${d.length > 2 ? 12 : 15}" font-weight="700" font-family="Sora,sans-serif" fill="${c}">${d}</text>` : `<path d="${d}" fill="none" stroke="${c}" stroke-width="2.700" stroke-linecap="round" stroke-linejoin="round"/>`) + '</svg>'; };
  Object.assign(NAME, { rookie: 'Rookie', regular: 'Regular', veteran: 'Veteran', winner: 'Winner', champion: 'Champion', streak: 'Unstoppable', explorer: 'Explorer', complete: 'Completionist', lvl10: 'Level 10', lvl25: 'Level 25', lvl50: 'Level 50', lvl100: 'Level 100', achiever: 'Achiever', master: 'Achievement master', friendly: 'Good company', trader: 'Trader', stylist: 'Stylist', year: 'One year in', premium: 'Premium', guard: 'Moderator', founder: 'Founder', legend: '300 of 300' });
  // The plate behind a name. The moving part is a layer that only slides, so it costs next to nothing.
  const dress = (node, p) => { if (p?.plate && p.plate != 'plain') { node.classList.add('plate'); node.dataset.plate = p.plate; } return node; };
  const pins = (to, p) => { if (p?.badges?.length) { const s = el('span', to); s.className = 'pins'; s.innerHTML = p.badges.map(b => badge(b)).join(''); } };
  const mood = (to, p) => { if (p?.status && typeof p.status == 'string') { const s = el('span', to, p.status); s.className = 'mood'; } };   // in the owner's player window, status is the account status

  // On the own profile: choose what others see.
  function room(to) {
    const P = el('section', to); P.className = 'panel flair'; el('h3', P, 'Status, nameplate and badges'); if (Systems.is('flair')) return void el('p', P, Systems.say('flair')).classList.add('notice');
    load(P, 'flair_state', {}, r => {
      const box = el('div', P); let plate = r.plate || 'plain', on = [...r.badges]; const show = el('div', box); show.className = 'pal fl-show'; const l = el('label', box, 'What are you up to? Friends and other players see it.'), i = el('input', l); i.maxLength = 60; i.value = r.status; i.placeholder = 'Looking for a chess partner'; i.id = 'mood'; if (barNote(box, 'status')) i.disabled = true;
      const me$ = () => { show.replaceChildren(); show.className = 'pal fl-show'; delete show.dataset.plate; const p = { ...Live.state, name: S.name, title: S.title, wear: S.wear, level: level(), stats: { xp: S.xp }, plate, badges: on, status: i.value.trim(), online: true, playing: '' }; dress(show, p); const m = el('div', show); m.className = 'pal-main'; face(m, p); who$(m, p); }; i.oninput = me$;
      el('h4', box, 'Nameplate'); const g = el('div', box); g.className = 'fl-plates'; const list = k => r.all.filter(x => x.kind == k).sort((a, b) => b.got - a.got);
      list('p').forEach(x => { const b = dress(el('button', g), { plate: x.id }); b.classList.add('fl-plate'); b.dataset.id = x.id; el('strong', b, x.name); el('small', b, x.got ? 'Yours' : x.need); b.disabled = !x.got; b.onclick = () => { plate = x.id; marks(); me$(); }; });
      el('h4', box, 'Badges, up to three'); const h = el('div', box); h.className = 'fl-badges'; list('b').forEach(x => { const b = el('button', h); b.dataset.id = x.id; b.innerHTML = badge(x.id, x.name); el('strong', b, x.name); el('small', b, x.got ? 'Earned' : x.need); b.disabled = !x.got; b.onclick = () => { if (on.includes(x.id)) on = on.filter(k => k != x.id); else if (on.length < 3) on = [...on, x.id]; else return toast('Three badges at most. Take one off first.'); marks(); me$(); }; });
      const marks = () => { g.querySelectorAll('button').forEach(b => { const y = b.dataset.id == plate; b.classList.toggle('sel', y); b.setAttribute('aria-pressed', y); }); h.querySelectorAll('button').forEach(b => { const y = on.includes(b.dataset.id); b.classList.toggle('sel', y); b.setAttribute('aria-pressed', y); }); }; marks(); me$();
      const s = el('button', box, 'Save status and badges'); s.className = 'go'; s.onclick = async () => { s.disabled = true; const q = await askWords('flair_set', { status: i.value, plate, badges: on }, [['status', i.value]]); s.disabled = false; if (q) { i.value = q.status; me$(); toast('Saved. Others see it now.'); } };
    });
  }
  const copyName = (to, name) => { const b = el('button', to, 'Copy username'); b.className = 'copy'; b.onclick = async () => { let ok = true; try { await navigator.clipboard.writeText(name); } catch (e) { ok = false; } b.textContent = ok ? 'Copied ✓' : '@' + name; b.classList.toggle('did', ok); clearTimeout(b.t); b.t = setTimeout(() => { b.textContent = 'Copy username'; b.classList.remove('did'); }, 1800); }; return b; };

  /* ---------- friend anniversaries, from the date the friendship began ---------- */
  function anniversary(since, now = new Date(serverNow())) {
    const d = new Date(since), days = Math.floor((now - d) / 864e5), years = now.getFullYear() - d.getFullYear(), leap = d.getMonth() == 1 && d.getDate() == 29 && new Date(now.getFullYear(), 2, 0).getDate() == 28;
    return { days, text: years > 0 && now.getMonth() == d.getMonth() && now.getDate() == (leap ? 28 : d.getDate()) ? years + (years == 1 ? ' year' : ' years') + ' of friendship today' : days == 100 ? '100 days of friendship today' : '' };
  }
  async function anniversaries() {
    const k = 'day' + new Date(serverNow()).toDateString(); if (S.seen.includes(k) || Systems.is('friends')) return; const d = await Live.call('friends_state'); S.seen = [...S.seen.filter(x => !x.startsWith('day')), k].slice(-100); save();
    d.friends.forEach(p => { const a = p.since && anniversary(p.since); if (a?.text) notify('You and ' + p.name + ': ' + a.text + '.', 'friend'); });
  }

  /* ---------- items that were not looked at yet ---------- */
  const News = {
    // kn: the items this player has seen. The first time, everything already owned counts as seen.
    get list() { if (!S.kn0) { S.kn = S.own.filter(x => !byKey.get(x)?.royal); S.kn0 = true; } const k = new Set(S.kn); return S.own.filter(x => x.startsWith('w:') && !k.has(x) && byKey.has(x)); },
    seen(keys) { const l = keys.filter(k => S.own.includes(k) && !S.kn.includes(k)); if (l.length) { S.kn = [...S.kn.filter(k => S.own.includes(k)), ...l]; save(); hud(); } },
  };

  /* ---------- saved outfits ---------- */
  const SAME = w => JSON.stringify(Object.entries(w).filter(([, v]) => v).sort()), named = () => S.fits.find(f => SAME(f.wear) == SAME(S.wear))?.name || '';
  const missing = f => Object.entries(f.wear).filter(([k, v]) => { const i = Cosmetics.index.get(k + ':' + v); return i && !hasIt(i); });
  const btn = (to, t) => { const b = el('button', to); el('span', b, t); return b; };
  function outfits(again) {
    if (Systems.is('presets')) return toast(Systems.say('presets'));
    const d = sheet('Saved outfits', box => {
      const f = el('form', box), l = el('label', f, 'Save what you are wearing now'), i = el('input', l), b = el('button', f, 'Save outfit'), list = el('div', box); f.className = 'fit-new'; i.maxLength = 24; i.placeholder = 'Name of the outfit'; b.className = 'go'; list.className = 'fits';
      const clean = s => s.replace(/\s+/g, ' ').trim().slice(0, 24), keep = () => { save(); draw(); again?.(); };
      f.onsubmit = e => { e.preventDefault(); const n = clean(i.value); if (!n) return i.focus(); if (S.fits.some(x => x.name.toLowerCase() == n.toLowerCase())) return toast('You already have an outfit with that name.'); if (S.fits.length >= 12) return toast('You can save 12 outfits. Delete one first.'); S.fits = [...S.fits, { name: n, wear: { ...S.wear } }]; i.value = ''; keep(); toast('Outfit saved.'); };
      const draw = () => {
        list.replaceChildren(); if (!S.fits.length) return void empty(list, 'No saved outfits yet', 'Put a look together, give it a name above and switch back to it at any time.');
        S.fits.forEach((x, n) => {
          const c = el('article', list), on = SAME(x.wear) == SAME(S.wear), gone = missing(x); c.className = 'fit' + (on ? ' on' : ''); const p = el('div', c); p.className = 'fit-pic'; picture(p, x.wear, 'full', true); el('strong', c, x.name); el('small', c, on ? 'Wearing it now' : gone.length ? 'Without ' + gone.map(([k, v]) => Cosmetics.index.get(k + ':' + v).name).join(', ') + ', which you no longer own' : Object.values(x.wear).filter(Boolean).length + ' pieces');
          const a = el('p', c); a.className = 'acts'; const w = el('button', a, on ? 'Wearing' : 'Wear'); w.className = 'go'; w.disabled = on; w.onclick = () => { if (Systems.is('cosmetics')) return toast(Systems.say('cosmetics')); const g = { ...x.wear }; missing(x).forEach(([k]) => delete g[k]); S.wear = g; publish(); beep(600); if (g.top == 'emperor_top') herald(); keep(); };
          el('button', a, 'Rename').onclick = () => { const q = document.createElement('input'), s = c.querySelector('strong'); q.value = x.name; q.maxLength = 24; q.setAttribute('aria-label', 'New name'); s.replaceWith(q); q.focus(); q.select(); const done = ok => { q.onblur = null; const m = clean(q.value); if (ok && m && !S.fits.some(y => y != x && y.name.toLowerCase() == m.toLowerCase())) S.fits = S.fits.map(y => y == x ? { ...y, name: m } : y); else if (ok && m != x.name) toast(m ? 'You already have an outfit with that name.' : 'An outfit needs a name.'); keep(); }; q.onblur = () => done(true); q.onkeydown = e => { if (e.key == 'Enter') { e.preventDefault(); done(true); } if (e.key == 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); } }; };
          btn(a, 'Update').onclick = e => { if (sure(e.currentTarget, 'Confirm: replace')) { S.fits = S.fits.map(y => y == x ? { ...y, wear: { ...S.wear } } : y); keep(); toast('“' + x.name + '” is now what you wear.'); } };
          btn(a, 'Delete').onclick = e => { if (sure(e.currentTarget, 'Confirm: delete')) { S.fits = S.fits.filter((_, m) => m != n); keep(); } };
        });
      }; draw();
    }); d.classList.add('wide');
  }

  /* ---------- level up ---------- */
  function levelUp(l) {
    $('.lvup')?.remove(); const o = el('div', document.body); o.className = 'lvup'; o.setAttribute('aria-hidden', 'true'); const m = el('div', o); m.className = 'lvup-in'; m.innerHTML = '<svg viewBox="0 0 200 200"><g class="lvup-rays">' + Array.from({ length: 16 }, (_, i) => `<path d="M97 4L100 ${i % 2 ? -10 : -22}L103 4Z" transform="rotate(${i * 22.5} 100 100)"/>`).join('') + '</g><circle cx="100" cy="100" r="78"/><circle class="up" cx="100" cy="100" r="78" pathLength="100"/></svg>';
    const t = el('div', m); el('span', t, 'Level'); const b = el('b', t, (l - 1).toLocaleString()); b.dataset.tier = Wallet.tier(l); if (l > 999) b.style.fontSize = 'clamp(2.2rem,10vw,3.6rem)'; setTimeout(() => { b.textContent = l.toLocaleString(); b.classList.add('in'); }, Motion.quiet('notes') ? 0 : 620); const c = Motion.on('bits') && Motion.middle(m); if (c) setTimeout(() => burst(...c, ['spark', 'confetti'], 60), 640); setTimeout(() => o.remove(), 2900);
  }

  /* ---------- home: news and what players did today, counted by the server ---------- */
  let told = null;
  async function news(to) {
    const draw = r => {
      to.replaceChildren(); r.news.forEach(n => { const c = el('article', to); c.className = 'cab'; c.style.setProperty('--c', n.color); el('h3', c, n.title); const d = el('div', c); el('small', d, n.body); if (n.link) { const b = el('button', d, { home: 'Pick a game', events: 'See events', shop: 'Visit market', packs: 'See packs', pass: 'Open the pass', rewards: 'See rewards', board: 'See leaderboard', net: 'Open friends', char: 'Open character', ach: 'See achievements' }[n.link]); b.dataset.v = n.link; } });
      const g = r.top && G.find(x => x.id == r.top.game); if (r.games) { const c = el('article', to); c.className = 'cab'; c.style.setProperty('--c', '#3ee6b0'); el('h3', c, r.games.toLocaleString() + (r.games == 1 ? ' game' : ' games') + ' finished today'); const d = el('div', c); el('small', d, (g ? 'Most played today: ' + g.name + ', ' + r.top.n.toLocaleString() + (r.top.n == 1 ? ' time. ' : ' times. ') : '') + (r.online > 1 ? r.online.toLocaleString() + ' players are online now.' : 'You are online now.')); if (g) el('button', d, 'Play ' + g.name).dataset.play = g.id; }
    }; if (told) draw(told.r); if (told && Date.now() - told.at < 60000) return; try { const r = await Live.call('news_now'); told = { r, at: Date.now() }; if (to.isConnected) draw(r); } catch (e) { } // without the server the other cards stay
  }

  /* ---------- the Emperor ---------- */
  const royal = w => w?.top == 'emperor_top', mine = () => S.own.includes('w:emperor_top');
  // Light that crosses the screen when the regalia is put on.
  function herald() { if (Motion.quiet('equip')) return; $('.herald')?.remove(); const h = el('div', document.body); h.className = 'herald'; h.setAttribute('aria-hidden', 'true'); h.innerHTML = '<i></i><i></i>'; [392, 523, 659, 784].forEach((f, i) => note(f, .5, 'triangle', .7, i * .09, .5)); setTimeout(() => h.remove(), 1500); }
  const crowned = (node, how) => { node.classList.remove('emp-enter', 'emp-win'); void node.offsetWidth; node.classList.add(how); };
  function victory(to) { if (!royal(S.wear)) return; const v = document.createElement('div'); v.className = 'emp-victory emp-win'; v.innerHTML = Cosmetics.layers({ ...S.wear, bg: undefined }); v.setAttribute('aria-hidden', 'true'); to.append(v); }
  function showcase() {
    const app = $('#app'); app.replaceChildren(); if (!mine()) return void empty(app, 'This belongs to the owner', 'The Emperor outfit is tied to one account.'); const look = { ...S.wear, ...Cosmetics.ROYAL.wear }, page = el('section', app); page.className = 'emp'; page.setAttribute('aria-label', 'Emperor showcase');
    const hall = el('div', page), set = el('div', page), side = el('div', page); hall.className = 'emp-hall'; hall.innerHTML = Cosmetics.backdrop(look); set.className = 'emp-set'; side.className = 'emp-side'; const cam = el('div', set), floor = el('div', cam), doll = stage3d(cam, { ...look, bg: undefined }), lamp = el('div', set); cam.className = 'emp-cam'; floor.className = 'emp-shadow'; lamp.className = 'emp-light';
    el('h2', side, 'The Emperor of ARCADIUM'); el('p', side, 'Five pieces and a title, made for one account. Nobody can buy, win, trade or receive them.');
    const part = (t, l, run, now) => { el('h3', side, t); const p = el('p', side); p.className = 'acts'; l.forEach(([k, n]) => { const b = el('button', p, n); b.setAttribute('aria-pressed', k === now); b.classList.toggle('go', k === now); b.onclick = () => { if (now !== undefined) p.querySelectorAll('button').forEach(x => { x.classList.toggle('go', x == b); x.setAttribute('aria-pressed', x == b); }); run(k); }; }); };
    const turn = (y, x) => { doll.style.setProperty('--ry', y + 'deg'); doll.style.setProperty('--rx', x + 'deg'); };
    part('Angle', [['', 'Slow turn'], ['0,0', 'Front'], ['-42,0', 'Left'], ['42,0', 'Right'], ['0,-22', 'Above'], ['14,18', 'Below']], k => { doll.classList.toggle('held', !!k); turn(...(k || '0,0').split(',')); }, '');
    part('Detail', [['', 'Whole'], ['crown', 'Crown'], ['chest', 'Armor'], ['belt', 'Belt and tabard'], ['cape', 'Cape'], ['boots', 'Boots']], k => cam.dataset.at = k, '');
    part('Light', [['left', 'From the left'], ['', 'From above'], ['right', 'From the right'], ['low', 'Candlelight']], k => page.dataset.light = k, ''); part('Moments', [['emp-enter', 'Entrance'], ['emp-win', 'Victory']], k => { crowned(doll, k); if (k == 'emp-enter') herald(); });
    const w = el('p', side); w.className = 'acts emp-wear'; const on = () => Object.entries(Cosmetics.ROYAL.wear).every(([k, v]) => S.wear[k] == v), b = el('button', w); const say = () => b.textContent = on() ? 'You are wearing it' : 'Wear the whole outfit'; b.className = 'go'; say(); b.onclick = () => { if (on()) return; if (Systems.is('cosmetics')) return toast(Systems.say('cosmetics')); S.wear = { ...S.wear, ...Cosmetics.ROYAL.wear }; if (S.own.includes(Cosmetics.ROYAL.title)) S.title = Cosmetics.ROYAL.title; save(); publish(); herald(); crowned(doll, 'emp-enter'); say(); }; el('button', w, 'Back to the character').onclick = () => visit(character, 'char');
    News.seen([...Object.values(Cosmetics.ROYAL.wear).map(v => 'w:' + v)]); crowned(doll, 'emp-enter');
  }
  // Told once to the owner, when the outfit arrives.
  async function start() { if (Live.state.owner && !mine()) await pull().catch(() => { }); if (mine() && !S.seen.includes('emperor')) { S.seen = [...S.seen, 'emperor'].slice(-100); save(); notify('The Emperor outfit is yours. Open Character to see it.', 'cosmetic', { important: true }); } hud(); anniversaries().catch(() => { }); }
  return { badge, dress, pins, mood, room, copyName, anniversary, News, outfits, named, levelUp, news, royal, mine, herald, crowned, victory, showcase, start };
})();
