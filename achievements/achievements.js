/* The achievements page, the medals, what happens when one is earned, and the ceremony for all 300.
   The server decides what is earned (claim_achievements and claim_legend in supabase/migrations/20270109040000_achievements_300.sql). This file asks, shows and celebrates.
   Loaded after the main script's globals are used only when functions run. The list itself is in achievements/list.js. */
const Ach = (() => {
  'use strict';
  const { TIERS, PAY } = ACH;
  /* ---------- drawings, on a 24 grid ---------- */
  const SITE = `M5 17q0-7 4-7 2 3 5 3 5 1 6 5v2H5zM9 10V5M4 20h17M11 13l1-2
M4 9h16l2 10h-5l-2-3H9l-2 3H2zM7 12v3M5.500 13.500h3M16 13h.010M18 14.500h.010
M3 21L15 9M15 9l1-5 4-2 .500 2.500L23 5l-2 4-5 1M3 21l1-4M3 21l4-1
M12 3l2.600 6 6.400.500-5 4 1.600 6.500L12 16.500 6.400 20 8 13.500l-5-4L9.400 9z
M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15
M4 12a8 8 0 1 1 3 6M4 20v-4h4M12 8v4l3 2
M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4
M12 8a4 4 0 1 0 .1 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500L19 19M19 5l-1.500 1.500M6.500 17.500L5 19
M12 21q-7-1-6-8 1-4 4-6 0 3 2 4 2-4 0-8 7 4 7 10 0 7-7 8zM12 21q-3-2-1-5 3 1 1 5
M13 2L5 14h6l-1 8 9-13h-6z
M8 3l4 7 4-7M12 10a5.500 5.500 0 1 0 .1 0M12 13v5M10 14.500l2-1.500
M12 21V11M12 13Q5 13 5 6q7 0 7 7M12 11q0-6 7-7 0 7-7 7M8 21h8
M5 11a7 7 0 1 1 14 0q0 3-2 4v4H7v-4q-2-1-2-4zM9 11v1M15 11v1M10 19v-2M14 19v-2
M5 4v16M12 4v16M19 4v16M3 15h4M10 8h4M17 12h4
M2 12l4-5 5 1 2-1 5 1 4 5M6 14l4 4 2-1 2 1 5-5M10 12l3-3 5 5
M8 9a3 3 0 1 0 .1 0M16 9a3 3 0 1 0 .1 0M2 20q0-5 6-5 2 0 4 2 2-2 4-2 6 0 6 5M12 3v3
M4 10v5h4l9 5V5l-9 5zM20 9q2 3 0 6M8 15l1 6h3
M12 20q-9-6-9-11 0-5 4.500-5Q11 4 12 7q1-3 4.500-3Q21 4 21 9q0 5-9 11zM8 9l2 2
M3 15l2-6q1-2 3-2h8q2 0 3 2l2 6v4h-3v-2H6v2H3zM5 13h14M7 16h.010M17 16h.010
M3 18h18M4 18L2 7l6 5 4-8 4 8 6-5-2 11M12 14h.010
M12 7v14M12 9Q9 2 2 4q0 6 4 8 3 1 6 0M12 9q3-7 10-5 0 6-4 8-3 1-6 0M7 13q2 4 5 4M17 13q-2 4-5 4
M8 3l4 2 4-2 4 5-3 3v7l-5 3-5-3v-7L4 8zM12 5v16M8 12h8
M12 7a5 5 0 1 0 .1 0M4 17Q-1 21 5 20q8-2 15-9 4-5-1-4M18 3h.010M4 5h.010
M4 20q0-8 8-8t8 8M12 12V3M9 12V5M15 12V5M6.500 13V8M17.500 13V8
M3 9h18v4q0 3-4 3-3 0-4-3h-2q-1 3-4 3-4 0-4-3zM6 11h3M21 9l1-2M3 9L2 7
M12 3a2.500 2.500 0 1 0 .1 0M8 10h8l1 6h-3v6h-4v-6H7zM5 8l3 2M19 8l-3 2
M5 13a4 4 0 1 0 .1 0M19 13a4 4 0 1 0 .1 0M5 17l5-8h6l3 8M10 17l4-8M9 7h3M16 9l2-3
M2 21V9l10-6 10 6v12M6 21v-8h12v8M6 17h12M10 13v8M14 13v8
M4 8h16v12H4zM9 8V5q0-1 1-1h4q1 0 1 1v3M4 13h16M11 12h2v3h-2z
M3 4h9l9 9-8 8-10-9zM7.500 8h.010M11 13l3-3
M8 7a5 5 0 1 0 .1 0M16 5a5 5 0 0 1 0 10M8 10v4
M3 9l9-6 9 6zM5 9v9M10 9v9M14 9v9M19 9v9M2 21h20
M3 7h18v4q-2 1 0 3v4H3v-4q2-2 0-3zM14 7v11M7 11h4M7 14h3
M12 2q5 4 5 11l-2 3H9l-2-3q0-7 5-11zM12 8v3M9 16l-3 5M15 16l3 5M12 16v6`.split('\n');
  const GAME = { snake: 'M4 18h9q3 0 3-3t-3-3h-3q-3 0-3-3t3-3h7M17 4.500a2 2 0 1 0 .1 0M3 6h.010', bricks: 'M3 4h7v4H3zM12 4h9v4h-9zM3 10h10v4H3zM15 18a1.500 1.500 0 1 0 .1 0M6 21h8', blast: 'M12 3l4 9v4l4 3H4l4-3v-4zM12 10v3M10 21l2 1 2-1M4 4v2M20 5v2', traffic: 'M5 11l2-5h10l2 5v7H5zM5 11h14M8 15h.010M16 15h.010M6 18v2M18 18v2M12 1v2', memory: 'M4 6l8-2 3 14-8 2zM14 6h6v13h-4M8 11l2 2 2-4', mole: 'M4 19q0-12 8-12t8 12M2 19h20M9 12h.010M15 12h.010M10 15h4l-2 2zM9 19v2M15 19v2', react: 'M12 6a8 8 0 1 0 .1 0M12 10v4h3M9 2h6M12 2v4M19 5l1.500 1.500', ttt: 'M9 3v18M15 3v18M3 9h18M3 15h18M4.500 4.500l2.500 2.500M7 4.500L4.500 7M12 11a1.500 1.500 0 1 0 .1 0M17 17l2.500 2.500M19.500 17L17 19.500', flap: 'M4 13q2-7 9-6 6 1 6 6l3 1-3 2q-2 4-7 4-7 0-8-7zM15 11h.010M7 13q3 4 7 1M5 9L2 7', runner: 'M15 4a1.500 1.500 0 1 0 .1 0M13 8l-4 3 3 3-1 6M12 14l4 2 1 4M13 8l3 3h3M9 11l-3-1M2 7h4M2 14h4', aim: 'M12 4a8 8 0 1 0 .1 0M12 8a4 4 0 1 0 .1 0M12 1v5M12 18v5M1 12h5M18 12h5M12 12h.010', color: 'M12 3a9 9 0 1 0 0 18q2 0 1.500-2.500T16 16h3q2 0 2-4 0-9-9-9zM7.500 11h.010M11 7h.010M15.500 8h.010M8 15h.010', mines: 'M12 7a6 6 0 1 0 .1 0M12 3v4M12 19v2M4 13h2M18 13h2M6.500 7.500L8 9M17.500 7.500L16 9M10 11.500l1-1', slide: 'M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM14 17h6M17.500 14.500L20 17l-2.500 2.500', word: 'M3 17L7 6l4 11M4.500 13h5M14 6h4q3 0 3 2.700T18 11.500h-4zM14 11.500h4.500q3 0 3 2.700T18.500 17H14zM3 20h18', echo: 'M9 18a3 2.500 0 1 0-.1 0M12 16V4l8 3v7M17 17a3 2.500 0 1 0-.1-.1M12 8l8 3', four: 'M3 4h18v14H3zM8 9a1.700 1.700 0 1 0 .1 0M12.500 9a1.700 1.700 0 1 0 .1 0M17 9a1.700 1.700 0 1 0 .1 0M5 18v3M19 18v3M12.500 14h.010M8 14h.010', carhw: 'M9 3L3 21M15 3l6 18M12 4v3M12 10v3M12 16v4M6 12H3M21 12h-3', motohw: 'M5 13a4 4 0 1 0 .1 0M19 13a4 4 0 1 0 .1 0M5 17l3-6h7l4 6M15 11l1-5h3M8 11L6 9H3M10 17h4', draw: 'M4 20l1-5L16 4l4 4L9 19zM14 6l4 4M13 21q3-3 5 0t4-1', pong: 'M14 4q6 1 6 6 0 4-5 6L8 9q2-5 6-5zM11 13l-6 7-2-2 7-6M19 18a1.500 1.500 0 1 0 .1 0', trivia: 'M12 3a9 9 0 1 0 .1 0M9 9.500Q9 7 12 7t3 2.500q0 2-3 3.500v1M12 17h.010', buzzer: 'M4 18h16v3H4zM6 18q0-9 6-9t6 9M12 9V6M9 3l1 2M15 3l-1 2M12 2v2', typing: 'M2 7h20v11H2zM5 10.500h.010M8.500 10.500h.010M12 10.500h.010M15.500 10.500h.010M19 10.500h.010M7 14.500h10', chess: 'M7 21h11M8 21q-1-5 3-8l-4 1-2-2 5-6 1-3 2 2q6 2 5 9 0 5-1 7M11 8h.010', pool: 'M12 3a9 9 0 1 0 .1 0M12 7a5 5 0 1 0 .1 0M12 9.500a1.200 1.200 0 1 0 .1 0M12 12a1.300 1.300 0 1 0 .1 0', sudoku: 'M3 3h18v18H3zM9 3v18M15 3v18M3 9h18M3 15h18M6 5v2M11 17h2v2h-2M17.500 11l1 1-1 1', hockey: 'M4 4l6 13q1 3 4 3h6v-4h-5q-1 0-2-2L8 3zM5 19a2.500 1.500 0 1 0 .1 0', sort: 'M5 3v15q0 3 3 3t3-3V3M13 3v15q0 3 3 3t3-3V3M4 3h8M12 3h8M5 12h6M13 8h6M5 16h6', spot: 'M10 4a6.500 6.500 0 1 0 .1 0M15 15l6 6M7.500 10.500q1-3 3-3M11 13h.010', wordsearch: 'M3 4h.010M9 4h.010M15 4h.010M21 4h.010M3 10h.010M21 10h.010M3 16h.010M9 21h.010M15 21h.010M21 16h.010M6 7l3-1 10 10-1 3-3-1L5 9z', redlight: 'M8 2h8v17H8zM12 5a1.800 1.800 0 1 0 .1 0M12 12a1.800 1.800 0 1 0 .1 0M12 19v3M5 5h3M16 5h3M5 12h3M16 12h3', ghosts: 'M5 21V11q0-8 7-8t7 8v10l-2.500-2-2.200 2-2.300-2-2.300 2-2.200-2zM9.500 10v1.500M14.500 10v1.500', hoops: 'M12 3a9 9 0 1 0 .1 0M3 12h18M12 3v18M6 5.500q5 6.500 0 13M18 5.500q-5 6.500 0 13', soccer: 'M12 3a9 9 0 1 0 .1 0M12 8l4 3-1.500 4.500h-5L8 11zM12 8V3M16 11l5-1M14.500 15.500l3 4M9.500 15.500l-3 4M8 11l-5-1', golf: 'M9 20V3l9 4-9 4M5 20q7-3 14 0M17 17h.010', maze: 'M3 3h18v18H3zM3 8h9v5H7v4h10V8M17 3v2M12 17v4' };
  const MYSTERY = 'M9 9.500Q8.500 6 12 6t3.500 3.200q0 2.300-3.500 3.800v2M12 18.500h.010';

  /* ---------- the list ---------- */
  const line = s => s.split('\n'), gameOf = id => () => G.find(g => g.id == id), GROUP = { Play: /^(runs|played|wins|best_ws|par|pargames|parx|pargamesx|rec|winx|wingames|d\d|diffs|daykinds|daywins|fav|k\..+)$/, Loyalty: /^(days|dstreak|daily|dailystreak|weekend|weekly|weekfull)$/, Progress: /^(level|pass|earned|arc|spent)$/, Collection: /^(own|cars|bikes|slots|sets|packs|gemsbuy|s\..+|r\..+)$/, Style: /^(w\..+|dressed|title|worn5)$/, Friends: /^(friends|pals30|gifted|trades|share)$/ };
  const old = (k, t, tier, name, desc, art, game) => ({ k, t: +t, tier, name, desc, art, game, g: game && gameOf(game), arc: 25, gems: 0 }), fresh = (k, t, tier, name, desc, art, game) => ({ ...old(k, t, +tier, name, desc, art, game), arc: PAY[tier][0], gems: PAY[tier][1] });
  const LIST = [
    ...line(ACH.site).map((l, i) => { const [k, t, , name, ...d] = l.split(','); return old(k, t, +ACH.SITE_TIER[i], name, d.join(','), SITE[i]); }),
    ...[...line(ACH.perGame), ...Games.MORE.map(g => g.ach)].flatMap(l => { const [id, n1, d1, t1, n2, d2, t2, n3, t3, n4, t4] = l.split('|'), a = GAME[id]; return [old('b.' + id, t1, 0, n1, d1, a, id), old('b.' + id, t2, 1, n2, d2, a, id), old('h.' + id, t3, 2, n3, 'Score ' + (+t3).toLocaleString('en-US') + ' on Hard or Extreme', a, id), old('x.' + id, t4, 3, n4, 'Score ' + (+t4).toLocaleString('en-US') + ' on Extreme', a, id)]; }),
    ...line(ACH.mastery).map(l => { const [id, name, k, t, r] = l.split('|'); return { ...fresh(k + '.' + id, t, r, name, ACH.HOW[k](+t), GAME[id], id), mastery: true }; }),
    ...line(ACH.rest).map(l => { const [k, t, r, name, desc, art] = l.split('|'); return fresh(k, t, r, name, desc, art); })];
  for (const a of LIST) a.group = a.game ? 'Games' : Object.keys(GROUP).find(k => GROUP[k].test(a.k));
  const byName = new Map(LIST.map(a => [a.name, a])), TOTAL = LIST.length + ACH.HIDDEN;
  // An achievement that only the server knows, once it has been earned.
  const secret = h => ({ name: h.name || 'Hidden achievement', desc: h.detail || 'Keep playing and you may find it.', art: h.icon || MYSTERY, tier: h.tier, arc: h.arc, gems: h.gems, hidden: true, locked: !h.name, group: 'Hidden' });

  /* ---------- medals: one frame per tier, the drawing of the achievement in the middle ---------- */
  const METAL = [['#e7b48c', '#8a5232'], ['#dbe6f4', '#68809f'], ['#ffe08a', '#b67a12'], ['#8ff0cf', '#15795f'], ['#ffb0a0', '#a51f3f'], ['#fff3c4', '#ff4fd8']];
  const rays = (n, a, b, w) => Array.from({ length: n }, (_, i) => `<path d="M48 ${48 - b}l${w} ${b - a}h-${2 * w}z" transform="rotate(${i * 360 / n} 48 48)"/>`).join(''), poly = (n, r, r2 = r, off = -90) => Array.from({ length: n }, (_, i) => { const q = (off + i * 360 / n) * Math.PI / 180, d = i % 2 ? r2 : r; return (i ? 'L' : 'M') + (48 + d * Math.cos(q)).toFixed(1) + ' ' + (48 + d * Math.sin(q)).toFixed(1); }).join('') + 'Z';
  const FRAME = [
    t => `<circle cx="48" cy="48" r="37" fill="url(#am0)"/><circle cx="48" cy="48" r="32" fill="none" stroke="#3b1e10" stroke-opacity=".5" stroke-width="2" stroke-dasharray="2.500 5.500"/>`,
    t => `<path d="${poly(6, 42)}" fill="url(#am1)" stroke="#e9f1fb" stroke-width="1.500" stroke-linejoin="round"/><path d="${poly(6, 35.500)}" fill="none" stroke="#26364c" stroke-opacity=".5" stroke-width="2"/>`,
    t => `<path d="M30 74l-6 20 10-4 6 7 8-19 8 19 6-7 10 4-6-20z" fill="#8c2f3c"/><path d="${poly(20, 43, 38.500)}" fill="url(#am2)"/><circle cx="48" cy="48" r="33" fill="none" stroke="#5c3a05" stroke-opacity=".5" stroke-width="2"/>`,
    t => `<g fill="url(#am3)"><path d="${poly(16, 46, 34)}"/></g><path d="${poly(8, 37, 37, -67.500)}" fill="#0c3b31" stroke="#c9ffee" stroke-width="1.500"/>`,
    t => `<g fill="url(#am4)" class="am-wing"><path d="M30 40Q10 38 2 18q0 14 5 21-4-1-6-4 1 11 10 16-3 0-6-2 4 11 17 13l12-4z"/><path d="M66 40q20-2 28-22 0 14-5 21 4-1 6-4-1 11-10 16 3 0 6-2-4 11-17 13l-12-4z"/></g><path d="M34 14l-3-11 8 6 9-8 9 8 8-6-3 11z" fill="#ffd34d" stroke="#6b3b05" stroke-width="1.500" stroke-linejoin="round"/><path d="M48 14L78 22v26q0 26-30 42Q18 74 18 48V22z" fill="url(#am4)" stroke="#ffe3dc" stroke-width="1.500"/>`,
    t => `<g class="am-rays" fill="url(#am5)">${rays(12, 30, 47, 4)}</g><g class="am-back" fill="#3ee6ff" opacity=".8">${rays(12, 30, 41, 2.500)}</g><path d="${poly(8, 38, 33, -90)}" fill="url(#am5)" stroke="#fff" stroke-width="1.500"/><g class="am-orbit" fill="#fff"><circle cx="48" cy="6" r="2.200"/><circle cx="84" cy="69" r="1.700"/><circle cx="12" cy="69" r="1.700"/></g>`,
  ];
  const INNER = [28, 28, 28, 27, 25, 28];
  function medal(a, cls = '') {
    const y = a.tier == 4 ? 51 : 48, c = a.locked ? '#a99cff' : a.g ? a.g()?.c || '#fff' : METAL[a.tier][0];
    return `<svg class="medal t${a.tier}${a.locked ? ' unknown' : ''}${a.mastery ? ' master' : ''} ${cls}" viewBox="0 0 96 96" aria-hidden="true">${a.locked ? `<circle class="am-mist" cx="48" cy="48" r="40" fill="none" stroke="#6b5bd6" stroke-width="3" stroke-dasharray="14 9"/><circle cx="48" cy="48" r="34" fill="#171033" stroke="#3b2f86" stroke-width="2"/>` : FRAME[a.tier]() + `<circle cx="48" cy="${y}" r="${INNER[a.tier]}" fill="#120d2a" stroke="#ffffff30"/>`}${a.mastery ? `<g fill="none" stroke="${c}" stroke-width="2.200" stroke-linecap="round" opacity=".9"><path d="M27 ${y + 10}q5 14 18 16M69 ${y + 10}q-5 14-18 16"/><path d="M28 ${y + 14}l-5 1M32 ${y + 20}l-4 3M38 ${y + 24}l-2 4M68 ${y + 14}l5 1M64 ${y + 20}l4 3M58 ${y + 24}l2 4"/></g>` : ''}<g transform="translate(${a.mastery ? 31.200 : 30} ${y - (a.mastery ? 19 : 18)}) scale(${a.mastery ? 1.400 : 1.500})" fill="none" stroke="${c}" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><path d="${a.art || MYSTERY}"/></g><path class="am-shine" d="M20 26Q32 12 50 12 34 20 27 38z" fill="#fff" opacity=".22"/></svg>`;
  }
  { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;width:0;height:0'; s.innerHTML = METAL.map(([a, b], i) => `<linearGradient id="am${i}" x1="0" y1="0" x2=".7" y2="1"><stop stop-color="${a}"/>${i == 5 ? '<stop offset=".45" stop-color="#ffd34d"/>' : ''}<stop offset="1" stop-color="${b}"/></linearGradient>`).join(''); document.body.prepend(s); }

  /* ---------- asking the server ---------- */
  let st = null, busy = false, again = false, timer = 0; const done = new Map();
  const take = r => { st = r; done.clear(); r.claimed.forEach(([n, at]) => done.set(n, at)); const names = [...done.keys()]; if (names.join() != S.ach.join()) { S.ach = names; save(); } document.dispatchEvent(new Event('ach')); };
  // Looks a moment later, so several things in a row cost one request.
  const soon = (ms = 1500) => { clearTimeout(timer); timer = setTimeout(check, ms); };
  async function check() {
    if (busy) { again = true; return; } if (!sb || !cloud) return; busy = true;
    try {
      if (!await push()) return; take(await rpc('ach_state', {})); if (Systems.is('achievements')) return;
      if (st.ready) { if (asking) return void (again = true); const r = await serverAsk('claim_achievements', { names: [] }, () => true, true); if (r) { publish(); take(await rpc('ach_state', {})); } }
      if (done.size >= st.total && !st.legend && !crowning) whenFree(crown);
    } catch (e) { /* offline or not installed yet: the next check tries again */ } finally { busy = false; if (again) { again = false; soon(3000); } }
  }
  // True while a round is running. Nothing covers the game then.
  const inGame = () => document.body.classList.contains('playing') && !($('#over') && !$('#over').hidden);
  const whenFree = f => { if (inGame() || document.hidden || $('#cine') || document.querySelector('dialog[open]')) return void setTimeout(whenFree, 900, f); f(); };

  /* ---------- sounds: written for this page, on the volume of buttons and menus ---------- */
  const CHIME = [[[659, 0], [988, .09]], [[587, 0], [784, .08], [1175, .17]], [[523, 0], [784, .08], [1047, .16], [1568, .27]], [[440, 0], [659, .09], [880, .18], [1109, .27], [1760, .38]], [[294, 0], [440, .1], [587, .2], [880, .32], [1175, .44], [1760, .58]], [[196, 0], [294, .12], [392, .24], [587, .38], [784, .52], [988, .64], [1175, .76], [1568, .9], [2349, 1.060]]];
  const sound = (t, hidden) => S.achSound && ui(() => { if (hidden) [622, 587, 554].forEach((f, i) => note(f, .16, 'triangle', .97, i * .1, .5)); const late = hidden ? .42 : 0; CHIME[t].forEach(([f, d], i) => { note(f, .3 + t * .09, t > 3 ? 'triangle' : 'sine', 1, late + d, .8); if (t > 2) note(f * 1.500, .22 + t * .1, 'sine', 1.004, late + d + .03, .3); }); if (t > 3) [1, 1.250, 1.500, 2].forEach(k => note(CHIME[t][2][0] * k, 1.500, 'sine', 1, late + CHIME[t].at(-1)[1] + .1, .4)); });

  /* ---------- the moment one is earned ---------- */
  const line$ = []; let showing = false;
  const gain = a => [a.arc && '+' + a.arc.toLocaleString() + ' ARC', a.gems && '+' + a.gems.toLocaleString() + ' Gems'].filter(Boolean).join(', ');
  function earned(list) {
    const all = list.map(x => byName.get(x.name) || secret({ ...x, detail: x.detail, icon: x.icon })).sort((a, b) => b.tier - a.tier);
    S.notes = [...all.slice(0, 6).map(a => ({ t: Date.now(), cat: 'achievement', msg: a.name + ' (' + TIERS[a.tier] + ', ' + gain(a) + ')', room: '', update: '', read: false })), ...(all.length > 6 ? [{ t: Date.now(), cat: 'achievement', msg: (all.length - 6) + ' more achievements completed', room: '', update: '', read: false }] : []), ...S.notes].slice(0, 60); save(); badge();
    if (S.dnd || S.achShow == 'off') return; line$.push(...all.slice(0, 4)); if (all.length > 4) line$.push({ more: all.length - 4 }); next();
  }
  function next() { if (showing || !line$.length) return; showing = true; whenFree(() => { const a = line$.shift(), over = () => { showing = false; next(); }; if (!a) return over(); S.achShow == 'full' && !a.more && (a.tier > 3 || (a.hidden && a.tier > 2)) ? grand(a, over) : small(a, over); }); }
  function small(a, over) {
    const c = el('button', document.body); c.className = 'ach-pop' + (a.more ? '' : ' t' + a.tier) + (a.hidden ? ' secret' : ''); c.setAttribute('role', 'status');
    if (a.more) { el('b', c, a.more + ' more achievements completed'); el('span', c, 'See them all'); } else { const m = el('span', c); m.className = 'ach-art'; m.innerHTML = (a.hidden ? `<span class="ach-was">${medal({ tier: a.tier, locked: true })}</span>` : '') + medal(a); const t = el('span', c); el('small', t, (a.hidden ? 'Hidden achievement found, ' : '') + TIERS[a.tier]); el('b', t, a.name); el('span', t, a.desc); el('em', t, gain(a)); }
    let shut = false; const close = () => { if (shut) return; shut = true; clearTimeout(end); Motion.quiet('notes') ? (c.remove(), over()) : (c.classList.add('bye'), setTimeout(() => { c.remove(); over(); }, 260)); }, end = setTimeout(close, a.more ? 3600 : 3600 + a.tier * 500);
    c.onclick = () => { close(); if (!document.body.classList.contains('playing')) visit(achievements, 'ach'); }; if (a.more) return; sound(a.tier, a.hidden); if (a.tier > 1 && !Motion.quiet('notes')) setTimeout(() => { const m = Motion.middle(c.querySelector('.ach-art')); if (m) burst(...m, ['spark'], 8 + a.tier * 9, false, [...METAL[a.tier], '#fff']); }, a.hidden ? 620 : 260);
  }
  // Master and Legendary, and rare hidden ones: a short scene in the middle of the screen. A click, Escape or a few seconds end it.
  function grand(a, over) {
    const o = el('div', document.body), leg = a.tier == 5; o.className = 'ach-grand t' + a.tier + (a.hidden ? ' secret' : '') + (Motion.quiet('reward') ? ' rest' : ''); o.setAttribute('role', 'alert'); o.innerHTML = `<div class="ag-sky" aria-hidden="true"><i></i><i></i>${leg ? '<i></i>' : ''}</div>`;
    const c = el('div', o); c.className = 'ag-in'; const m = el('div', c); m.className = 'ag-medal'; m.innerHTML = (a.hidden ? `<span class="ach-was">${medal({ tier: a.tier, locked: true })}</span>` : '') + medal(a); el('small', c, a.hidden ? 'Hidden achievement found' : TIERS[a.tier] + ' achievement'); el('h2', c, a.name); el('p', c, a.desc); el('strong', c, gain(a)); el('span', c, 'Press anywhere to go on').className = 'ag-skip';
    let shut = false; const close = () => { if (shut) return; shut = true; clearTimeout(end); removeEventListener('keydown', key, true); Motion.out(o, over, { kind: 'reward' }); }, key = e => { if (['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); e.stopPropagation(); close(); } }, end = setTimeout(close, leg ? 8000 : 6000); setTimeout(() => { if (!shut) { o.onclick = close; addEventListener('keydown', key, true); } }, 700);
    sound(a.tier, a.hidden); if (Motion.quiet('reward')) return; const hit = (t, n, fall) => setTimeout(() => { const p = Motion.middle(m); if (p && !shut) burst(...p, fall ? ['confetti', 'spark', 'coin'] : ['spark'], n, fall, leg ? undefined : [...METAL[a.tier], '#fff']); }, t); hit(a.hidden ? 900 : 520, 46); if (leg) { hit(1060, 70); hit(1500, 90, true); hit(2600, 60); }
  }

  /* ---------- 300 of 300 ---------- */
  let crowning = false;
  async function crown() { if (crowning) return; crowning = true; const r = await serverAsk('claim_legend', {}, () => true, true); crowning = false; if (r) { publish(); syncHub(); soon(500); } else soon(20000); return r; }
  // Played once, from the receipt of the reward (applyReceipt in cosmetics/shop.js). The server gives that receipt once per account.
  function finale(r) {
    whenFree(() => {
      const rest = Motion.quiet('reward'), o = el('div', document.body), under = [...document.body.children].filter(e => e != o && !e.inert && !/^(SCRIPT|STYLE|CANVAS)$/.test(e.tagName) && !e.matches('.motes')); o.className = 'finale' + (rest ? ' rest' : ''); o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); o.setAttribute('aria-label', 'All 300 achievements completed'); under.forEach(e => e.inert = true);
      o.innerHTML = `<div class="lg-sky" aria-hidden="true"><i></i><i></i><i></i></div><div class="lg-stars" aria-hidden="true">${Array.from({ length: 60 }, (_, i) => `<i style="left:${(i * 61.800) % 100}%;top:${(i * 38.200 + i * i * .7) % 100}%;animation-delay:${-(i % 13) * .31}s"></i>`).join('')}</div>`;
      const c = el('div', o); c.className = 'lg-in'; const art = el('div', c); art.className = 'lg-art'; art.setAttribute('aria-hidden', 'true'); art.innerHTML = `<svg class="lg-seal" viewBox="0 0 200 200"><g class="lg-r1" fill="url(#am5)">${Array.from({ length: 24 }, (_, i) => `<path d="M100 2l5 34h-10z" transform="rotate(${i * 15} 100 100)"/>`).join('')}</g><g class="lg-r2" fill="none" stroke="#3ee6ff" stroke-width="2"><circle cx="100" cy="100" r="74" stroke-dasharray="3 7.500"/></g><circle cx="100" cy="100" r="64" fill="#130b30" stroke="url(#am5)" stroke-width="7"/><path d="M100 52L134 142H113L100 104 87 142H66Z" fill="url(#am5)"/><path d="M82 124h36" stroke="#fff" stroke-width="6"/></svg>` + TIERS.map((_, t) => `<span class="lg-orb" style="--n:${t}">${medal({ tier: t, art: ['M5 12l5 5 9-10', 'M12 4v16M4 12h16', 'M4 17l5-6 4 3 7-8', 'M12 3l7 9-7 9-7-9z', 'M4 18h16M5 18L3 8l5 4 4-7 4 7 5-4-2 10', 'M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z'][t] })}</span>`).join('');
      const n = el('p', c); n.className = 'lg-n'; const num = el('b', n, '300'); el('span', n, ' / 300'); el('h2', c, 'Every achievement in ARCADIUM').className = 'lg-t'; const won = el('div', c); won.className = 'lg-won'; const box = (svg, v, t) => { const d = el('div', won); d.innerHTML = svg; const b = el('b', d, v.toLocaleString()); el('span', d, t); return b; }, A = box(COIN, r.arc, 'ARC'), M = box(GEM, r.gems, 'Gems');
      el('p', c, 'You found every secret, beat every record and finished every goal. From today your profile carries the title Legend of the 300, its badge and its nameplate.').className = 'lg-say'; const b = el('button', c, 'Continue'); b.className = 'go lg-go';
      const steps = [], at = (ms, f) => steps.push(setTimeout(f, rest ? 0 : ms)), tone = (list, len, type = 'sine', g = .7) => S.achSound && ui(() => list.forEach(([f, d]) => note(f, len, type, 1, d, g))), boom$ = (k, fall) => { const p = Motion.middle(art); if (p && !rest) burst(...p, fall ? ['confetti', 'coin', 'spark'] : ['spark'], k, fall); };
      const up = (e, to, ms) => { if (rest) return void (e.textContent = to.toLocaleString()); const t0 = performance.now(), go = t => { const k = Math.min(1, (t - t0) / ms); e.textContent = Math.round(to * (1 - (1 - k) ** 3)).toLocaleString(); if (k < 1 && e.isConnected) requestAnimationFrame(go); }; e.textContent = '0'; requestAnimationFrame(go); };
      const close = () => { steps.forEach(clearTimeout); under.forEach(e => e.inert = false); Motion.out(o, () => { if (view == 'ach') achievements(); }, { kind: 'reward', duration: .5 }); };
      const scene = k => o.classList.add('s' + k); at(80, () => { scene(1); tone([[98, 0], [147, .2], [196, .5]], 2.400, 'triangle', .6); TIERS.forEach((_, i) => tone([[392 * 2 ** (i * 2 / 12), .35 + i * .2]], .5)); });
      at(2100, () => { scene(2); boom$(110); tone([[131, 0], [262, 0], [330, 0], [392, 0], [523, .05], [784, .12]], 2.200, 'triangle', .8); up(num, 300, 1500); }); at(4000, () => { scene(3); up(A, r.arc, 1300); tone([[523, 0], [659, .12], [784, .24], [1047, .36]], .7, 'triangle'); boom$(70, true); }); at(5700, () => { scene(4); up(M, r.gems, 1100); tone([[1047, 0], [1319, .1], [1568, .2], [2093, .3]], .8); boom$(70); });
      at(7300, () => { scene(5); boom$(120, true); tone([[262, 0], [330, 0], [392, 0], [523, 0], [659, .18], [784, .36], [1047, .54], [1319, .72]], 2.600, 'triangle', .7); b.focus({ preventScroll: true }); }); b.onclick = close; o.onkeydown = e => { if (e.key == 'Escape' && o.classList.contains('s5')) close(); if (e.key == 'Tab') { e.preventDefault(); b.focus(); } };
    });
  }

  /* ---------- the page ---------- */
  let f = { state: 'All', group: 'All', tier: 'All', q: '' };
  const have = a => a.hidden ? 0 : Math.floor(+st?.values[a.k] || 0), day = t => new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  function achievements() {
    const app = $('#app'); app.replaceChildren(); const top = el('section', app), bar = el('div', app), out = el('div', app); top.className = 'panel ach-top'; bar.className = 'ach-bar'; out.className = 'ach-out'; soon(0);
    const everything = () => [...LIST, ...(st?.hidden || Array.from({ length: ACH.HIDDEN }, () => ({ tier: 3 }))).map(h => ({ ...secret(h), at: h.at }))], when = a => a.at || done.get(a.name), got = a => a.hidden ? !a.locked : done.has(a.name) || (!st && S.ach.includes(a.name)), stateOf = a => got(a) ? 'Completed' : a.hidden ? 'Hidden' : have(a) > 0 ? 'In progress' : 'Not started';
    const head = () => {
      const all = everything(), n = all.filter(got).length; top.replaceChildren(); const ring = el('div', top); ring.className = 'ach-ring'; ring.style.setProperty('--p', n / TOTAL * 100); ring.setAttribute('role', 'img'); ring.setAttribute('aria-label', n + ' of ' + TOTAL + ' completed'); ring.innerHTML = '<svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.900"/><circle class="up" cx="18" cy="18" r="15.900" pathLength="100"/></svg>'; const mid = el('div', ring); el('b', mid, n.toLocaleString()); el('span', mid, 'of ' + TOTAL);
      const t = el('div', top); el('h2', t, 'Achievements'); if (!sb && netWhy) el('p', t, 'Achievements are checked by the ARCADIUM server, which cannot be reached right now.').className = 'notice'; const ts = el('ul', t); ts.className = 'ach-tiers'; TIERS.forEach((name, i) => { const l = all.filter(a => a.tier == i), e = el('li', ts); e.innerHTML = medal({ tier: i, art: 'M0 0' }); el('b', e, l.filter(got).length + '/' + l.length); el('small', e, name); });
      const p = el('div', top); p.className = 'ach-prize' + (st?.legend ? ' got' : ''); el('h3', p, st?.legend ? 'Legend of the 300' : 'The reward for all 300'); const w = el('p', p); w.className = 'prize'; w.innerHTML = COIN + '<b>500,000 ARC</b>' + GEM + '<b>20,000 Gems</b>'; el('small', p, st?.legend ? 'Received on ' + day(st.legend) + '. Your title, badge and nameplate are yours for good.' : 'Paid once, when the server has seen every single one completed, together with a title, a badge and a nameplate.');
      if (st && !st.legend && done.size >= st.total) { const b = el('button', p, 'Claim it'); b.className = 'go'; b.onclick = () => { b.disabled = true; crown().then(r => { if (!r) { b.disabled = false; toast('The server did not answer. Try again in a moment.'); } }); }; }
    };
    const pick = (k, label, opts) => { const s = el('select', bar); s.setAttribute('aria-label', label); opts.forEach(([v, t]) => el('option', s, t).value = v); s.value = f[k]; s.onchange = () => { f[k] = s.value; Motion.fresh(); draw(); }; };
    const tabs = el('div', bar); tabs.className = 'ach-tabs'; ['All', 'Completed', 'In progress', 'Not started', 'Hidden'].forEach(t => { const b = el('button', tabs, t); b.onclick = () => { f.state = t; mark(); Motion.fresh(); draw(); }; }); const mark = () => { [...tabs.children].forEach(b => { const on = b.textContent == f.state; b.className = on ? 'go' : ''; b.setAttribute('aria-pressed', on); }); Motion.tabs(tabs, tabs.querySelector('.go'), 'achievements'); }; mark();
    pick('group', 'Kind', [['All', 'All kinds'], ...[...Object.keys(GROUP), 'Games', 'Hidden'].map(k => [k, k])]); pick('tier', 'Tier', [['All', 'All tiers'], ...TIERS.map((t, i) => [i, t])]); const q = el('input', bar); q.type = 'search'; q.placeholder = 'Search'; q.setAttribute('aria-label', 'Search achievements'); q.value = f.q; q.oninput = () => { f.q = q.value; draw(); };
    const draw = () => {
      out.replaceChildren(); const s = f.q.trim().toLowerCase(), list = everything().filter(a => (f.state == 'All' || stateOf(a) == f.state || (f.state == 'Hidden' && a.hidden)) && (f.group == 'All' || a.group == f.group) && (f.tier == 'All' || a.tier == f.tier) && (!s || (a.name + ' ' + a.desc + ' ' + (a.g ? a.g().name : '')).toLowerCase().includes(s)));
      for (const k of [...Object.keys(GROUP), 'Hidden', 'Games']) {
        const part = list.filter(a => a.group == k); if (!part.length) continue; const h = el('h3', out, k); h.className = 'cat'; el('small', h, part.filter(got).length + ' of ' + part.length); const g = el('div', out); g.className = 'ach-grid'; if (k == 'Games') part.sort((a, b) => a.g().name.localeCompare(b.g().name) || a.tier - b.tier);
        for (const a of part) {
          const ok = got(a), v = have(a), c = el('article', g); c.className = 'ach-card t' + a.tier + (ok ? ' got' : '') + (a.locked ? ' secret' : ''); const m = el('div', c); m.className = 'ach-art'; m.innerHTML = medal(a); const t = el('div', c); el('small', t, TIERS[a.tier] + (a.g ? ', ' + a.g().name : a.hidden && ok ? ', hidden' : '')); el('strong', t, a.name); el('p', t, a.desc);
          if (ok) { const at = when(a); el('small', t, '✓ Completed' + (at ? ' ' + day(at) : '')).className = 'ach-day'; } else if (!a.hidden) { const p = el('div', t); p.className = 'meter'; p.setAttribute('role', 'progressbar'); p.setAttribute('aria-label', a.name); p.setAttribute('aria-valuemax', a.t); p.setAttribute('aria-valuenow', Math.min(v, a.t)); el('i', p).style.width = Math.min(100, v / a.t * 100) + '%'; el('small', t, Math.min(v, a.t).toLocaleString() + ' of ' + a.t.toLocaleString()); }
          if (!a.locked) el('small', t, gain(a)).className = 'ach-pay';
        }
      }
      if (!list.length) empty(out, 'Nothing here yet', f.state == 'Completed' ? 'Finish a game to earn your first one.' : 'No achievement matches these filters.');
    };
    const set = el('details', app); set.className = 'panel ach-set'; el('summary', set, 'How new achievements are shown'); prefs(set); head(); draw(); const f$ = () => { if (!top.isConnected) return document.removeEventListener('ach', f$); head(); Motion.fresh(); draw(); }; document.addEventListener('ach', f$);
  }
  // Used here and under Settings, Privacy & Social.
  function prefs(box) {
    const l = el('label', box), t = el('span', l); l.className = 'set-row'; el('b', t, 'When you complete one'); el('small', t, 'Nothing ever covers a running game: it waits until the round is over.'); const s = el('select', l); s.id = 'achShow'; [['full', 'Full celebration'], ['small', 'Only a small card'], ['off', 'Only under Alerts']].forEach(([v, n]) => el('option', s, n).value = v); s.value = S.achShow; s.onchange = () => { S.achShow = s.value; save(); };
    rocker(box, 'Achievement sounds', 'They follow the volume of Buttons and menus.', S.achSound, v => { S.achSound = v; save(); if (v) sound(2); }); const b = el('button', box, 'Show an example'); b.type = 'button'; b.onclick = () => { if (S.achShow == 'off') return toast('New achievements are only listed under Alerts now.'); line$.push({ ...byName.get(S.achShow == 'full' ? 'Untouched' : 'Muscle memory'), name: 'Example', desc: 'This is how a ' + (S.achShow == 'full' ? 'Legendary' : 'new') + ' achievement looks.', arc: 0, gems: 0 }); next(); };
  }
  // On a profile: the names the server sent. '?' is a hidden one this viewer has not found.
  function shelf(to, names) { const g = el('div', to); g.className = 'medals'; const list = names.map(n => byName.get(n) || (n == '?' ? secret({ tier: 3 }) : { name: n, desc: 'Hidden achievement', tier: 3, art: MYSTERY })).sort((a, b) => b.tier - a.tier); list.slice(0, 24).forEach(a => { const m = el('span', g); m.innerHTML = medal(a); m.append(a.name); m.title = (a.g ? a.g().name + ': ' : '') + a.desc; }); if (list.length > 24) el('span', g, '+' + (list.length - 24).toLocaleString() + ' more').className = 'more'; }
  function plaque300(to, at) { const s = el('section', to); s.className = 'panel legend-plaque'; s.innerHTML = medal({ tier: 5, art: 'M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z' }); const t = el('div', s); el('h3', t, 'Legend of the 300'); el('p', t, 'Completed all 300 achievements on ' + day(at) + '.'); }
  return { LIST, TOTAL, medal, soon, earned, finale, prefs, shelf, plaque: plaque300, page: achievements, get state() { return st; }, sound };
})(), achievements = () => Ach.page();
