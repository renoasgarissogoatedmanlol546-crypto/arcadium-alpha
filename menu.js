/* Gives every button of the left menu its picture and colour. Order and pages are in index.html. */
const Menu = (() => {
  'use strict';
  // class f: soft fill, class s: solid
  const ART = {
    home: ['#ffb938', '<path class="f" d="M4 17.5h16V20a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M12 17V9.5M16.5 14.5h1.5"/><circle class="s" cx="12" cy="6.2" r="3.7"/>'],
    fav: ['#ff7a9c', '<path class="f" d="M12 3.4l2.7 5.5 6 .9-4.4 4.2 1.1 6L12 17.1 6.6 20l1.1-6L3.300 9.800l6-.9z"/>'],
    board: ['#7fdc94', '<path class="f" d="M9 21V7a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v14z"/><path class="f" d="M3 21v-7a1 1 0 0 1 1-1h5v8zM15 21v-10h5a1 1 0 0 1 1 1v9z"/><path d="M12 2.500v.8"/>'],
    net: ['#66bcff', '<circle class="f" cx="9" cy="8" r="3.600"/><path class="f" d="M2.500 20c0-4 2.900-6.200 6.500-6.200s6.500 2.200 6.500 6.200z"/><path d="M15.500 4.700a3.600 3.600 0 0 1 0 6.600M18.500 14.600c1.900.9 3 2.800 3 5.400"/>'],
    msgs: ['#7ee0c0', '<path class="f" d="M4 4.500h16a1.500 1.500 0 0 1 1.500 1.500v9.500a1.500 1.500 0 0 1-1.500 1.500h-8l-5 4v-4H4A1.500 1.500 0 0 1 2.500 15.500V6A1.500 1.500 0 0 1 4 4.500z"/><path d="M7 9.200h10M7 12.700h6"/>'],
    events: ['#ff8fd0', '<rect class="f" x="3" y="5" width="18" height="16" rx="2.500"/><path d="M3 9.800h18M8 2.800v4M16 2.800v4"/><path class="s" d="M12 11.500l1.100 2.300 2.500.4-1.800 1.700.4 2.500-2.200-1.200-2.200 1.200.4-2.500-1.800-1.700 2.500-.4z"/>'],
    me: ['#6fd3f2', '<rect class="f" x="2.500" y="4.500" width="19" height="15" rx="2.500"/><circle class="s" cx="8.300" cy="10.300" r="2.200"/><path d="M5 16c.5-1.700 1.700-2.500 3.300-2.500s2.800.8 3.300 2.500M15 9.500h3.500M15 13.500h3.500"/>'],
    char: ['#b99bff', '<circle class="f" cx="12" cy="5.200" r="2.900"/><path class="f" d="M8 11h8l1.500 5H15l-.7 5.500H9.700L9 16H6.500z"/>'],
    rewards: ['#ffd05c', '<path class="f" d="M4 11h16v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><rect x="2.800" y="7" width="18.400" height="4" rx="1"/><path d="M12 7v14M12 7c-1-3.500-5.500-4.300-5.500-1.600C6.500 6.800 8.500 7 12 7zM12 7c1-3.500 5.500-4.300 5.500-1.600C17.500 6.800 15.500 7 12 7z"/>'],
    ach: ['#ff9f5f', '<path d="M8.200 2.800l2.300 5M15.800 2.800l-2.300 5"/><circle class="f" cx="12" cy="14.500" r="6.500"/><path class="s" d="M12 10.800l1.100 2.300 2.500.4-1.800 1.700.4 2.500-2.200-1.200-2.200 1.200.4-2.500-1.800-1.700 2.500-.4z"/>'],
    cos: ['#f296ff', '<path class="f" d="M8.500 3.500L3 6.500l1.500 4.300 2.500-.8v10.500h10V10l2.500.8L21 6.500l-5.500-3c-.7 1.500-2 2.300-3.500 2.300S9.200 5 8.500 3.500z"/>'],
    packs: ['#62e3c4', '<path class="f" d="M5 6h14v14.500H5z"/><path d="M5 6l2.300-2.800L9.700 6 12 3.200 14.300 6l2.400-2.800L19 6"/><path class="s" d="M12.700 9l-3.500 5h2.300l-.7 3.700 3.900-5.200h-2.400z"/>'],
    pass: ['#9c98ff', '<path class="f" d="M3 7.500a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v2.700a1.900 1.900 0 0 0 0 3.600v2.700a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2.700a1.900 1.900 0 0 0 0-3.600z"/><path d="M14.500 7v1.500M14.500 11.200v1.600M14.500 15.500V17"/>'],
    shop: ['#ffc94a', '<path class="f" d="M4.500 11v9.500h15V11"/><path d="M3 8.500L5 3.500h14l2 5a2.900 2.900 0 0 1-6 .6 3 3 0 0 1-6 0 2.900 2.900 0 0 1-6-.6zM10 20.500v-5h4v5"/>'],
    updates: ['#8fd3ff', '<path class="f" d="M5 3.500h11.500a1 1 0 0 1 1 1V18a2.500 2.500 0 0 0 2.500 2.500H6.500A2.500 2.500 0 0 1 4 18V4.500a1 1 0 0 1 1-1z"/><path d="M17.500 9H20a1 1 0 0 1 1 1v8a2.500 2.500 0 0 1-2.500 2.500"/><path class="s" d="M10.700 6.500l1 2.100 2.300.3-1.700 1.600.4 2.300-2-1.100-2 1.100.4-2.300-1.700-1.600 2.300-.3z"/><path d="M7.500 16.500h6.500"/>'],
    report: ['#ff8b8b', '<path class="f" d="M6 4h12.500l-3 4.800 3 4.700H6z"/><path d="M6 21V3"/>'],
    set: ['#a9b6d8', '<path d="M6 3.500v7M6 15v5.500M12 3.500V6M12 10.500v10M18 3.500v9M18 17v3.500"/><rect class="s" x="3.600" y="10.500" width="4.800" height="4.500" rx="1.200"/><rect class="s" x="9.600" y="6" width="4.800" height="4.500" rx="1.200"/><rect class="s" x="15.600" y="12.500" width="4.800" height="4.500" rx="1.200"/>'],
    account: ['#a9b6d8', '<circle class="f" cx="8" cy="15.500" r="4.800"/><path d="M11.500 12L20.500 3M16.500 7l3 3"/>'],
    notes: ['#a9b6d8', '<path class="f" d="M5.500 17c1.300-1.500 1.500-3 1.500-6a5 5 0 0 1 10 0c0 3 .2 4.500 1.500 6z"/><path d="M10 20.500h4M12 3.500V6"/>'],
    mute: ['#a9b6d8', '<path class="f" d="M3.500 9.500H7l5-4.500v14l-5-4.500H3.500z"/><path class="yes" d="M15.500 9a4.200 4.200 0 0 1 0 6M18 6.200a8.200 8.200 0 0 1 0 11.600"/><path class="no" d="M16 9.500l5 5M21 9.500l-5 5"/>'],
    mod: ['#6ee0a8', '<path class="f" d="M12 2.800l7.500 2.800v5.900c0 4.600-3.100 7.900-7.500 9.700-4.400-1.800-7.500-5.100-7.500-9.700V5.600z"/><path d="M8.500 11.800l2.500 2.500 4.600-4.900"/>'],
    owner: ['#ffd05c', '<path class="f" d="M3.500 18.500L2.500 7l5.500 4.500 4-7 4 7L21.500 7l-1 11.500z"/>'],
  };
  const rows = h => h.style.setProperty('--rows', h.querySelectorAll(':scope>button:not(.dock)').length + 3); // tabs, the player card and the name on top and the row of small keys
  function dress(b, text = b.textContent) {
    const [color, art] = ART[b.dataset.v || b.id], tx = document.createElement('span'); tx.className = 'tx'; tx.textContent = text; b.style.setProperty('--h', color); b.replaceChildren(tx); b.insertAdjacentHTML('afterbegin', `<span class="ic"><svg viewBox="0 0 24 24" aria-hidden="true">${art}</svg></span>`);
    const h = b.parentElement; rows(h); return b;
  }
  const tint = b => b && b.parentElement.style.setProperty('--tab', b.style.getPropertyValue('--h'));
  document.querySelectorAll('header>button').forEach(b => dress(b)); return { dress, tint, rows };
})();
