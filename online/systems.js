/* What the owner has switched off, and the maintenance screen that stands in its place.
   The list comes with every sign of life from the server (beat) and right after a change. The server refuses what is off by itself (20270106030000_system_controls.sql): this file only tells the player why. */
const Systems = (() => {
  'use strict';
  let off = {}, last = null;
  const VIEW = { net: 'friends', msgs: 'messages', shop: 'market', packs: 'packs', pass: 'pass', rewards: 'rewards', events: 'events', board: 'board', char: 'cosmetics', cos: 'cosmetics', ach: 'achievements', updates: 'updates' };
  // Animations that rest for everyone: which of the player's own switches they stand for.
  const FX = { 'fx.cosmetics': ['idle', 'show', 'preview', 'equip'], 'fx.background': ['world'], 'fx.pages': ['page', 'other'] };
  const first = (...ids) => ids.find(i => off[i]), game = id => first('games', 'game:' + id), playing = () => document.body.classList.contains('playing');
  const fx = () => Object.fromEntries(Object.keys(FX).filter(k => off[k]).flatMap(k => FX[k].map(x => [x, true])));
  // A pack that is already open is the player's own: it can always be kept or sold.
  const page = v => { const id = VIEW[v]; return id && off[id] && !(id == 'packs' && S.pend.id) ? id : undefined; };
  const say = id => { const o = off[id]; return (o?.name || 'This') + (o?.mode == 'disabled' ? ' is switched off at the moment.' : ' is being worked on at the moment.') + (o?.message ? ' ' + o.message : ''); };
  const ART = '<svg viewBox="0 0 220 230" aria-hidden="true"><path d="M52 34Q52 14 72 14H148Q168 14 168 34L176 214H44Z" fill="#221a47" stroke="#0d0820" stroke-width="6" stroke-linejoin="round"/><path d="M62 28H158V52H62Z" fill="var(--c)"/><path d="M66 64H154L158 126H62Z" fill="#0b0a18" stroke="#0d0820" stroke-width="5" stroke-linejoin="round"/><path class="mt-line" d="M72 78H148" stroke="var(--c)" stroke-width="3" opacity=".7"/><path d="M54 138H166L174 164H46Z" fill="#33276a" stroke="#0d0820" stroke-width="5" stroke-linejoin="round"/><circle cx="82" cy="150" r="7" fill="#ff5d73"/><circle cx="122" cy="151" r="5" fill="#6f679c"/><circle cx="140" cy="151" r="5" fill="#6f679c"/><path d="M92 182H128V204H92Z" fill="#0d0820"/><g class="mt-sign"><path d="M110 62L74 92M110 62L146 92" stroke="#d9d2f5" stroke-width="3" fill="none"/><circle cx="110" cy="62" r="4" fill="#d9d2f5"/><rect x="58" y="90" width="104" height="38" rx="5" fill="#ffc53d" stroke="#0d0820" stroke-width="4"/><path d="M58 121L66 128M70 90L108 128M94 90L132 128M118 90L156 128M142 90L162 110" stroke="#0d0820" stroke-width="7" opacity=".16"/><path d="M96 101l8 8M104 101l-8 8M116 101l8 8M124 101l-8 8" stroke="#0d0820" stroke-width="4" stroke-linecap="round"/><path d="M98 119Q110 113 122 119" stroke="#0d0820" stroke-width="4" fill="none" stroke-linecap="round"/></g></svg>';
  // to: where it stands. retry: what opens the real thing as soon as it is back.
  function screen(to, id, retry) {
    const o = off[id] || {}, d = el('section', to); d.className = 'maint'; d.sys = id; d.retry = retry; d.setAttribute('role', 'status'); const a = el('div', d); a.className = 'mt-art'; a.innerHTML = ART; const t = el('div', d);
    el('h2', t, o.name || 'This part'); el('p', t, o.mode == 'disabled' ? 'Switched off for now' : 'Down for maintenance').className = 'mt-state';
    el('p', t, o.message || (o.mode == 'disabled' ? 'This part of ARCADIUM is not available at the moment.' : 'We are working on it so it runs well for you.')).className = 'mt-why'; if (o.back) { const p = el('p', t, 'Expected back: '); el('b', p, new Date(o.back).toLocaleString('en-US', { weekday: 'long', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })); }
    el('p', t, 'Your progress, items and ARC are safe. This page opens by itself when it is back.').className = 'sub'; const b = el('p', t); b.className = 'acts'; const h = el('button', b, 'Go to Home'); h.className = 'go'; h.onclick = () => visit(home, 'home'); el('button', b, 'Check again').onclick = async e => { e.target.disabled = true; await Live.beat(); if (e.target.isConnected) { e.target.disabled = false; toast((o.name || 'This part') + ' is still off.'); } }; return d;
  }
  // Every page change comes through here.
  function draw(render, v) { last = { render, v }; const id = page(v); if (id) screen(clear(), id, () => visit(render, v)); else render(); }
  const clear = () => { const a = $('#app'); a.replaceChildren(); return a; };
  // The part a player is in was switched off or on while they are in it.
  function take(now) {
    if (!now || JSON.stringify(now) == JSON.stringify(off)) return; const was = off; off = now; hud(); if (off['fx.previews']) document.dispatchEvent(new Event('previews'));
    const shown = document.querySelector('#app .maint'); document.dispatchEvent(new CustomEvent('systems'));
    if (shown) { if (!off[shown.sys]) { shown.retry?.(); toast((was[shown.sys]?.name || 'It') + ' is back.'); } else if (JSON.stringify(was[shown.sys]) != JSON.stringify(off[shown.sys])) shown.replaceWith(screen(document.createElement('div'), shown.sys, shown.retry)); return; }
    if (playing()) { const id = game(voice); if (id && !was[id]) toast(off[id].name + ' will close for maintenance. You can finish this round, and it counts.'); return; }
    if (last && page(last.v) && !was[VIEW[last.v]] && !document.querySelector('#cine') && !asking) return visit(last.render, last.v);
    if (last?.v == 'home' && document.querySelector('#list')) { list(); document.querySelectorAll('#app .shot').forEach(s => mark(s, s.dataset.shot)); }
  }
  const mark = (s, id) => { const on = game(id), b = s.querySelector('.shut'); if (on && !b) el('b', s, off[on].mode == 'disabled' ? 'Switched off' : 'Maintenance').className = 'shut'; if (!on) b?.remove(); };
  // On the picture of a game.
  const label = id => { const o = game(id); return o ? `<b class="shut">${off[o].mode == 'disabled' ? 'Switched off' : 'Maintenance'}</b>` : ''; };
  return { is: id => !!off[id], first, game, fx, page, say, screen, draw, take, label };
})();
