// Runs ARCADIUM on this PC only, with endless ARC and a pretend server. Nothing reaches Supabase.
// Start: node tools/test-server.cjs   Open: http://localhost:4173
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
for (const f of ['kit', 'hair', 'tops', 'legs', 'outfits', 'head', 'back', 'scenes', 'pets', 'catalog']) require('../cosmetics/' + f + '.js');
const packIds = Cosmetics.items.filter(i => i.pack && i.r == 5).map(i => 'w:' + i.id);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary', '.webm': 'video/webm', '.mp4': 'video/mp4' };

// Runs in the page before the game starts.
function pretend(packIds) {
  const id = '11111111-2222-4333-8444-555555555555', b64 = o => btoa(JSON.stringify(o)).replace(/=+$/, ''), exp = Math.floor(Date.now() / 1000) + 86400;
  const user = { id, aud: 'authenticated', role: 'authenticated', email: 'test@example.com', is_anonymous: false, user_metadata: { has_password: true } };
  const session = { access_token: b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: id, exp }) + '.x', refresh_token: 'r', token_type: 'bearer', expires_in: 86400, expires_at: exp, user };
  localStorage.setItem('sb-zkfwwkbcabsyufafowqt-auth-token', JSON.stringify(session));
  const save = JSON.parse(localStorage.getItem('recess.v1') || '{"name":"Tester","st":{"v2":1}}'); save.arc = 999999999; save.xp = Math.max(save.xp || 0, 24985); // refilled on every reload; level 60 so the Battle Pass can be tried
  if (!save.pend?.id) save.own = (save.own || []).filter(x => !packIds.includes(x)); // so packs never run out
  localStorage.setItem('recess.v1', JSON.stringify(save));
  const real = window.fetch.bind(window), opened = {}, reply = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
  window.fetch = async (input, init = {}) => {
    const url = String(input.url || input), body = String(init.body || ''); if (!url.includes('supabase.co')) return real(input, init);
    // A short stand-in for the real rules in supabase/migrations/*_server_shop.sql. It never refuses for lack of ARC.
    const rpc = url.match(/\/rpc\/(\w+)/)?.[1], a = rpc ? JSON.parse(body || '{}') : 0, no = message => reply(400, { code: 'P0001', message });
    if (rpc == 'pass_state') return reply(200, { premium: S.prem, claims: S.cl });
    if (rpc == 'find_receipt' || opened[a.request]) return reply(200, opened[a.request] || null);
    if (rpc == 'open_pack') { const left = packPool(a.pack, a.rarity).filter(i => !ownsIt(i)); if (!left.length) return no('nothing left'); opened[a.request] = { id: a.request, kind: 'pack', item: left[Math.random() * left.length | 0].id, cat: a.pack, rarity: a.rarity, price: PACKS[a.rarity].price }; }
    if (rpc == 'sell_pack') opened[a.request] = { id: a.request, kind: 'sell', pack: a.pack, item: 'w:' + S.pend.item, arc: PACKS[rarity(WEAR.find(i => i.id == S.pend.item))].sell };
    if (rpc == 'buy_premium') opened[a.request] = { id: a.request, kind: 'premium', price: PREMIUM };
    if (rpc == 'buy_item') { const i = byKey.get(a.item) || [...CARS, ...BIKES].find(i => i.id == a.item); if (!i) return no('not for sale'); opened[a.request] = { id: a.request, kind: 'buy', item: a.item, price: i.cost ?? i.price }; }
    if (rpc == 'claim_pass') {
      const r = { id: a.request, kind: 'claim', arc: 0, items: [], claims: [] }, claims = new Set(S.cl);
      for (const t in TRACK) if ((a.track == t || a.track == 'all') && (t == 'free' || S.prem)) for (let l = a.lvl || 1; l <= (a.lvl || passLevel()); l++) if (passState(t, l, claims) == 'ready') { const i = passItem(t, l); if (i) r.items.push(Cosmetics.key(i)); if (!claims.has(t[0] + l) && !(t == 'free' && l <= S.bp)) { r.arc += passArc(t, l); r.claims.push(t[0] + l); } }
      if (!r.items.length && !r.claims.length) return no('nothing to claim'); opened[a.request] = r;
    }
    // Rewards: everything can be claimed again after a reload, and the market always shows a Legendary and an ARCADIUM item.
    const t = (window.testHub = window.testHub || (() => { const all = [...byKey.values()], some = (k, n) => all.filter(i => i.market == k).sort(() => Math.random() - .5).slice(0, n).map(Cosmetics.key), c = (id, tier, title, detail, goal, have, arc, gems, xp) => ({ id, tier, title, detail, goal, have, arc, gems, xp, claimed: false }); return { gems: 5000, login: { step: 7, claimed: false, days: [[250, 0], [0, 10], [500, 0], [250, 15], [1000, 0], [0, 25], [2500, 50]].map(([arc, gems], i) => ({ step: i + 1, arc, gems, cosmetic: i == 6 })) }, weekly: [c('warmup', 'easy', 'Warm-up', 'Finish 10 mini-games of any kind.', 10, 10, 500, 0, 200), c('sampler', 'easy', 'Sampler', 'Play 5 different games.', 5, 3, 0, 15, 200), c('winner', 'medium', 'Winner', 'Win 5 games that end in a win or a loss.', 5, 5, 1000, 0, 400), c('sharp', 'medium', 'On target', 'Reach the full-reward score in 10 games.', 10, 4, 0, 30, 400), c('earner', 'hard', 'High earner', 'Earn 3,000 ARC from finished games.', 3000, 1240, 2500, 0, 800), c('streak', 'hard', 'Unbeaten', 'Win 5 games in a row without a loss.', 5, 5, 0, 60, 800), c('milestone', 'special', 'Weekly milestone', 'Complete all six challenges of this week.', 6, 3, 5000, 100, 2000)], market: [...some('arcadium', 1), ...some('legend_moving', 1), ...some('market', 6)] }; })());
    const x = weekend().on ? 2 : 1, give = (kind, arc, gems, xp, items, more) => opened[a.request] = { id: a.request, kind, arc: arc * x, gems: gems * (gems < 0 ? 1 : x), xp: xp * x, wallet: t.gems += gems * (gems < 0 ? 1 : x), items, x, ...more };
    if (rpc == 'rewards_state') return reply(200, { ...t, now: Date.now() }); if (rpc == 'start_game') return reply(200, true);
    if (rpc == 'finish_game') give('game', a.score > 0 ? 50 : 5, a.score > 0 ? 1 : 0, a.score > 0 ? 30 : 0, [], { why: voice, notes: [] });
    if (rpc == 'claim_login') { if (t.login.claimed) return no('already claimed'); t.login.claimed = true; const d = t.login.days[t.login.step - 1], e = [...byKey.values()].filter(i => i.slot && i.r == 3 && (i.price > 0 || i.market) && !ownsIt(i)); give('login', d.arc, d.gems, 0, e.length ? [Cosmetics.key(e[Math.random() * e.length | 0])] : [], { why: 'Day ' + d.step, step: d.step }); }
    if (rpc == 'claim_weekly') { const c = t.weekly.find(c => c.id == a.challenge); if (!c || c.claimed || c.have < c.goal) return no('not finished'); c.claimed = true; give('weekly', c.arc, c.gems, c.xp, [], { why: c.title, challenge: c.id }); }
    if (rpc == 'buy_gems') { const i = byKey.get(a.item); if (!i?.gems || t.gems < i.gems) return no('not enough gems'); give('gems', 0, -i.gems, 0, [a.item], { why: a.item }); }
    if (opened[a.request]) return reply(200, opened[a.request]);
    if (url.includes('/user')) return reply(200, user); if (url.includes('/auth/')) return reply(200, session);
    if (body.includes('vault/')) return reply(403, { code: '42501', message: 'test copy' });
    return (init.method || 'GET') === 'GET' ? reply(200, []) : reply(201);
  };
  const Socket = window.WebSocket; window.WebSocket = function (url, p) { if (!String(url).includes('supabase.co')) return new Socket(url, p); return Object.assign(new EventTarget(), { readyState: 0, send() { }, close() { } }); };
  addEventListener('DOMContentLoaded', () => { document.title = 'TEST COPY - ARCADIUM'; });
}

http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root + path.sep) || file.includes(path.sep + '.') || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Not found'); }
  let data = fs.readFileSync(file); if (file === path.join(root, 'index.html')) data = data.toString('utf8').replace(/<script/, () => '<script>(' + pretend + ')(' + JSON.stringify(packIds) + ')</script><script');
  const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); if (part && +part[1] < data.length) { const from = +part[1], to = Math.min(data.length - 1, +(part[2] || Infinity)); res.writeHead(206, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'content-range': `bytes ${from}-${to}/${data.length}` }); return res.end(data.subarray(from, to + 1)); } // video looping needs this
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data);
}).listen(4173, '127.0.0.1', () => console.log('Test copy: http://localhost:4173'));
