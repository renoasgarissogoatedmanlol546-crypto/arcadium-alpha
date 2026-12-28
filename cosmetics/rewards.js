/* Daily rewards, weekly challenges, the X2 weekend, the ARC Market, the Gem Exchange and rewards for finished games.
   The server decides everything (supabase/migrations/*_rewards.sql). This file asks, shows and copies the answer.
   All times are UTC. Loaded before the main script; the functions use its globals only when they are called. */
const { byKey } = Cosmetics, SLOT = 216e5, DAY = 864e5; // a market lasts six hours
let hub = null, hubState = 'wait', skew = 0; // hubState: wait, ok, off (cannot reach the server), missing (rules not installed)
const serverNow = () => Date.now() + skew, endOf = size => (Math.floor(serverNow() / size) + 1) * size;
const span = ms => { const t = Math.max(0, Math.ceil(ms / 1000)), d = t / 86400 | 0, p = n => String(n).padStart(2, '0'); return (d ? d + 'd ' : '') + [t % 86400 / 3600 | 0, (t / 60 | 0) % 60, t % 60].map(p).join(':'); };
const local = t => new Date(t).toLocaleString([], { weekday: 'short', hour: 'numeric', minute: '2-digit' });

/* Saturday 00:00 to Monday 00:00 UTC. The server uses the same rule and does the doubling. */
const weekend = (t = serverNow()) => { const day = new Date(t).getUTCDay(), mid = Math.floor(t / DAY) * DAY, on = day == 0 || day == 6, start = on ? mid - (day == 0 ? DAY : 0) : mid + (6 - day) * DAY; return { on, start, end: start + 2 * DAY }; };
// What the server multiplies right now: the weekend, or an event if that is higher.
const wx = () => +(hub?.config?.settings?.weekend_x ?? 2), bonus = () => { const w = weekend().on ? wx() : 1; return { arc: Math.max(w, +hub?.arc_x || 1), xp: Math.max(w, +hub?.xp_x || 1), gems: w }; };
const bonusName = r => [r.x > 1 && '×' + +r.x + ' ARC', r.xx > 1 && '×' + +r.xx + ' XP'].filter(Boolean).join(' and ');
const limited = () => hub && Math.floor(hub.at / SLOT) == Math.floor(serverNow() / SLOT) ? hub.market.map(k => byKey.get(k)).filter(Boolean) : [];
const gemCount = () => hub ? hub.gems : null;

let hubAsk = null;
function syncHub() {
  return hubAsk = hubAsk || (async () => {
    try { const n = await Promise.race([net, new Promise(r => setTimeout(r, 12000))]); if (!n || !sb || !cloud) throw 0; const t = Wallet.turn, d = await rpc('rewards_state', {}); if (!d?.login) throw { code: 'PGRST202' }; if (t != Wallet.turn) d.gems = Wallet.gems; skew = d.now - Date.now(); hub = { ...d, at: d.now }; hubState = 'ok'; Live.config(d.config); }
    catch (e) { hubState = e?.code == 'PGRST202' ? 'missing' : 'off'; }
    hubAsk = null; hud(); document.dispatchEvent(new Event('hub')); if (hub) Ach.soon(); return hub;
  })();
}
const hubText = () => ({ wait: 'Loading…', off: 'This needs the ARCADIUM server, which cannot be reached right now.', missing: 'This is not switched on yet.' }[hubState]);
// Redraws a page part when new data arrives, for as long as that part is on screen.
const live = (node, draw) => { const f = () => node.isConnected ? draw() : document.removeEventListener('hub', f); document.addEventListener('hub', f); draw(); return node; };
const claimable = () => hubState != 'ok' ? 0 : (hub.login.claimed ? 0 : 1) + hub.weekly.filter(c => !c.claimed && c.have >= c.goal).length;

/* One clock for every countdown, and for the moment a day, a market or the weekend begins or ends. */
let seenDay, seenSlot, seenOn;
function tickHub() {
  const t = serverNow(), w = weekend(t), day = Math.floor(t / DAY), slot = Math.floor(t / SLOT);
  document.querySelectorAll('[data-until]').forEach(e => { const x = span({ day: endOf(DAY), slot: endOf(SLOT), week: weekend(t).end, x2: w.on ? w.end : w.start }[e.dataset.until] - t); if (e.textContent != x) e.textContent = x; });
  const chip = $('#x2'); if (chip) { chip.hidden = !w.on || wx() < 2; const t = 'X' + wx() + ' WEEKEND '; if (chip.firstChild.data != t) chip.firstChild.data = t; }
  if (seenDay !== undefined && (day != seenDay || slot != seenSlot || w.on != seenOn)) { if (w.on && !seenOn) notify('X' + wx() + ' WEEKEND has started. Game, challenge and login rewards are multiplied until Monday 00:00 UTC.', 'reward', { important: true }); syncHub(); }
  seenDay = day; seenSlot = slot; seenOn = w.on;
}

/* ---------- currency and purchase buttons ---------- */
const COIN = '<svg class="cur" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10.5" fill="#c98a1e"/><circle cx="12" cy="11.2" r="9.4" fill="#f6c453"/><circle cx="12" cy="11.2" r="7" fill="none" stroke="#a86f12" stroke-width="1.3"/><path d="M8.6 14.8L12 6.8l3.4 8M9.9 12.2h4.2" fill="none" stroke="#7a4b06" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const GEM = '<svg class="cur" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5h11L22 9.4 12 21.5 2 9.4z" fill="#2f9fd0"/><path d="M6.5 3.5L12 9.4l5.5-5.900z" fill="#a9ecff"/><path d="M2 9.400h7.200L12 21.500z" fill="#57c8ee"/><path d="M22 9.400h-7.200L12 21.500z" fill="#1c78ab"/><path d="M8.8 9.400h6.400L12 21.500z" fill="#7fe0fa"/></svg>';
const PACKI = '<svg class="cur" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5.500l1.4-1.600L8 5.500l1.6-1.6 1.6 1.6 1.6-1.6 1.6 1.600L16 3.900l1.6 1.600L19 3.900v17H5z" fill="#8b95b8"/><path d="M5 8.200h14v9.600H5z" fill="#262b47"/><path d="M12 9.600l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.2-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z" fill="#e6ebff"/></svg>';
const CREST = '<svg class="cur" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7l4.5 4L12 4l4.5 7L21 7l-1.8 11H4.800z" fill="#f0c766"/><path d="M4.8 18h14.400v2.400H4.800z" fill="#b98524"/><circle cx="12" cy="13.4" r="1.8" fill="#6b2a5e"/></svg>';
/* kind: arc, gem, pass, pack, exclusive. price is a number, or a short text such as "free test". */
function buyButton(b, kind, label, price) {
  b.className = 'buy buy-' + kind; b.innerHTML = { gem: GEM, pass: CREST, pack: PACKI }[kind] || COIN; el('span', b, label);
  if (price != null) { const p = el('b', b); if (kind == 'pass' || kind == 'pack') p.innerHTML = COIN; p.append((typeof price == 'number' ? price.toLocaleString() : price) + (typeof price != 'number' ? '' : kind == 'gem' ? ' Gems' : ' ARC')); } return b;
}
// The first press asks, the second one buys.
function sure(b, text = 'Confirm purchase') { if (b.dataset.sure) return true; b.dataset.sure = 1; b.classList.add('sure'); b.querySelector('span').textContent = text; return false; }
const working = (b, text) => { b.disabled = true; b.classList.add('busy'); (b.querySelector('span') || b).textContent = text; };

/* ---------- finished games ---------- */
const startRun = (g, diff) => { if (!cloud || !sb) return null; const run = { id: crypto.randomUUID() }; run.ok = rpc('start_game', { run: run.id, game: g.id, diff }).then(() => true, () => false); return run; };
/* A receipt when the server paid. false: it was not asked or refused, so the page pays the normal single reward. null: unknown, the receipt is fetched later. */
async function gameReward(run, score, won, record) {
  if (!run || !cloud || !await Promise.race([run.ok, new Promise(r => setTimeout(() => r(false), 4000))])) return false;
  for (let i = 0; asking && i < 60; i++) await new Promise(r => setTimeout(r, 100));
  const before = hub && hub.weekly.filter(c => c.have >= c.goal).map(c => c.id), r = await serverAsk('finish_game', { run: run.id, score: Math.min(2e9, score), won, record }, () => true, true);
  if (r) syncHub().then(() => before && hub?.weekly.forEach(c => { if (c.have >= c.goal && !c.claimed && !before.includes(c.id)) notify('Weekly challenge complete: ' + c.title + '. Claim it under Rewards.', 'reward'); })), Live.questNews().catch(() => { });
  return r;
}
const rewardText = r => [r.arc && '+' + r.arc.toLocaleString() + ' ARC', r.xp && '+' + r.xp.toLocaleString() + ' XP', r.gems && '+' + r.gems + (r.gems == 1 ? ' Gem' : ' Gems')].filter(Boolean).join(', ');

/* ---------- X2 banner ---------- */
function x2Banner(to) {
  const w = weekend(), d = el('section', to); d.className = 'x2' + (w.on ? ' on' : ''); d.setAttribute('aria-label', 'X2 weekend'); if (wx() < 2) { d.remove(); return d; } const m = el('div', d, '×' + wx()); m.className = 'x2-mark'; m.setAttribute('aria-hidden', 'true'); const t = el('div', d);
  el('h3', t, w.on ? 'X' + wx() + ' WEEKEND is on' : 'Next X' + wx() + ' WEEKEND'); el('p', t, w.on ? 'Finished games, weekly challenges and login rewards pay ' + wx() + '× ARC and Gems, and games and challenges ' + wx() + '× XP. It is already included in what you receive.' : 'Saturday and Sunday multiply the ARC, Gems and XP from games and weekly challenges, and the ARC and Gems of login rewards.');
  const s = el('small', t, `Starts Saturday 00:00 UTC (${local(w.start)} for you). Ends Monday 00:00 UTC (${local(w.end)} for you).`); s.className = 'sub';
  const c = el('div', d); c.className = 'x2-clock'; el('small', c, w.on ? 'Ends in' : 'Starts in'); el('b', c).dataset.until = 'x2'; return d;
}

/* ---------- rewards page ---------- */
const TIER = { easy: ['Easy', '#5fd08a'], medium: ['Medium', '#5fb0ff'], hard: ['Hard', '#ff8a5c'], special: ['Weekly milestone', '#f0c766'] };
const prize = (to, r, k = 1) => { if (typeof k == 'number') k = { arc: k, gems: k, xp: k }; const p = el('div', to); p.className = 'prize'; const one = (svg, t) => { const s = el('span', p); s.innerHTML = svg; s.append(t); }; if (r.arc) one(COIN, Math.floor(r.arc * k.arc).toLocaleString()); if (r.gems) one(GEM, (r.gems * k.gems).toLocaleString()); if (r.xp) one('', Math.floor(r.xp * k.xp).toLocaleString() + ' XP'); if (r.cosmetic) one('', 'Epic item'); return p; };
let lastWon = null;
function rewards() {
  const app = $('#app'); app.replaceChildren(); el('h2', app, 'Rewards'); const body = el('div', app); syncHub(); setTimeout(() => $('#app h2') && tickHub());
  live(body, () => {
    if (body.querySelector('.busy')) return; body.replaceChildren(); x2Banner(body); if (hubState != 'ok') { el('p', body, hubText()).className = 'notice'; if (hubState == 'off') el('button', body, 'Try again').onclick = syncHub; return; }
    const { login, weekly } = hub, k = bonus(), more = k.arc > 1 || k.xp > 1;
    /* seven days */
    const L = el('section', body); L.className = 'panel login'; const head = el('div', L); head.className = 'rw-head'; el('h3', head, 'Daily login'); const next = el('p', head, login.claimed ? 'Next reward in ' : 'Today’s reward is waiting. The day ends in '); el('b', next).dataset.until = 'day';
    el('p', L, 'Come back seven days in a row. Missing a day starts again at day 1. The day changes at 00:00 UTC.' + (more ? ' Today’s bonus is included below.' : '')).className = 'sub';
    const week = el('ol', L); week.className = 'cal'; login.days.forEach(d => {
      const got = d.step < login.step || (d.step == login.step && login.claimed), today = d.step == login.step && !login.claimed, c = el('li', week); c.className = (got ? 'got' : today ? 'today' : 'next') + (d.step == 7 ? ' final' : ''); el('small', c, 'Day ' + d.step); const art = el('div', c); art.className = 'cal-art'; art.innerHTML = d.step == 7 ? CHEST : d.gems && d.arc ? COIN + GEM : d.gems ? GEM : COIN;
      prize(c, d, today || (got && d.step == login.step) ? k : 1); el('em', c, got ? '✓ Claimed' : today ? 'Ready' : d.step == login.step + 1 && login.claimed ? 'Tomorrow' : 'Upcoming');
    });
    if (login.step == 7 || !login.claimed) { const b = el('button', L, login.claimed ? 'Claimed today' : 'Claim day ' + login.step); b.id = 'claimLogin'; b.className = 'go claim'; b.disabled = login.claimed; b.onclick = () => claimNow(b, 'claim_login', {}, '.cal .today'); }
    if (lastWon) { const i = lastWon, w = el('div', L); w.className = 'won'; w.style.setProperty('--c', RCOL[i.r]); itemArt(w, i, true); const t = el('div', w); el('strong', t, 'You received ' + i.name); tag(t, i); getButton(t, i, () => { lastWon = null; rewards(); }); }
    /* the week */
    const W = el('section', body); W.className = 'panel weekly'; const h = el('div', W); h.className = 'rw-head'; el('h3', h, 'Weekly challenges'); const e = el('p', h, 'New challenges in '); el('b', e).dataset.until = 'week'; el('p', W, 'Progress is counted by the server from the games you finish while signed in. Claim before Monday 00:00 UTC.' + (more ? ' Rewards below include today’s bonus.' : ' Claiming on a weekend multiplies the reward.')).className = 'sub';
    const list = el('div', W); list.className = 'wk'; weekly.forEach(c => { const full = c.have >= c.goal, a = el('article', list), [name, col] = TIER[c.tier]; a.className = c.tier + (c.claimed ? ' got' : full ? ' ready' : ''); a.dataset.id = c.id; a.style.setProperty('--c', col); el('small', a, name).className = 'tierchip'; el('h4', a, c.title); el('p', a, c.detail);
      const m = el('div', a); m.className = 'meter'; m.setAttribute('role', 'progressbar'); m.setAttribute('aria-label', c.title); m.setAttribute('aria-valuemax', c.goal); m.setAttribute('aria-valuenow', c.have); el('i', m).style.width = c.have / c.goal * 100 + '%'; el('small', a, c.have.toLocaleString() + ' of ' + c.goal.toLocaleString()).className = 'count'; const foot = el('footer', a); prize(foot, c, c.claimed ? 1 : k);
      const b = el('button', foot, c.claimed ? '✓ Claimed' : full ? 'Claim' : 'In progress'); b.className = full && !c.claimed ? 'go claim' : ''; b.disabled = c.claimed || !full; b.onclick = () => claimNow(b, 'claim_weekly', { challenge: c.id }, `.wk [data-id=${c.id}]`); });
    /* gems */
    const g = el('section', body); g.className = 'panel gemline'; g.innerHTML = GEM; const t = el('div', g); el('h3', t, hub.gems.toLocaleString() + ' Gems'); el('p', t, 'Earn Gems from login days, weekly challenges and full-score games (up to ten games a day). Trade them for Legendary cosmetics.'); el('button', g, 'Open the Gem Exchange').onclick = () => { shopTab = 'gems'; visit(shop, 'shop'); }; tickHub();
  });
}
const CHEST = '<svg viewBox="0 0 64 54" aria-hidden="true"><path d="M6 24Q6 6 22 6H42Q58 6 58 24Z" fill="#8a4fd0" stroke="#120c28" stroke-width="3"/><path d="M6 24H58V48H6Z" fill="#5b2fa0" stroke="#120c28" stroke-width="3"/><path d="M16 7V48M48 7V48" stroke="#f0c766" stroke-width="5"/><path d="M6 24H58" stroke="#120c28" stroke-width="3"/><path d="M26 19H38V33Q32 38 26 33Z" fill="#f0c766" stroke="#120c28" stroke-width="2.6"/><circle cx="32" cy="26" r="2.6" fill="#120c28"/></svg>';
async function claimNow(b, fn, args, spot) {
  working(b, 'Claiming…'); const r = await serverAsk(fn, args); b.classList.remove('busy');
  if (r) { publish(); jingle(true); lastWon = r.items?.length ? byKey.get(r.items[0]) : fn == 'claim_login' ? null : lastWon; const card = $(spot); card?.classList.add('stamp'); const m = Motion.on('reward') && Motion.middle(b); if (m) { Motion.coins(b, '#lv button', 16); burst(...m, ['spark', 'confetti'], r.step == 7 || r.challenge == 'milestone' ? 70 : 26); } const rest = rewardText({ ...r, arc: 0 }); if (rest) toast(rest + (bonusName(r) ? ' (' + bonusName(r) + ' included)' : '')); /* the ARC has its own notice */ if (!Motion.quiet('reward')) await new Promise(ok => setTimeout(ok, 750)); }
  await syncHub();
}

/* ---------- ARC Market and Gem Exchange ---------- */
let shopTab = 'arc';
function shop() {
  const app = $('#app'); app.replaceChildren(); el('h2', app, shopTab == 'arc' ? 'ARC Market' : 'Gem Exchange'); const tabs = el('p', app); [['arc', 'ARC Market'], ['gems', 'Gem Exchange']].forEach(([k, n]) => { const b = el('button', tabs, n); if (k == shopTab) b.className = 'go'; b.onclick = () => { shopTab = k; Motion.fresh(); shop(); }; }); Motion.tabs(tabs, tabs.querySelector('.go'), 'shop');
  const body = el('div', app); if (hubState != 'ok' || !limited().length) syncHub();
  live(body, () => {
    if (body.querySelector('.busy,.sure')) return; body.replaceChildren(); el('p', body, shopTab == 'arc' ? 'Balance: ' + S.arc.toLocaleString() + ' ARC' : 'Balance: ' + (gemCount() ?? 0).toLocaleString() + ' Gems'); if (hubState != 'ok') { el('p', body, hubText()).className = 'notice'; if (hubState == 'off') el('button', body, 'Try again').onclick = syncHub; return; }
    if (shopTab == 'gems') {
      el('p', body, 'Every Legendary that is not a pass reward, and everything else that can be bought with Gems right now. Gems are earned by playing; they are not sold for money.').className = 'sub'; const g = el('div', body); g.className = 'closet wide'; [...WEAR, ...Cosmetics.extras].filter(i => prices(i).gem || (i.gems && i.r == 4 && hasIt(i))).sort((a, b) => a.gems - b.gems || a.r - b.r).forEach(i => { const c = el('article', g); c.className = 'item' + (hasIt(i) ? ' have' : ''); c.style.setProperty('--c', RCOL[i.r]); itemArt(c, i); el('strong', c, i.name); tag(c, i); el('small', c, CATS[rackOf(i)] + (i.market == 'legend_moving' ? ', animated' : '')); getButton(c, i, shop); }); return;
    }
    const c = el('h3', body, 'New items in '); c.className = 'timer'; el('b', c).dataset.until = 'slot'; el('p', body, 'The server picks new items every six hours: 00:00, 06:00, 12:00 and 18:00 UTC. At least 15 cosmetics each time, the same for everyone. You keep what you buy.').className = 'sub';
    if (weekendOff()) { const s = el('div', body), t = el('div', s); s.className = 'wk-sale'; el('b', s, '−' + weekendOff() + '%').className = 'wk-pct'; s.prepend(s.lastChild); el('strong', t, 'Weekend sale'); el('p', t, 'Everything in this market costs ' + weekendOff() + '% less until Monday 00:00 UTC, in ARC and in Gems. The usual price is crossed out.'); el('b', s).dataset.until = 'x2'; }
    buyAll(body);
    const grid = el('div', body); grid.className = 'grid market'; limited().forEach(i => offer(grid, i, shop));
    el('small', body, 'Chance per refresh: a Legendary 20%, of which an animated Legendary 10%. An ARCADIUM item 1%. These are market chances, not pack chances.').className = 'sub';
    const old = el('details', body); el('summary', old, 'Earlier markets'); old.ontoggle = async () => { if (!old.open || old.children.length > 1) return; const p = el('p', old, 'Loading…'); try { const { data, error } = await sb.from('market_refreshes').select('slot,items').order('slot', { ascending: false }).range(1, 8); if (error) throw error; p.remove(); data.forEach(m => el('p', old, new Date(m.slot * SLOT).toISOString().slice(0, 16).replace('T', ' ') + ' UTC: ' + m.items.map(nameOf).join(', '))); if (!data.length) el('p', old, 'This is the first one.'); } catch (e) { p.textContent = 'Could not load the list.'; } };
    const hist = el('details', body); el('summary', hist, 'Transaction history'); S.log.forEach(l => el('p', hist, `${l[0]}: ${l[1]}, ${l[2] > 0 ? '+' : ''}${(+l[2] || 0).toLocaleString()} ARC (balance ${(+l[3] || 0).toLocaleString()})`)); tickHub();
  });
}
// Everything in the market that is not owned yet, in one purchase. The server refuses it if the total is not the one shown here.
function buyAll(to) {
  const left = limited().filter(i => !hasIt(i) && prices(i).arc); if (!limited().length) return; const cost = left.reduce((n, i) => n + costOf(i), 0), was = left.reduce((n, i) => n + (prices(i).arc[1] || costOf(i)), 0), other = left.filter(i => !fits(i)).length, d = el('div', to), t = el('div', d); d.className = 'buy-all';
  el('strong', t, left.length ? (left.length == 1 ? '1 item' : left.length + ' items') + ' you do not own yet' : 'You own everything in this market'); el('p', t, left.length ? 'Buy them all at once, for the sum of their prices.' + (other ? ' ' + other + (other == 1 ? ' is' : ' are') + ' for ' + (bodyOf(S.wear) == 'male' ? 'female' : 'male') + ' characters.' : '') : 'New items come with the next refresh.').className = 'sub'; if (!left.length) return;
  const b = buyButton(el('button', d), 'arc', 'Buy all', free() ? 'free test' : cost), old = !free() && was > cost && Object.assign(document.createElement('s'), { textContent: was.toLocaleString() }), short = () => { broke({ name: 'Buying everything', price: cost }); return false; }; if (old) b.lastChild.prepend(old, ' ');
  b.onclick = async () => {
    if (!free() && S.arc < cost) return short(); if (!sure(b, 'Confirm: buy ' + left.length)) return;
    const mark = $('#app').firstElementChild; working(b, 'Buying…'); const r = await serverAsk('buy_market', { cost, free: free() }, () => free() || S.arc >= cost || short()); b.classList.remove('busy', 'sure');
    if (r) { publish(); jingle(true); burst(...(Motion.middle(b) || center('#app')), ['spark', 'confetti'], 60); } else await syncHub(); if (onPage(mark)) shop();
  };
}
/* ---------- on the home page ---------- */
function homeHub(to) {
  const box = document.createElement('div'); box.className = 'homehub'; to.prepend(box); live(box, () => {
    box.replaceChildren(); Live.banner(box); x2Banner(box); if (hubState != 'ok') return; const row = el('div', box); row.className = 'hubrow'; const card = (title, text, go, hot) => { const b = el('button', row); b.className = hot ? 'hot' : ''; el('strong', b, title); el('small', b, text); b.onclick = go; }, to = () => visit(rewards, 'rewards'), done = hub.weekly.filter(c => c.have >= c.goal).length, ready = hub.weekly.filter(c => c.have >= c.goal && !c.claimed).length;
    card(hub.login.claimed ? 'Daily login claimed' : 'Daily login: day ' + hub.login.step, hub.login.claimed ? 'Come back tomorrow for the next one' : 'Your reward is waiting', to, !hub.login.claimed); card('Weekly challenges: ' + done + ' of 7', ready ? ready + ' ready to claim' : 'New ones every Monday', to, ready); const top = [...limited()].sort((a, b) => b.r - a.r)[0]; if (top) card('In the market: ' + top.name, RAR[top.r] + ', ' + Object.entries(prices(top)).map(([k, [n]]) => n.toLocaleString() + ' ' + CUR[k].name).join(' or ') + (weekendOff() ? ', −' + weekendOff() + '% this weekend' : ''), () => { shopTab = 'arc'; visit(shop, 'shop'); }, top.r > 3); tickHub();
  });
}
