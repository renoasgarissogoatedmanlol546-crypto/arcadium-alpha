/* Plays a short clip of a game over its picture while a card is hovered or focused. The clips are recorded from the real games by tools/record-previews.cjs. */
(() => {
  'use strict';
  let card, timer, video;
  const off = () => { clearTimeout(timer); card = null; if (!video) return; const v = video; video = null; v.classList.remove('on'); setTimeout(() => { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); }, 260); };
  const over = c => {
    if (c == card) return; off(); const shot = c?.querySelector('.shot'); if (!shot || Motion.calm() || !Motion.on('hover') || Systems.first('fx.previews')) return; card = c;
    timer = setTimeout(() => {
      const v = video = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.setAttribute('aria-hidden', 'true'); v.tabIndex = -1; v.disablePictureInPicture = true; v.src = 'previews/' + shot.dataset.shot + '.mp4?v=2';
      v.onplaying = () => v.classList.add('on'); v.onerror = () => v.remove(); shot.append(v); v.play().catch(() => { }); // without a clip the picture simply stays
    }, 140); // a pointer that only passes by loads nothing
  };
  const at = e => e.target.closest?.('.cab:has(.shot)') || null;
  document.addEventListener('pointerover', e => { if (e.pointerType == 'mouse') over(at(e)); });
  document.documentElement.addEventListener('pointerleave', off);
  document.addEventListener('focusin', e => { if (e.target.matches?.(':focus-visible')) over(at(e)); }); document.addEventListener('focusout', e => { if (card && !card.contains(e.relatedTarget) && !card.matches(':hover')) off(); });
  // A touch screen has no hover: the card nearest the middle plays once scrolling stops. Not with data saver on.
  let rest; const middle = () => { let best, near = innerHeight * .3; for (const s of document.querySelectorAll('.cab .shot')) { const r = s.getBoundingClientRect(), x = Math.abs(r.left + r.width / 2 - innerWidth / 2), y = Math.abs(r.top + r.height / 2 - innerHeight / 2); if (r.width && x < innerWidth / 2 && y + x / 4 < near) { near = y + x / 4; best = s; } } best ? over(best.closest('.cab')) : off(); };
  if (matchMedia('(hover: none)').matches && !navigator.connection?.saveData) document.addEventListener('scroll', () => { clearTimeout(rest); rest = setTimeout(middle, 350); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => document.hidden && off()); document.addEventListener('previews', off); document.addEventListener('click', () => setTimeout(() => card && !card.isConnected && off()));
})();
