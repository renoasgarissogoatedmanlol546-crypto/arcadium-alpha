# Games

- `kit.js`: shared canvas, effects, sounds and controls. The other files hold the games as `Games.<id>`. The list of games is `G` in `index.html`.
- `list.js` holds the 16 games added in January 2027 and their names; their code is in `sports.js`, `quiz.js`, `logic.js`, `chase.js`, `pool.js` and `chess.js`. A new game also needs a row in `game_rules` (`20270106010000_new_games.sql`), or the server pays nothing for it.
- Highway Rush and Moto Rush: `highway-rules.js` (cars, motorcycles, tires, weather, traffic, crashes; no picture, checked by `tools/test-games.cjs`), `highway-models.js` (vehicles), `highway-places.js` (scenery), `highway-world.js` (materials, light, rain, fog, the `LEVELS` of quality) and `highway.js` (puts them together). The five cars are files in `models/cars/` (see `CREDITS.md` there); without them the game draws its own. Engines, backfire (`bang`), tunnel echo (`WALLS`, worked out from the size in `HighwayPlaces.hall`), passing cars and rain: `sound/engine.js` (`drive.scene`); `drive.flames()` gives the game each bang as it is heard. Which vehicle has a rain light: `RAIN` in `highway-models.js`. Wet roads show a mirror picture of the scene (layers 1, 2 and 4) plus the same picture drawn out into streaks; levels without it draw streaks with `decal`. Paint reflects a small cube picture of the surroundings, one side per frame (high and ultra). Each vehicle has its own row in `CARS` or `BIKES`, each kind of weather one in `WEATHER`. Nine effects (sky, smoke, foliage, water, materials, light through leaves, volumetric light, ambient occlusion, motion blur) each have a step from 0 to 3: `RX` and `RX_SET` in `settings.js`, read by `fit` in `highway-world.js` when a run starts. Occlusion, sun shafts and motion blur work from the depth of the picture in the last step (`post`); how much motion blur a thing gets is in the alpha of the picture (the player 0, traffic .35). A new setting also needs a place in `base` in `index.html`, or it is not saved. To look at one thing: `play.demo = { place: 'city', weather: 'heavy', road: 'tunnel' }`.
- `preview.js`: plays `previews/<id>.mp4` over a card's picture on hover or keyboard focus.
- Every fast game has `a.bot(dt)`, which plays it for the clips and the play test.

Start `node tools/test-server.cjs`, then:

- New clips after a game's look changes: `node tools/record-previews.cjs snake pong` (no names: all games, 1080p, about 6 minutes). Then raise `?v=` in `preview.js`.
- Play test, fails on any page error: `node tools/record-previews.cjs --test`. `LEVEL=3` plays on Extreme.

When you change a file here, raise its `?v=` number in `index.html`.
