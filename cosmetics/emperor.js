/* The Emperor of ARCADIUM: six pieces that were drawn as one outfit and belong to the owner's account only.
   Nothing here decides who may wear them. The server does (guard_royal in supabase/migrations/20270106050000_emperor.sql): it gives them to the owner and strips them from every other save.
   Colours: night indigo cloth, wine lining, warm gold with a bright and a dark edge, one cold gem so the gold has something to stand against. */
(() => {
  const { add, kit, sew } = Cosmetics, { P, K, L, C, KC, E, KE, R, KR, I, both, mir, spark, star, G, GU, RG, Q, A, INK, ARM, finish, FOLDS, fine } = kit, { hand, trousers, shoe, sole } = sew;
  const NIGHT = '#1d1450', DEEP = '#120b36', WINE = '#6a1236', ROSE = '#a81f4c', ICE = '#7fe3ff', EDGE = '#6b430a', LIT = '#fff3c4';
  const gold = (deg = 90) => G(['#fff4c8', '#f0c650 0.28', '#b97a16 0.6', '#ffe28a 0.8', '#8d590c'], deg), thin = (d, c, z = '') => P(d, c, `stroke="${INK}" stroke-width="1.4" stroke-linejoin="round" ${z}`);
  const cloth = (d, c, art = '', folds = '') => K(d, c) + Q(d, art) + finish(d, folds) + K(d, 'none');
  // The mark of the house: a sun over a chevron. It is on the brocade, the clasp, the belt, the boots and the crown.
  const mark = (x, y, k, c = '#e9bd4e') => `<g transform="translate(${x} ${y}) scale(${k})">` + P('M0 -9L2.200 -3.400L7.800 -5.600L4.600 -.6L9 2.600H-9L-4.600 -.6L-7.800 -5.600L-2.200 -3.400Z', c) + P('M-8 5L0 9.600L8 5V8L0 12.600L-8 8Z', c) + '</g>';
  const brocade = (x0, y0, n, m, dx, dy, k, c, o = .5) => `<g opacity="${o}">` + I(m, j => I(n, i => mark(x0 + i * dx + (j % 2 ? dx / 2 : 0), y0 + j * dy, k, c) + C(x0 + i * dx + (j % 2 ? 0 : dx / 2), y0 + j * dy + 1, 1, c))) + '</g>';
  // A cut stone with a facet that catches light now and then.
  const gem = (x, y, w, h, c, d = 0) => thin(`M${x} ${y - h}L${x + w} ${y - h * .3}L${x + w * .7} ${y + h}H${x - w * .7}L${x - w} ${y - h * .3}Z`, c) + P(`M${x} ${y - h}L${x + w * .4} ${y - h * .2}L${x} ${y + h}L${x - w * .4} ${y - h * .2}Z`, '#fff', 'opacity=".35"') + A('p', spark(x - w * .3, y - h * .4, w * .9), { t: 2.4, d, s: 0 });
  const pearl = (x, y, r) => fine.KC(x, y, r, '#fdf6ea', 'stroke-width="1"') + C(x - r * .3, y - r * .35, r * .35, '#fff');

  /* ---------- robe, armour, gauntlets and boots ---------- */
  const COAT = 'M66 149Q69 134 86 133H114Q131 134 134 149L130 180L150 236Q127 247 113 240L100 196L87 240Q73 247 50 236L70 180Z', PLATE = 'M71 148Q84 139 100 146Q116 139 129 148L126 170Q114 181 100 184Q86 181 74 170Z';
  const robe = ({ sk }) => {
    const greave = K('M75 200H99V236H65Q62 228 71 226Q77 225 75 200Z', gold(0)) + L('M77 206H98M76.500 213H98M75.500 220H98', EDGE, 1.6) + P('M79 201H84L82 234H76Z', '#fff', 'opacity=".28"') + thin('M81 206L87 199L93 206L87 219Z', WINE) + L('M66 231Q80 226 98 230', LIT, 1.4);
    const shoulder = K('M83 136Q63 118 39 129Q30 136 30 148Q46 143 56 150Q68 141 82 151Z', gold(60)) + L('M80 140Q62 126 42 133M80 144Q62 133 38 140', EDGE, 1.5) + L('M81 137.500Q63 122 43 130', LIT, 1.3)
      + K('M80 148Q66 140 52 147Q43 152 42 161Q54 156 62 161Q70 154 80 158Z', gold(80)) + L('M78 151Q65 145 50 152', EDGE, 1.4) + I(6, i => A('w', L(`M${43 + i * 6.200} ${158 - (i > 2) * 1.5}v9`, i % 2 ? '#e9bd4e' : '#b97a16', 1.7) + C(43 + i * 6.2, 168.5 - (i > 2) * 1.5, 1.5, LIT), { a: 7, t: 2.200, d: i * .28, o: `${43 + i * 6.2} 157` }))
      + thin('M52 133L61 127L69 134L61 144Z', '#2c1f78') + A('p', thin('M52 133L61 127L69 134L61 144Z', ICE), { t: 3.4, s: .15 }) + L('M36 139L31 128L41 132', EDGE, 3.4) + L('M36 139L31 128L41 132', '#f0c650', 1.8);
    const cuff = K('M47 171Q60 164 74 171L73 194Q60 201 47 194Z', gold(20)) + L('M48 176Q60 170 74 176M48 189Q60 195 73 189', EDGE, 1.4) + thin('M60 174L66 182.500L60 191L54 182.500Z', WINE) + C(60, 182.5, 1.8, LIT);
    return {
      // The standing collar rises behind the head and frames the face.
      b: K('M67 148Q42 122 37 84Q58 92 74 108L82 122H118L126 108Q142 92 163 84Q158 122 133 148Z', G([ROSE, WINE, '#3a0a24'])) + both(L('M72 142Q50 116 43 91', '#e9bd4e', 1.6) + L('M77 138Q60 114 54 97', '#e9bd4e', 1.3) + L('M81 134Q70 114 66 103', '#e9bd4e', 1.1)) + L('M67 148Q42 122 37 84Q58 92 74 108', EDGE, 4.6) + mir(L('M67 148Q42 122 37 84Q58 92 74 108', EDGE, 4.6)) + both(L('M67 148Q42 122 37 84Q58 92 74 108', '#f3cf62', 2.6) + gem(38, 84, 3.6, 4.6, ICE, .6)),
      legs: trousers({ sk, c: DEEP, leg: 'M72 186H100V200L98 232Q87 236 76 232Z', inner: L('M74 190L80 234', '#e9bd4e', 2), over: '' }),
      feet: shoe(sole('#3b2408') + greave),
      f: hand('#241a5e') + cloth(COAT, G(['#33268a', NIGHT + ' 0.45', DEEP]), brocade(52, 152, 7, 8, 17, 13, .62, '#d8ab3f', .42) + P('M88 196L100 190L112 196L118 250H82Z', DEEP) + both(L('M100 194L87 240', EDGE, 6) + L('M100 194L87 240', '#f0c650', 3.6) + A('d', L('M99 197L88 238', LIT, 1.5, 'stroke-dasharray="3 5"'), { x: -32, t: 4 })) + both(P('M50 226Q66 237 91 231L87 243Q66 250 46 239Z', gold(0)) + I(5, i => thin(`M${56 + i * 7} ${234 + i * .5}l2.600 -3.200l2.600 3.200l-2.600 3.200z`, i % 2 ? WINE : NIGHT))), FOLDS.torso + 'M72 188Q66 208 60 230M128 188Q134 208 140 230M80 192Q76 212 74 234M120 192Q124 212 126 234')
        + both(cloth(ARM, G(['#33268a', NIGHT, DEEP]), brocade(48, 146, 2, 4, 15, 13, .55, '#d8ab3f', .45), FOLDS.arm) + cuff)
        // Tabard over the robe. It hangs from the belt and moves a little later than the cape.
        + A('w', K('M89 186H111L114 232L100 243L86 232Z', G([ROSE, WINE, '#430a26'])) + L('M91 190L88.500 230.500L100 239.500L111.500 230.500L109 190', EDGE, 3) + L('M91 190L88.500 230.500L100 239.500L111.500 230.500L109 190', '#f3cf62', 1.6) + mark(100, 211, 1.02, '#f3cf62') + gem(100, 229, 3.2, 4, ICE, 1.2), { a: 1.3, t: 3, o: '100 186', d: .5 })
        + K(PLATE, gold(70)) + Q(PLATE, L('M100 146V184', EDGE, 1.6) + both(L('M96 151Q82 150 77 158Q80 170 96 176', EDGE, 1.5) + L('M94 155Q85 155 82 160Q85 168 94 171', EDGE, 1.2) + L('M86 163q4 -4 7 0q-3 4 -7 0', EDGE, 1)) + P('M70 142H86L80 182H70Z', '#fff', 'opacity=".22"') + A('m', P('M20 200L52 130H62L30 200Z', '#fff', 'opacity=".5"'), { x: 170, t: 6.5 })) + K(PLATE, 'none') + L('M73 150Q85 142 100 149Q115 142 127 150', LIT, 1.4)
        + K('M71 176Q100 188 129 176L130 188Q100 200 70 188Z', gold(0)) + L('M72 180Q100 191.500 128 180', EDGE, 1.2) + both(gem(82, 184.5, 3, 3.6, ROSE, .4) + pearl(74, 182.5, 2)) + fine.KC(100, 188, 8.4, gold(45), 'stroke-width="1.8"') + C(100, 188, 5.6, NIGHT) + mark(100, 187, .5, '#f3cf62') + A('s', I(8, i => `<g transform="rotate(${i * 45} 100 188)">${C(100, 181, .9, LIT)}</g>`), { t: 14, o: '100 188' })
        // Chain of office.
        + L('M74 146Q82 166 100 168Q118 166 126 146', EDGE, 4.4) + L('M74 146Q82 166 100 168Q118 166 126 146', '#f8da7c', 2.4, 'stroke-dasharray="3.200 2.200"') + A('g', gem(100, 167, 6, 7, ICE), { s: 1.1, t: 1.9, o: '100 167' }) + both(pearl(88, 162.5, 2.2) + pearl(79.5, 155, 2)) + both(shoulder)
    };
  };

  /* ---------- crown ---------- */
  const crown = () => {
    const band = 'M57 53Q100 36 143 53L141 38Q100 21 59 38Z', arch = 'M61 40Q56 -2 98 -10L100 -4Q72 4 72 34Z';
    return {
      // Behind the head: a slow halo of engraved rays, faint, so it reads as light on metal and not as a second hat.
      b: A('s', I(24, i => `<g transform="rotate(${i * 15} 100 52)">` + P(`M98.600 ${i % 2 ? -14 : -20}L100 ${i % 2 ? -27 : -38}L101.400 ${i % 2 ? -14 : -20}Z`, i % 2 ? '#f3cf62' : LIT, 'opacity=".8"') + '</g>') + C(100, 52, 63, 'none', 'stroke="#f3cf62" stroke-width="1.4" opacity=".75"') + C(100, 52, 58.5, 'none', 'stroke="#f3cf62" stroke-width=".8" stroke-dasharray="1 6" opacity=".9"'), { t: 46, o: '100 52' }),
      f: '<g transform="translate(9 8.5) scale(.91 .84)">' + K('M65 38Q64 8 84 2Q100 -4 116 2Q136 8 135 38Q100 24 65 38Z', G([ROSE, WINE, '#3a0a24'])) + both(L('M80 30Q78 12 90 3', '#3a0a24', 2) + L('M84 28Q83 13 92 5', '#fff', 1, 'opacity=".25"'))
        + both(K('M59 40L49 14L66 24Q70 30 72 35Z', gold(60)) + K('M76 33L72 8L88 26L89 31Z', gold(80)) + fine.KC(49, 13, 3.6, '#fdf6ea', 'stroke-width="1.4"') + fine.KC(72, 7, 3, '#fdf6ea', 'stroke-width="1.4"') + thin('M57 26l4 2l-1 6l-4 -2z', WINE)) + both(K(arch, gold(100)) + I(5, i => pearl([66, 67, 71.5, 79, 88][i], [30, 20, 11, 3, -3][i], 1.9)))
        + K('M91 29L100 8L109 29L100 34Z', gold(90)) + gem(100, 22, 4.6, 6.4, ICE, .3) + K(band, gold(90)) + Q(band, A('m', P('M10 70L34 10H44L20 70Z', '#fff', 'opacity=".55"'), { x: 170, t: 5.200 })) + L('M59 42Q100 25 141 42M58 50Q100 33 142 50', EDGE, 1.3) + gem(100, 34, 5.4, 5, ROSE) + both(gem(83, 36.5, 3.6, 3.8, ICE, .8) + gem(69, 41, 3, 3.4, ROSE, 1.4) + pearl(91.5, 34.5, 1.9) + pearl(76, 38.5, 1.9) + pearl(62.5, 44, 1.8))
        // Orb and sun on top, pendants at the temples.
        + fine.KC(100, -12, 7, '#2c1f78', 'stroke-width="2"') + L('M93.500 -12H106.500M100 -19Q104 -12 100 -5', '#f3cf62', 1.6) + E(97.5, -15, 2, 1.4, '#fff', 'opacity=".7"') + A('g', star(100, -25, 9, '#f3cf62', .5, 8, `stroke="${INK}" stroke-width="1.2"`) + C(100, -25, 2.6, '#fff'), { s: 1.14, t: 1.7, o: '100 -25' })
        + both(A('w', L('M58 52V66', '#f3cf62', 1.8, 'stroke-dasharray="2.600 1.800"') + gem(58, 71, 3, 4.6, ICE, .5), { a: 6, t: 2.300, o: '58 52' })) + '</g>'
    };
  };

  /* ---------- cape: seven gores hang from one yoke. Each swings from the shoulders a little after its neighbour, so a wave runs through the cloth. ---------- */
  const cape = () => {
    const N = 7, top = i => 68 + i * 64 / N, low = i => 14 + i * 172 / N, wine = GU([ROSE, WINE + ' 0.5', '#2f0a20'], 0, 130, 0, 246);
    const gore = i => {
      const a = top(i) - 1, b = top(i + 1) + 1, c = low(i) - 3, d = low(i + 1) + 3, m = (c + d) / 2, mid = Math.abs(i - 3), y = 244 - mid * 3, D = `M${a.toFixed(1)} 138Q${(a * .5 + c * .5 - (3 - i) * 1.6).toFixed(1)} 192 ${c.toFixed(1)} ${y}Q${m.toFixed(1)} ${y + 9} ${d.toFixed(1)} ${y}Q${(b * .5 + d * .5 - (3 - i) * 1.6).toFixed(1)} 192 ${b.toFixed(1)} 138Z`;
      const hem = (e, w, z) => L(`M${c.toFixed(1)} ${y - e}Q${m.toFixed(1)} ${y + 9 - e} ${d.toFixed(1)} ${y - e}`, z, w);
      return A('w', P(D, wine) + Q(D, brocade(m - 16, 168, 3, 6, 15, 13, .56, '#e9bd4e', .34) + P(`M${a} 138L${c} ${y + 8}H${(c + (d - c) * .3).toFixed(1)}L${(a + (b - a) * .3).toFixed(1)} 138Z`, '#0a0618', 'opacity=".34"') + P(`M${(a + b) / 2} 138L${m} ${y + 10}h7L${(a + b) / 2 + 2} 138Z`, '#ff9ab8', 'opacity=".16"') + hem(9, 16, '#f6efe0') + I(3, k => P(`M${(c + (d - c) * (.22 + k * .28)).toFixed(1)} ${y - 3 - (k % 2) * 5}l2 -6l2 6z`, INK)) + hem(17, 2.6, '#f3cf62')) + L(D.slice(0, D.indexOf('Q', D.indexOf('Q') + 1)), INK, 1.8, 'opacity=".55"'), { a: (1.1 + mid * .55).toFixed(2), t: 3.4, d: i * .42, o: '100 136' });
    };
    return {
      b: [3, 2, 4, 1, 5, 0, 6].map(gore).join('') + K('M66 140Q100 120 134 140L130 150Q100 134 70 150Z', '#f6efe0'),
      f: both(K('M69 139Q76 130 85 133L87 143Q77 141 72 148Z', '#f6efe0', 'stroke-width="1.8"') + P('M76 138l1.600 4l1.600 -4z', INK) + fine.KC(84, 142, 5.4, gold(45), 'stroke-width="1.8"') + mark(84, 141.4, .38, WINE)) + L('M88 144Q100 152 112 144', EDGE, 3.6) + L('M88 144Q100 152 112 144', '#f8da7c', 1.9, 'stroke-dasharray="2.600 1.800"')
    };
  };

  /* ---------- aura and throne hall ---------- */
  const aura = () => ({
    b: A('p', C(100, 128, 96, RG(['#ffe9a688', '#f0b93a3a 0.5', '#7b2cff00'], 100, 128, 96)), { t: 3.6, s: .55 }) + A('s', C(100, 128, 84, 'none', 'stroke="#f3cf62" stroke-width="1.2" opacity=".7"') + C(100, 128, 77, 'none', 'stroke="#f3cf62" stroke-width="3.400" stroke-dasharray="1.200 9.200" opacity=".7"') + I(8, i => `<g transform="rotate(${i * 45} 100 128)">${mark(100, 45, .62, '#f3cf62')}</g>`), { t: 60, o: '100 128' }) + A('s', C(100, 128, 90, 'none', 'stroke="#fff3c4" stroke-width="2" stroke-dasharray="46 520" stroke-linecap="round"'), { t: -9, o: '100 128' })
      + E(100, 243, 70, 10, RG(['#ffe9a6aa', '#f0b93a00'], 100, 243, 70)),
    f: I(9, i => A('r', C(22 + i * 53 % 160, 232 - i * 31 % 60, 1.2 + i % 3 * .6, i % 3 ? '#ffe28a' : '#fff'), { x: i % 2 ? 9 : -9, y: -90 - i % 4 * 22, t: 4.4 + i % 3, d: i * .73 })) + I(3, i => A('p', spark([30, 172, 150][i], [90, 122, 44][i], [6, 5, 4][i], LIT), { t: 1.6 + i * .5, d: i * .7, s: 0 }))
  });
  const hall = () => {
    const col = x => R(x - 13, 0, 26, 214, GU(['#0d0830', '#4a3a9c 0.35', '#251a66 0.6', '#0a0626'], x - 13, 0, x + 13, 0), 0) + I(4, i => R(x - 9 + i * 5.2, 14, 1.6, 190, '#0a0626', 0, 'opacity=".35"')) + R(x - 17, 206, 34, 9, '#b97a16', 1) + R(x - 15, 200, 30, 6, '#f0c650', 1) + R(x - 17, 6, 34, 8, '#e9bd4e', 1);
    const flag = (x, d) => A('w', P(`M${x - 11} 26H${x + 11}V112L${x} 124L${x - 11} 112Z`, G([ROSE, WINE, '#3a0a24'])) + L(`M${x - 8} 28V110.500L${x} 119.500L${x + 8} 110.500V28`, '#e9bd4e', 1.4) + mark(x, 66, 1, '#f3cf62') + R(x - 13, 23, 26, 4, '#e9bd4e', 1), { a: 1.4, t: 3.200, d, o: `${x} 24` });
    return R(0, 0, 200, 260, G(['#150d40', '#2b1d70 0.55', '#120a34']), 0) + P('M70 206V70Q70 28 100 14Q130 28 130 70V206Z', G(['#ffdf9a', '#c86a5a 0.5', '#3d1a5e'])) + L('M100 14V206M70 76H130M70 122H130M85 32V206M115 32V206', '#150d40', 2.6) + C(100, 60, 13, '#fff3c4') + A('p', C(100, 60, 34, RG(['#fff3c4aa', '#ffdf9a00'], 100, 60, 34)), { t: 4, s: .5 })
      + A('p', P('M78 60L20 230H92L100 70Z', '#ffe9b0', 'opacity=".16"') + P('M122 60L180 230H108L100 70Z', '#ffe9b0', 'opacity=".12"'), { t: 5, s: .5 }) + flag(50, 0) + flag(150, 1.1) + col(16) + col(184)
      + P('M0 214H200V260H0Z', '#1b1250') + P('M44 214H156L164 224H36Z', '#3a2b8c') + P('M30 226H170L182 240H18Z', '#2f2278') + P('M10 242H190L200 260H0Z', '#251a66') + L('M44 214H156M30 226H170M10 242H190', '#e9bd4e', 1.6) + P('M80 214H120L138 260H62Z', G([WINE, ROSE])) + L('M83 214L67 260M117 214L133 260', '#f3cf62', 1.6)
      + both(R(33, 176, 4, 40, '#b97a16', 1) + KE(35, 176, 8, 3, '#f0c650', 'stroke-width="1.4"') + A('g', P('M35 156Q42 167 35 174Q28 167 35 156Z', '#ffb84a') + P('M35 163Q38.500 169 35 173Q31.500 169 35 163Z', '#fff3c4'), { s: 1.16, t: .7, o: '35 174' }) + A('p', C(35, 166, 20, RG(['#ffce7a66', '#ffce7a00'], 35, 166, 20)), { t: .9, s: .5 }));
  };

  const own = { royal: 1 };
  add('top', [['emperor_top', 'Emperor’s regalia', 5, '#e9bd4e', robe, { ...own, full: 1 }]]);
  add('hat', [['emperor_hat', 'Imperial crown', 5, '#f3cf62', crown, { ...own }]]);
  add('back', [['emperor_back', 'Coronation cape', 5, '#a81f4c', cape, { ...own }]]);
  add('aura', [['emperor_aura', 'Imperial presence', 5, '#ffe28a', aura, { ...own }]]);
  add('bg', [['emperor_bg', 'The throne hall', 5, '#2b1d70', hall, { ...own }]]);
  Cosmetics.ROYAL = { wear: { top: 'emperor_top', hat: 'emperor_hat', back: 'emperor_back', aura: 'emperor_aura', bg: 'emperor_bg' }, title: 'Emperor of ARCADIUM' };
})();
