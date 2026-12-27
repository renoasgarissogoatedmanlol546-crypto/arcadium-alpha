/* Update History: the page, the reader, the highlight on the home page and what tells players about a new update.
   Updates are written in the Owner Dashboard (online/update-desk.js). The rules are in supabase/migrations/20270108010000_updates.sql. */
Object.assign(SAY, { 'no such update': 'This update is not available any more.', 'no such picture': 'This picture is not available any more.', 'changed elsewhere': 'This update was changed in another window. Close it and open it again to see the newest version.', 'needs text': 'An update needs a title, a version number, a short description and a category before players can see it.', 'version used': 'Another published update already has this version number.', 'odd version': 'Use letters, numbers, dots and dashes for the version number, for example 2.1.0.', 'odd update': 'Something in this update cannot be saved. Check the date and the categories.', 'too much text': 'One of the texts is too long.' });
const Updates = (() => {
  'use strict';
  const CATS = {
    content: ['New content', '#ffc53d', '<path class="f" d="M12 3l2.500 5.100 5.600.8-4 4 .9 5.600L12 15.900 7 18.500l.9-5.600-4-4 5.600-.8z"/><path d="M6 21.500h12"/>'],
    games: ['New games', '#62e3c4', '<path class="f" d="M7.500 7h9a5 5 0 0 1 4.900 5.900l-.5 3a2.600 2.600 0 0 1-4.600 1.100L14.700 15H9.300l-1.600 2a2.600 2.600 0 0 1-4.600-1.100l-.5-3A5 5 0 0 1 7.500 7z"/><path d="M8.500 9.500v3M7 11h3M15.500 10v.1M17 12v.1"/>'],
    gameplay: ['Gameplay changes', '#ff9f5f', '<circle class="f" cx="12" cy="12" r="6.500"/><path d="M12 2.800v5M12 16.200v5M2.800 12h5M16.200 12h5"/>'],
    cosmetics: ['Cosmetics', '#f296ff', '<path class="f" d="M8.500 3.500L3 6.500l1.500 4.300 2.500-.8v10.500h10V10l2.500.8L21 6.500l-5.500-3c-.7 1.500-2 2.300-3.500 2.300S9.200 5 8.500 3.500z"/>'],
    features: ['Features', '#66bcff', '<rect class="f" x="3.500" y="3.500" width="17" height="17" rx="4.500"/><path d="M12 8v8M8 12h8"/>'],
    improvements: ['Improvements', '#a5e36b', '<path class="f" d="M12 3.500l7.500 7.500h-4.200v9.500H8.700V11H4.500z"/>'],
    fixes: ['Bug fixes', '#ff8b8b', '<path class="f" d="M20.500 7.200a5.200 5.200 0 0 1-7 6.300L7 20a2.100 2.100 0 0 1-3-3l6.500-6.500a5.200 5.200 0 0 1 6.300-7l-3 3 .6 3.100 3.100.6z"/>'],
    performance: ['Performance', '#5fe0ff', '<path class="f" d="M3.500 17a8.500 8.500 0 1 1 17 0z"/><path d="M12 17l4-6.500M7 13.500v.1M11 10.500v.1"/>'],
    security: ['Security', '#8fa8ff', '<path class="f" d="M12 2.800l7.500 2.800v5.900c0 4.600-3.100 7.900-7.500 9.700-4.400-1.800-7.500-5.100-7.500-9.700V5.600z"/><path d="M8.500 11.800l2.500 2.500 4.600-4.900"/>'],
    announcements: ['Announcements', '#ffa6cf', '<path class="f" d="M4 9.800v4.700l3 .2L17.500 19V5L7 9.600z"/><path d="M7.500 15l1 5H11l-1-4.200M20.500 10v4"/>'],
    maintenance: ['Maintenance', '#b4bfdc', '<path class="f" d="M10 3.500h4L18.500 19h-13z"/><path d="M3 20.500h18M8.300 9.500h7.400M7 14.200h10"/>'],
  };
  const KIND = { small: 'Small update', normal: 'Update', major: 'Major update' };
  const mark = k => `<svg class="up-ico" viewBox="0 0 24 24" aria-hidden="true">${(CATS[k] || CATS.content)[2]}</svg>`, tint = k => (CATS[k] || CATS.content)[1];
  const day = t => t ? new Date(t).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }) : 'Not published yet', many = (n, one, more) => n.toLocaleString() + ' ' + (n == 1 ? one : more);
  const chip = (to, k) => { const c = el('span', to); c.className = 'up-cat'; c.style.setProperty('--k', tint(k)); c.innerHTML = mark(k); c.append(CATS[k][0]); return c; };
  const chips = (to, cats) => { const p = el('p', to); p.className = 'up-cats'; Object.keys(CATS).filter(k => cats.includes(k)).forEach(k => chip(p, k)); return p; };
  // Without a banner: the painted side of an arcade cabinet in the colours of the update, with its version on it. The same update always looks the same.
  function cover(u) {
    const [a, b = a] = u.cats?.length ? u.cats : ['content'], c1 = tint(a), c2 = tint(b), v = u.version || '1.0', size = Math.min(150, 760 / Math.max(3, v.length)), h = [...String(u.id || v)].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7), x = 330 + h % 120, text = `<text x="320" y="${180 + size * .36}" text-anchor="middle" font-family="Bungee,sans-serif" font-size="${size}"`;
    const safe = v.replace(/[^\w .+-]/g, ''), bar = (at, w, c, o) => `<path d="M${at} 0h${w}L${at + w - 190} 360h${-w}z" fill="${c}" opacity="${o}"/>`;
    return `<svg class="up-cover" viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><path d="M0 0h640v360H0z" fill="#0e1020"/>${bar(x, 118, c1, .9)}${bar(x + 132, 46, c2, .75)}${bar(x + 192, 18, '#fff', .8)}${bar(x - 60, 34, c2, .22)}${u.kind == 'small' ? '' : bar(60 + h % 40, 16, c1, .25) + bar(96 + h % 40, 6, c1, .4)}<g transform="translate(${20 + h % 30} 150) scale(9)" fill="none" stroke="${c1}" stroke-width="1.200" stroke-linejoin="round" stroke-linecap="round" opacity=".2">${CATS[a][2]}</g>${text} fill="#0e1020" stroke="#0e1020" stroke-width="22" stroke-linejoin="round">${safe}</text>${text} fill="#fff">${safe}</text></svg>`;
  }
  /* Pictures come from the server when they are about to be seen, small ones for cards. */
  const got = new Map(); // shortcut: kept only until the page is reloaded, use the Cache API when pictures cost too much traffic
  const fetchPic = (id, tiny) => { const k = id + (tiny ? 's' : ''); if (!got.has(k)) { const p = Live.call('update_picture', { item: id, tiny: !!tiny }).then(r => URL.createObjectURL(new Blob([Uint8Array.from(atob(r.data), c => c.charCodeAt(0))], { type: r.mime }))); p.catch(() => got.delete(k)); got.set(k, p); } return got.get(k); };
  const eye = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { eye.unobserve(e.target); e.target.wake?.(); } }), { rootMargin: '300px' });
  function pic(to, id, { tiny, alt = '', failed } = {}) {
    const s = el('span', to), i = el('img', s); s.className = 'up-pic'; i.alt = alt; i.decoding = 'async';
    s.wake = async () => { try { const url = await fetchPic(id, tiny); i.src = url; await i.decode(); s.classList.add('in'); } catch (e) { s.classList.add('gone'); failed ? failed(s) : s.dataset.say = 'The picture could not be loaded.'; } }; eye.observe(s); return s;
  }
  const art = (to, u, tiny) => { const a = el('span', to); a.className = 'up-art'; const draw = () => { a.innerHTML = cover(u); }; if (u.banner) pic(a, u.banner, { tiny, failed: draw }); else draw(); return a; };

  /* ---------- cards ---------- */
  let news = new Set();
  const isNew = u => news.has(String(u.id).slice(0, 8));
  function card(to, u, run = c => read(u.id, c)) {
    const c = el('article', to); c.className = 'up-card k-' + (u.kind || 'normal'); c.dataset.key = u.id; c.style.setProperty('--k', tint(u.cats?.[0])); c.style.setProperty('--k2', tint(u.cats?.[1] || u.cats?.[0]));
    if (u.kind == 'small' && !u.banner) { const s = el('span', c); s.className = 'up-stamp'; s.innerHTML = mark(u.cats?.[0]); } else art(c, u, u.kind != 'major');
    const b = el('div', c), top = el('p', b); b.className = 'up-text'; top.className = 'up-line'; el('b', top, u.version || '–').className = 'up-ver'; const t = el('time', top, day(u.at)); if (u.at) t.dateTime = u.at; if (u.kind == 'major') el('span', top, KIND.major).className = 'up-major'; if (isNew(u)) el('span', top, 'New').className = 'up-new';
    el('h3', b, u.title || 'Untitled update'); if (u.summary) el('p', b, u.summary).className = 'up-sum'; chips(b, u.cats || []);
    const f = el('p', b); f.className = 'up-foot'; el('span', f, u.n ? many(+u.n, 'change', 'changes') : ''); const g = el('button', f, 'Read the update'); g.setAttribute('aria-label', 'Read the update ' + u.title); c.onclick = () => run(c); return c;
  }
  function hero(to, u, label = 'Latest update') {
    const c = el('article', to); c.className = 'up-hero k-' + u.kind; c.dataset.key = u.id; c.style.setProperty('--k', tint(u.cats[0])); c.style.setProperty('--k2', tint(u.cats[1] || u.cats[0])); const a = art(c, u); if (u.kind == 'major') { const m = el('span', a); m.className = 'up-motes'; m.innerHTML = '<i></i>'.repeat(9); }
    const b = el('div', c); b.className = 'up-text'; const l = el('p', b); l.className = 'up-line'; el('span', l, label).className = 'up-tag'; if (isNew(u)) el('span', l, 'New').className = 'up-new'; el('b', b, u.version).className = 'up-ver'; el('h3', b, u.title); el('p', b, u.summary).className = 'up-sum'; chips(b, u.cats);
    const f = el('p', b); f.className = 'up-foot'; const g = el('button', f, 'Read the update'); g.className = 'go'; el('span', f, day(u.at) + (+u.n ? ', ' + many(+u.n, 'change', 'changes') : '')); c.onclick = () => read(u.id, c); return c;
  }

  /* ---------- the page ---------- */
  let F = { q: '', cat: '', when: '', from: '', to: '', old: false };
  const bones = (to, n = 3) => { const d = el('div', to); d.className = 'up-bones'; d.setAttribute('role', 'status'); d.setAttribute('aria-label', 'Loading updates'); d.innerHTML = '<div><i></i><span><i></i><i></i><i></i></span></div>'.repeat(n); return d; };
  function range() {
    const at = d => new Date(d + 'T00:00').toISOString(), y = +F.when; if (F.when == 'own') { const z = F.to && new Date(F.to + 'T00:00'); if (z) z.setDate(z.getDate() + 1); return { since: F.from ? at(F.from) : null, till: z ? z.toISOString() : null }; }
    return y > 1000 ? { since: y + '-01-01T00:00:00Z', till: y + 1 + '-01-01T00:00:00Z' } : { since: y ? new Date(serverNow() - y * 864e5).toISOString() : null, till: null };
  }
  function page() {
    stop(); const app = $('#app'); app.replaceChildren(); F = { q: '', cat: '', when: '', from: '', to: '', old: false }; let rows = [], next = 0, turn = 0, total = 0, timer, first = true;
    const H = el('section', app); H.className = 'up-head'; const T = el('div', H); el('b', T, 'ARCADIUM').className = 'up-brand'; el('h2', T, 'Update History'); el('p', T, 'Every new game, change and fix, from the newest release to the first.'); const V = el('p', H); V.className = 'up-now'; V.hidden = true; const L = el('span', H); L.className = 'up-lamps'; L.setAttribute('aria-hidden', 'true'); L.innerHTML = '<i></i>'.repeat(24);
    const top = el('div', app), bar = el('form', app), rail = el('p', app), say = el('p', app), box = el('div', app), end = el('p', app); top.className = 'up-top'; bar.className = 'up-bar'; bar.hidden = rail.hidden = true; bar.onsubmit = e => e.preventDefault(); bar.setAttribute('role', 'search'); rail.className = 'up-rail'; rail.setAttribute('role', 'group'); rail.setAttribute('aria-label', 'Categories'); say.className = 'up-say'; say.setAttribute('role', 'status'); box.id = 'uplist'; box.className = 'up-list'; end.className = 'up-end';
    const lab = (text, tag) => { const l = el('label', bar, text); return el(tag, l); }, q = lab('Search', 'input'), w = lab('Published', 'select'), a = lab('From', 'input'), z = lab('Until', 'input'), s = lab('Order', 'select'), x = el('button', bar, 'Clear all filters'); q.type = 'search'; q.placeholder = 'Title, text or version'; q.maxLength = 80; a.type = z.type = 'date'; x.type = 'button'; x.className = 'up-clear'; [['', 'Newest first'], ['1', 'Oldest first']].forEach(([v, t]) => el('option', s, t).value = v);
    const own = () => { a.parentNode.hidden = z.parentNode.hidden = F.when != 'own'; }, active = () => !!(F.q.trim() || F.cat || (F.when && (F.when != 'own' || F.from || F.to)));
    q.oninput = () => { F.q = q.value; clearTimeout(timer); timer = setTimeout(get, 220); }; w.onchange = () => { F.when = w.value; own(); get(); }; a.onchange = () => { F.from = a.value; get(); }; z.onchange = () => { F.to = z.value; get(); }; s.onchange = () => { F.old = !!s.value; get(); };
    const clear = () => { F = { ...F, q: '', cat: '', when: '', from: '', to: '' }; q.value = w.value = a.value = z.value = ''; own(); get(); }; x.onclick = () => { clear(); q.focus(); }; own();
    const drawRail = r => { rail.replaceChildren(); const n = Object.values(r.cats).length; [['', 'All'], ...Object.entries(CATS).filter(([k]) => r.cats[k] || k == F.cat).map(([k, c]) => [k, c[0]])].forEach(([k, t]) => { const b = el('button', rail); if (k) { b.innerHTML = mark(k); b.style.setProperty('--k', tint(k)); } b.append(t); if (k) el('i', b, r.cats[k] || 0); b.className = k == F.cat ? 'go' : ''; b.setAttribute('aria-pressed', k == F.cat); b.onclick = () => { if (F.cat == k) return; F.cat = k; get(); }; }); rail.hidden = !n && !F.cat; Motion.tabs(rail, rail.querySelector('.go'), 'updates'); };
    const paint = () => Motion.shuffle('#uplist', e => e.dataset.key, () => { box.replaceChildren(); let m = ''; rows.forEach(u => { const k = new Date(u.at).toLocaleDateString('en-US', { year: 'numeric', month: 'long' }); if (k != m) { m = k; const h = el('h3', box, k); h.className = 'up-month'; h.dataset.key = 'm' + k; } card(box, u); }); }, 'page');
    async function get(more) {
      clearTimeout(timer); const me = ++turn; if (more !== true) next = 0; const b = first ? bones(box) : null; box.classList.add('busy'); let r; try { r = await Live.call('updates_find', { q: F.q, cat: F.cat, ...range(), oldest: F.old, page: next }); } catch (e) { if (me != turn || !box.isConnected) return; b?.remove(); box.classList.remove('busy'); end.replaceChildren(); if (first || more !== true) { box.replaceChildren(); rows = []; empty(box, 'The updates could not be loaded', explain(e), 'Try again', () => { box.replaceChildren(); get(); }); } else { toast(explain(e)); older(); } return; }
      if (me != turn || !box.isConnected) return; b?.remove(); box.classList.remove('busy'); const start = first; first = false; total = r.total; const add = r.rows.filter(u => more !== true || !rows.some(o => o.id == u.id)); rows = more === true ? [...rows, ...add] : add;
      if (start || more !== true && !active()) { V.hidden = !r.latest; if (r.latest) { V.replaceChildren('Current version '); el('b', V, r.latest.version); } if (!top.firstChild || top.firstChild.dataset.key != r.latest?.id || start) { top.replaceChildren(); if (r.latest) { hero(top, r.latest); Motion.reveal(top.children, { y: 34 }); } } if (w.options.length != r.years.length + 4) { const v = F.when; w.replaceChildren(); [['', 'Any time'], ['30', 'Last 30 days'], ['90', 'Last 90 days'], ...r.years.map(y => [y, 'In ' + y]), ['own', 'Choose dates']].forEach(([v, t]) => el('option', w, t).value = v); w.value = v; } }
      bar.hidden = r.all < 2; top.classList.toggle('away', active()); top.inert = active(); drawRail(r); if (r.all < 2) rail.hidden = true; x.hidden = !active(); say.textContent = active() ? (total ? many(total, 'update matches', 'updates match') : '') : r.all > 1 ? 'Previous updates' : '';
      if (start) { paint(); Motion.reveal(box.children, { delay: .12 }); } else paint();
      if (!r.all) empty(box, 'No updates yet', 'The first release notes will appear here as soon as they are published.').classList.add('up-none'); else if (!rows.length && active()) { const d = empty(box, 'No update matches', 'Nothing was published with these words, dates and category. Try fewer filters.', 'Clear all filters', clear); d.classList.add('up-none'); }
      older();
    }
    const older = () => { end.replaceChildren(); if (rows.length < total) { const b = el('button', end, 'Show older updates'); if (F.old) b.textContent = 'Show newer updates'; b.onclick = () => { b.disabled = true; next++; get(true); }; el('span', end, rows.length + ' of ' + total.toLocaleString()); } };
    seen(); get(); Live.hear(H, 'updates', () => { if (!H.closest('#app')) return; /* the copy that fades out after leaving */ seen(); if (!active() && next == 0) get(); });
  }

  /* ---------- a page over the page, for reading and for writing ---------- */
  let layer = null;
  function open(cls, name, from, leave) {
    layer?.shut(true); const d = el('div', document.body), was = document.activeElement, rest = [$('header'), $('#app')], before = stop; d.className = 'up-layer ' + cls; d.setAttribute('role', 'dialog'); d.setAttribute('aria-modal', 'true'); d.setAttribute('aria-label', name); d.tabIndex = -1; rest.forEach(n => n.inert = true); document.documentElement.classList.add('up-open');
    const box = from?.isConnected && !Motion.quiet('page') ? from.getBoundingClientRect() : null, hole = r => `inset(${Math.max(0, r.top)}px ${Math.max(0, innerWidth - r.right)}px ${Math.max(0, innerHeight - r.bottom)}px ${Math.max(0, r.left)}px round 18px)`, ease = 'cubic-bezier(.22,1,.36,1)';
    const L = {
      d, shut(now) {
        if (layer != L) return; layer = null; stop = before; removeEventListener('keydown', key, true); rest.forEach(n => n.inert = false); document.documentElement.classList.remove('up-open'); d.inert = true; if (!now) was?.isConnected && was.focus({ preventScroll: true });
        const r = !now && from?.isConnected && !Motion.quiet('page') && from.getBoundingClientRect(); if (now || Motion.quiet('page')) return d.remove(); const a = d.animate(r && r.bottom > 0 && r.top < innerHeight ? [{ clipPath: 'inset(0 0 0 0 round 0px)', opacity: 1 }, { clipPath: hole(r), opacity: 1, offset: .8 }, { clipPath: hole(r), opacity: 0 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: 340, easing: ease, fill: 'forwards' }); a.onfinish = a.oncancel = () => d.remove();
      }
    };
    const back = () => leave ? leave(() => L.shut()) : L.shut(), key = e => { if (e.key == 'Escape' && !document.querySelector('dialog[open]')) { e.preventDefault(); e.stopPropagation(); back(); } }; addEventListener('keydown', key, true); L.back = back; layer = L; stop = () => { L.shut(true); stop(); };
    if (box) d.animate([{ clipPath: hole(box) }, { clipPath: 'inset(0 0 0 0 round 0px)' }], { duration: 460, easing: ease }); d.focus({ preventScroll: true }); return L;
  }
  const glide = () => Motion.quiet('page') ? 'auto' : 'smooth';
  // The update itself. The owner's preview draws with the same function.
  function article(to, u, { related, scroller } = {}) {
    const A = el('article', to); A.className = 'up-doc k-' + (u.kind || 'normal'); A.style.setProperty('--k', tint(u.cats?.[0])); A.style.setProperty('--k2', tint(u.cats?.[1] || u.cats?.[0])); const n = (u.body || []).reduce((s, x) => s + x.items.length, 0);
    const H = el('div', A); H.className = 'up-lead'; if (u.kind != 'small' || u.banner) { const a = art(H, u); if (u.kind == 'major') { const m = el('span', a); m.className = 'up-motes'; m.innerHTML = '<i></i>'.repeat(9); } }
    const t = el('div', H); t.className = 'up-title'; const l = el('p', t); l.className = 'up-line'; el('b', l, u.version || '–').className = 'up-ver'; el('time', l, day(u.at)); el('span', l, KIND[u.kind || 'normal']).className = 'up-major'; el('h2', t, u.title || 'Untitled update'); chips(t, u.cats || []);
    const W = el('div', A); W.className = 'up-cols'; const secs = (u.body || []).filter(s => s.title || s.text || s.items.length || s.pics.length), nav = el('nav', W), M = el('div', W); nav.className = 'up-toc'; nav.setAttribute('aria-label', 'In this update'); M.className = 'up-main';
    if (u.intro || u.summary) el('p', M, u.intro || u.summary).className = 'up-intro';
    const stars = secs.flatMap(s => s.items.filter(i => i.star)); if (stars.length && n > 4) { const b = el('section', M); b.className = 'up-stars'; el('h3', b, 'Most important'); const ul = el('ul', b); stars.forEach(i => el('li', ul, i.t)); }
    const marks = secs.map((s, i) => {
      const S = el('section', M), h = el('h3', S), k = s.cat || u.cats?.[0]; S.className = 'up-sec'; S.style.setProperty('--k', tint(k)); const ic = el('span', h); ic.className = 'up-stamp'; ic.innerHTML = mark(k); h.append(s.title || CATS[k]?.[0] || 'Changes'); if (s.text) el('p', S, s.text).className = 'up-words';
      if (s.items.length) { const ul = el('ul', S); ul.className = 'up-items'; s.items.forEach(x => { const li = el('li', ul); if (x.star) { li.className = 'star'; el('em', li, 'Important'); } el('strong', li, x.t); if (x.d) el('p', li, x.d); }); }
      if (s.pics.length) { const g = el('div', S); g.className = 'up-shots n' + Math.min(3, s.pics.length); s.pics.forEach(p => { const f = el('figure', g), b = el('button', f); b.type = 'button'; b.setAttribute('aria-label', 'Show larger' + (p.alt ? ': ' + p.alt : '')); pic(b, p.id, { alt: p.alt }); if (p.alt) el('figcaption', f, p.alt); b.onclick = () => zoom(p); }); }
      const j = el('button', nav); j.type = 'button'; j.style.setProperty('--k', tint(k)); el('span', j, s.title || CATS[k]?.[0] || 'Changes'); if (s.items.length) el('i', j, s.items.length); j.onclick = () => S.scrollIntoView({ behavior: glide(), block: 'start' }); return [S, j];
    });
    if (secs.length < 2) { nav.remove(); W.classList.add('one'); } else if (scroller) { const now = () => { const y = scroller.getBoundingClientRect().top + 140; let at = 0; marks.forEach(([S], i) => { if (S.getBoundingClientRect().top <= y) at = i; }); marks.forEach(([, j], i) => { if (i == at) j.setAttribute('aria-current', 'true'); else j.removeAttribute('aria-current'); }); }; scroller.addEventListener('scroll', now, { passive: true }); now(); }
    if (related?.length) { const R = el('section', M); R.className = 'up-related'; el('h3', R, 'Related updates'); const g = el('div', R); related.forEach(x => card(g, { ...x, kind: 'normal' }, () => read(x.id))); }
    return A;
  }
  const zoom = p => { const d = sheet(p.alt || 'Picture', b => pic(b, p.id, { alt: p.alt })); d.classList.add('up-zoom'); };
  async function read(id, from) {
    if (Systems.is('updates')) return toast(Systems.say('updates')); if (document.body.classList.contains('playing')) return toast('Finish your game first. The update waits under Updates.'); const L = open('up-read', 'Update', from), d = L.d, bar = el('div', d), b = el('button', bar), t = el('span', bar), p = el('i', bar), room = el('div', d); bar.className = 'up-top-bar'; b.innerHTML = icon('back'); b.append('Back to Update History'); b.onclick = () => { if ($('.up-head')) L.back(); else visit(page, 'updates'); }; t.className = 'up-here'; p.className = 'up-line-read'; room.className = 'up-room'; const w = bones(room, 2);
    const tryAgain = async () => {
      let u; try { u = await Live.call('update_read', { item: id }); } catch (e) { if (!d.isConnected) return; w.remove(); room.replaceChildren(); empty(room, 'This update could not be opened', explain(e), 'Try again', () => { room.replaceChildren(); tryAgain(); }); return; }
      if (!d.isConnected || layer != L) return; w.remove(); const k = now.fresh.filter(f => f.id == id && !has('u' + f.k)).map(f => 'u' + f.k); if (k.length) { put(k); count(); } d.setAttribute('aria-label', u.title); t.textContent = u.version + '  ' + u.title; const A = article(room, u, { related: u.related, scroller: d }); const end = el('p', A.querySelector('.up-main')); end.className = 'up-end'; const e = el('button', end, 'Back to Update History'); e.className = 'go'; e.onclick = b.onclick;
      Motion.reveal(A.querySelectorAll('.up-title>*,.up-intro,.up-stars,.up-toc,.up-sec'), { y: 20, delay: .1 }); d.addEventListener('scroll', () => { const m = d.scrollHeight - d.clientHeight; p.style.transform = `scaleX(${m > 0 ? d.scrollTop / m : 1})`; bar.classList.toggle('on', d.scrollTop > 260); }, { passive: true });
    }; tryAgain();
  }

  /* ---------- telling players ---------- */
  let now = { fresh: [] };
  const has = k => S.seen.includes(k), put = l => { S.seen = [...S.seen.filter(k => !l.includes(k)), ...l].slice(-100); save(); };
  const waiting = () => now.fresh.filter(f => f.badge && !has('u' + f.k));
  function count() { const b = $('header>[data-v=updates]'), n = waiting().length; if (b) { b.dataset.n = n || ''; b.setAttribute('aria-label', 'Updates' + (n ? ', ' + n + ' new' : '')); } }
  // The page was opened: the badge has done its work, and the cards say New for this visit.
  function seen() { const l = now.fresh.filter(f => !has('u' + f.k)); news = new Set([...news, ...l.map(f => f.id.slice(0, 8))]); if (l.length) put(l.map(f => 'u' + f.k)); count(); }
  function take(r) {
    if (!r || document.body.classList.contains('playing')) return; const was = JSON.stringify(now); now = r; // during a game it waits: the next sign of life comes right after
    const tell = r.fresh.filter(f => f.note && !has('n' + f.k)); if (tell.length) { put(tell.map(f => 'n' + f.k)); tell.forEach(f => notify(f.title + '. Version ' + f.version + ' is out.', 'update', { important: true, update: f.id, major: f.kind == 'major' })); }
    count(); if (was != JSON.stringify(now)) { document.dispatchEvent(new CustomEvent('updates')); home(); }
  }
  // The highlight on the home page.
  function home() {
    const to = $('#uphome'); if (!to) return; const u = Systems.is('updates') ? null : now.home, k = u ? u.id + u.title + u.version + u.banner + u.summary + u.kind : ''; if (to.dataset.key == k) return; to.dataset.key = k; to.replaceChildren(); if (!u) return;
    const c = el('article', to); c.className = 'up-home k-' + u.kind; c.style.setProperty('--k', tint(u.cats[0])); c.style.setProperty('--k2', tint(u.cats[1] || u.cats[0])); art(c, u, true); const b = el('div', c); el('b', b, u.version).className = 'up-ver'; el('h3', b, u.title); el('p', b, u.summary); const g = el('button', c, 'Read the update'); g.className = 'go'; c.onclick = () => read(u.id, c); Motion.reveal([c]);
  }
  // Where the highlight stands: right under the cards at the top of the home page.
  function place(app) { const d = document.createElement('div'); d.id = 'uphome'; app.querySelector('.homehub').after(d); home(); }
  document.addEventListener('systems', () => { if (Systems.is('updates') && layer?.d.classList.contains('up-read')) layer.shut(true); home(); });
  return { CATS, KIND, chip, card, article, art, pic, cover, mark, tint, day, open, read, page, take, place, pics: got, get layer() { return layer; } };
})();
