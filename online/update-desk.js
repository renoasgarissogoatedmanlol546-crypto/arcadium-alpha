/* Owner Dashboard, Updates: the list, the editor with its live preview, and publishing. The preview is drawn by the same code players see (online/updates.js).
   Loaded only for the owner, but that is not what protects it: every owner_update function on the server checks who asks (20270108010000_updates.sql). */
window.UpdateDesk = (() => {
  'use strict';
  const { field, pick, go, twice, when } = Desk, CATS = Updates.CATS, NAMES = { draft: 'Draft', planned: 'Scheduled', out: 'Published', archived: 'Archived' };
  let show = '', view = innerWidth > 1000 ? 'both' : 'write';
  const blank = () => ({ cat: '', title: '', text: '', items: [], pics: [] });
  const local = t => { if (!t) return ''; const d = new Date(t); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16); };

  /* ---------- the list ---------- */
  function page(box) {
    const bar = el('div', box), body = el('div', box); bar.className = 'own-bar'; go(bar, 'Write a new update', () => edit(null, redraw), 'go');
    function redraw() { if (!body.isConnected) return; body.replaceChildren(); load(body, 'owner_updates', {}, draw); }
    function draw(l) {
      if (!l.length) return void empty(body, 'No updates written yet', 'Write the first one. Players see nothing until you publish it.', 'Write a new update', () => edit(null, redraw));
      const n = k => l.filter(u => u.state == k).length, rows = l.filter(u => show ? u.state == show : u.state != 'archived');
      segments(body, [['', 'All', ''], ...Object.entries(NAMES).map(([k, t]) => [k, t + (n(k) ? ' (' + n(k) + ')' : '')])], show, k => { show = k; body.replaceChildren(); draw(l); }, 'updesk'); const out = el('div', body); out.className = 'ud-list';
      if (!rows.length) empty(out, show ? 'Nothing here' : 'Every update is archived', show == 'planned' ? 'Give a draft a date in the future and publish it. It then opens by itself.' : 'Choose another group above.');
      rows.forEach(u => {
        const r = el('article', out), run = act => Live.ask('owner_update_do', { item: u.id, act }).then(ok => { if (ok) redraw(); return ok; }); r.className = 'ud-row'; Updates.art(r, u, true); const t = el('div', r), top = el('p', t); top.className = 'up-line'; el('span', top, NAMES[u.state]).className = 'ud-state ' + u.state; if (u.version) el('b', top, u.version).className = 'up-ver'; el('h3', t, u.title || 'Untitled update');
        el('small', t, u.state == 'planned' ? 'Opens by itself on ' + when(u.at) : u.state == 'out' ? 'Published ' + when(u.at) : 'Last change ' + when(u.changed_at)); if (u.state != 'draft' && u.state != 'archived') { const s = [u.home && 'Shown on the home page', u.note && 'Alert to players', u.badge && 'Badge in the menu', u.say && 'Announcement'].filter(Boolean); if (s.length) el('small', t, s.join(', ')); }
        const a = el('p', r); a.className = 'acts'; go(a, 'Edit', () => edit(u.id, redraw));
        if (u.state == 'draft') go(a, 'Publish', () => ask(u.id, redraw), 'go'); if (u.state == 'out') { go(a, 'Read', () => Updates.read(u.id)); go(a, u.home ? 'Take off the home page' : 'Show on the home page', async () => { if (await run(u.home ? 'home_off' : 'home_on')) Live.beat(); }); }
        if (u.state == 'out' || u.state == 'planned') go(a, 'Unpublish', async b => { if (twice(b, 'Confirm: hide it from players') && await run('unpublish')) toast('Unpublished. It is a draft again.'); }); if (u.state == 'archived') go(a, 'Restore', async () => { if (await run('restore')) toast('Restored.'); }); else go(a, 'Archive', async b => { if ((u.state == 'draft' || twice(b, 'Confirm: hide and archive')) && await run('archive')) toast('Archived.'); });
        go(a, 'Delete', async b => { if (twice(b, 'Confirm: delete for good') && await run('delete')) toast('Deleted.'); }, 'bad');
      });
    }
    redraw();
  }

  /* ---------- publishing ---------- */
  const missing = u => [!u.title && 'a title', !u.version && 'a version number', !u.summary && 'a short description', !u.cats.length && 'a category'].filter(Boolean);
  async function ask(id, done) {
    const u = await Live.ask('owner_update', { item: id }); if (!u) return; const gap = missing(u); if (gap.length) return void toast('Before it can be published it needs ' + gap.join(' and ') + '.'); const later = u.at && Date.parse(u.at) > serverNow();
    sheet(later ? 'Schedule this update' : 'Publish this update', (b, close) => {
      b.className = 'ud-ask'; el('p', b, u.version + ', ' + u.title + '. ' + (later ? 'It opens by itself on ' + when(u.at) + '. Until then nobody but you can see it, and the notices below wait too.' : 'Every player can read it at once' + (u.at ? ', dated ' + Updates.day(u.at) : '') + '.')); el('p', b, 'Choose how players hear about it. Each notice goes out once, and never again when you edit the update later.').className = 'sub';
      const tick = (t, h, on) => { const l = el('label', b), i = el('input', l), s = el('span', l, t); l.className = 'tick'; i.type = 'checkbox'; i.checked = on; el('small', s, h); return i; };
      const home = tick('Show it on the home page', 'Stays until you take it off or highlight a newer one.', u.kind == 'major'), badge = tick('Badge on Updates in the menu', 'Goes away when a player opens the page.', true), note = tick('Alert with a button to read it', 'For everyone who has an account now.', u.kind != 'small'), tell = tick('Announcement to every player', 'Your own words, for everyone, also for new players.', false);
      const words = field(b, 'Announcement', ('ARCADIUM ' + u.version + ' is out: ' + u.title).slice(0, 140), 'area', { maxLength: 140, rows: 2 }); words.parentNode.hidden = true; tell.onchange = () => { words.parentNode.hidden = !tell.checked; };
      const f = el('p', b); f.className = 'acts'; go(f, later ? 'Schedule' : 'Publish now', async () => { if (tell.checked && !words.value.trim()) return void words.focus(); const r = await Live.ask('owner_update_publish', { item: id, seen: u.rev, say: tell.checked ? words.value : '', note: note.checked, badge: badge.checked, home: home.checked }); if (!r) return; close(); toast(r.out ? 'Published. Players can read it now.' : 'Scheduled for ' + when(r.at) + '.'); if (r.out) jingle(true); Live.beat(); done(r); }, 'go'); el('button', f, 'Not yet').onclick = close;
    });
  }

  /* ---------- pictures: made smaller here, checked again by the server ---------- */
  const drawn = (img, w, limit) => { const k = Math.min(1, w / img.width), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); return type => { for (const q of [.86, .72, .5, .3]) { const s = c.toDataURL(type, q); if (!s.startsWith('data:' + type)) return null; if (s.length < limit) return s.split(',')[1]; } return null; }; };
  async function send(item, file) {
    const url = URL.createObjectURL(file), img = new Image(); try { img.src = url; await img.decode(); } catch (e) { URL.revokeObjectURL(url); toast(file.name + ' cannot be used. Try a JPG, PNG or WebP picture.'); return; } URL.revokeObjectURL(url); const big = drawn(img, 1600, 1.15e6), small = drawn(img, 640, 2.6e5);
    for (const t of ['image/webp', 'image/jpeg']) { const a = big(t), b = a && small(t); if (b) return Live.ask('owner_update_picture', { item, body: a, small: b }); } toast(file.name + ' is too large, even after making it smaller.');
  }

  /* ---------- the editor ---------- */
  async function edit(id, done) {
    let u = { id: id || crypto.randomUUID(), rev: 0, state: 'draft', title: '', version: '', kind: 'normal', cats: [], summary: '', intro: '', body: [], banner: null, at: null }; if (id) { u = await Live.ask('owner_update', { item: id }); if (!u) return; }
    let dirty = false, changed = 0, busy = null, timer; const L = Updates.open('ud', 'Edit update', null, leave), d = L.d, bar = el('div', d), body = el('div', d), form = el('div', body), see = el('div', body); bar.className = 'up-top-bar'; body.className = 'ud-body'; form.className = 'ud-form'; see.className = 'ud-see';
    const back = el('button', bar); back.innerHTML = icon('back'); back.append('Close'); back.onclick = () => L.back(); const say = el('span', bar); say.className = 'ud-say'; say.setAttribute('role', 'status');
    const live = u.state == 'live' && !u.archived, shows = el('p', bar), keep = go(bar, live ? 'Save for players' : 'Save draft', () => store(true)); if (live) keep.classList.add('go'); const pub = !live && !u.archived && go(bar, 'Publish', async () => { if (await store()) ask(u.id, () => { dirty = false; L.shut(); done(); }); }, 'go');
    if (view == 'both' && innerWidth <= 1000) view = 'write'; shows.className = 'set-tabs'; [['write', 'Write'], ...(innerWidth > 1000 ? [['both', 'Side by side']] : []), ['see', 'Preview']].forEach(([k, t]) => { const b = el('button', shows, t); b.dataset.k = k; b.onclick = () => set(k); });
    function set(k) { view = k; d.dataset.show = k; [...shows.children].forEach(b => { const on = b.dataset.k == k; b.classList.toggle('go', on); b.setAttribute('aria-pressed', on); }); draw(); }
    const tell = (t, bad) => { say.textContent = t; say.classList.toggle('warn', !!bad); }, touch = () => { dirty = true; changed++; tell(live ? 'Changes not saved. Players still see the old text.' : 'Not saved'); clearTimeout(timer); timer = setTimeout(draw, 160); };
    tell(live ? 'Published. Saving changes it for players, without a new alert.' : u.archived ? 'Archived' : id ? 'Draft' : 'New draft'); const guard = e => { if (!d.isConnected) return removeEventListener('beforeunload', guard); if (dirty) e.preventDefault(); }; addEventListener('beforeunload', guard);

    // One save at a time. What is typed meanwhile stays marked as not saved.
    function store(loud) {
      if (busy) return busy.then(() => dirty ? store(loud) : true); if (!dirty && u.rev) { if (loud) toast('Everything is saved.'); return Promise.resolve(true); }
      const at = changed; keep.disabled = true; tell('Saving…'); busy = (async () => { let r; try { r = await Live.call('owner_update_save', { u: { id: u.id, rev: u.rev, title: u.title, version: u.version, kind: u.kind, cats: u.cats, summary: u.summary, intro: u.intro, body: u.body, banner: u.banner, at: u.at } }); } catch (e) { tell(explain(e), true); return false; } finally { keep.disabled = false; busy = null; }
        u.rev = r.rev; if (at == changed) { dirty = false; tell('Saved at ' + new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })); } if (loud) toast(live ? 'Saved. Players see the new version.' : 'Draft saved.'); return true; })(); return busy;
    }
    async function leave(shut) {
      if (busy) await busy; if (!dirty) { shut(); return done(); }
      sheet('Save your changes?', (b, close) => { el('p', b, live ? 'Players still see the old version of this update.' : 'This update has changes that are not saved yet.'); const f = el('p', b); f.className = 'acts'; go(f, live ? 'Save for players' : 'Save draft', async () => { const ok = await store(); close(); if (ok) { shut(); done(); } }, 'go'); go(f, 'Close without saving', () => { dirty = false; close(); shut(); done(); }, 'bad'); el('button', f, 'Keep writing').onclick = close; });
    }

    // The live preview, only while it can be seen.
    function draw() {
      if (view == 'write' || !d.isConnected) return; const top = see.scrollTop, n = u.body.reduce((s, x) => s + x.items.filter(i => i.t.trim()).length, 0), now = { ...u, at: u.at || new Date(serverNow()).toISOString(), body: u.body.map(s => ({ ...s, items: s.items.filter(i => i.t.trim()) })), n }; see.replaceChildren();
      const head = t => el('h3', see, t); head('In the list'); const c = el('div', see); c.className = 'ud-card' + (u.kind == 'major' ? ' big' : ''); Updates.card(c, now, () => { }).inert = true; head('The whole update'); const r = el('div', see); r.className = 'up-room'; Updates.article(r, now, { scroller: see }); see.scrollTop = top;
    }

    /* the form */
    const text = (to, label, key, o = u, type = 'text', attrs = {}, hint) => { const i = field(to, label, o[key], type, attrs); if (hint) i.before(el('small', i.parentNode, hint)); i.oninput = () => { o[key] = i.value; touch(); }; return i; };
    const upload = (to, label, take, many) => { const l = el('label', to, label), i = el('input', l); l.className = 'ud-file'; i.type = 'file'; i.accept = 'image/jpeg,image/png,image/webp'; i.multiple = !!many; i.setAttribute('aria-label', label); i.onchange = async () => { const files = [...i.files]; i.value = ''; if (!files.length || i.disabled) return; i.disabled = true; const was = l.firstChild.textContent; l.firstChild.textContent = 'Sending…'; try { if (u.rev || await store()) for (const f of files) { const k = await send(u.id, f); if (k) { take(k); touch(); } } } finally { i.disabled = false; l.firstChild.textContent = was; } }; return l; };
    const tools = (to, list, x, name, again) => { const s = el('span', to), n = list.indexOf(x), b = (t, a, off, run) => { const k = el('button', s, t); k.setAttribute('aria-label', a + ' ' + name); k.title = a; k.disabled = off; k.onclick = () => { run(k); }; }; s.className = 'ud-tools'; const move = by => () => { list.splice(n, 1); list.splice(n + by, 0, x); touch(); again(x); }; b('↑', 'Move up', !n, move(-1)); b('↓', 'Move down', n == list.length - 1, move(1)); b('✕', 'Remove', false, k => { if ((x.items?.length || x.text || x.pics?.length || x.d) && !twice(k, 'Remove?')) return; list.splice(n, 1); touch(); again(); }); return s; };
    el('h3', form, 'About this update'); const f = el('div', form); f.className = 'form'; text(f, 'Title', 'title', u, 'text', { maxLength: 90 }).parentNode.classList.add('wide'); text(f, 'Version number', 'version', u, 'text', { maxLength: 24, placeholder: '2.1.0' }); const size = pick(f, 'Size', [['small', 'Small: fixes and maintenance'], ['normal', 'Normal'], ['major', 'Major: the big releases']], u.kind); size.onchange = () => { u.kind = size.value; touch(); };
    const date = field(f, 'Publication date and time', local(u.at), 'datetime-local'); date.before(el('small', date.parentNode, live ? 'A date in the future hides it until then.' : 'Empty: the moment you publish. In the future: it opens by itself.')); date.oninput = () => { const t = date.value && new Date(date.value); u.at = t && !isNaN(t) ? t.toISOString() : null; touch(); }; date.parentNode.classList.add('wide');
    text(f, 'Short description', 'summary', u, 'area', { maxLength: 240, rows: 2 }, 'One or two sentences. Shown on the card and the home page.').parentNode.classList.add('wide'); text(f, 'Introduction', 'intro', u, 'area', { maxLength: 3000, rows: 4 }, 'Opens the update. Left empty, the short description stands there.').parentNode.classList.add('wide');
    el('h3', form, 'Categories'); el('p', form, 'The first one you choose gives the update its color.').className = 'sub'; const cp = el('p', form); cp.className = 'ud-cats'; Object.entries(CATS).forEach(([k, c]) => { const b = el('button', cp); b.style.setProperty('--k', c[1]); b.innerHTML = Updates.mark(k); b.append(c[0]); b.setAttribute('aria-pressed', u.cats.includes(k)); b.onclick = () => { u.cats = u.cats.includes(k) ? u.cats.filter(x => x != k) : [...u.cats, k]; b.setAttribute('aria-pressed', u.cats.includes(k)); touch(); banner(); }; });
    el('h3', form, 'Banner'); const bn = el('div', form); bn.className = 'ud-banner';
    function banner() { bn.replaceChildren(); Updates.art(bn, { ...u, kind: 'major' }, true); const a = el('p', bn); a.className = 'acts'; upload(a, u.banner ? 'Choose another picture' : 'Upload a picture', k => { u.banner = k; banner(); }); if (u.banner) el('button', a, 'Remove the picture').onclick = () => { u.banner = null; touch(); banner(); }; else el('small', bn, 'Without a picture, ARCADIUM draws one from the version and the categories. Wide pictures fit best.'); } banner();
    el('h3', form, 'Sections'); const secs = el('div', form); const more = el('p', form); more.className = 'acts'; const add = el('button', more, 'Add a section'); add.className = 'go'; add.onclick = () => { const s = blank(); u.body.push(s); touch(); sections(s); };
    // Redrawn when something is added, moved or removed. Typing never redraws, so the cursor stays where it is.
    function sections(focus) {
      const y = form.scrollTop; secs.replaceChildren(); if (!u.body.length) el('p', secs, 'Sections hold the changes, for example “New games” or “Bug fixes”.').className = 'sub';
      u.body.forEach((s, i) => {
        const b = el('section', secs), top = el('div', b); b.className = 'ud-sec'; top.className = 'ud-sec-top'; const name = el('strong', top), label = () => { name.textContent = 'Section ' + (i + 1) + (s.title ? ': ' + s.title : ''); b.style.setProperty('--k', s.cat ? Updates.tint(s.cat) : 'var(--line)'); }; label(); tools(top, u.body, s, 'section ' + (i + 1), sections);
        const g = el('div', b); g.className = 'form'; const ti = text(g, 'Heading', 'title', s, 'text', { maxLength: 100 }); ti.addEventListener('input', label); const c = pick(g, 'Icon and color', [['', 'Same as the update'], ...Object.entries(CATS).map(([k, v]) => [k, v[0]])], s.cat); c.onchange = () => { s.cat = c.value; label(); touch(); }; text(g, 'Text (optional)', 'text', s, 'area', { maxLength: 4000, rows: 2 }).parentNode.classList.add('wide');
        const list = el('div', b), foot = el('p', b), ps = el('div', b); foot.className = 'acts'; ps.className = 'ud-pics';
        const items = to => { list.replaceChildren(); s.items.forEach((x, n) => { const r = el('div', list); r.className = 'ud-item'; const t = text(r, 'Change ' + (n + 1), 't', x, 'text', { maxLength: 160 }); text(r, 'Description (optional)', 'd', x, 'area', { maxLength: 800, rows: 1 }); const z = el('div', r); z.className = 'ud-item-foot'; const l = el('label', z), k = el('input', l); k.type = 'checkbox'; k.checked = !!x.star; l.append('Important'); k.onchange = () => { x.star = k.checked; touch(); }; tools(z, s.items, x, 'change ' + (n + 1), items); if (x == to) t.focus(); }); }; items();
        const shots = () => { ps.replaceChildren(); s.pics.forEach((p, n) => { const r = el('div', ps); Updates.pic(r, p.id, { tiny: true }); text(r, 'What it shows', 'alt', p, 'text', { maxLength: 160 }); tools(r, s.pics, p, 'picture ' + (n + 1), shots); }); }; shots();
        el('button', foot, 'Add a change').onclick = () => { const x = { t: '', d: '', star: false }; s.items.push(x); touch(); items(x); }; upload(foot, 'Add pictures', k => { s.pics.push({ id: k, alt: '' }); shots(); }, true); if (s == focus) setTimeout(() => ti.focus()); // after the scroll position is back
      }); form.scrollTop = y;
    }
    sections(); set(view);
  }
  return { page, edit };
})();
