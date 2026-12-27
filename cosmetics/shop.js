/* Pictures of cosmetics, the closet pages, and everything that asks the server for something: purchases, packs, pass claims.
   Loaded before the main script. The functions use its globals (S, el, toast ...) only when they are called. */
const SLOTS = { skin: 'Skin', hair: 'Hairstyles', hc: 'Hair colors', top: 'Outfits', hat: 'Headwear', eyes: 'Eyewear', makeup: 'Makeup', beard: 'Beards', ear: 'Earrings', pants: 'Pants', shoes: 'Shoes', back: 'Back accessories', bg: 'Backgrounds', aura: 'Auras', pet: 'Pets' }, CATS = { ...SLOTS, av: 'Avatars', title: 'Titles' };
let { PREMIUM } = Cosmetics; const { PACKS, PCATS } = Cosmetics, WEAR = Cosmetics.items, isNone = i => i.name == 'None' && i.price === 0;
/* Makeup is for female characters and beards are for male ones. Both stay in the save, so switching back brings the old look back. */
const BODY = { makeup: 'female', beard: 'male' }, bodyOf = w => w?.body == 'female' ? 'female' : 'male', fits = i => !BODY[i.slot] || BODY[i.slot] == bodyOf(S.wear);
// Each body starts with its own free hairstyle.
const withBody = (w, b) => { w = { ...w, body: b }; if (b == 'female' && (w.hair || 'short') == 'short') w.hair = 'waves'; if (b == 'male' && w.hair == 'waves') w.hair = 'short'; return w; }, setBody = b => S.wear = withBody(S.wear, b);

/* ---------- pictures ---------- */
// What to wear in the picture of one item: nothing that hides it or distracts from it.
function tileLook(i) {
  const w = BODY[i.slot] ? withBody(S.wear, BODY[i.slot]) : { ...S.wear }; for (const k of ['aura', 'pet', 'back', 'makeup', 'beard', 'ear']) if (k != i.slot) delete w[k];
  if (i.slot != 'top' && worn(w, 'top').full) delete w.top;
  if (['hair', 'hc', 'eyes', 'makeup', 'beard', 'ear'].includes(i.slot)) delete w.hat; if (BODY[i.slot]) delete w.eyes; if (i.slot == 'hc') w.hair = 'long'; if (i.slot == 'hat') delete w.eyes; w[i.slot] = i.id; return w;
}
// Putting something on. A full outfit has its own legs and shoes, so other pants or shoes take it off.
const wearItem = (w, i) => { w = { ...w, [i.slot]: i.id }; if ((i.slot == 'pants' || i.slot == 'shoes') && worn(w, 'top').full) delete w.top; return w; };
const wearing = i => { const w = wearItem(BODY[i.slot] ? withBody(S.wear, BODY[i.slot]) : S.wear, i); if (['hair', 'hc', 'makeup', 'beard', 'ear'].includes(i.slot)) delete w.hat; if (BODY[i.slot]) delete w.eyes; return w; };
// Pictures are drawn when they come near the screen, a few in each frame, and dropped when they are far away.
// A paused animation still gives every moving part its own layer, and sorting thousands of layers cost half of each frame. So the pose of each part is written down, and resting pictures have no animation at all (.posed in cosmetics.css). A posed drawing is kept, so it is worked out once.
const poses = new Map(), due = new Set(), RESTS = '.closet,.rank,.pt-tile'; let drawing = 0;
function pose(pics) {
  const now = []; for (const b of pics) for (const a of b.getAnimations({ subtree: true })) { const t = a.effect?.target; if (!t || a.effect.pseudoElement) continue; const c = getComputedStyle(t); for (const k of Object.keys(a.effect.getKeyframes()[0] || {})) if (!['offset', 'computedOffset', 'easing', 'composite'].includes(k)) now.push([t, k, c[k]]); }
  for (const [t, k, v] of now) t.style[k] = v; for (const b of pics) { poses.set(b.key, b.innerHTML); b.classList.add('posed'); }
}
function drawDue() {
  drawing = 0; const end = performance.now() + 5, made = [];
  for (const b of due) { due.delete(b); if (!b.isConnected || (b.firstChild && b.classList.contains('posed'))) continue; const rests = !Motion.still() && b.closest(RESTS), kept = rests && poses.get(b.key); if (kept) { b.classList.add('posed'); b.innerHTML = kept; } else { if (!b.firstChild) b.innerHTML = b.draw(); if (rests) made.push(b); } if (performance.now() > end) break; }
  if (made.length) pose(made); if (due.size) drawing = requestAnimationFrame(drawDue);
}
const picWatch = new IntersectionObserver(list => { for (const e of list) { const b = e.target; if (!b.isConnected) { picWatch.unobserve(b); due.delete(b); } else if (e.isIntersecting) due.add(b); else { due.delete(b); b.replaceChildren(); b.classList.remove('posed'); } } if (due.size && !drawing) drawing = requestAnimationFrame(drawDue); }, { rootMargin: '700px' });
function picture(to, look, view, now) { const b = el('span', to); b.className = 'pic'; b.key = view + JSON.stringify(look); b.draw = () => Cosmetics.hero(look, view); if (now) b.innerHTML = b.draw(); picWatch.observe(b); return b; }
function plaque(i) { return i.kind == 'av' ? `<svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="84" fill="#1b1440" stroke="${RCOL[i.r]}" stroke-width="9"/><circle cx="100" cy="100" r="70" fill="none" stroke="#ffffff40" stroke-width="3" stroke-dasharray="8 7"/><text x="100" y="132" font-size="88" text-anchor="middle">${i.id}</text></svg>` : `<svg viewBox="0 0 200 200" aria-hidden="true"><path d="M8 72H40V146H8L22 109ZM192 72H160V146H192L178 109Z" fill="${RCOL[i.r]}" stroke="#120c28" stroke-width="4"/><rect x="24" y="60" width="152" height="74" rx="10" fill="#1b1440" stroke="${RCOL[i.r]}" stroke-width="6"/><text x="100" y="104" font-size="${Math.min(24, 230 / i.id.length)}" font-weight="700" font-family="Sora,sans-serif" fill="#fff" text-anchor="middle">${i.id}</text></svg>`; }
function itemArt(to, i, now) { const d = el('div', to); d.className = 'art'; if (i.slot) picture(d, tileLook(i), i.full ? 'full' : i.slot, now); else { const p = el('span', d); p.className = 'pic flat'; p.innerHTML = plaque(i); } return d; }
// The character as layers at real depths. It turns by itself; drag it or use the arrow keys to turn it.
function stage3d(to, look) {
  const s = el('div', to); s.className = 'stand' + (Motion.still() ? ' still' : ''); s.tabIndex = 0; s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Your character in 3D. Drag or use the arrow keys to turn it.'); s.innerHTML = Cosmetics.layers(look);
  let id, x, y, ry = 0, timer; const turn = (a, b) => { ry = Math.max(-55, Math.min(55, a)); s.style.setProperty('--ry', ry + 'deg'); s.style.setProperty('--rx', Math.max(-25, Math.min(25, b)) + 'deg'); }, back = () => { s.classList.replace('held', 'back'); turn(0, 0); timer = setTimeout(() => s.classList.remove('back'), 700); }, hold = () => { clearTimeout(timer); s.classList.remove('back'); s.classList.add('held'); };
  s.onpointerdown = e => { if (e.button) return; id = e.pointerId; x = e.clientX; y = e.clientY; s.setPointerCapture(id); hold(); }; s.onpointermove = e => { if (e.pointerId === id) turn((e.clientX - x) * .5, (y - e.clientY) * .25); }; s.onpointerup = s.onpointercancel = () => { if (id !== undefined) { id = undefined; back(); } };
  s.onkeydown = e => { const d = { ArrowLeft: -15, ArrowRight: 15 }[e.key]; if (d) { e.preventDefault(); hold(); turn(ry + d, 0); } }; s.onblur = () => s.classList.contains('held') && back(); return s;
}

/* ---------- where an item comes from ---------- */
const costOf = i => Live.price(i) ?? i.cost ?? i.price, hasIt = i => i.price === 0 || ownsIt(i), isOn = i => i.slot ? fits(i) && worn(S.wear, i.slot).id == i.id : S[i.kind] == i.id;
const howTo = i => Live.price(i) ? 'In the event now for ' + costOf(i).toLocaleString() + ' ARC' : i.off ? 'Not available right now' : i.bp ? 'Free pass, level ' + i.bp : i.prem ? 'Premium pass, level ' + i.prem : i.price > 0 ? i.price.toLocaleString() + ' ARC' : i.price === 0 ? 'Free' : (i.pack ? RAR[i.r] + ' Packs, or the ARC Market for ' : 'ARC Market, ') + i.cost.toLocaleString() + ' ARC' + (i.gems ? ', or ' + i.gems + ' Gems' : '');
const onSale = i => Live.price(i) || (!i.off && (i.price > 0 || limited().includes(i))) ? i : null;
// The button that gets you an item: equip, buy, or go to the page where it can be won.
function getButton(to, i, again) {
  const sale = !hasIt(i) && onSale(i), b = el('button', to, isOn(i) ? 'Equipped' : hasIt(i) ? (fits(i) ? 'Equip' : 'Switch to ' + BODY[i.slot] + ' and equip') : i.bp || i.prem ? 'See it in the Arcadium Pass' : i.pack ? 'Go to ' + RAR[i.r] + ' Packs' : 'Not in the market right now');
  if (sale) buyButton(b, i.r == 5 ? 'exclusive' : 'arc', 'Buy', costOf(i)); else b.className = 'go'; b.disabled = isOn(i) || !(hasIt(i) || sale || i.bp || i.prem || i.pack);
  b.onclick = () => {
    if (hasIt(i)) return equip(i, again); if (!sale) return i.pack ? (packTab = Cosmetics.packCat(i), packRar = i.r, visit(packs, 'packs')) : visit(() => pass(0, i.bp ? 'free' : 'premium', i.bp || i.prem), 'pass');
    if (!free() && S.arc < costOf(sale)) return broke({ name: i.name, price: costOf(sale) }); if (sure(b)) buy(i, costOf(sale), again, b);
  }; if (i.gems && !i.off && !hasIt(i)) gemButton(to, i, again); return b;
}

/* ---------- character page ---------- */
let lastLook = '';
function character(slot = 'top', tryId) {
  if (BODY[slot] && BODY[slot] != bodyOf(S.wear)) { slot = 'top'; tryId = null; }
  const app = $('#app'); app.replaceChildren(); el('h2', app, 'My character'); const wrap = el('div', app); wrap.className = 'studio';
  const left = el('div', wrap), right = el('div', wrap), look = { ...S.wear }; if (tryId) look[slot] = tryId; const pick = el('p', left), doll = stage3d(left, look), key = JSON.stringify(look); if (lastLook && lastLook != key) Motion.spring(doll, {}, 'release', { kick: { sx: 3, sy: -3 } }); lastLook = key;
  pick.className = 'bodies'; pick.setAttribute('role', 'group'); pick.setAttribute('aria-label', 'Character body'); ['male', 'female'].forEach(b => { const on = bodyOf(S.wear) == b, x = el('button', pick, b == 'male' ? 'Male' : 'Female'); if (on) x.className = 'go'; x.setAttribute('aria-pressed', on); x.onclick = () => { if (on) return; setBody(b); save(); publish(); Motion.fresh(); character(slot); $('.bodies .go')?.focus({ preventScroll: true }); }; }); Motion.tabs(pick, pick.querySelector('.go'), 'body');
  el('h3', left, S.name + (S.title ? ', ' + S.title : '')); el('p', left, S.arc.toLocaleString() + ' ARC credits'); const i = tryId && Cosmetics.index.get(slot + ':' + tryId);
  if (i) { el('p', left, 'Trying on: ' + i.name); getButton(left, i, () => character(slot)); }
  const tabs = el('p', right); Object.entries(SLOTS).filter(([k]) => fits({ slot: k })).forEach(([k, n]) => { const b = el('button', tabs, n); if (k == slot) b.className = 'go'; b.onclick = () => { Motion.fresh(); character(k); }; }); Motion.tabs(tabs, tabs.querySelector('.go'), 'character');
  const grid = el('div', right); grid.className = 'closet'; WEAR.filter(i => i.slot == slot).forEach((i, n) => {
    const on = worn(S.wear, slot).id == i.id, b = el('button', grid); b.className = tryId == i.id || (!tryId && on) ? 'sel' : ''; picture(b, tileLook(i), i.full ? 'full' : slot, n < 18); el('strong', b, i.name); if (!isNone(i)) tag(b, i); el('small', b, on ? 'Wearing' : hasIt(i) ? 'Owned' : '🔒 ' + howTo(i));
    b.onclick = () => hasIt(i) ? equip(i, () => character(slot)) : character(slot, i.id);
  });
}

/* ---------- collection page ---------- */
let cf = { cat: 'all', rar: 'all', sort: 'cat', set: 'all' }, lastSel;
const setItems = k => WEAR.filter(i => i.set == k), setLook = k => { const w = { body: S.wear.body, skin: S.wear.skin, hair: S.wear.hair, hc: S.wear.hc }; setItems(k).forEach(i => w[i.slot] = i.id); return w; };
function cosmetics(sel) {
  const app = $('#app'); app.replaceChildren(); el('h2', app, 'Cosmetics collection'); const all = [...WEAR.filter(i => !isNone(i)), ...Cosmetics.extras], cat = i => i.slot || i.kind, key = i => cat(i) + ':' + i.id, { SETS } = Cosmetics, toPreview = () => $('.preview')?.scrollIntoView?.({ block: 'nearest' });
  el('p', app, all.filter(hasIt).length + ' of ' + all.length + ' owned. ' + S.arc.toLocaleString() + ' ARC');
  const mk = el('p', app); mk.className = 'sub'; live(mk, () => { const top = [...limited()].sort((a, b) => b.r - a.r); mk.textContent = top.length ? 'In the ARC Market now: ' + top.map(i => i.name).join(', ') + '.' : ''; });
  el('h3', app, 'Collections'); el('p', app, 'Pieces that were designed together. Each one can also be worn on its own.').className = 'sub'; const sets = el('div', app); sets.className = 'closet sets';
  Object.entries(SETS).forEach(([k, [name]]) => { const list = setItems(k), c = el('button', sets), top = Math.max(...list.map(i => i.r)); c.className = 'item' + (cf.set == k ? ' sel' : ''); c.style.setProperty('--c', RCOL[top]); picture(c, setLook(k)); el('strong', c, name); el('small', c, list.filter(hasIt).length + ' of ' + list.length + ' owned'); c.onclick = () => { cf = { cat: 'all', rar: 'all', sort: 'cat', set: cf.set == k ? 'all' : k }; cosmetics(); toPreview(); }; });
  const bar = el('p', app), i = sel && all.find(x => key(x) == sel); [['cat', [['all', 'All categories'], ...Object.entries(CATS)]], ['rar', [['all', 'All rarities'], ...RAR.map((r, i) => [i, r])]], ['set', [['all', 'All collections'], ...Object.entries(SETS).map(([k, s]) => [k, s[0]])]], ['sort', [['cat', 'Sort by category'], ['rar', 'Sort by rarity']]]].forEach(([k, opts]) => { const m = el('select', bar); m.setAttribute('aria-label', opts[0][1]); opts.forEach(([v, t]) => el('option', m, t).value = v); m.value = cf[k]; m.onchange = () => { cf[k] = m.value; Motion.fresh(); cosmetics(); }; });
  if (i || cf.set != 'all') {
    const p = el('div', app); p.className = 'panel banner preview'; stage3d(p, i ? (i.slot ? wearing(i) : S.wear) : setLook(cf.set)); if (sel != lastSel) Motion.pop(p); const info = el('div', p);
    if (i) { el('h3', info, i.name); tag(info, i); el('p', info, CATS[cat(i)] + (BODY[i.slot] ? ' for ' + BODY[i.slot] + ' characters' : '') + (i.set ? ', ' + SETS[i.set][0] + ' collection' : '') + (i.full ? '. Full outfit: it includes its own legs and shoes' : '') + (Cosmetics.EXCLUSIVE.includes(i.set) ? '. Premium Arcadium Pass exclusive' : '') + '. ' + (isOn(i) ? 'Equipped' : hasIt(i) ? 'Owned' : howTo(i)) + '.'); getButton(info, i, () => cosmetics(sel)); el('button', info, 'Close preview').onclick = () => cosmetics(); }
    else { const mine = setItems(cf.set).filter(hasIt), b = el('button', info, 'Wear the ' + mine.length + ' I own'); info.prepend(b); const [name, text] = SETS[cf.set]; b.before(Object.assign(document.createElement('h3'), { textContent: name }), Object.assign(document.createElement('p'), { textContent: text })); b.className = 'go'; b.disabled = !mine.length; b.onclick = () => { let w = S.wear; mine.forEach(i => w = wearItem(w, i)); S.wear = w; save(); publish(); beep(600); cosmetics(); }; el('button', info, 'Show everything').onclick = () => { cf.set = 'all'; cosmetics(); }; }
  }
  lastSel = sel; const list = all.filter(x => (cf.cat == 'all' || cat(x) == cf.cat) && (cf.rar == 'all' || x.r == cf.rar) && (cf.set == 'all' || x.set == cf.set)), order = Object.keys(CATS); list.sort((a, b) => cf.sort == 'rar' ? b.r - a.r : order.indexOf(cat(a)) - order.indexOf(cat(b)));
  const grid = el('div', app); grid.className = 'closet'; let last; list.forEach(x => { if (cf.sort == 'cat' && last != cat(x)) el('h3', grid, CATS[last = cat(x)]).className = 'cat'; const c = el('button', grid); c.className = 'item r' + x.r + (hasIt(x) ? ' have' : ' locked') + (isOn(x) ? ' sel' : ''); c.style.setProperty('--c', RCOL[x.r]); itemArt(c, x); el('strong', c, x.name); tag(c, x); el('small', c, isOn(x) ? '★ Equipped' : hasIt(x) ? '✓ Owned' : '🔒 ' + howTo(x)); c.onclick = () => { cosmetics(key(x)); toPreview(); }; }); if (!list.length) el('p', app, 'Nothing matches those filters.');
}

/* ---------- asking the server ----------
   The server checks the request, charges the save, picks rewards and writes a receipt (supabase/migrations/*_server_shop.sql).
   This page only asks, then copies the receipt into its own save. The request id is stored until the answer arrives,
   so a lost connection can never charge twice or lose a reward. */
let packHold = false, asking = false; const ASK = 'arcadium.ask', OFF = 'You were not charged.';
const openAsk = () => { try { const a = JSON.parse(localStorage.getItem(ASK)); return a && a.uid == S.uid ? a : null; } catch (e) { return null; } }, askDone = () => localStorage.removeItem(ASK);
const SAY = { 'not enough ARC': 'You do not have enough ARC for this.', 'nothing left': 'You already own every item in this pack.', 'pack waiting': 'A pack you opened on another device is waiting. Reload the page to see it.', 'already owned': 'You already own this item. Reload the page to see it.', 'already premium': 'You already own the Premium Arcadium Pass. Reload the page to see it.', 'not in the market now': 'That item has just left the market.', 'not enough gems': 'You do not have enough Gems for this.', 'already claimed': 'You already claimed this reward.', 'not finished': 'This challenge is not finished yet.', 'not this week': 'This challenge belongs to another week.', 'nothing to claim': 'There is nothing to claim here yet.', 'level not reached': 'You have not reached that level yet.', 'premium needed': 'That reward needs the Premium Arcadium Pass.', 'nothing to sell': 'That item was already kept or sold.',
  'not for sale': 'That item is not for sale right now.', 'no such player': 'No player found with that username or friend code.', 'that is you': 'That is your own account.', 'already friends': 'You are already friends.', 'already asked': 'You already sent this player a request.', 'too many': 'That is more than the limit allows.', 'takes no requests': 'This player is not taking friend requests.', 'no such request': 'That request is no longer there.', 'friends only': 'You can only do this with an accepted friend.',
  'slow down': 'That was a lot in a short time. Wait a moment and try again.', 'odd message': 'Messages can have up to 500 characters.', 'no such message': 'That message is no longer there.', 'odd username': 'Use 3 to 16 letters, numbers or underscores.', 'username taken': 'That username is taken or reserved.', 'name taken': 'Someone already uses that name, or it is reserved. Choose another one.', 'odd name': 'Use 1 to 16 characters.', 'say why': 'Write a reason first.', 'say more': 'Tell us what happened, in at least 10 characters.', 'odd chat': 'Match messages can have up to 200 characters.', 'not in this match': 'Only the players of this match can do this.', 'you know the word': 'You know the word, so you can chat again after this round.', 'account suspended': 'This account is suspended.', 'signed out': 'This session was signed out. Sign in again.', 'not allowed for you': 'This has been switched off for your account.', 'not allowed': 'You do not have access to this.',
  'already trading': 'You already have an open trade with this player.', 'cannot trade': 'This player cannot trade right now.', 'offer changed': 'The offer has just changed. Check it again.', 'not accepted yet': 'Both players must accept first.', 'empty trade': 'Add at least one item first.', 'trade is over': 'This trade is already closed.', 'no such trade': 'This trade is already closed.', 'cannot be gifted': 'That item is bound to an account and cannot be gifted.', 'they own it': 'Your friend already has this, or has it waiting as a gift.', 'they own part of it': 'Your friend already owns part of this bundle.', 'already opened': 'This gift was already opened.',
  'event is over': 'This event is not running.', 'odd amount': 'One of those numbers is outside the allowed range.', 'odd date': 'Choose an end date in the future.', 'odd event': 'Check the name, the dates and the pictures of the event.', 'odd items': 'One of those items cannot be sold in an event.', 'odd pack': 'The event pack needs a name, a price and items that can be sold.', 'odd challenge': 'One of the challenges is not filled in correctly.', 'no save': 'This player has not saved any progress yet.', 'not owned': 'The player does not own that item.', 'they have it': 'This player already has one of these things. Take it out and send again.', 'empty gift': 'Put something in the gift first.', 'no such item': 'The server does not know one of these items.' };
Object.assign(SAY, { 'not allowed': 'You are not allowed to do this.', 'not allowed for you': 'This is switched off for your account right now. See Your record under Report.', 'account suspended': 'This account is suspended.', 'need evidence': 'Add a screenshot, or say in at least 10 characters why you cannot.', 'odd picture': 'One of the pictures cannot be used. Try a JPG or PNG.', 'too many pictures': 'That is more pictures than allowed. A report can have 6 in total.', 'no room for pictures': 'Pictures cannot be stored right now. Describe what happened instead.', 'no such report': 'This report is closed, or nothing was asked.', 'no such penalty': 'This is no longer on your record.', 'no such appeal': 'This appeal is not waiting for an answer.', 'already over': 'This is already over.', 'already appealed': 'You already appealed this.', 'say more about it': 'Explain it in at least 20 characters.', 'already decided': 'This was already decided. Reload the list.', 'already lifted': 'This was already lifted.', 'not closed': 'This report is still open.', 'claim it first': 'Take this report first.', 'too long': 'That is longer than the owner allows moderators.', 'odd role': 'Check the level, the permissions and the player.', 'account barred': 'This account is suspended or banned.' });
const explain = e => SAY[e?.message] || (/^(not owned|cannot be traded|keep the pack first|they own it): /.test(e?.message) ? nameOf(e.message.split(': ')[1]) + ({ n: ' is no longer owned by the one who offered it.', c: ' is bound to an account and cannot be traded.', k: ' is still in an open pack. Keep it first.', t: ' is already owned by the other player.' })[e.message[0]] : e?.code == 'PGRST202' ? 'This is not switched on yet.' : e?.code ? 'The server refused this.' : 'The server could not be reached. Check your connection.');
async function rpc(name, args, ms = 12000) { const { data, error } = await Promise.race([sb.rpc(name, args), new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]); if (error) throw error; return data; }
const freshSave = () => { try { const d = JSON.parse(localStorage.getItem(KEY)); if (d) { S.arc = d.arc ?? S.arc; S.own = d.own || S.own; S.log = d.log || S.log; S.pend = d.pend || {}; S.cl = d.cl || S.cl; S.prem = d.prem ?? S.prem; S.rcp = d.rcp || S.rcp; S.xp = d.xp ?? S.xp; } } catch (e) { } }, packLock = run => navigator.locks ? navigator.locks.request('arcadium-pack', run) : run();
const nameOf = k => (WEAR.find(i => 'w:' + i.id == k) || [...Cosmetics.extras, ...CARS, ...BIKES].find(i => i.id == k))?.name || k;
// Applying the same receipt twice changes nothing.
const applyReceipt = r => {
  askDone(); const spend = n => S.arc = Math.max(0, S.arc - n);
  if (r.kind == 'buy' && !S.own.includes(r.item)) { spend(r.price); S.own = [...S.own, r.item]; log('Bought ' + nameOf(r.item), -r.price); }
  if (r.kind == 'premium' && !S.prem) { spend(r.price); S.prem = true; log('Bought Premium Arcadium Pass', -r.price); }
  if (r.kind == 'pack' && S.pend.id != r.id && !S.own.includes('w:' + r.item)) { spend(r.price); S.own = [...S.own, 'w:' + r.item]; S.pend = { id: r.id, item: r.item, cat: r.cat, paid: r.price > 0, sell: r.sell }; log(RAR[r.rarity] + ' Pack (' + r.cat + '): ' + nameOf('w:' + r.item) + ' #' + r.id.slice(0, 8), -r.price); }
  if (r.kind == 'sell' && S.pend.id == r.pack) { S.own = S.own.filter(x => x != r.item); for (const k in S.wear) if ('w:' + S.wear[k] == r.item) { S.wear = { ...S.wear }; delete S.wear[k]; } S.arc += r.arc; S.pend = {}; log('Sold ' + nameOf(r.item) + ' #' + r.pack.slice(0, 8), r.arc); }
  if (r.kind == 'claim') { const have = new Set(S.cl), fresh = r.claims.filter(c => !have.has(c)), things = r.items.filter(i => !S.own.includes(i)); S.own = [...S.own, ...things]; if (fresh.length) { S.cl = [...S.cl, ...fresh]; pay(r.arc, 'Arcadium Pass rewards'); } if (things.length) notify(things.length == 1 ? nameOf(things[0]) + ' unlocked from the Arcadium Pass' : things.length + ' rewards unlocked from the Arcadium Pass', 'cosmetic'); }
  // Rewards: the list of applied receipts is in the save, because the same reward can be given many times.
  if ('wallet' in r) { if (hub) hub.gems = r.wallet; if (!S.rcp.includes(r.id)) { S.rcp = [...S.rcp, r.id].slice(-20); S.own = [...S.own, ...r.items.filter(i => !S.own.includes(i))]; const l = level(); S.xp += r.xp; if (r.arc) pay(r.arc, { game: G.find(g => g.id == r.why)?.name + ' run', weekly: 'Weekly challenge: ' + r.why, login: 'Daily login, ' + r.why.toLowerCase(), event: 'Event challenge: ' + r.why }[r.kind] + (r.x > 1 ? ' (' + bonusName(r) + ')' : '')); if (level() > l) toast('Level ' + level() + '!'); if (r.kind == 'gems') log('Gem Exchange: ' + nameOf(r.items[0]), 0); } }
  if (['achievement', 'gift', 'gift_open'].includes(r.kind) && !S.rcp.includes(r.id)) {
    S.rcp = [...S.rcp, r.id].slice(-20); if (r.kind == 'achievement') pay(r.arc, r.prize ? 'All achievements completed' : r.names.length == 1 ? 'Achievement: ' + r.names[0] : r.names.length + ' achievements');
    if (r.kind == 'gift') { spend(r.price); log('Bought a gift for a friend', -r.price); }
    if (r.kind == 'gift_open') { S.own = [...S.own, ...r.items.filter(i => !S.own.includes(i))]; if (r.premium) S.prem = true; if (r.arc) { S.arc += r.arc; log('Gift paid out, because you already owned it', r.arc); } }
  }
  if (r.claim && !S.rcp.includes(r.id)) { S.rcp = [...S.rcp, r.id].slice(-20); S.arc = r.bal.arc; log('Owner claim: you now have ' + r.bal.arc.toLocaleString() + ' ARC', r.claim); }
  Wallet.take(r.bal); save(); return r; // whatever was worked out above, the balance is the one the server confirmed
};
// ready() is checked against the newest save, before anything is sent.
// quiet: for game rewards. false means the server gave nothing, so the page may pay the normal reward itself; null means the answer was lost.
async function serverAsk(fn, args, ready = () => true, quiet) {
  const refuse = text => { if (quiet) return false; toast(text); return null; };
  if (asking) return quiet ? false : null; asking = true; let held = false;
  try {
    return await packLock(async () => {
      freshSave(); if (!ready()) return null; const n = await Promise.race([net, new Promise(r => setTimeout(r, 12000))]);
      if (!n || !sb || !cloud) return refuse('This needs the ARCADIUM server, which cannot be reached right now. ' + OFF);
      const old = openAsk(); if (old) { const r = await rpc('find_receipt', { request: old.id }); if (r) { applyReceipt(r); if (!ready()) return null; } askDone(); }
      if (!await push()) return refuse('Your progress could not be saved online first, so nothing happened. ' + OFF);
      const ask = { id: crypto.randomUUID(), uid: S.uid }; localStorage.setItem(ASK, JSON.stringify(ask)); packHold = held = true;
      for (let i = 0; ; i++) try { return applyReceipt(await rpc(fn, { request: ask.id, ...args })); } catch (e) { if (e.code) { askDone(); pull().catch(() => { }); return refuse(e.code == 'PGRST202' || !SAY[e.message] ? explain(e) + ' ' + OFF : explain(e)); } if (i == 2) throw e; }
    });
  } catch (e) { toast(quiet ? 'The connection dropped. Your reward will be added when the server answers.' : 'The connection dropped before the server answered. If it went through, it will appear here. You will not be charged twice.'); return null; }
  finally { packHold = asking = false; if (held) save(); hud(); }
}
// Finishes a request whose answer never arrived, for example because the page was closed.
async function recover() { if (asking || !openAsk()) return null; asking = true; try { await net; return sb ? await packLock(async () => { const a = openAsk(); if (!a) return null; const r = await rpc('find_receipt', { request: a.id }); if (r) return applyReceipt(r); askDone(); return null; }) : null; } catch (e) { return null; } finally { asking = false; hud(); } }

async function buy(it, cost, again, button) {
  const mark = $('#app').firstElementChild; if (button) { working(button, 'Buying…'); }
  const r = await serverAsk('buy_item', { item: Cosmetics.key(it), free: free() }, () => !ownsIt(it) && (free() || S.arc >= cost || (broke({ name: it.name, price: cost }), false)));
  button?.classList.remove('busy', 'sure');
  if (r) { if (it.slot) S.wear = wearItem(S.wear, it); else S[it.kind] = it.id; save(); publish(); jingle(true); const c = RCOL[it.top ? 2 : it.r]; burst(...(Motion.middle(button) || center('#app')), ['spark'], Motion.config.rarity[it.top ? 2 : it.r].sparks, false, [c, '#fff', '#ffd34d']); }
  if (mark && onPage(mark)) again();
}

/* ---------- packs ---------- */
// The six packs on the Packs page. The symbol is the same one the rarity tag uses.
const packIcon = r => { const deep = ['#2a323f', '#0b4a2e', '#0b3470', '#3a1068', '#6b3500', '#2a0a63'][r], c = RCOL[r]; return `<svg viewBox="0 0 80 104" aria-hidden="true"><path d="M10 8l5 4 5-4 5 4 5-4 5 4 5-4 5 4 5-4 5 4 5-4 5 4 5-4v88l-5 4-5-4-5 4-5-4-5 4-5-4-5 4-5-4-5 4-5-4-5 4-5-4z" fill="${deep}" stroke="${c}" stroke-width="2.5" stroke-linejoin="round"/><path d="M11 20H69M11 84H69" stroke="${c}" stroke-width="1.6" opacity=".7"/><path d="M40 28L56 68H45L40 54L35 68H24Z" fill="${c}"/><path d="M33 60H47" stroke="#fff" stroke-width="3"/><path d="M14 22H34L14 78Z" fill="#fff" opacity=".12"/><path d="${['M40 74m-3 0a3 3 0 1 0 6 0a3 3 0 1 0-6 0', 'M40 70l4 4-4 4-4-4z', 'M40 70l5 8H35z', 'M40 69.5l1.5 3.200 3.5.4-2.600 2.400.7 3.5-3.100-1.700-3.100 1.700.7-3.5-2.600-2.400 3.5-.4z', 'M34.5 71l3 2.5L40 70l2.5 3.5 3-2.5-1 7h-9z', 'M40 68.5l1.300 4.200 4.200 1.300-4.200 1.300L40 79.5l-1.300-4.200-4.200-1.300 4.200-1.300z'][r]}" fill="#fff"/></svg>`; };
let packTab = 'All', packRar = 5; const packPool = (c, r) => WEAR.filter(i => i.pack && !i.off && i.r == r && (c == 'All' ? fits(i) : Cosmetics.packCat(i) == c)); // an All pack never holds something this character cannot wear. The server has the same rule
async function buyPack(cat, r = packRar) {
  const { price } = PACKS[r], b = $('#openPack'); if (b) { working(b, 'Opening…'); }
  await serverAsk('open_pack', { pack: cat, rarity: r, free: free() }, () => { if (S.pend.id) return false; if (!packPool(cat, r).some(i => !ownsIt(i))) return toast(SAY['nothing left']), false; if (!free() && S.arc < price) return broke({ name: RAR[r] + ' Pack', price }), false; return true; });
  if ($('#openPack')) packs();
}
async function settlePack(item, id, sell) {
  if (sell) return serverAsk('sell_pack', { pack: id }, () => S.pend.id == id);
  await packLock(() => { freshSave(); if (S.pend.id != id) return; S.pend = {}; save(); notify(item.name + ' added to your inventory', 'cosmetic'); });
}
