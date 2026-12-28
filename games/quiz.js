/* Trivia Clash, Buzzer Battle and Typing Race. The questions are below: category|question|right answer|three wrong ones. */
(() => {
  'use strict';
  const { clamp, rnd, any, shuffle, sfx, hud, spray, view, W, H, TAU } = GameKit;
  const Q = `Science|Which planet is closest to the Sun?|Mercury|Venus|Mars|Earth
Science|What gas do plants take in from the air?|Carbon dioxide|Oxygen|Helium|Nitrogen
Science|How many bones does an adult human have?|206|186|226|306
Science|What is the hardest natural material?|Diamond|Quartz|Steel|Granite
Science|What is the chemical symbol for gold?|Au|Ag|Go|Gd
Science|At sea level, water boils at how many degrees Celsius?|100|90|120|80
Science|Which organ pumps blood around the body?|Heart|Liver|Lungs|Kidney
Science|What force pulls objects toward the Earth?|Gravity|Friction|Magnetism|Tension
Science|What is the largest planet in the Solar System?|Jupiter|Saturn|Neptune|Uranus
Science|What do we call animals that eat only plants?|Herbivores|Carnivores|Omnivores|Predators
Science|Which part of the cell holds most of its DNA?|Nucleus|Membrane|Ribosome|Cytoplasm
Science|What is the chemical formula for table salt?|NaCl|H2O|CO2|KBr
Science|Which vitamin does skin make in sunlight?|Vitamin D|Vitamin A|Vitamin C|Vitamin K
Science|What type of energy does a moving object have?|Kinetic|Chemical|Nuclear|Potential
Nature|What is the fastest land animal?|Cheetah|Lion|Horse|Greyhound
Nature|What is the largest animal that has ever lived?|Blue whale|Elephant|Megalodon|Giraffe
Nature|How many legs does a spider have?|8|6|10|12
Nature|What is a baby kangaroo called?|Joey|Cub|Kit|Calf
Nature|Which bird cannot fly but swims very well?|Penguin|Ostrich|Emu|Kiwi
Nature|How many hearts does an octopus have?|3|1|2|8
Nature|What do bees collect to make honey?|Nectar|Pollen|Sap|Dew
Nature|Which mammal can truly fly?|Bat|Flying squirrel|Sugar glider|Colugo
Nature|What is the tallest animal?|Giraffe|Elephant|Moose|Camel
Nature|Bamboo is the main food of which animal?|Giant panda|Koala|Sloth|Gorilla
Nature|What is a group of wolves called?|Pack|Herd|Flock|School
Nature|Which tree do acorns come from?|Oak|Maple|Pine|Birch
Geography|What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
Geography|What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
Geography|Which is the largest ocean?|Pacific|Atlantic|Indian|Arctic
Geography|In which country are the pyramids of Giza?|Egypt|Mexico|Peru|Sudan
Geography|What is the highest mountain above sea level?|Mount Everest|K2|Kilimanjaro|Denali
Geography|Which continent is the Sahara in?|Africa|Asia|Australia|South America
Geography|What is the capital of Japan?|Tokyo|Kyoto|Osaka|Seoul
Geography|Which country looks like a boot on the map?|Italy|Greece|Portugal|Norway
Geography|Which river flows through Paris?|Seine|Thames|Danube|Rhine
Geography|What is the smallest country in the world?|Vatican City|Monaco|Malta|San Marino
Geography|Which country has the largest land area?|Russia|China|Canada|United States
Geography|What is the capital of Brazil?|Brasília|Rio de Janeiro|São Paulo|Salvador
Geography|Machu Picchu is in which country?|Peru|Chile|Bolivia|Ecuador
Geography|How many continents are usually counted in English-speaking countries?|7|5|6|8
History|Who was the first person to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|John Glenn
History|In which year did the Second World War end?|1945|1939|1944|1950
History|Who was the first president of the United States?|George Washington|Abraham Lincoln|Thomas Jefferson|John Adams
History|Which ship sank on its first voyage in 1912?|Titanic|Lusitania|Bismarck|Mayflower
History|Which empire built the Colosseum?|Roman|Greek|Ottoman|Persian
History|In which year did the Berlin Wall fall?|1989|1979|1991|1961
History|Cleopatra ruled which ancient country?|Egypt|Greece|Rome|Persia
History|What did Johannes Gutenberg bring to Europe?|Printing press|Telescope|Compass|Steam engine
History|Who was the first human in space?|Yuri Gagarin|Neil Armstrong|Alan Shepard|Laika
History|The Great Wall is in which country?|China|Japan|India|Mongolia
History|Which people sailed longships from Scandinavia?|Vikings|Romans|Aztecs|Spartans
History|Who painted the ceiling of the Sistine Chapel?|Michelangelo|Leonardo da Vinci|Raphael|Donatello
Arts|Who painted the Mona Lisa?|Leonardo da Vinci|Michelangelo|Van Gogh|Picasso
Arts|Who wrote Romeo and Juliet?|William Shakespeare|Charles Dickens|Jane Austen|Mark Twain
Arts|How many keys does a standard piano have?|88|76|92|64
Arts|How many strings does a standard violin have?|4|5|6|7
Arts|Mixing blue and yellow paint makes which color?|Green|Purple|Orange|Brown
Arts|Who painted The Starry Night?|Vincent van Gogh|Claude Monet|Pablo Picasso|Salvador Dalí
Arts|What is Japanese paper folding called?|Origami|Ikebana|Haiku|Kabuki
Arts|Which large instrument has 47 strings and seven pedals?|Harp|Guitar|Cello|Sitar
Arts|Who composed the Ninth Symphony with Ode to Joy?|Beethoven|Mozart|Bach|Chopin
Arts|A haiku usually has how many lines?|3|4|5|7
Sport|How many players from one team are on a football (soccer) field?|11|9|10|12
Sport|How many rings are in the Olympic symbol?|5|4|6|7
Sport|In which sport can you score a slam dunk?|Basketball|Volleyball|Tennis|Handball
Sport|How long is a marathon, to the nearest kilometer?|42|40|26|50
Sport|What is a score of zero called in tennis?|Love|Nil|Duck|Blank
Sport|How many pins are used in ten-pin bowling?|10|9|12|15
Sport|Which piece can jump over others in chess?|Knight|Bishop|Rook|Queen
Sport|How many points is a touchdown worth before the extra play?|6|7|5|3
Sport|In which country did judo begin?|Japan|China|Korea|Brazil
Sport|What color is the ball numbered 8 in pool?|Black|Red|Yellow|Green
Numbers|How many sides does a hexagon have?|6|5|7|8
Numbers|What is 12 times 12?|144|124|132|154
Numbers|What is the only even prime number?|2|4|6|0
Numbers|How many degrees are in a right angle?|90|45|180|60
Numbers|What is the square root of 81?|9|8|7|11
Numbers|How many minutes are in a day?|1,440|1,240|1,400|2,400
Numbers|What Roman numeral stands for 50?|L|C|X|D
Numbers|How many zeros are in one million?|6|5|7|9
Numbers|What do the angles of a triangle add up to?|180 degrees|90 degrees|360 degrees|270 degrees
Numbers|What is one quarter as a percentage?|25%|20%|40%|15%
Technology|What does CPU stand for?|Central Processing Unit|Computer Power Unit|Core Program Utility|Central Print Unit
Technology|How many bits are in a byte?|8|4|16|10
Technology|What does WWW stand for?|World Wide Web|Wide World Web|World Web Works|Web World Wide
Technology|Which key usually cancels or closes something?|Escape|Shift|Tab|Home
Technology|What is the base of the binary number system?|2|8|10|16
Technology|What language gives web pages their structure?|HTML|Python|SQL|C
Technology|What does USB stand for?|Universal Serial Bus|United System Board|Universal System Backup|Ultra Speed Bus
Technology|Which device sends paper pictures over a phone line?|Fax machine|Scanner|Modem|Router
Food|What is the main ingredient of guacamole?|Avocado|Cucumber|Peas|Lime
Food|Which country does sushi come from?|Japan|China|Thailand|Vietnam
Food|What is tofu made from?|Soybeans|Rice|Milk|Wheat
Food|What fruit is dried to make raisins?|Grapes|Plums|Dates|Figs
Food|Which nut is used to make marzipan?|Almond|Walnut|Cashew|Peanut
Food|What is the most used spice in curry that makes it yellow?|Turmeric|Paprika|Cumin|Pepper
Food|Which grain is used for risotto?|Rice|Barley|Corn|Oats
Food|What gives bread its rise?|Yeast|Salt|Sugar|Butter`.split('\n').map(l => { const [cat, q, ...o] = l.split('|'); return { cat, q, right: o[0], all: o }; });
  const TINT = { Science: '#54c8ff', Nature: '#5fd08a', Geography: '#3ee6b0', History: '#e0a25c', Arts: '#ff8fc7', Sport: '#ff8a4d', Numbers: '#8ea2ff', Technology: '#7fe8ff', Food: '#ffd34d' }, FACE = { Science: '⚛️', Nature: '🌿', Geography: '🌍', History: '🏛️', Arts: '🎭', Sport: '🏆', Numbers: '🔢', Technology: '💾', Food: '🍜' };
  // questions that were not asked lately come first
  const seen = []; const deck = n => { const l = [...shuffle(Q.filter(q => !seen.includes(q))), ...shuffle(seen)].slice(0, n); for (const q of l) { const i = seen.indexOf(q); if (i >= 0) seen.splice(i, 1); seen.push(q); } while (seen.length > 60) seen.shift(); return l; };

  /* ---------- Trivia Clash: ten questions against a rival, faster is worth more ---------- */
  Games.trivia = a => {
    a.steady = true; const box = el('div', a.box), top = el('div', box), card = el('div', box), opts = el('div', box), TIME = 12, SKILL = [.45, .6, .75, .9][a.d], list = deck(10); box.className = 'tq'; top.className = 'tq-top'; card.className = 'tq-card'; opts.className = 'tq-opts';
    const side = (name, face) => { const d = el('div', top), p = el('span', d, face), t = el('div', d), b = el('small', t, name), n = el('b', t, '0'), m = el('i', el('u', t)); d.className = 'tq-side'; return { d, n, m, pts: 0 }; }, me = side('You', S.av || '🙂'), dial = el('div', top), cpu = side('Clash bot', '🤖'); dial.className = 'tq-dial'; const left = el('b', dial);
    let i = -1, t = 0, pick = null, bot = null, wait = 0, combo = 0, sc = 0, cur, btns = [];
    const add = (s, n) => { s.pts += n; s.n.textContent = s.pts.toLocaleString(); s.m.style.width = clamp(s.pts / 1500 * 100, 0, 100) + '%'; s.d.classList.remove('up'); void s.d.offsetWidth; s.d.classList.add('up'); };
    const next = () => { if (++i >= list.length) { const w = me.pts - cpu.pts; if (w > 0) a.score(sc += 100); return a.end(w > 0 ? 'You win the clash!' : w < 0 ? 'The computer wins the clash' : 'A perfect draw'); } cur = list[i]; t = TIME; pick = null; card.style.setProperty('--c', TINT[cur.cat]); card.replaceChildren(); const h = el('p', card, FACE[cur.cat] + ' ' + cur.cat); h.className = 'tq-cat'; el('small', h, 'Question ' + (i + 1) + ' of ' + list.length); const q = el('h3', card, cur.q); q.setAttribute('aria-live', 'polite'); card.classList.remove('flip'); void card.offsetWidth; card.classList.add('flip'); opts.replaceChildren(); btns = shuffle(cur.all).map((o, k) => { const b = el('button', opts); el('kbd', b, k + 1); el('span', b, o); b.o = o; b.style.setProperty('--i', k); b.onclick = () => choose(b); return b; }); const ok = Math.random() < SKILL; bot = { at: rnd(2, [9, 7.5, 6, 4.5][a.d]), o: ok ? cur.right : any(cur.all.slice(1)), done: false }; };
    const settle = () => { wait = 1.7; for (const b of btns) { b.disabled = true; if (b.o == cur.right) b.classList.add('yes'); else if (b == pick?.b) b.classList.add('no'); if (bot.o == b.o) el('em', b, '🤖'); } if (!bot.done) bot.done = true; if (bot.o == cur.right) add(cpu, 60 + Math.round((TIME - bot.at) / TIME * 90)); };
    const choose = b => { if (a.paused() || pick || wait > 0) return; pick = { b, t }; b.classList.add('mine'); if (b.o == cur.right) { combo++; const n = 60 + Math.round(t / TIME * 90) + Math.min(5, combo - 1) * 10; add(me, n); a.score(sc += Math.round(n / 3)); sfx.combo(combo * 2); spray(b, ['spark', '⭐'], 12, [TINT[cur.cat], '#fff']); if (combo > 1) { const c = el('span', card, combo + ' in a row'); c.className = 'tq-combo'; } } else { combo = 0; sfx.bad(); card.classList.add('quake'); setTimeout(() => card.classList.remove('quake'), 400); } settle(); };
    a.onKey = k => /^[1-4]$/.test(k) && btns[+k - 1] && choose(btns[+k - 1]); a.loop(dt => { if (wait > 0) { if ((wait -= dt) <= 0) next(); return; } const was = Math.ceil(t); t -= dt; left.textContent = Math.max(0, Math.ceil(t)); dial.style.setProperty('--p', clamp(t / TIME, 0, 1)); dial.classList.toggle('low', t < 4); if (Math.ceil(t) != was && t < 4 && t > 0) sfx.tick(); if (!bot.done && TIME - t >= bot.at) { bot.done = true; cpu.d.classList.add('ready'); setTimeout(() => cpu.d.classList.remove('ready'), 700); } if (t <= 0) { combo = 0; sfx.bad(); settle(); } });
    let rest = 0; a.bot = dt => { if (pick || wait > 0) return rest = 0; if ((rest += dt) > 1.5) { const o = Math.random() < .85 ? cur.right : cur.all[1]; choose(btns.find(b => b.o == o)); } }; next();
  };

  /* ---------- Buzzer Battle: the question appears word by word, the first to buzz may answer ---------- */
  Games.buzzer = a => {
    a.steady = true; const box = el('div', a.box), stand = el('div', box), screen = el('div', box), opts = el('div', box), big = el('button', box), GOAL = 7, list = deck(40), names = a.two ? ['Player 1', 'Player 2'] : ['You', 'Rex', 'Ivy'], faces = a.two ? ['🟥', '🟦'] : [S.av || '🙂', '🦖', '🦉'], hues = ['#ff4d5f', '#3aa8ff', '#3ee6b0']; box.className = 'bz'; stand.className = 'bz-stand'; screen.className = 'bz-screen'; screen.setAttribute('aria-live', 'polite'); opts.className = 'tq-opts'; big.className = 'bz-big'; big.innerHTML = '<span></span><b>BUZZ</b>'; big.setAttribute('aria-label', 'Buzz'); if (a.two) { big.hidden = true; }
    const P = names.map((n, i) => { const d = el('div', stand); d.className = 'bz-pod'; d.style.setProperty('--c', hues[i]); el('span', d, faces[i]); el('small', d, n); const p = el('b', d, '0'); if (a.two) { const b = el('button', d, 'Buzz (' + ['A', 'L'][i] + ')'); b.onclick = () => buzz(i); } return { d, p, pts: 0, out: false }; });
    let i = -1, cur, words, shown = 0, state = 'gap', who = -1, t = 0, wait = .6, plan = [], sc = 0, btns = [];
    const say = m => { const s = screen.querySelector('small'); if (s) s.textContent = m; };
    const next = () => { cur = list[++i % list.length]; words = cur.q.split(' '); shown = 0; state = 'read'; t = 0; who = -1; P.forEach(p => { p.out = false; p.d.className = 'bz-pod'; }); screen.replaceChildren(); el('small', screen, cur.cat + '. First to ' + GOAL + ' points'); el('h3', screen); opts.replaceChildren(); btns = []; big.disabled = false; plan = P.map((_, k) => !k || a.two ? 1e9 : words.length * .19 * rnd([.75, .6, .45, .35][a.d], 1.05) + rnd(.5, [2.6, 1.8, 1.2, .7][a.d])); };
    const buzz = k => { if (a.paused() || state != 'read' || P[k].out || shown < 2) return; state = 'answer'; who = k; t = 5; P[k].d.classList.add('on'); note([740, 520, 620][k], .3, 'sawtooth', .8, 0, .9); if (!calm()) { screen.classList.add('hit'); setTimeout(() => screen.classList.remove('hit'), 300); } spray(P[k].d, ['spark'], 14, [hues[k], '#fff']); say(names[k] + (names[k] == 'You' ? ' buzzed. Answer now!' : ' buzzed first!')); big.disabled = true; btns = shuffle(cur.all).map((o, n) => { const b = el('button', opts); el('kbd', b, n + 1); el('span', b, o); b.o = o; b.style.setProperty('--i', n); b.disabled = k > 0 && !a.two; b.onclick = () => answer(o); return b; }); wait = rnd(.8, 1.5); };
    const answer = o => { if (state != 'answer' || a.paused()) return; const ok = o == cur.right, early = shown < words.length; if (ok) { const n = early ? 2 : 1; P[who].pts += n; P[who].p.textContent = P[who].pts; P[who].d.classList.add('won'); if (!who) { a.score(sc += early ? 40 : 25); sfx.power(); } else if (a.two) sfx.power(); else sfx.hit(); say(names[who] + (early ? ' got it early: +2' : ' got it: +1')); btns.find(b => b.o == o).classList.add('yes'); spray(P[who].d, ['confetti', '⭐'], 20); done(); }
      else { sfx.bad(); btns.find(b => b.o == o)?.classList.add('no'); P[who].out = true; P[who].d.classList.remove('on'); P[who].d.classList.add('out'); if (P[who].pts && early) { P[who].pts--; P[who].p.textContent = P[who].pts; } say(names[who] + ' missed' + (early ? ' and loses a point' : '')); if (P.every(p => p.out)) { btns.find(b => b.o == cur.right).classList.add('yes'); return done(); } state = 'back'; wait = 1; } };
    const done = () => { state = 'gap'; wait = 2; btns.forEach(b => b.disabled = true); screen.querySelector('h3').textContent = cur.q; const w = P.findIndex(p => p.pts >= GOAL); if (w >= 0) { if (!w) a.score(sc += 80); a.finish(a.two ? names[w] + ' wins!' : w ? 'The computer wins (' + names[w] + ')' : 'You win the battle!', 1.4); } };
    big.onclick = () => buzz(0); a.onKey = k => { if (a.two) { if (k == 'a') buzz(0); if (k == 'l') buzz(1); } else if (k == ' ' || k == 'Enter') buzz(0); if (/^[1-4]$/.test(k) && state == 'answer' && (!who || a.two)) answer(btns[+k - 1].o); };
    a.loop(dt => {
      if (state == 'gap') { if ((wait -= dt) <= 0) next(); return; } if (state == 'back') { if ((wait -= dt) <= 0) { opts.replaceChildren(); btns = []; state = 'read'; big.disabled = P[0].out; plan = plan.map(p => p == 1e9 ? p : t + rnd(.5, 1.6)); t = 0; plan = P.map((p, k) => !k || a.two ? 1e9 : rnd(.6, [2.8, 2, 1.4, .9][a.d])); } return; }
      if (state == 'read') { t += dt; const n = Math.min(words.length, Math.max(shown, 1 + Math.floor(t / .19))); if (n != shown) { shown = n; const h = screen.querySelector('h3'); while (h.children.length < n) el('span', h, words[h.children.length] + ' '); if (n % 2) sfx.tick(); } P.forEach((p, k) => { if (!p.out && t > plan[k]) buzz(k); }); if (t > words.length * .19 + 7) { say('Time! It was ' + cur.right); sfx.bad(); done(); } return; }
      t -= dt; P[who].d.style.setProperty('--p', clamp(t / 5, 0, 1)); if (who && !a.two && (wait -= dt) <= 0) return answer(Math.random() < [.5, .62, .75, .88][a.d] ? cur.right : any(cur.all.slice(1))); if (t <= 0) answer('');
    });
    let rest = 0; a.bot = dt => { if (state == 'read' && shown > words.length * .6) { if ((rest += dt) > .3) { rest = 0; buzz(0); } } else if (state == 'answer' && !who && (rest += dt) > .7) { rest = 0; answer(Math.random() < .85 ? cur.right : cur.all[1]); } };
  };

  /* ---------- Typing Race: a night circuit, one clean word at a time ---------- */
  const TEXTS = ['The lights go out and four engines scream toward the first corner. Hold your nerve, brake late, and the race is yours.', 'A small robot woke up in a quiet arcade. Every screen was dark except one, and that one was asking for a second player.', 'Rain drummed on the roof while the old clock counted the hours. Somewhere below, a door that was always locked stood open.', 'Good maps show you where the roads are. Great maps show you where the stories happened and leave a corner blank for yours.', 'The baker started before sunrise, folding butter into dough until the whole street smelled of warm bread and morning coffee.', 'High above the city, a kite pulled hard against its string. The wind had plans, but so did the girl holding the other end.', 'Every champion was once a beginner who refused to stop. Practice slowly, repeat the hard part, and speed will come to you.', 'The lighthouse keeper wrote one line in the log each night: calm sea, clear sky, and a green light far out on the water.', 'Deep in the forest the river splits in two. Take the left branch for the falls, or the right one if you like a mystery.', 'She packed a torch, two apples and a very long rope. The cave was only a rumor, but rumors are how adventures begin.', 'The train climbed through snow so bright it hurt to look at. At the top, everyone on board began to clap at the same time.', 'A comet passes this way once in seventy years. The whole town sat on the hill with blankets, tea and nothing else to do.'];
  Games.typing = a => {
    a.steady = true; const g = view(a, 'Race track with four cars'), x = g.x, text = el('p', a.box), form = el('div', a.box), inp = el('input', form), h = hud(a, ['Words per minute', 'Accuracy', 'Place']), T = any(TEXTS), words = T.split(' '); text.className = 'ty-text'; form.className = 'ty-in'; Object.assign(inp, { autocomplete: 'off', spellcheck: false }); inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.setAttribute('aria-label', 'Type the text here');
    const spans = words.map((w, i) => { const s = el('span', text); for (const c of w) el('i', s, c); if (i < words.length - 1) text.append(' '); return s; }), RIV = [['Bolt', '#54c8ff'], ['Vera', '#ffc53d'], ['Kilo', '#7ee787']].map(([n, c], i) => ({ n, c, wpm: ([22, 38, 56, 80][a.d]) * rnd(.82, 1.12) + i * 2, at: 0, end: 0 })), LEN = T.length; let k = 0, good = 0, typed = 0, bad = 0, t = 0, me = { n: 'You', c: '#ff4d7d', at: 0, end: 0 }, streak = 0, scroll = 0, boost = 0, places = 0, prev = '';
    const paint = () => { const v = inp.value, w = words[k]; spans.forEach((s, i) => { s.className = i < k ? 'ok' : i == k ? 'now' : ''; }); if (!w) return; [...spans[k].children].forEach((c, i) => c.className = i < v.length ? (v[i] == w[i] ? 'y' : 'n') : i == v.length ? 'at' : ''); inp.classList.toggle('bad', !w.startsWith(v.trimEnd())); };
    inp.oninput = () => { if (a.paused() || me.end) { inp.value = prev; return; } const v = inp.value, w = words[k]; if (v.length > prev.length) { typed++; if (w.startsWith(v) || v == w + ' ') { note(520 + v.length * 30, .03, 'sine', 1, 0, .5); } else { bad++; streak = 0; note(150, .06, 'square', .7, 0, .6); } } prev = v; const last = k == words.length - 1; if (v == w + ' ' || (last && v == w)) { good += w.length + 1; k++; inp.value = prev = ''; streak++; boost = 1; if (streak % 5 == 0) { sfx.power(); g.say('Clean x' + streak, 130, 60, '#ffd34d', 18); } if (k >= words.length) { me.at = 1; me.end = ++places; const wpm = Math.round(LEN / 5 / (t / 60)), acc = Math.max(0, 1 - bad / Math.max(1, typed)); a.score(Math.round(wpm * 3 * acc) + [120, 60, 25, 0][me.end - 1]); g.burst(330, 180, { n: 50, color: ['#ffd34d', '#ff4d7d', '#54c8ff', '#fff'], square: true, glow: false, speed: 230 }); a.finish(me.end == 1 ? 'You win at ' + wpm + ' words a minute!' : 'You came ' + ['', '2nd', '3rd', '4th'][me.end - 1] + ' at ' + wpm + ' words a minute', 1.2); } } paint(); };
    a.box.addEventListener('click', () => !a.paused() && inp.focus()); paint(); let was = true;
    a.loop(dt => { if (was) { was = false; inp.focus(); } t += dt; boost = Math.max(0, boost - dt * 2); if (!me.end) me.at = (good + (words[k] && words[k].startsWith(inp.value) ? inp.value.length : 0)) / LEN; for (const r of RIV) if (!r.end) { r.at += r.wpm * 5 / 60 / LEN * dt * (1 + Math.sin(t * 1.3 + r.wpm) * .25); if (r.at >= 1) { r.at = 1; r.end = ++places; } } const wpm = t > 1 ? Math.round(good / 5 / (t / 60)) : 0; h['Words per minute'](wpm); h.Accuracy(Math.round(100 * (1 - bad / Math.max(1, typed))) + '%'); h.Place(['1st', '2nd', '3rd', '4th'][RIV.filter(r => r.end ? !me.end || r.end < me.end : r.at > me.at).length]); scroll += dt * (120 + wpm * 5); if (places >= 3 && !me.end && t > 240) a.end('Time is up'); });
    let rest = 0; a.bot = dt => { if ((rest += dt) < .085 || me.end) return; rest = 0; const w = words[k]; inp.value = inp.value.length < w.length ? w.slice(0, inp.value.length + 1) : w + ' '; inp.oninput(); };
    a.onPause = p => { if (!p) setTimeout(() => inp.focus()); };
    g.c.classList.add('short'); const car = (r, Y, mine, now) => { const X = 34 + clamp(r.at, 0, 1) * 372, j = Math.sin(now * 40 + Y) * .5; g.oval(X, Y + 12, 34, 5, '#0007'); if (mine && boost > 0) { g.glow(X - 34, Y + 2, 26 * boost + 8, '#ff9a3d', 1); g.poly('#ffd34d', X - 28, Y - 3, X - 28, Y + 7, X - 34 - boost * 26, Y + 2); } g.poly(g.fade(0, Y - 14, 0, Y + 10, '#fff', r.c, '#1a0b2a'), X - 30, Y + 6, X - 28, Y - 5, X - 12, Y - 7, X - 4, Y - 14, X + 12, Y - 14, X + 20, Y - 6, X + 34, Y - 2, X + 35, Y + 7); g.poly('#0c1430', X - 5, Y - 7, X, Y - 12, X + 10, Y - 12, X + 16, Y - 6); g.box(X - 32, Y - 13, 8, 3, r.c); for (const o of [-17, 19]) { g.circle(X + o, Y + 8 + j, 6.5, '#12121e'); g.circle(X + o, Y + 8 + j, 3, '#c9d2ee'); } g.glow(X + 38, Y + 2, 22, '#fff6c9', .8); g.text(r.n, X, Y - 21, 9, mine ? '#ffd34d' : '#fff'); };
    g.draw((dt, now) => { g.put(g.still('sky', W, H, x => { g.box(0, 0, W, H, g.fade(0, 0, 0, 150, '#0b0830', '#3a1560', '#ff5d73')); g.circle(360, 104, 44, '#ffd08a'); g.box(0, 118, W, H, '#17142e'); }));
      for (let i = 0; i < 16; i++) { const X = ((i * 47 - scroll * .12) % 750 + 750) % 750 - 60, hh = 26 + i * 37 % 46; g.box(X, 120 - hh, 34, hh, '#1b0f3d'); for (let q = 0; q < 4; q++) if ((i + q) % 3) g.box(X + 6 + q * 7, 126 - hh, 3, 4, '#ffd98a90'); } g.box(0, 118, W, 16, '#2b2356'); for (let i = 0; i < 14; i++) { const X = ((i * 44 - scroll * .8) % 616 + 616) % 616 - 40; g.box(X, 122, 22, 7, i % 2 ? '#ff5d73' : '#fff'); } g.box(0, 134, W, 226, '#221d3f'); for (let l = 0; l < 4; l++) { const Y = 134 + l * 56; if (l) for (let i = 0; i < 9; i++) g.box(((i * 66 - scroll) % 594 + 594) % 594 - 40, Y - 1.5, 34, 3, '#ffffff40'); } for (let i = 0; i < 28; i++) g.box(410 + i % 2 * 8, 134 + i * 8, 8, 8, '#ffffffc0'); [me, ...RIV].forEach((r, i) => car(r, 170 + i * 56, !i, now)); });
  };
})();
