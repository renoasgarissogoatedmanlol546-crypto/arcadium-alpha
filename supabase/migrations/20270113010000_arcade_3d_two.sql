-- Tower Climb, Pipe Connect, Fishing Frenzy and Marble Race, and online matches in them and in Word Scramble. Same ids, rewards and highest scores as games/next.js, checked by tools/build-catalog.cjs.
insert into public.game_rules (game, par, goal, seq, cap, cat) values
  ('climb', 900, null, 43, 2600, 'Arcade'),
  ('pipes', 500, null, 44, 1100, 'Puzzle'),
  ('fishing', 300, null, 45, 3000, 'Casual'),
  ('marbles', 250, null, 46, 1100, 'Racing')
on conflict (game) do nothing;
insert into public.systems (id, name, area, about) values
  ('game:climb', 'Tower Climb', 'Single games', 'This game cannot be started. Matches that are already running can be finished.'),
  ('game:pipes', 'Pipe Connect', 'Single games', 'This game cannot be started. Matches that are already running can be finished.'),
  ('game:fishing', 'Fishing Frenzy', 'Single games', 'This game cannot be started. Matches that are already running can be finished.'),
  ('game:marbles', 'Marble Race', 'Single games', 'This game cannot be started. Matches that are already running can be finished.')
on conflict (id) do nothing;

-- Words in a row and matches of ten words can bring more than the old highest score of 350.
update public.game_rules set cap = 1100 where game = 'word';
-- pace: the most points a second of play can bring, as in 20270112010000_arcade_3d.sql.
insert into public.duel_rules (game, secs, pace) values ('climb', 210, 65), ('pipes', 240, 45), ('fishing', 125, 45), ('marbles', 200, 15), ('word', 180, 70) on conflict (game) do nothing;

select public.ship_update('2026-12-arcade-3d-two', $u${"title":"Four new 3D games and a new Word Scramble","kind":"major","cats":["games","features","improvements"],"summary":"Tower Climb, Marble Race, Fishing Frenzy and Pipe Connect are here, and Word Scramble is rebuilt. Play them alone or online against up to three others.","body":[{"cat":"games","title":"New games","items":[{"t":"Tower Climb","d":"Run and jump up five floors, from hanging gardens to a palace in the stars. Every floor is a checkpoint.","star":true},{"t":"Marble Race","d":"Six marbles, three tracks, with loops, jumps and tunnels through a toy room, a crystal cave and a neon city."},{"t":"Fishing Frenzy","d":"Cast, strike and reel in 18 kinds of fish, from common to legendary, in three waters."},{"t":"Pipe Connect","d":"Turn the pieces until the flow reaches all of them. Six boards that grow, in three places."}]},{"cat":"improvements","title":"Better","items":[{"t":"Word Scramble","d":"Letter tiles on a writer's desk that you can click, type or drag, more words, and extra points for words in a row.","star":true}]},{"cat":"features","title":"Play online","items":[{"t":"Online matches","d":"All five can be played online, with an opponent we find for you or with friends and a code."},{"t":"Your look","d":"Choose your climber, marble, rod, tiles and more under Look."}]}]}$u$);
