/* The Arcadium Pass: a free and a premium track over the same 200 levels. Rewards are listed in catalog.js; the server hands them out. */
const passLevel = () => Math.min(Cosmetics.LEVELS, level()), TRACK = { free: 'Free', premium: 'Premium' };
const passItem = (t, l) => Cosmetics.tracks[t][l], passArc = Cosmetics.passArc;
// got: claimed. ready: can be claimed now. premium: reached, but needs the premium pass. locked: level not reached.
// Levels up to S.bp were claimed before the pass had two tracks.
function passState(t, l, claims) { const i = passItem(t, l), paid = claims.has(t[0] + l) || (t == 'free' && l <= S.bp); if (paid && (!i || ownsIt(i))) return 'got'; return l > passLevel() ? 'locked' : t == 'premium' && !S.prem ? 'premium' : 'ready'; }
const coinArt = (n, gold) => { const c = gold ? ['#ffd34d', '#a86f08', '#fff3bf'] : ['#7fd8ff', '#1b5f9a', '#e8faff'], one = (x, y) => `<ellipse cx="${x}" cy="${y + 9}" rx="34" ry="14" fill="${c[1]}" stroke="#120c28" stroke-width="4"/><ellipse cx="${x}" cy="${y}" rx="34" ry="14" fill="${c[0]}" stroke="#120c28" stroke-width="4"/><path d="M${x - 9} ${y + 6}L${x} ${y - 7}L${x + 9} ${y + 6}M${x - 5} ${y + 2}h10" fill="none" stroke="${c[1]}" stroke-width="4"/>`; let s = ''; const at = [[100, 150], [100, 134], [62, 160], [138, 160], [100, 118], [62, 144], [138, 144], [100, 102], [100, 86]]; at.slice(0, n).sort((a, b) => b[1] - a[1]).forEach(([x, y]) => s += one(x, y)); return `<svg viewBox="${n < 3 ? '50 92 100 100' : '14 50 172 172'}" aria-hidden="true">${s}</svg>`; };
const coinCount = a => a < 60 ? 1 : a < 200 ? 2 : a < 500 ? 4 : a < 1500 ? 7 : 9;
let passSynced = false, passSet = 'cc';
function pass(from, track, lvl) {
  const app = $('#app'), lv = passLevel(), claims = new Set(S.cl), max = Cosmetics.LEVELS, all = []; app.replaceChildren(); let ready = 0, readyArc = 0, waiting = 0, waitingArc = 0;
  for (let l = 1; l <= lv; l++) for (const t in TRACK) { const s = passState(t, l, claims), arc = t == 'free' && l <= S.bp ? 0 : passArc(t, l); if (s == 'ready') { ready++; readyArc += arc; } if (s == 'premium') { waiting++; waitingArc += arc; } }
  for (const t in TRACK) for (const l in Cosmetics.tracks[t]) all.push([t, +l]); const prem = all.filter(([t]) => t == 'premium');
  // The page opens on the reward asked for, else the next cosmetic to earn.
  if (!lvl) { const next = all.filter(([t, l]) => passState(t, l, claims) != 'got').sort((a, b) => a[1] - b[1]); [track, lvl] = next.find(([, l]) => l >= lv) || next[0] || ['free', lv]; if (!from) from = lv - 2; }
  const size = 12, clamp = n => Math.max(1, Math.min(max - size + 1, n)); from = clamp(from || lvl - 2);
  const again = () => pass(from, track, lvl), show = (t, l) => { track = t; lvl = l; if (l < from || l >= from + size) from = clamp(l - 2); road(); view(); };

  /* top: level, progress, claim everything */
  const top = el('section', app); top.className = 'panel pt-top'; const done = lv >= max, pct = done ? 100 : (S.xp - xpFor(lv)) / (xpFor(lv + 1) - xpFor(lv)) * 100;
  const ring = el('div', top); ring.className = 'pt-ring'; ring.style.setProperty('--p', pct + '%'); levelNo(ring, lv); el('small', ring, 'LEVEL'); const head = el('div', top); head.className = 'pt-head'; el('h2', head, 'Arcadium Pass');
  el('p', head, done ? 'You finished the pass!' : (xpFor(lv + 1) - S.xp).toLocaleString() + ' XP to level ' + (lv + 1) + '. Every game you finish gives XP.'); const bar = el('div', head); bar.className = 'bar pt-bar'; bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Progress to the next level'); bar.setAttribute('aria-valuenow', Math.round(pct)); el('i', bar).style.width = pct + '%';
  el('p', head, 'Level ' + lv + ' of ' + max.toLocaleString() + ' · Free track ' + (lv / max * 100).toFixed(1) + '% · Premium ' + (S.prem ? 'active' : 'not owned')).className = 'sub';
  const claimAll = el('button', head, ready ? 'Claim all ' + ready + ' rewards (' + readyArc.toLocaleString() + ' ARC)' : 'Nothing to claim right now'); claimAll.id = 'claimAll'; claimAll.className = 'go'; claimAll.disabled = !ready; claimAll.onclick = () => claim('all', null, claimAll);

  /* premium card */
  const up = el('section', app); up.className = 'panel pt-up' + (S.prem ? ' own' : ''); const booth = el('div', up); booth.className = 'pt-booth'; const model = el('div', booth), picks = el('p', booth); picks.setAttribute('aria-label', 'Exclusive outfits');
  // The seven outfits, tried on one at a time. The level is where the whole outfit is complete.
  const showSet = k => { model.replaceChildren(); passSet = k; stage3d(model, { body: S.wear.body, skin: S.wear.skin, hair: S.wear.hair, hc: S.wear.hc, ...setLook(k), aura: 'noaura' }); picks.querySelectorAll('button').forEach(b => b.classList.toggle('sel', b.dataset.k == k)); };
  Cosmetics.EXCLUSIVE.forEach(k => { const b = el('button', picks, Cosmetics.SETS[k][0]), main = setItems(k).find(i => i.slot == 'top'); b.dataset.k = k; el('small', b, 'Level ' + main.prem); b.onclick = () => { showSet(k); show('premium', main.prem); }; });
  const pitch = el('div', up), best = prem.filter(([t, l]) => passItem(t, l).r == 5).length; el('small', pitch, 'PREMIUM TRACK').className = 'pt-kick'; el('h2', pitch, S.prem ? 'Premium is active' : 'Seven outfits found nowhere else'); const facts = el('ul', pitch);
  ['Cosmic Collapse, Dragon Lord, Clock Work, Leviathan Tide, Storm Caller, Ember Forge and Retro Arcade: only here, never sold, never in packs', prem.length + ' cosmetics and titles, ' + best + ' of them ARCADIUM rarity', 'Extra ARC on all ' + max.toLocaleString() + ' levels', S.prem ? 'Your level and everything you claimed stay as they were' : 'Your level stays. ' + (waiting ? waiting + ' rewards you already reached open at once, with ' + waitingArc.toLocaleString() + ' ARC' : 'Rewards open as you level up')].forEach(t => el('li', facts, t));
  if (S.prem) el('strong', pitch, '★ Owned'); else { const b = buyButton(el('button', pitch), 'pass', 'Unlock Premium', free() ? 'free test' : PREMIUM); b.id = 'buyPremium'; b.onclick = () => upgrade(b); }

  /* the road: free above, level in the middle, premium below */
  const nav = el('div', app); nav.className = 'pt-nav'; [['◀ Earlier', () => from - size], ['My level', () => lv - 2], ['Later ▶', () => from + size]].forEach(([t, f]) => el('button', nav, t).onclick = () => { from = clamp(f()); road(); }); const jump = el('input', nav); jump.type = 'range'; jump.min = 1; jump.max = max - size + 1; jump.setAttribute('aria-label', 'Jump to a level'); jump.oninput = () => { from = +jump.value; road(); };
  const track$ = el('div', app); track$.className = 'pt-road';
  const tile = (to, t, l) => {
    const i = passItem(t, l), s = passState(t, l, claims), arc = passArc(t, l), b = el('button', to); b.className = `pt-tile ${t} ${s}${i ? ' item r' + i.r : ''}${t == track && l == lvl ? ' sel' : ''}`; b.style.setProperty('--c', i ? RCOL[i.r] : t == 'free' ? '#7fd8ff' : '#ffd34d');
    if (i) itemArt(b, i, true); else { const p = el('span', b); p.className = 'pic flat'; p.innerHTML = coinArt(coinCount(arc), t == 'premium'); } el('strong', b, i ? i.name : arc.toLocaleString() + ' ARC'); if (i) el('small', b, '+' + arc.toLocaleString() + ' ARC');
    const mark = { got: '✓ Claimed', ready: 'Claim', premium: '🔒 Premium', locked: '🔒 Level ' + l }[s]; el('em', b, mark); b.setAttribute('aria-label', `Level ${l}, ${TRACK[t]}: ${i ? i.name + ' and ' : ''}${arc} ARC. ${mark}`); b.onclick = () => show(t, l);
  };
  const road = () => { jump.value = from; const x = track$.scrollLeft; track$.replaceChildren(); const names = el('div', track$); names.className = 'pt-names'; el('b', names, 'FREE'); el('i', names); el('b', names, 'PREMIUM').className = 'premium'; for (let l = from; l < from + size; l++) { const c = el('div', track$); c.className = 'pt-col' + (l <= lv ? ' got' : '') + (l == lv ? ' now' : ''); tile(c, 'free', l); el('div', c, l).className = 'pt-node'; tile(c, 'premium', l); } track$.scrollLeft = x; };

  /* the chosen reward */
  const box = el('section', app); box.className = 'panel banner pt-view preview';
  const view = () => {
    box.replaceChildren(); const i = passItem(track, lvl), s = passState(track, lvl, claims), arc = passArc(track, lvl), old = track == 'free' && lvl <= S.bp; if (i?.slot) stage3d(box, wearing(i)); else { const p = el('span', box); p.className = 'pic flat big'; p.innerHTML = i ? plaque(i) : coinArt(coinCount(arc), track == 'premium'); }
    const info = el('div', box); el('small', info, TRACK[track].toUpperCase() + ' · LEVEL ' + lvl).className = 'pt-kick ' + track; el('h3', info, i ? i.name : arc.toLocaleString() + ' ARC'); if (i) { tag(info, i); el('p', info, CATS[rackOf(i)] + (i.set ? ', ' + Cosmetics.SETS[i.set][0] + ' collection' : '') + (track == 'premium' && Cosmetics.EXCLUSIVE.includes(i.set) ? ', premium exclusive' : '') + (old ? '.' : ', plus ' + arc.toLocaleString() + ' ARC.')); }
    el('p', info, { got: 'You claimed this reward.', ready: 'You reached this level. The reward is yours.', premium: 'You reached this level. This reward opens with the Premium Arcadium Pass.', locked: 'Reach level ' + lvl + ' to open this. ' + Math.max(0, xpFor(lvl) - S.xp).toLocaleString() + ' XP to go.' }[s]);
    if (s == 'ready') { const b = el('button', info, 'Claim reward'); b.id = 'claimOne'; b.className = 'go'; b.onclick = () => claim(track, lvl, b); } if (s == 'premium') { const b = buyButton(el('button', info), 'pass', 'Unlock Premium', PREMIUM); b.onclick = () => upgrade(b); } if (i && s == 'got') getButton(info, i, again);
  };
  road(); view(); showSet(passSet);

  /* every cosmetic on the pass */
  for (const t of ['premium', 'free']) { el('h3', app, t == 'premium' ? 'Premium exclusives' : 'Free track highlights'); const g = el('div', app); g.className = 'closet pt-all'; grow(g, all.filter(x => x[0] == t), ([, l]) => { const i = passItem(t, l), s = passState(t, l, claims), b = el('button', g); b.className = 'item r' + i.r + (s == 'got' ? ' have' : ' locked'); b.style.setProperty('--c', RCOL[i.r]); itemArt(b, i); el('strong', b, i.name); tag(b, i); el('small', b, s == 'got' ? '✓ Claimed' : 'Level ' + l); b.onclick = () => { show(t, l); box.scrollIntoView?.({ block: 'center' }); }; }); }

  async function claim(t, l, b) { b.disabled = true; b.textContent = 'Claiming…'; const r = await serverAsk('claim_pass', { track: t, lvl: l }); if (r) { publish(); if (Motion.on('reward')) Motion.coins(b, '#lv button', 18); jingle(true); const m = Motion.on('reward') && Motion.middle(b); if (m && r.items.length) burst(...m, ['spark', 'confetti'], 40); } if (onPage(top)) again(); }
  async function upgrade(b) {
    if (!free() && S.arc < PREMIUM) return broke({ name: 'Premium Arcadium Pass', price: PREMIUM }); if (!sure(b, 'Confirm Premium')) return; working(b, 'Unlocking…');
    const r = await serverAsk('buy_premium', { free: free() }, () => !S.prem && (free() || S.arc >= PREMIUM)); if (r) { jingle(true); burst(innerWidth / 2, 0, ['confetti', 'coin', 'confetti'], 70, true); } if (onPage(top)) again();
  }
  // The server's list of what was bought and claimed wins over this browser's copy.
  if (!passSynced) { passSynced = true; net.then(async n => { if (!n || !sb || !cloud) return; const s = await rpc('pass_state', {}), extra = s.claims.filter(c => !claims.has(c)); if (asking || (s.premium == S.prem && !extra.length)) return; S.prem = s.premium; S.cl = [...new Set([...S.cl, ...s.claims])]; save(); if (onPage(top)) again(); }).catch(() => { passSynced = false; }); }
}
