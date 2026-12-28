/* The 3D games: id|name|category|color|icon|score for the full reward|highest score that counts|loading icon|loading text|how it flies in|instructions|sound.
   The server has the same rules: supabase/migrations/20270112010000_arcade_3d.sql, 20270113010000_arcade_3d_two.sql and 20270114010000_kart_clash.sql, checked by tools/build-catalog.cjs. They have no achievements of their own, there are exactly 300. */
Games.NEXT = `bowling|Bowling|Sports|#ff4fa3|🎳|110|300|🎳|Setting the pins|translateX(-180px) rotate(-420deg)|Slide sideways to choose your spot, pull back for power and aim, let go to throw. Letting go in the red is a foul. Keys: A and D move, arrows aim, hold Space for power, Q and E curve.|sine,.7
hoopm|Hoop Masters|Sports|#ff7a4d|⛹️|900|25000|🏀|Hanging the net|translateY(-200px) rotate(200deg)|One minute. Pull back and let go to shoot, or turn with the arrows and hold Space. Shots in a row multiply your points, and a clean one is worth more.|triangle,.7
stack|Perfect Stack|Skill|#c86bff|🏗️|600|20000|✨|Laying the first stone|translateY(-160px) scale(1.6,.4)|Press Space, click or tap to drop the slab. What hangs over is cut off. Perfect drops in a row make it grow again.|sine,1.1
ringtoss|Ring Toss|Arcade|#ff4d6d|🎪|250|3000|⭕|Lighting the fair|translateX(170px) rotate(300deg)|Pull back and let go, or turn with the arrows and hold Space. Rings have to land over a bottle. The far ones and the golden one pay more. Three rounds of eight.|triangle,1.2
blocks|Block Builder|Puzzle|#7d8bff|🧱|3000|200000|🟪|Sorting the shapes|translateY(-180px) rotate(90deg)|Arrows move, Up turns, Down hurries, Space drops, C keeps a shape for later. On a touch screen: slide, tap to turn, swipe down to drop. Full rows vanish.|square,1
climb|Tower Climb|Arcade|#ffb84d|🗼|900|2600|🗝️|Opening the tower gate|translateY(200px) scale(.6)|Run with the arrows or A and D, jump with Space, hold for a higher jump. Pink steps vanish, lifts take you up a floor, and every floor is a checkpoint. Reach the light before time runs out.|triangle,1.2
pipes|Pipe Connect|Puzzle|#2fc4b2|🔧|500|1100|💧|Opening the valve|rotate(-180deg) scale(.3)|Click or tap a piece to turn it, right click turns it back. With keys: arrows choose, Space turns. Connect every piece to the valve. Six boards.|sine,.9
fishing|Fishing Frenzy|Casual|#3fa9ff|🎣|300|3000|🪱|Untangling the line|translateY(160px) rotate(-30deg)|Hold Space or press to cast, longer is farther. When the float goes under, press at once. Then hold to reel and let go when the fish pulls. A big catch opens new waters.|sine,1.3
marbles|Marble Race|Racing|#ff6f3c|🔮|250|1100|🏁|Polishing the marbles|translateX(-200px) rotate(-720deg)|Steer with the arrows or A and D, Space for a boost. Green pads make you fast, three gems bring a new boost. Three tracks, six marbles.|triangle,1.4
kart|Kart Clash|Racing|#ff8a2b|🏎️|900|2000|🏁|Warming the tires|translateX(-260px) skewX(-20deg)|W or Up drives, A and D or the arrows steer, S brakes. Hold Space in a bend to drift and let go for a turbo. E or a click uses what you got from a box. On a touch screen the kart drives by itself. Every track has a shortcut.|sawtooth,1.1`.split('\n').map(l => { const [id, name, cat, c, icon, par, cap, fxIcon, fxText, from, how, voice] = l.split('|'); return { id, name, cat, c, icon, par: +par, cap: +cap, net: true, pic: true, duo: id == 'bowling', race: id == 'kart', fx: [fxIcon, fxText, from], how, voice: voice.split(',').map((v, i) => i ? +v : v) }; });
// What can be chosen in each of them. Only looks: nothing here changes how a game plays.
Games.LOOKS = {
  bowling: { ball: ['Ball', ['Neon pink', 'Galaxy', 'Lava', 'Emerald']], alley: ['Alley', ['Night Strike', 'Golden Lanes', 'Deep Blue']] },
  hoopm: { court: ['Court', ['Sky Court', 'Old Gym', 'Beach']], ball: ['Ball', ['Classic', 'Royal', 'Candy']] },
  stack: { place: ['Place', ['Violet dusk', 'Clear morning', 'Red planet']] },
  ringtoss: { ring: ['Rings', ['Red and white', 'Mint', 'Gold']], stall: ['Stall', ['Circus red', 'Harbor blue', 'Carnival violet']] },
  climb: { hero: ['Climber', ['Red', 'Mint', 'Violet']] },
  pipes: { flow: ['Flow', ['Water', 'Lava', 'Plasma', 'Slime']] },
  fishing: { rod: ['Rod', ['Bamboo', 'Carbon', 'Candy']], float: ['Float', ['Red', 'Bumblebee', 'Mint']] },
  marbles: { marble: ['Marble', ['Comet', 'Galaxy', "Tiger's eye", 'Emerald']] },
  kart: { paint: ['Kart', ['Flame', 'Mint', 'Violet', 'Gold', 'Blue', 'Candy']], driver: ['Driver', ['Racer', 'Fox', 'Robot', 'Penguin']] },
  word: { tiles: ['Tiles', ['Maple', 'Ivory', 'Ebony']] },
  blocks: { room: ['Room', ['Violet', 'Lagoon', 'Ember']] },
};
