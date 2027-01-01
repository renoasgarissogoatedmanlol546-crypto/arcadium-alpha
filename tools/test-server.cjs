// Runs ARCADIUM on this PC only, with a real database in memory that has the same rules as the live one. Nothing reaches Supabase.
// Once: cd tools && npm install.  Start: node tools/test-server.cjs   Open: http://localhost:4173
// You are the owner and have plenty of ARC. Add ?as=nova (or kai, mira, leo) to be another player, ?as=guest to be a new visitor. A restart forgets everything.
const http = require('http'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..'), PORT = +process.env.PORT || 4173, LIVE = 'https://zkfwwkbcabsyufafowqt.supabase.co';
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.webm': 'video/webm', '.mp4': 'video/mp4', '.aac': 'audio/aac' };
let D; const players = {};
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url'), token = p => b64({ alg: 'HS256', typ: 'JWT' }) + '.' + b64({ sub: p.id, session_id: p.session, exp: Math.floor(Date.now() / 1000) + 86400 }) + '.x';
const user = async id => { const u = (await D.q('select * from auth.users where id = $1', [id]))[0]; return u && { id, aud: 'authenticated', role: 'authenticated', email: u.email || '', is_anonymous: u.is_anonymous, created_at: u.created_at, user_metadata: u.raw_user_meta_data }; };
const session = async p => ({ access_token: token(p), refresh_token: p.session, token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: await user(p.id) });

/* The real function from supabase/functions, but with made-up answers instead of Claude: a report with "obvious insult" gets a warning, "ban me" a ban, "innocent" no violation, anything else goes to a person. */
const SERVICE = crypto.randomUUID(); let aiFunction;
function functions() {
  require('module').registerHooks({ resolve: (x, c, next) => x.startsWith('npm:') ? next(x.slice(4).replace(/@\d[\d.]*/, ''), { ...c, parentURL: require('url').pathToFileURL(__filename).href }) : next(x, c) });
  Object.assign(process.env, { SUPABASE_URL: 'http://localhost:' + PORT, SUPABASE_SECRET_KEYS: JSON.stringify({ default: SERVICE }), ANTHROPIC_API_KEY: process.env.NO_AI ? '' : 'test', ANTHROPIC_BASE_URL: 'http://localhost:' + PORT + '/fake-claude' });
  globalThis.Deno = { env: { get: k => process.env[k] || undefined }, serve: h => aiFunction = h }; return import('../supabase/functions/review-report/index.ts');
}
function fakeClaude(j) {
  const text = j.messages[0].content[0].text, has = w => text.includes(w), one = (verdict, severity, quote) => ({ findings: quote ? [{ source: 'description', quote, shows: 'Made-up finding of the test copy.' }] : [], tampering: 'none', missing: '', explanation: 'TEST COPY: this is a made-up answer, not a real review. Pictures received: ' + (j.messages[0].content.length - 1) + '.', severity, verdict, confidence: verdict == 'escalate' ? .4 : .96, message_to_player: verdict == 'warning' ? 'Please keep it friendly.' : '' });
  const a = has('ban me') ? one('ban', 'high', 'ban me') : has('obvious insult') ? one('warning', 'low', 'obvious insult') : has('innocent') ? one('no_violation', 'low') : one('escalate', 'medium');
  return { id: 'msg_test', type: 'message', role: 'assistant', model: 'test-copy', content: [{ type: 'text', text: JSON.stringify(a) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } };
}

async function seed() {
  D = await require('./local-db.cjs').make(); const { q, rpc, join } = D, look = (hair, top, more) => ({ hair, top, skin: 's2', ...more });
  await q("update public.site_owner set email_hash = encode(sha256(convert_to('test@example.com', 'UTF8')), 'hex')");
  const add = async (key, name, o, save) => { const p = players[key] = await join(o); await q("update auth.users set raw_user_meta_data = '{\"has_password\": true}', encrypted_password = 'password1' where id = $1", [p.id]); await q('insert into public.docs (path, data) values ($1, $2)', ['saves/' + p.id, JSON.stringify({ name, share: true, arc: 0, xp: 0, own: [], st: { v2: 1 }, at: 1, ...save })]); return p; };
  const own = async (n, r) => (await q("select item from public.catalog where item like 'w:%' and not bound and rarity >= $2 order by md5(item || $1) limit 30", [String(n), r])).map(x => x.item), wear = l => Object.fromEntries(l.map(x => x.slice(2)).map(i => [slot[i], i])), slot = Object.fromEntries((await q("select item, slot from public.catalog where item like 'w:%'")).map(x => [x.item.slice(2), x.slot]));
  const me = await add('tester', 'Tester', { email: 'test@example.com' }, { arc: 1e9, xp: 24985, own: (await own('t', 0)).slice(0, 25), wear: look('spiky') });
  for (const [i, [k, n, o]] of [['nova', 'Nova', { email: 'nova@example.com' }], ['kai', 'Kai', {}], ['mira', 'Mira', { email: 'mira@example.com' }], ['leo', 'Leo', {}]].entries()) { const l = await own(k, i % 3); await add(k, n, o, { arc: 250000 * (i + 1), xp: 1800 * (i + 1), own: l, wear: { body: i % 2 ? 'male' : 'female', skin: 's' + (i + 1), ...wear(l) } }); }
  await q("insert into public.ledger (kind, currency, source, dest, amount) select 'opening', 'ARC', 'system', 'player:' || substr(d.path, 7), (d.data ->> 'arc')::numeric::bigint from public.docs d where d.parent = 'saves'"); // these balances were typed in above, so the books need them
  await q("insert into public.docs (path, data) select 'players/' || substr(d.path, 7), jsonb_build_object('name', d.data -> 'name', 'code', public.friend_code(substr(d.path, 7)::uuid), 'total', 0, 'best', '{}'::jsonb, 'money', d.data -> 'arc', 'wear', d.data -> 'wear') from public.docs d where d.parent = 'saves'");
  const games = (await q('select game from public.game_rules')).map(x => x.game);
  for (const p of Object.values(players)) {
    await q("insert into public.game_runs (id, player_id, game, diff, started_at, finished_at, score, won, counted, par, daily, arc, gems) select gen_random_uuid(), $1, ($2::text[])[1 + floor(random() * $3)::int], floor(random() * 4)::int, t - interval '2 minutes', t, 50 + floor(random() * 900)::int, random() > .4, true, random() > .6, false, 40, 0 from (select now() - random() * interval '25 days' t from generate_series(1, 60)) x", [p.id, games, games.length]);
    await q("insert into public.activity select $1, (now() at time zone 'utc')::date - d from generate_series(0, 24) d where random() > .5 on conflict do nothing", [p.id]);
    await q("update public.profiles set created_at = now() - random() * interval '60 days' where id = $1", [p.id]); await rpc(p, 'beat', { playing: '' });
  }
  const { nova, kai, mira, leo } = players; for (const p of [nova, kai]) { await rpc(p, 'friend_ask', { who: me.id }); await rpc(me, 'friend_answer', { who: p.id, yes: true }); }
  await rpc(mira, 'friend_ask', { who: me.id }); await rpc(me, 'friend_ask', { who: leo.id }); await rpc(kai, 'friend_ask', { who: nova.id }); await rpc(nova, 'friend_answer', { who: kai.id, yes: true });
  for (const [f, t, m] of [[nova, me, 'Hey, that Highway run was close'], [me, nova, 'Rematch tonight?'], [nova, me, 'Yes! 8 pm 🎮']]) await rpc(f, 'message_send', { id: crypto.randomUUID(), who: t.id, body: m });
  await q("update public.presence set seen_at = now() - interval '3 hours' where player_id = $1", [kai.id]); await rpc(nova, 'beat', { playing: 'snake' }); await rpc(nova, 'save_profile', { username: 'nova', bio: 'Here for the high scores.', privacy: {} });
  for (const [k, p] of Object.entries(players)) if (k != 'nova') await rpc(p, 'save_profile', { username: k, bio: '', privacy: {} });
  await rpc(nova, 'gift_send', { request: crypto.randomUUID(), who: me.id, what: 'pack', ref: '4', message: 'Happy holidays!' }); await rpc(kai, 'report_player', { who: leo.id, reason: 'spam', detail: 'Sends the same request again and again.' });
  const T = h => new Date(Date.now() + h * 36e5).toISOString(), ev = { say: '', live: true };
  await rpc(me, 'owner_event_save', { e: { ...ev, name: 'Frost Nights', blurb: 'Double ARC in every game, and the Frostbound pack is back for a few days.', look: 'frost', starts_at: T(-5), ends_at: T(50), arc_x: 2, xp_x: 1, items: [{ item: 'w:s_frost', price: 2500 }, { item: 'w:frostwings', price: 6000 }], pack: { name: 'Frostbound Pack', price: 4000, items: ['w:s_frost', 'w:frostlens', 'w:frostwings', 'w:snow'] }, challenges: [{ title: 'Warm hands', metric: 'runs', goal: 3, arc: 500, gems: 5, xp: 100 }, { title: 'Ice cold', metric: 'wins', goal: 10, arc: 2000, gems: 20, xp: 400 }] } });
  await rpc(me, 'owner_event_save', { e: { ...ev, name: 'Double XP Weekend', blurb: 'Every game gives twice the XP.', look: 'neon', starts_at: T(70), ends_at: T(118), arc_x: 1, xp_x: 2, items: [], challenges: [] } });
}

/* A small copy of the parts of the Supabase API this game uses. */
async function api(req, res, url, body) {
  const send = (status, x) => { res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(x === undefined ? '' : JSON.stringify(x)); }, no = (s, code, message, details) => send(s, { code, error_code: code, msg: message, message, details });
  let who = null; try { const t = JSON.parse(Buffer.from(req.headers.authorization.split('.')[1], 'base64url')); who = { id: t.sub, session: t.session_id }; } catch (e) { } const role = req.headers.apikey == SERVICE ? 'service_role' : who ? 'authenticated' : 'anon', j = body ? JSON.parse(body) : {}, part = url.pathname.split('/').slice(3);
  if (url.pathname.startsWith('/auth/v1/')) {
    const open = async id => { const s = crypto.randomUUID(); await D.q('insert into auth.sessions (id, user_id, user_agent, ip) values ($1, $2, $3, $4)', [s, id, req.headers['user-agent'], '127.0.0.1']); return session({ id, session: s }); };
    if (part[0] == 'signup') { const p = await D.join(); await D.q('delete from auth.sessions where user_id = $1', [p.id]); return send(200, await open(p.id)); }
    if (part[0] == 'token' && j.refresh_token) { const s = (await D.q('select user_id from auth.sessions where id::text = $1', [j.refresh_token]))[0]; return s ? send(200, await session({ id: s.user_id, session: j.refresh_token })) : no(400, 'refresh_token_not_found', 'Invalid Refresh Token'); }
    if (part[0] == 'token') { const u = (await D.q('select id from auth.users where lower(email) = lower($1) and encrypted_password = $2', [j.email, j.password]))[0]; return u ? send(200, await open(u.id)) : no(400, 'invalid_credentials', 'Invalid login credentials'); }
    if (part[0] == 'recover') return send(200, {});
    if (!who || !(await D.q('select 1 from auth.sessions where id::text = $1', [who.session])).length) return no(403, 'session_not_found', 'Session from session_id claim in JWT does not exist');
    if (part[0] == 'logout') { const scope = url.searchParams.get('scope') || 'global'; await D.q('delete from auth.sessions where user_id = $1 and case $2 when \'local\' then id::text = $3 when \'others\' then id::text <> $3 else true end', [who.id, scope, who.session]); return send(204); }
    if (req.method == 'PUT') { if (j.password) await D.q("update auth.users set encrypted_password = $2, raw_user_meta_data = raw_user_meta_data || $3 where id = $1", [who.id, j.password, JSON.stringify(j.data || {})]); if (j.email) await D.q('update auth.users set email = $2, email_confirmed_at = now(), is_anonymous = false where id = $1', [who.id, j.email]); } // no email is sent here: the address counts as confirmed at once
    return send(200, await user(who.id));
  }
  try {
    if (part[0] == 'rpc') { const r = await D.rpc(who, part[1].replace(/\W/g, ''), j, role); return send(200, r ?? null); }
    const table = part[0].replace(/\W/g, ''), p = url.searchParams, args = [], where = [...p].filter(([k, v]) => v.startsWith('eq.') && /^\w+$/.test(k)).map(([k, v]) => `${k}::text = $${args.push(v.slice(3))}`).join(' and ') || 'true';
    if (req.method == 'POST') { for (const d of [].concat(j)) await D.as(who, 'insert into public.docs (path, data) values ($1, $2) on conflict (path) do update set data = excluded.data', [d.path, JSON.stringify(d.data)], role); return send(201); }
    if (req.method == 'DELETE') { await D.as(who, `delete from public.${table} where ${where}`, args, role); return send(204); }
    const cols = (p.get('select') || '*').replace(/[^\w,*]/g, ''), [by, way] = (p.get('order') || '').split('.'); return send(200, await D.as(who, `select ${cols} from public.${table} where ${where} ${/^\w+$/.test(by) ? 'order by ' + by + (way == 'desc' ? ' desc' : '') : ''} limit ${+p.get('limit') || 1000} offset ${+p.get('offset') || 0}`, args, role));
  } catch (e) { return no(e.code == '42501' ? 403 : e.code == '42883' ? 404 : 400, e.code == '42883' ? 'PGRST202' : e.code || 'XX000', e.message, e.detail); }
}
// Runs in the page before the game starts.
function start(as, session) {
  const k = 'sb-' + location.hostname.split('.')[0] + '-auth-token'; if (localStorage.testAs != as) { localStorage.clear(); localStorage.testAs = as; if (session) localStorage.setItem(k, JSON.stringify(session)); }
  addEventListener('DOMContentLoaded', () => { document.title = 'TEST COPY - ARCADIUM'; });
}

/* The live channel of a match (online/duel.js): just enough of a web socket and of Supabase Realtime. Joining asks the real policies on realtime.messages.
   Every other channel gets no answer: the pages fall back to asking again. */
const inside = new Map; // topic -> sockets
async function allowed(topic, jwt) {
  let who; try { const t = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url')); who = { id: t.sub, session: t.session_id }; } catch (e) { return false; }
  return D.as(who, "with t as (select set_config('realtime.topic', $1, true)) select public.duel_here($1) ok from t", [topic]).then(r => r[0].ok, () => false);
}
function live(req, socket) {
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + require('crypto').createHash('sha1').update(req.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  const send = o => { const d = Buffer.from(JSON.stringify(o)), h = d.length < 126 ? Buffer.from([129, d.length]) : Buffer.from([129, 126, d.length >> 8, d.length & 255]); if (!socket.destroyed) socket.write(Buffer.concat([h, d])); }, mine = new Set, out = t => { mine.delete(t); inside.get(t)?.delete(send); }; let b = Buffer.alloc(0);
  const got = async m => {
    const topic = String(m.topic), reply = (status, response = {}) => send({ topic, event: 'phx_reply', ref: m.ref, payload: { status, response } });
    if (topic == 'phoenix') return reply('ok'); if (!topic.startsWith('realtime:duel-')) return;
    if (m.event == 'phx_join') { const ok = m.payload.config?.private && await allowed(topic.slice(9), m.payload.access_token); if (!ok) return reply('error', { reason: 'Unauthorized: You do not have permissions to read from this Channel topic: ' + topic.slice(9) }); mine.add(topic); if (!inside.has(topic)) inside.set(topic, new Set); inside.get(topic).add(send); reply('ok', { postgres_changes: [] }); }
    if (m.event == 'phx_leave') { out(topic); reply('ok'); } if (m.event == 'broadcast' && mine.has(topic)) for (const f of inside.get(topic)) if (f != send) f({ topic, event: 'broadcast', ref: null, payload: m.payload });
  };
  socket.on('data', d => { // frames from a page are always masked, and short here
    b = Buffer.concat([b, d]); for (;;) { if (b.length < 6) return; let n = b[1] & 127, at = 2; if (n == 126) { if (b.length < 8) return; n = b.readUInt16BE(2); at = 4; } else if (n == 127) return socket.destroy(); if (b.length < at + 4 + n) return; const key = b.subarray(at, at + 4), text = Buffer.from(b.subarray(at + 4, at + 4 + n)).map((x, i) => x ^ key[i % 4]), op = b[0] & 15; b = b.subarray(at + 4 + n); if (op == 8) return socket.end(); if (op == 1) try { got(JSON.parse(text)).catch(() => { }); } catch (e) { } }
  }); socket.on('error', () => { }); socket.on('close', () => [...mine].forEach(out));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:' + PORT); if (url.pathname.startsWith('/fake-claude/') || url.pathname == '/functions/v1/review-report') {
    const parts = []; for await (const c of req) parts.push(c); const body = Buffer.concat(parts); if (url.pathname.startsWith('/fake')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(fakeClaude(JSON.parse(body)))); }
    const a = await aiFunction(new Request(url, { method: req.method, headers: req.headers, ...(body.length && { body }) })); res.writeHead(a.status, Object.fromEntries(a.headers)); return res.end(await a.text());
  }
  if (/^\/(auth|rest)\/v1\//.test(url.pathname)) { const parts = []; for await (const c of req) parts.push(c); const body = Buffer.concat(parts).toString(); return api(req, res, url, body).catch(e => { console.error(e); res.writeHead(500); res.end('{}'); }); }
  const file = path.join(root, decodeURIComponent(url.pathname).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root + path.sep) || file.includes(path.sep + '.') || file.includes('node_modules') || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.writeHead(404); return res.end('Not found'); }
  let data = fs.readFileSync(file); if (file === path.join(root, 'index.html')) { const as = url.searchParams.get('as') || 'tester', s = players[as] ? await session(players[as]) : null; data = data.toString('utf8').replace("'" + LIVE + "'", 'location.origin').replace(/<script/, () => '<script>(' + start + ')(' + JSON.stringify(as + players.tester.session) + ',' + JSON.stringify(s) + ')</script><script'); }
  const part = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || ''); if (part && +part[1] < data.length) { const from = +part[1], to = Math.min(data.length - 1, +(part[2] || Infinity)); res.writeHead(206, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store', 'content-range': `bytes ${from}-${to}/${data.length}` }); return res.end(data.subarray(from, to + 1)); } // video looping needs this
  res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }); res.end(data);
}).on('upgrade', (req, socket) => req.url.startsWith('/realtime/') ? live(req, socket) : socket.destroy()).listen(PORT, '127.0.0.1');
seed().then(functions).then(() => console.log('Test copy: http://localhost:' + PORT), e => { console.error(e.code == 'MODULE_NOT_FOUND' ? 'Run this once first: cd tools && npm install' : e); process.exit(1); });
