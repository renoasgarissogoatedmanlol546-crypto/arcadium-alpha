-- 300 achievements that the server checks itself, and the reward for all of them.
-- Until now the page said which achievements were done. From here on it only asks: ach_values() works out every number from finished games, receipts, items, friends and claims.
-- Nothing that was completed is lost: claims stay, what a save says is completed is booked one last time, and progress from before the server counted games is kept in achievement_base.
alter table public.game_rules add column cap integer, add column cat text;
alter table public.achievements add column metric text, add column goal bigint, add column tier integer not null default 0 check (tier between 0 and 5), add column arc integer not null default 25, add column gems integer not null default 0,
  add column hidden boolean not null default false, add column detail text not null default '', add column icon text not null default '';

-- ACHIEVEMENTS START (made by tools/build-catalog.cjs from achievements/list.js)
update public.game_rules r set cap = v.cap, cat = v.cat from (values
  ('carhw', 100000, 'Racing'),
  ('motohw', 100000, 'Racing'),
  ('snake', 10000, 'Arcade'),
  ('bricks', 2600, 'Arcade'),
  ('blast', 20000, 'Arcade'),
  ('traffic', 20000, 'Racing'),
  ('memory', 1260, 'Puzzle'),
  ('mole', 1500, 'Casual'),
  ('react', 3000, 'Skill'),
  ('ttt', 300, 'Strategy'),
  ('flap', 5000, 'Arcade'),
  ('runner', 10000, 'Arcade'),
  ('aim', 3000, 'Skill'),
  ('color', 3200, 'Casual'),
  ('mines', 1000, 'Puzzle'),
  ('slide', 1000, 'Puzzle'),
  ('word', 350, 'Puzzle'),
  ('echo', 1000, 'Skill'),
  ('four', 235, 'Strategy'),
  ('draw', 550, 'Party'),
  ('pong', 1000, 'Sports'),
  ('trivia', 750, 'Quiz'),
  ('buzzer', 800, 'Quiz'),
  ('typing', 1000, 'Skill'),
  ('chess', 500, 'Strategy'),
  ('pool', 400, 'Sports'),
  ('sudoku', 1500, 'Puzzle'),
  ('hockey', 900, 'Sports'),
  ('sort', 1000, 'Puzzle'),
  ('spot', 800, 'Puzzle'),
  ('wordsearch', 1000, 'Puzzle'),
  ('redlight', 600, 'Party'),
  ('ghosts', 3000, 'Arcade'),
  ('hoops', 800, 'Sports'),
  ('soccer', 1500, 'Sports'),
  ('golf', 1200, 'Sports'),
  ('maze', 1000, 'Arcade')) v (game, cap, cat) where r.game = v.game;
alter table public.game_rules alter column cap set not null, alter column cat set not null;
insert into public.achievements (name, metric, goal, tier, arc, gems) values
  ('First steps', 'runs', 1, 0, 25, 0),
  ('Arcade regular', 'played', 5, 0, 25, 0),
  ('Score hunter', 'rec', 1, 0, 25, 0),
  ('Rising star', 'level', 5, 0, 25, 0),
  ('Grand tour', 'played', 20, 1, 25, 0),
  ('One more run', 'runs', 100, 1, 25, 0),
  ('Regular', 'days', 7, 1, 25, 0),
  ('Challenger', 'daily', 1, 0, 25, 0),
  ('Daily devotee', 'daily', 10, 2, 25, 0),
  ('Hot streak', 'best_ws', 3, 1, 25, 0),
  ('Winner''s circle', 'wins', 25, 1, 25, 0),
  ('Gentle start', 'd0', 1, 0, 25, 0),
  ('Into the fire', 'd3', 1, 1, 25, 0),
  ('Every setting', 'diffs', 4, 1, 25, 0),
  ('Plus one', 'friends', 1, 0, 25, 0),
  ('Squad', 'friends', 5, 1, 25, 0),
  ('Public figure', 'share', 1, 0, 25, 0),
  ('Picking favorites', 'fav', 3, 0, 25, 0),
  ('New wheels', 'cars', 1, 0, 25, 0),
  ('Royalty', 'w.hat.crown', 1, 1, 25, 0),
  ('Angelic', 'w.back.wings', 1, 1, 25, 0),
  ('Knighted', 'w.top.armor', 1, 1, 25, 0),
  ('Spacefarer', 'w.bg.space', 1, 1, 25, 0),
  ('Punk''s not dead', 'w.hair.mohawk', 1, 0, 25, 0),
  ('Cyborg', 'w.eyes.visor', 1, 1, 25, 0),
  ('Head to toe', 'dressed', 5, 1, 25, 0),
  ('Two wheels', 'bikes', 1, 0, 25, 0),
  ('Full garage', 'cars', 4, 2, 25, 0),
  ('Collector', 'own', 15, 1, 25, 0),
  ('Entitled', 'title', 1, 0, 25, 0),
  ('Pocket change', 'earned', 1000, 0, 25, 0),
  ('Saver', 'arc', 10000, 2, 25, 0),
  ('Pass holder', 'pass', 10, 0, 25, 0),
  ('Pass veteran', 'pass', 100, 3, 25, 0),
  ('First bite', 'b.snake', 30, 0, 25, 0),
  ('Long boi', 'b.snake', 250, 1, 25, 0),
  ('Venom', 'h.snake', 150, 2, 25, 0),
  ('Ouroboros', 'x.snake', 100, 3, 25, 0),
  ('Chip away', 'b.bricks', 100, 0, 25, 0),
  ('Demolition', 'b.bricks', 400, 1, 25, 0),
  ('Hard hat', 'h.bricks', 200, 2, 25, 0),
  ('Wrecking ball', 'x.bricks', 150, 3, 25, 0),
  ('Pew pew', 'b.blast', 50, 0, 25, 0),
  ('Belt cleaner', 'b.blast', 600, 1, 25, 0),
  ('Ace pilot', 'h.blast', 300, 2, 25, 0),
  ('Last starfighter', 'x.blast', 200, 3, 25, 0),
  ('Look both ways', 'b.traffic', 50, 0, 25, 0),
  ('Untouchable', 'b.traffic', 600, 1, 25, 0),
  ('Rush hour', 'h.traffic', 300, 2, 25, 0),
  ('Gridlock ghost', 'x.traffic', 200, 3, 25, 0),
  ('Sharp eye', 'b.draw', 100, 0, 25, 0),
  ('Art critic', 'b.draw', 400, 1, 25, 0),
  ('Quick read', 'h.draw', 250, 2, 25, 0),
  ('Mind reader', 'x.draw', 200, 3, 25, 0),
  ('Flashback', 'b.memory', 100, 0, 25, 0),
  ('Elephant mind', 'b.memory', 760, 1, 25, 0),
  ('Sharp recall', 'h.memory', 600, 2, 25, 0),
  ('Total recall', 'x.memory', 500, 3, 25, 0),
  ('Bonk', 'b.mole', 50, 0, 25, 0),
  ('Mole patrol', 'b.mole', 300, 1, 25, 0),
  ('Quick mallet', 'h.mole', 200, 2, 25, 0),
  ('Whack legend', 'x.mole', 150, 3, 25, 0),
  ('Awake', 'b.react', 500, 0, 25, 0),
  ('Lightning nerves', 'b.react', 1800, 1, 25, 0),
  ('Twitch', 'h.react', 900, 2, 25, 0),
  ('Precognition', 'x.react', 600, 3, 25, 0),
  ('Stalemate', 'b.ttt', 40, 0, 25, 0),
  ('Three in a row', 'b.ttt', 100, 1, 25, 0),
  ('Outsmarted', 'h.ttt', 100, 2, 25, 0),
  ('Unbeatable you', 'x.ttt', 40, 3, 25, 0),
  ('Liftoff', 'b.flap', 30, 0, 25, 0),
  ('Sky captain', 'b.flap', 300, 1, 25, 0),
  ('Headwind', 'h.flap', 150, 2, 25, 0),
  ('Storm rider', 'x.flap', 100, 3, 25, 0),
  ('Warm-up jog', 'b.runner', 100, 0, 25, 0),
  ('Marathon', 'b.runner', 900, 1, 25, 0),
  ('Sprinter', 'h.runner', 400, 2, 25, 0),
  ('Blur', 'x.runner', 250, 3, 25, 0),
  ('On target', 'b.aim', 50, 0, 25, 0),
  ('Sharpshooter', 'b.aim', 450, 1, 25, 0),
  ('Steady hand', 'h.aim', 250, 2, 25, 0),
  ('Needle eye', 'x.aim', 180, 3, 25, 0),
  ('True colors', 'b.color', 50, 0, 25, 0),
  ('Chromatic', 'b.color', 350, 1, 25, 0),
  ('Focused', 'h.color', 200, 2, 25, 0),
  ('Unfoolable', 'x.color', 150, 3, 25, 0),
  ('Safe step', 'b.mines', 100, 0, 25, 0),
  ('Bomb squad', 'b.mines', 900, 1, 25, 0),
  ('Defuser', 'h.mines', 500, 2, 25, 0),
  ('Nerves of steel', 'x.mines', 100, 3, 25, 0),
  ('In order', 'b.slide', 100, 0, 25, 0),
  ('Slick slider', 'b.slide', 880, 1, 25, 0),
  ('Shuffle master', 'h.slide', 600, 2, 25, 0),
  ('Grand unscrambler', 'x.slide', 400, 3, 25, 0),
  ('Spelled out', 'b.word', 50, 0, 25, 0),
  ('Wordsmith', 'b.word', 250, 1, 25, 0),
  ('Lexicon', 'h.word', 200, 2, 25, 0),
  ('Human dictionary', 'x.word', 150, 3, 25, 0),
  ('Repeat after me', 'b.echo', 60, 0, 25, 0),
  ('Total echo', 'b.echo', 240, 1, 25, 0),
  ('Good ear', 'h.echo', 160, 2, 25, 0),
  ('Perfect pitch', 'x.echo', 120, 3, 25, 0),
  ('Full board', 'b.four', 40, 0, 25, 0),
  ('Connected', 'b.four', 150, 1, 25, 0),
  ('Strategist', 'h.four', 150, 2, 25, 0),
  ('Grandmaster', 'x.four', 150, 3, 25, 0),
  ('Learner permit', 'b.carhw', 500, 0, 25, 0),
  ('Road legend', 'b.carhw', 8000, 1, 25, 0),
  ('Daredevil', 'h.carhw', 3000, 2, 25, 0),
  ('Death wish', 'x.carhw', 2000, 3, 25, 0),
  ('Kickstart', 'b.motohw', 500, 0, 25, 0),
  ('Iron rider', 'b.motohw', 8000, 1, 25, 0),
  ('Lane splitter', 'h.motohw', 3000, 2, 25, 0),
  ('Ghost rider', 'x.motohw', 2000, 3, 25, 0),
  ('First serve', 'b.pong', 20, 0, 25, 0),
  ('Table titan', 'b.pong', 240, 1, 25, 0),
  ('Spin doctor', 'h.pong', 200, 2, 25, 0),
  ('Paddle master', 'x.pong', 150, 3, 25, 0),
  ('Warm brain', 'b.trivia', 100, 0, 25, 0),
  ('Know-it-all', 'b.trivia', 500, 1, 25, 0),
  ('Quick thinker', 'h.trivia', 350, 2, 25, 0),
  ('Quizmaster', 'x.trivia', 300, 3, 25, 0),
  ('First buzz', 'b.buzzer', 40, 0, 25, 0),
  ('Trigger finger', 'b.buzzer', 280, 1, 25, 0),
  ('Loud and right', 'h.buzzer', 200, 2, 25, 0),
  ('Lockout', 'x.buzzer', 150, 3, 25, 0),
  ('Home row', 'b.typing', 60, 0, 25, 0),
  ('Pole position', 'b.typing', 300, 1, 25, 0),
  ('Fast fingers', 'h.typing', 200, 2, 25, 0),
  ('Keyboard comet', 'x.typing', 250, 3, 25, 0),
  ('Opening move', 'b.chess', 20, 0, 25, 0),
  ('Checkmate', 'b.chess', 200, 1, 25, 0),
  ('Deep thought', 'h.chess', 200, 2, 25, 0),
  ('Grandmaster slayer', 'x.chess', 200, 3, 25, 0),
  ('On the table', 'b.pool', 14, 0, 25, 0),
  ('Rack runner', 'b.pool', 150, 1, 25, 0),
  ('Shark', 'h.pool', 150, 2, 25, 0),
  ('Corner pocket', 'x.pool', 150, 3, 25, 0),
  ('Pencil in', 'b.sudoku', 100, 0, 25, 0),
  ('Nine by nine', 'b.sudoku', 700, 1, 25, 0),
  ('Logic lock', 'h.sudoku', 700, 2, 25, 0),
  ('Zen grid', 'x.sudoku', 700, 3, 25, 0),
  ('Face-off', 'b.hockey', 40, 0, 25, 0),
  ('Ice cold', 'b.hockey', 380, 1, 25, 0),
  ('Slapshot', 'h.hockey', 300, 2, 25, 0),
  ('Power play', 'x.hockey', 250, 3, 25, 0),
  ('First pour', 'b.sort', 30, 0, 25, 0),
  ('Pure colors', 'b.sort', 400, 1, 25, 0),
  ('Steady pour', 'h.sort', 450, 2, 25, 0),
  ('Master mixer', 'x.sort', 500, 3, 25, 0),
  ('Good eye', 'b.spot', 15, 0, 25, 0),
  ('Nothing gets past', 'b.spot', 450, 1, 25, 0),
  ('Detective', 'h.spot', 350, 2, 25, 0),
  ('Hawk vision', 'x.spot', 300, 3, 25, 0),
  ('Found one', 'b.wordsearch', 15, 0, 25, 0),
  ('Word hunter', 'b.wordsearch', 500, 1, 25, 0),
  ('Backwards too', 'h.wordsearch', 400, 2, 25, 0),
  ('Page turner', 'x.wordsearch', 450, 3, 25, 0),
  ('On your marks', 'b.redlight', 40, 0, 25, 0),
  ('Statue', 'b.redlight', 350, 1, 25, 0),
  ('Nerves of glass', 'h.redlight', 250, 2, 25, 0),
  ('Last one standing', 'x.redlight', 200, 3, 25, 0),
  ('Boo', 'b.ghosts', 40, 0, 25, 0),
  ('Ghostbuster', 'b.ghosts', 800, 1, 25, 0),
  ('Midnight oil', 'h.ghosts', 400, 2, 25, 0),
  ('House of fear', 'x.ghosts', 300, 3, 25, 0),
  ('Tip-off', 'b.hoops', 24, 0, 25, 0),
  ('Nothing but net', 'b.hoops', 300, 1, 25, 0),
  ('Clutch', 'h.hoops', 200, 2, 25, 0),
  ('Buzzer beater', 'x.hoops', 200, 3, 25, 0),
  ('Kick-off', 'b.soccer', 60, 0, 25, 0),
  ('Hat-trick', 'b.soccer', 280, 1, 25, 0),
  ('Playmaker', 'h.soccer', 200, 2, 25, 0),
  ('World class', 'x.soccer', 160, 3, 25, 0),
  ('In the hole', 'b.golf', 40, 0, 25, 0),
  ('Under par', 'b.golf', 380, 1, 25, 0),
  ('Smooth putter', 'h.golf', 300, 2, 25, 0),
  ('Green jacket', 'x.golf', 280, 3, 25, 0),
  ('Lost and found', 'b.maze', 60, 0, 25, 0),
  ('Escape artist', 'b.maze', 450, 1, 25, 0),
  ('Torchbearer', 'h.maze', 350, 2, 25, 0),
  ('Minotaur', 'x.maze', 350, 3, 25, 0),
  ('Shed your skin', 'ps.snake', 3, 2, 250, 2),
  ('Master mason', 'gs.bricks', 12000, 3, 500, 5),
  ('Void admiral', 'ph.blast', 5, 3, 500, 5),
  ('Rush hour regular', 'gd.traffic', 7, 2, 250, 2),
  ('Nothing forgotten', 'pd.memory', 3, 3, 500, 5),
  ('Garden guardian', 'gs.mole', 8000, 2, 250, 2),
  ('Faster than light', 'ph.react', 3, 3, 500, 5),
  ('Noughts no more', 'v.ttt', 15, 2, 250, 2),
  ('Frequent flyer', 'm.flap', 40, 2, 250, 2),
  ('The city never ends', 'gs.runner', 15000, 3, 500, 5),
  ('Bullseye ritual', 'gd.aim', 10, 3, 500, 5),
  ('Full spectrum', 'pd.color', 3, 3, 500, 5),
  ('Minefield waltz', 'pn.mines', 10, 3, 500, 5),
  ('Everything in its place', 'pn.slide', 12, 3, 500, 5),
  ('Walking thesaurus', 'ps.word', 4, 3, 500, 5),
  ('Perfect memory', 'ph.echo', 4, 3, 500, 5),
  ('Four on the floor', 'v.four', 20, 3, 500, 5),
  ('Ten thousand exits', 'gs.carhw', 60000, 4, 1000, 10),
  ('Lane poet', 'ph.motohw', 3, 3, 500, 5),
  ('Gallery regular', 'gd.draw', 5, 2, 250, 2),
  ('Table manners', 'v.pong', 15, 2, 250, 2),
  ('Tenured professor', 'ps.trivia', 3, 3, 500, 5),
  ('Quick on the draw', 'v.buzzer', 12, 2, 250, 2),
  ('The ink runs dry', 'gs.typing', 8000, 3, 500, 5),
  ('The long game', 'v.chess', 5, 3, 500, 5),
  ('Chalk and patience', 'v.pool', 10, 3, 500, 5),
  ('Eighty-one squares', 'ph.sudoku', 3, 4, 1000, 10),
  ('Frozen fingers', 'v.hockey', 12, 2, 250, 2),
  ('Everything settles', 'pd.sort', 3, 3, 500, 5),
  ('Nothing out of place', 'pn.spot', 10, 2, 250, 2),
  ('Bookworm', 'pn.wordsearch', 12, 3, 500, 5),
  ('Perfectly still', 'ps.redlight', 3, 2, 250, 2),
  ('Lights out', 'gs.ghosts', 15000, 3, 500, 5),
  ('Sixth player', 'v.hoops', 12, 2, 250, 2),
  ('Full season', 'v.soccer', 15, 3, 500, 5),
  ('Eighteen rounds', 'm.golf', 18, 1, 100, 0),
  ('No map needed', 'ph.maze', 4, 4, 1000, 10),
  ('Muscle memory', 'runs', 500, 2, 250, 2),
  ('The thousandth coin', 'runs', 1000, 3, 500, 5),
  ('Part of the furniture', 'runs', 2500, 4, 1000, 10),
  ('Every cabinet lit', 'played', 37, 2, 250, 2),
  ('Hundred handshakes', 'wins', 100, 2, 250, 2),
  ('Unfair advantage', 'wins', 250, 3, 500, 5),
  ('The one to beat', 'wins', 500, 4, 1000, 10),
  ('Nobody stops you', 'best_ws', 10, 3, 500, 5),
  ('Untouched', 'best_ws', 20, 5, 2500, 25),
  ('Top of the class', 'par', 250, 3, 500, 5),
  ('A desk full of gold stars', 'par', 750, 4, 1000, 10),
  ('Jack of all games', 'pargames', 15, 2, 250, 2),
  ('Master of most', 'pargames', 30, 4, 1000, 10),
  ('The whole arcade', 'pargames', 37, 5, 2500, 25),
  ('Extreme measures', 'parx', 10, 3, 500, 5),
  ('Pain is a setting', 'parx', 50, 5, 2500, 25),
  ('Extreme tourist', 'pargamesx', 8, 4, 1000, 10),
  ('Rival: yourself', 'rec', 100, 4, 1000, 10),
  ('No mercy asked', 'winx', 25, 4, 1000, 10),
  ('All-rounder', 'wingames', 8, 2, 250, 2),
  ('Lives on Extreme', 'd3', 100, 4, 1000, 10),
  ('Round trip', 'daykinds', 12, 2, 250, 2),
  ('Golden day', 'daywins', 10, 3, 500, 5),
  ('Arcade royalty', 'k.Arcade', 7, 3, 500, 5),
  ('Every piece fits', 'k.Puzzle', 8, 3, 500, 5),
  ('Varsity jacket', 'k.Sports', 6, 3, 500, 5),
  ('Two-week notice', 'days', 14, 1, 100, 0),
  ('Month of play', 'days', 30, 2, 250, 2),
  ('Hundred sunrises', 'days', 100, 4, 1000, 10),
  ('Seven in a chain', 'dstreak', 7, 2, 250, 2),
  ('Clockwork habit', 'dstreak', 30, 4, 1000, 10),
  ('Morning paper', 'daily', 30, 2, 250, 2),
  ('Daily bread', 'daily', 100, 4, 1000, 10),
  ('Seven for seven', 'dailystreak', 7, 3, 500, 5),
  ('Weekend warrior', 'weekend', 50, 2, 250, 2),
  ('Fifty errands', 'weekly', 50, 3, 500, 5),
  ('Clean sweep', 'weekfull', 7, 3, 500, 5),
  ('Climbing', 'level', 25, 1, 100, 0),
  ('Halfway to the stars', 'level', 50, 2, 250, 2),
  ('Triple digits', 'level', 100, 3, 500, 5),
  ('Over the rainbow', 'level', 200, 5, 2500, 25),
  ('Money tree', 'earned', 50000, 2, 250, 2),
  ('First million', 'earned', 1000000, 5, 2500, 25),
  ('Overstuffed closet', 'own', 50, 1, 100, 0),
  ('Needs a bigger room', 'own', 100, 2, 250, 2),
  ('Private museum', 'own', 200, 3, 500, 5),
  ('The archive', 'own', 350, 5, 2500, 25),
  ('Full kennel', 's.pet', 5, 1, 100, 0),
  ('Menagerie', 's.pet', 15, 3, 500, 5),
  ('Hat stand', 's.hat', 12, 2, 250, 2),
  ('Baggage claim', 's.back', 10, 2, 250, 2),
  ('Glow in the dark', 's.aura', 8, 2, 250, 2),
  ('Change of scenery', 's.bg', 10, 2, 250, 2),
  ('Taste for gold', 'r.4', 10, 2, 250, 2),
  ('One of those', 'r.5', 1, 2, 250, 2),
  ('Handful of starlight', 'r.5', 5, 3, 500, 5),
  ('Constellation', 'r.5', 15, 5, 2500, 25),
  ('One of everything', 'slots', 14, 2, 250, 2),
  ('Matching set', 'sets', 1, 3, 500, 5),
  ('Curator', 'sets', 5, 5, 2500, 25),
  ('Two wheels, three times', 'bikes', 3, 2, 250, 2),
  ('Foil everywhere', 'packs', 25, 2, 250, 2),
  ('Paid in sparkle', 'gemsbuy', 3, 2, 250, 2),
  ('Good for the economy', 'spent', 250000, 3, 500, 5),
  ('Full table', 'friends', 10, 1, 100, 0),
  ('Old friends', 'pals30', 1, 2, 250, 2),
  ('A little something', 'gifted', 1, 0, 50, 0),
  ('Ribbon supplier', 'gifted', 5, 2, 250, 2),
  ('Fair deal', 'trades', 1, 1, 100, 0),
  ('Market nose', 'trades', 5, 3, 500, 5),
  ('Dressed to be stared at', 'worn5', 3, 3, 500, 5)
on conflict (name) do update set metric = excluded.metric, goal = excluded.goal, tier = excluded.tier, arc = excluded.arc, gems = excluded.gems;
-- ACHIEVEMENTS END

-- The hidden ones live only here. A player gets the name, the text and the drawing with the reward, not before.
insert into public.achievements (name, metric, goal, tier, arc, gems, hidden, detail, icon) values
  ('Participation ribbon', 'zero', 1, 0, 50, 0, true, 'Finish a game with zero points', 'M12 3a5 5 0 1 0 .1 0M9 12l-3 9 4-2 2 2 2-2 4 2-3-9M10.500 8h3'),
  ('Déjà vu', 'twin', 1, 1, 100, 0, true, 'Finish the same game twice in a row with exactly the same score', 'M8 4a6 6 0 1 0 .1 0M16 8a6 6 0 1 0 .1 0M6 10h4M14 14h4'),
  ('Midnight snack', 'midnight', 1, 1, 100, 0, true, 'Finish a game in the first five minutes of a day (UTC)', 'M13 3a8 8 0 1 0 8 10 6 6 0 0 1-8-10zM17 5h.010M20 8h.010'),
  ('Taco cat', 'mirror', 1, 2, 250, 2, true, 'Score a number with three digits or more that reads the same backwards', 'M12 2v20M9 6L3 12l6 6M15 6l6 6-6 6'),
  ('Fifth time lucky', 'comeback', 1, 2, 250, 2, true, 'Win right after losing four times in a row', 'M3 6l3 3M6 6L3 9M9 6l3 3M12 6L9 9M3 14l3 3M6 14l-3 3M9 14l3 3M12 14l-3 3M15 12l2 3 5-8'),
  ('Blink', 'quick', 1, 2, 250, 2, true, 'Win a game in 45 seconds or less', 'M2 12q10-9 20 0M5 14l-1.500 3M9 16l-.500 3M15 16l.500 3M19 14l1.500 3'),
  ('Four flavors', 'quad', 4, 2, 250, 2, true, 'Finish one game on all four difficulties in one day', 'M12 12V3a9 9 0 0 1 9 9zM12 12h9a9 9 0 0 1-9 9zM12 12v9a9 9 0 0 1-9-9zM12 12H3a9 9 0 0 1 9-9z'),
  ('Getting warmer', 'ladder', 1, 3, 500, 5, true, 'Beat your last score five times in a row in the same game', 'M4 20v-4M8 20v-7M12 20V10M16 20V7M20 20V4M3 10l6-6M5 4h4v4'),
  ('Long haul', 'long', 720, 3, 500, 5, true, 'Keep one game going for twelve minutes', 'M6 2h12M6 22h12M7 2q0 6 5 10-5 4-5 10M17 2q0 6-5 10 5 4 5 10M9 19h6'),
  ('Jackpot', 'jackpot', 1, 5, 2500, 25, true, 'Finish with 777 somewhere in your score', 'M2 5h20v14H2zM8.500 5v14M15.500 5v14M4 9h3l-2 6M10.500 9h3l-2 6M17 9h3l-2 6');
alter table public.achievements alter column metric set not null, alter column goal set not null, add constraint achievements_goal check (goal > 0);

-- What a save counted before the server did. sums are added to what the server counts, tops are the highest value seen.
create table public.achievement_base (player_id uuid primary key references auth.users (id) on delete cascade, sums jsonb not null default '{}', tops jsonb not null default '{}', played text[] not null default '{}');
-- Everyone who has all 300. One row per account, and the row is what makes the reward unique.
create table public.legends (player_id uuid primary key references auth.users (id) on delete cascade, at timestamptz not null default now());
alter table public.achievement_base enable row level security; alter table public.legends enable row level security;
revoke all on public.achievement_base, public.legends from anon, authenticated;
create trigger gate before insert on public.legends for each row execute function public.gate('achievements');

-- Every number an achievement can ask for. A missing key is 0.
-- shortcut: it reads all finished games of one player each time, fine up to some ten thousand games per player. Keep running totals if that is ever slow.
-- shortcut: the score of a game comes from the page (finish_game). It counts up to the highest score the game allows (game_rules.cap), and never in under four seconds.
create function public.ach_values(who uuid) returns jsonb
language plpgsql stable set search_path = '' as $$
declare v jsonb := '{}'; s jsonb := public.save_of(who); o jsonb; w jsonb; b public.achievement_base; x jsonb; kinds text[];
begin
  o := case when jsonb_typeof(s -> 'own') = 'array' then s -> 'own' else '[]' end; w := case when jsonb_typeof(s -> 'wear') = 'object' then s -> 'wear' else '{}' end;
  select * into b from public.achievement_base q where q.player_id = who;
  with r as materialized (
    select q.game, q.diff, q.won, q.score, q.par, q.daily, q.finished_at f, public.utc_day(q.finished_at) d, extract(epoch from q.finished_at - q.started_at) secs, g.cat, least(coalesce(q.score, 0) / (array[1, 1.25, 1.6, 2])[q.diff + 1], g.cap) raw,
      row_number() over (order by q.finished_at, q.id) n, row_number() over (partition by q.game order by q.finished_at, q.id) gn
    from public.game_runs q join public.game_rules g on g.game = q.game where q.player_id = who and q.finished_at is not null),
  -- looking back at the games before
  l as (select r.*, max(score) over (partition by game, diff order by n rows between unbounded preceding and 1 preceding) best_before, lag(game) over (order by n) game1, lag(score) over (order by n) score1,
      score > lag(score, 1) over g and lag(score, 1) over g > lag(score, 2) over g and lag(score, 2) over g > lag(score, 3) over g and lag(score, 3) over g > lag(score, 4) over g and lag(score, 4) over g > lag(score, 5) over g up5 from r window g as (partition by game order by n)),
  m as (select won, lag(won, 1) over z a1, lag(won, 2) over z a2, lag(won, 3) over z a3, lag(won, 4) over z a4 from r where won is not null window z as (order by n)),
  runs as (select game, count(*) c from (select game, par, gn - row_number() over (partition by game, par order by gn) grp from r) q where par group by game, grp),
  days as (select count(*) c from (select d, d - (row_number() over (order by d))::integer grp from (select distinct d from r) q) z group by grp),
  dailies as (select count(*) c from (select d, d - (row_number() over (order by d))::integer grp from (select distinct d from r where daily) q) z group by grp),
  per_day as (select count(distinct game) many, count(*) filter (where won) won from r group by d),
  k (key, val) as (
    select u.* from (select count(*) runs, count(distinct d) days, count(*) filter (where daily) daily, count(*) filter (where won) wins, count(*) filter (where diff = 0) d0, count(*) filter (where diff = 1) d1, count(*) filter (where diff = 2) d2, count(*) filter (where diff = 3) d3,
        count(*) filter (where par) par, count(distinct game) filter (where par) pargames, count(*) filter (where par and diff = 3) parx, count(distinct game) filter (where par and diff = 3) pargamesx, count(*) filter (where won and diff = 3) winx, count(distinct game) filter (where won) wingames,
        count(*) filter (where extract(isodow from f at time zone 'UTC') >= 6) weekend, count(*) filter (where score = 0) zero, count(*) filter (where won and secs <= 45) quick, floor(max(secs)) long, count(*) filter (where (f at time zone 'UTC')::time < '00:05') midnight,
        count(*) filter (where score >= 100 and score::text = reverse(score::text)) mirror, count(*) filter (where score::text like '%777%') jackpot from r) t
      cross join lateral (values ('runs', t.runs), ('days', t.days), ('daily', t.daily), ('wins', t.wins), ('d0', t.d0), ('d1', t.d1), ('d2', t.d2), ('d3', t.d3), ('par', t.par), ('pargames', t.pargames), ('parx', t.parx), ('pargamesx', t.pargamesx), ('winx', t.winx), ('wingames', t.wingames),
        ('weekend', t.weekend), ('zero', t.zero), ('quick', t.quick), ('long', t.long), ('midnight', t.midnight), ('mirror', t.mirror), ('jackpot', t.jackpot)) u (key, val)
    union all select 'rec', count(*) from l where score > best_before and best_before > 0 union all select 'twin', count(*) from l where game = game1 and score = score1 and score > 0 union all select 'ladder', count(*) from l where up5
    union all select 'comeback', count(*) from m where won and not a1 and not a2 and not a3 and not a4
    union all select 'dstreak', max(c) from days union all select 'dailystreak', max(c) from dailies union all select 'daykinds', max(many) from per_day union all select 'daywins', max(won) from per_day
    union all select 'quad', max(c) from (select count(distinct diff) c from r group by d, game) q
    union all select 'k.' || cat, count(distinct game) filter (where par) from r group by cat
    union all select 'ps.' || game, max(c) from runs group by game
    union all select u.* from (select game, floor(max(raw)) b, floor(max(raw) filter (where diff >= 2)) h, floor(max(raw) filter (where diff = 3)) x, count(*) m, count(*) filter (where won) v, count(*) filter (where par) pn, count(*) filter (where par and diff >= 2) ph,
        count(distinct diff) filter (where par) pd, floor(sum(raw)) gs, count(distinct d) gd from r group by game) t
      cross join lateral (values ('b.' || game, t.b), ('h.' || game, t.h), ('x.' || game, t.x), ('m.' || game, t.m), ('v.' || game, t.v), ('pn.' || game, t.pn), ('ph.' || game, t.ph), ('pd.' || game, t.pd), ('gs.' || game, t.gs), ('gd.' || game, t.gd)) u (key, val))
  select jsonb_object_agg(k.key, k.val), (select array_agg(distinct r.game) from r) into v, kinds from k where k.val > 0;
  v := coalesce(v, '{}') || jsonb_build_object('best_ws', public.have_between(who, '-infinity', 'infinity', 'streak'));
  -- before the server counted
  if b.player_id is not null then
    select jsonb_object_agg(e.key, public.num(v -> e.key) + public.num(e.value)) into x from jsonb_each(b.sums) e; v := v || coalesce(x, '{}');
    select jsonb_object_agg(e.key, greatest(public.num(v -> e.key), public.num(e.value))) into x from jsonb_each(b.tops) e; v := v || coalesce(x, '{}');
    kinds := kinds || b.played;
  end if;
  v := v || jsonb_build_object('played', (select count(distinct g.game) from public.game_rules g where g.game = any (kinds)), 'diffs', (select count(*) from generate_series(0, 3) i where public.num(v -> ('d' || i)) > 0));
  -- items, money and settings
  select v || coalesce(jsonb_object_agg(q.key, q.n), '{}') into v from (select 's.' || c.slot key, count(*) n from public.catalog c where o ? c.item group by c.slot union all select 'r.' || c.rarity, count(*) from public.catalog c where o ? c.item group by c.rarity) q;
  select v || coalesce(jsonb_object_agg('w.' || e.key || '.' || (e.value #>> '{}'), 1), '{}') into v from jsonb_each(w) e where e.key in ('hat', 'back', 'top', 'bg', 'hair', 'eyes');
  v := v || jsonb_build_object('level', public.level_of(public.num(s -> 'xp')), 'pass', public.pass_level(s), 'earned', floor(public.num(s -> 'earned')), 'arc', floor(public.num(s -> 'arc')), 'own', jsonb_array_length(o),
    'cars', public.num(v -> 's.car'), 'bikes', public.num(v -> 's.bike'), 'share', case when s -> 'share' = 'true' then 1 else 0 end, 'fav', case when jsonb_typeof(s -> 'fav') = 'array' then jsonb_array_length(s -> 'fav') else 0 end, 'title', case when coalesce(s ->> 'title', '') <> '' then 1 else 0 end,
    'dressed', (select count(*) from public.catalog c where c.slot in ('top', 'hat', 'eyes', 'back', 'bg') and o ? c.item and c.item = 'w:' || (w ->> c.slot)), 'worn5', (select count(*) from public.catalog c where c.rarity = 5 and o ? c.item and c.item = 'w:' || (w ->> c.slot)),
    'slots', (select count(distinct c.slot) from public.catalog c where o ? c.item and c.item like 'w:%'), 'sets', (select count(*) from public.bundles u where o ?& u.items));
  -- people, claims and receipts
  return v || jsonb_build_object('friends', (select count(*) from public.friendships f where who in (f.a, f.b) and f.state = 'friends'), 'pals30', (select count(*) from public.friendships f where who in (f.a, f.b) and f.state = 'friends' and f.at < now() - interval '30 days'),
    'gifted', (select count(*) from public.gifts g where g.sender = who and g.batch is null and g.opened_at is not null), 'trades', (select count(*) from public.trades t where who in (t.a, t.b) and t.state = 'done'),
    'weekly', (select count(*) from public.weekly_claims c where c.player_id = who), 'weekfull', coalesce((select max(q.n) from (select count(*) n from public.weekly_claims c where c.player_id = who group by c.week) q), 0),
    'packs', (select count(*) from public.receipts r where r.player_id = who and r.kind = 'pack'), 'gemsbuy', (select count(*) from public.receipts r where r.player_id = who and r.kind = 'gems'),
    'spent', coalesce((select sum(l.amount) from public.ledger l where l.source = 'player:' || who and l.currency = 'ARC' and l.dest = 'treasury'), 0));
end $$;

-- What the page shows. Hidden ones are only counted, with their tier, until they are earned.
create function public.ach_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player(); v jsonb := public.ach_values(me);
begin
  return jsonb_build_object('values', v, 'claimed', coalesce((select jsonb_agg(jsonb_build_array(c.name, c.at) order by c.at, c.name) from public.achievement_claims c join public.achievements a using (name) where c.player_id = me), '[]'),
    'hidden', (select jsonb_agg(jsonb_build_object('tier', a.tier) || case when c.at is null then '{}' else jsonb_build_object('name', a.name, 'detail', a.detail, 'icon', a.icon, 'at', c.at, 'arc', a.arc, 'gems', a.gems) end order by a.tier, md5(a.name)) from public.achievements a left join public.achievement_claims c on c.name = a.name and c.player_id = me where a.hidden),
    'ready', (select count(*) from public.achievements a where public.num(v -> a.metric) >= a.goal and not exists (select 1 from public.achievement_claims c where c.player_id = me and c.name = a.name)),
    'total', (select count(*) from public.achievements), 'legend', (select l.at from public.legends l where l.player_id = me));
end $$;

-- names is what older pages send. It is not looked at.
drop function public.claim_achievements(uuid, text[]);
create function public.claim_achievements(request uuid, names text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; v jsonb; fresh text[]; pays bigint; stones bigint; list jsonb;
begin
  s := public.shop_begin(request);   -- locks the save, so two tabs cannot claim at the same time
  if s.answer is not null then return s.answer; end if;
  v := public.ach_values(s.uid);
  with put as (insert into public.achievement_claims (player_id, name) select s.uid, a.name from public.achievements a where public.num(v -> a.metric) >= a.goal on conflict do nothing returning name)
  select coalesce(array_agg(p.name), '{}') into fresh from put p;
  if cardinality(fresh) = 0 then raise exception 'nothing to claim' using errcode = 'P0001'; end if;
  select sum(a.arc), sum(a.gems), jsonb_agg(jsonb_build_object('name', a.name, 'tier', a.tier, 'arc', a.arc, 'gems', a.gems) || case when a.hidden then jsonb_build_object('hidden', true, 'detail', a.detail, 'icon', a.icon) else '{}' end order by a.tier desc, a.name) into pays, stones, list from public.achievements a where a.name = any (fresh);
  return public.give(request, s, 'achievement', pays, 0, stones, '[]', jsonb_build_object('why', case when cardinality(fresh) = 1 then fresh[1] else cardinality(fresh) || ' achievements' end, 'x', 1, 'names', to_jsonb(fresh), 'list', list, 'prize', false));
end $$;

-- 300 of 300. The server counts its own rows, and the primary key of legends allows it once per account.
create function public.claim_legend(request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; every bigint; done bigint; title constant text := 'Legend of the 300';
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select count(*), count(c.name) into every, done from public.achievements a left join public.achievement_claims c on c.name = a.name and c.player_id = s.uid;
  if done < every or every < 300 then raise exception 'not finished' using errcode = 'P0001'; end if;
  insert into public.legends (player_id) values (s.uid) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  return public.give(request, s, 'legend', 500000, 0, 20000, case when s.own ? title then '[]'::jsonb else jsonb_build_array(title) end, jsonb_build_object('why', 'All 300 achievements', 'x', 1, 'at', now()));
end $$;

-- Seen on the profile for good: a badge, a nameplate and the day it happened. Hidden achievements of others stay hidden.
insert into public.flair (id, kind, name, need) values ('legend', 'b', '300 of 300', 'Complete all 300 achievements'), ('legend300', 'p', 'Legend of the 300', 'Complete all 300 achievements');
do $do$
declare f record; was text; now_ text;
begin
  for f in select * from (values
    ('public.earned(uuid)', $a$case when guard then 'guard' end$a$, $b$case when exists (select 1 from public.legends g where g.player_id = who) then 'legend' end, case when exists (select 1 from public.legends g where g.player_id = who) then 'legend300' end, case when guard then 'guard' end$b$),
    ('public.card(uuid, uuid, boolean)', $a$(select jsonb_agg(c.name order by c.at desc) from public.achievement_claims c where c.player_id = who and c.name <> '*')$a$,
      $b$(select jsonb_agg(case when a.hidden and viewer <> who and not exists (select 1 from public.achievement_claims m where m.player_id = viewer and m.name = c.name) then '?' else c.name end order by c.at desc) from public.achievement_claims c join public.achievements a on a.name = c.name where c.player_id = who)$b$),
    ('public.card(uuid, uuid, boolean)', $a$r := r || jsonb_build_object('bio', p.bio);$a$, $b$r := r || jsonb_build_object('bio', p.bio, 'legend', (select g.at from public.legends g where g.player_id = who));$b$)
  ) x (name, a, b) loop
    was := pg_get_functiondef(f.name::regprocedure); now_ := replace(was, f.a, f.b);
    if was = now_ then raise exception '% has changed, write this migration again', f.name; end if;
    execute now_;
  end loop;
end $do$;

-- One last look at what the saves say. From the next line on only the server decides.
insert into public.achievement_claims (player_id, name)
  select u.id, a.name from auth.users u join public.docs d on d.path = 'saves/' || u.id cross join lateral jsonb_array_elements_text(case when jsonb_typeof(d.data -> 'ach') = 'array' then d.data -> 'ach' else '[]' end) x (name) join public.achievements a on a.name = x.name and a.arc = 25 on conflict do nothing;
do $do$
declare u record; v jsonb; st jsonb; best jsonb; sums jsonb; tops jsonb; kinds text[];
begin
  for u in select a.id, d.data from auth.users a join public.docs d on d.path = 'saves/' || a.id where jsonb_typeof(d.data -> 'st') = 'object' loop
    st := u.data -> 'st'; best := case when jsonb_typeof(u.data -> 'best') = 'object' then u.data -> 'best' else '{}' end; v := public.ach_values(u.id);
    select coalesce(jsonb_object_agg(k, least(100000, public.num(st -> k)) - public.num(v -> k)), '{}') into sums from unnest(array['runs', 'rec', 'days', 'daily', 'wins', 'd0', 'd1', 'd2', 'd3']) k where public.num(st -> k) > public.num(v -> k);
    -- best holds the score with the bonus for the difficulty: snake, snake@0, snake@2, snake@3
    select coalesce(jsonb_object_agg(q.key, q.val), '{}') into tops from (select z.key, max(z.val) val from (
        select 'b.' || split_part(e.key, '@', 1) key, least(g.cap, floor(public.num(e.value) / case split_part(e.key, '@', 2) when '0' then 1 when '2' then 1.6 when '3' then 2 else 1.25 end)) val from jsonb_each(best) e join public.game_rules g on g.game = split_part(e.key, '@', 1)
        union all select e.key, least(g.cap, floor(public.num(e.value))) from jsonb_each(st) e join public.game_rules g on e.key in ('h.' || g.game, 'x.' || g.game)
        union all select 'best_ws', public.num(st -> 'best_ws')) z where z.val > public.num(v -> z.key) group by z.key) q;
    select coalesce(array_agg(x.g), '{}') into kinds from jsonb_array_elements_text(case when jsonb_typeof(u.data -> 'played') = 'array' then u.data -> 'played' else '[]' end) x (g) join public.game_rules r on r.game = x.g;
    if sums <> '{}' or tops <> '{}' or cardinality(kinds) > 0 then insert into public.achievement_base values (u.id, sums, tops, kinds); end if;
  end loop;
end $do$;

revoke execute on function public.ach_values(uuid), public.ach_state(), public.claim_achievements(uuid, text[]), public.claim_legend(uuid) from public, anon, authenticated;
grant execute on function public.ach_state(), public.claim_achievements(uuid, text[]), public.claim_legend(uuid) to authenticated;
