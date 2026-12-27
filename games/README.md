# Games

- `kit.js`: shared canvas, effects, sounds and controls. The other files hold the games as `Games.<id>`. The list of games is `G` in `index.html`.
- `list.js` holds the 16 games added in January 2027 and their names; their code is in `sports.js`, `quiz.js`, `logic.js`, `chase.js`, `pool.js` and `chess.js`. A new game also needs a row in `game_rules` (`20270106010000_new_games.sql`), or the server pays nothing for it.
- `preview.js`: plays `previews/<id>.mp4` over a card's picture on hover or keyboard focus.
- Every fast game has `a.bot(dt)`, which plays it for the clips and the play test.

Start `node tools/test-server.cjs`, then:

- New clips after a game's look changes: `node tools/record-previews.cjs snake pong` (no names: all games, 1080p, about 6 minutes). Then raise `?v=` in `preview.js`.
- Play test, fails on any page error: `node tools/record-previews.cjs --test`. `LEVEL=3` plays on Extreme.

When you change a file here, raise its `?v=` number in `index.html`.
