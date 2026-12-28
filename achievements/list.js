/* Every achievement a player can see, one per line. The server keeps the same names, metrics and goals and is the only one that decides (supabase/migrations/20270109040000_achievements_300.sql,
   written from this file by tools/build-catalog.cjs). The ten hidden ones are only on the server, so nobody can read them here.
   Metrics: ach_values() in that migration works them out from the games, receipts and items the server has recorded. */
globalThis.ACH = (() => {
  const TIERS = ['Beginner', 'Intermediate', 'Advanced', 'Expert', 'Master', 'Legendary'], PAY = [[50, 0], [100, 0], [250, 2], [500, 5], [1000, 10], [2500, 25]], HIDDEN = 10; // ARC and Gems by tier. The first 182 pay 25 ARC, as they always did
  /* ---------- the first 182: names, goals and pay never change ---------- */
  const perGame = `snake|First bite|Score 30|30|Long boi|Score 250|250|Venom|150|Ouroboros|100
bricks|Chip away|Score 100|100|Demolition|Score 400|400|Hard hat|200|Wrecking ball|150
blast|Pew pew|Score 50|50|Belt cleaner|Score 600|600|Ace pilot|300|Last starfighter|200
traffic|Look both ways|Score 50|50|Untouchable|Score 600|600|Rush hour|300|Gridlock ghost|200
draw|Sharp eye|Score 100|100|Art critic|Score 400|400|Quick read|250|Mind reader|200
memory|Flashback|Finish a round|100|Elephant mind|Score 760|760|Sharp recall|600|Total recall|500
mole|Bonk|Score 50|50|Mole patrol|Score 300|300|Quick mallet|200|Whack legend|150
react|Awake|Score 500|500|Lightning nerves|Score 1,800|1800|Twitch|900|Precognition|600
ttt|Stalemate|Score 40|40|Three in a row|Win a round|100|Outsmarted|100|Unbeatable you|40
flap|Liftoff|Score 30|30|Sky captain|Score 300|300|Headwind|150|Storm rider|100
runner|Warm-up jog|Score 100|100|Marathon|Score 900|900|Sprinter|400|Blur|250
aim|On target|Score 50|50|Sharpshooter|Score 450|450|Steady hand|250|Needle eye|180
color|True colors|Score 50|50|Chromatic|Score 350|350|Focused|200|Unfoolable|150
mines|Safe step|Clear the field|100|Bomb squad|Score 900|900|Defuser|500|Nerves of steel|100
slide|In order|Solve the puzzle|100|Slick slider|Score 880|880|Shuffle master|600|Grand unscrambler|400
word|Spelled out|Solve 1 word|50|Wordsmith|Score 250|250|Lexicon|200|Human dictionary|150
echo|Repeat after me|Repeat 3 steps|60|Total echo|Repeat 12 steps|240|Good ear|160|Perfect pitch|120
four|Full board|Draw or win|40|Connected|Win a game|150|Strategist|150|Grandmaster|150
carhw|Learner permit|Score 500|500|Road legend|Score 8,000|8000|Daredevil|3000|Death wish|2000
motohw|Kickstart|Score 500|500|Iron rider|Score 8,000|8000|Lane splitter|3000|Ghost rider|2000
pong|First serve|Score 20|20|Table titan|Score 240|240|Spin doctor|200|Paddle master|150`;
  const site = `runs,1,👟,First steps,Finish a game
played,5,🕹️,Arcade regular,Play 5 different games
rec,1,🏹,Score hunter,Beat your own record
level,5,⭐,Rising star,Reach level 5
played,20,🗺️,Grand tour,Play 20 different games
runs,100,🔁,One more run,Finish 100 games
days,7,📅,Regular,Play on 7 different days
daily,1,🌞,Challenger,Complete a daily challenge
daily,10,🔥,Daily devotee,Complete 10 daily challenges
best_ws,3,⚡,Hot streak,Win 3 puzzles or matches in a row
wins,25,🏅,Winner's circle,Collect 25 wins
d0,1,🌱,Gentle start,Finish a game on Easy
d3,1,💀,Into the fire,Finish a game on Extreme
diffs,4,🎚️,Every setting,Finish games on all four difficulties
friends,1,🤝,Plus one,Add a friend
friends,5,🎉,Squad,Add 5 friends
share,1,📣,Public figure,Share your profile
fav,3,❤️,Picking favorites,Favorite 3 games
cars,1,🚗,New wheels,Buy a car
w.hat.crown,1,👑,Royalty,Wear the crown
w.back.wings,1,🪽,Angelic,Wear angel wings
w.top.armor,1,🛡️,Knighted,Wear gold armor
w.bg.space,1,🌌,Spacefarer,Use the galaxy background
w.hair.mohawk,1,🎸,Punk's not dead,Wear a mohawk
w.eyes.visor,1,🤖,Cyborg,Wear the cyber visor
dressed,5,🕴️,Head to toe,Wear a paid item in five slots
bikes,1,🏍️,Two wheels,Buy a motorcycle
cars,4,🏁,Full garage,Buy every car
own,15,🧳,Collector,Own 15 items
title,1,🏷️,Entitled,Equip a title
earned,1000,🪙,Pocket change,Earn 1,000 ARC
arc,10000,🏦,Saver,Hold 10,000 ARC at once
pass,10,🎫,Pass holder,Reach pass level 10
pass,100,🚀,Pass veteran,Reach pass level 100`;
  const SITE_TIER = '0000111021101101000111101102100203'; // same order as the list above
  /* ---------- game mastery: one per game, each asking for something else ---------- */
  const HOW = {
    ps: n => 'Reach the full-reward score ' + n + ' times in a row', ph: n => 'Reach the full-reward score ' + n + ' times on Hard or Extreme', pn: n => 'Reach the full-reward score ' + n + ' times', pd: n => 'Reach the full-reward score on ' + n + ' different difficulties',
    gs: n => 'Collect ' + n.toLocaleString('en-US') + ' points over all your runs', gd: n => 'Play it on ' + n + ' different days', v: n => 'Win it ' + n + ' times', m: n => 'Finish ' + n + ' runs'
  };
  const mastery = `snake|Shed your skin|ps|3|2
bricks|Master mason|gs|12000|3
blast|Void admiral|ph|5|3
traffic|Rush hour regular|gd|7|2
memory|Nothing forgotten|pd|3|3
mole|Garden guardian|gs|8000|2
react|Faster than light|ph|3|3
ttt|Noughts no more|v|15|2
flap|Frequent flyer|m|40|2
runner|The city never ends|gs|15000|3
aim|Bullseye ritual|gd|10|3
color|Full spectrum|pd|3|3
mines|Minefield waltz|pn|10|3
slide|Everything in its place|pn|12|3
word|Walking thesaurus|ps|4|3
echo|Perfect memory|ph|4|3
four|Four on the floor|v|20|3
carhw|Ten thousand exits|gs|60000|4
motohw|Lane poet|ph|3|3
draw|Gallery regular|gd|5|2
pong|Table manners|v|15|2
trivia|Tenured professor|ps|3|3
buzzer|Quick on the draw|v|12|2
typing|The ink runs dry|gs|8000|3
chess|The long game|v|5|3
pool|Chalk and patience|v|10|3
sudoku|Eighty-one squares|ph|3|4
hockey|Frozen fingers|v|12|2
sort|Everything settles|pd|3|3
spot|Nothing out of place|pn|10|2
wordsearch|Bookworm|pn|12|3
redlight|Perfectly still|ps|3|2
ghosts|Lights out|gs|15000|3
hoops|Sixth player|v|12|2
soccer|Full season|v|15|3
golf|Eighteen rounds|m|18|1
maze|No map needed|ph|4|4`;
  /* ---------- everything else: metric|goal|tier|name|what to do|its own drawing on a 24 grid ---------- */
  const rest = `runs|500|2|Muscle memory|Finish 500 games|M4 14q0-7 6-8l1-3 4 1-1 4q6 1 6 6 0 6-8 6-8 0-8-6M9 13q4-3 7 1
runs|1000|3|The thousandth coin|Finish 1,000 games|M12 4a8 8 0 1 0 .1 0M8 9v6M11 9h2v6h-2zM16 9v6M3 3l2 2M21 3l-2 2
runs|2500|4|Part of the furniture|Finish 2,500 games|M5 11V7q0-3 3-3h8q3 0 3 3v4M3 11h3v4h12v-4h3v7H3zM6 18v3M18 18v3
played|37|2|Every cabinet lit|Play all 37 games|M3 21V9l3-5h3l2 5v12zM13 21V9l2-5h3l3 5v12zM4 12h6M14 12h6M6 16h2M16 16h2
wins|100|2|Hundred handshakes|Collect 100 wins|M2 8l4-2 6 3 6-3 4 2v7l-3 1-6 4-7-5-4-1zM9 12l3-3 6 6M12 15l2 2
wins|250|3|Unfair advantage|Collect 250 wins|M12 3v16M7 21h10M4 7l8-2 8 2M4 7l-3 7h6zM20 7l-2 3h5z
wins|500|4|The one to beat|Collect 500 wins|M4 20h16M6 20l2-9h8l2 9M7 11L5 5l4 3 3-5 3 5 4-3-2 6M12 14v3
best_ws|10|3|Nobody stops you|Win 10 puzzles or matches in a row|M2 16h5l3-9 3 13 3-9 2 5h4M19 13l3 3-3 3
best_ws|20|5|Untouched|Win 20 puzzles or matches in a row|M12 2l7 3v6q0 7-7 11-7-4-7-11V5zM12 6v12M8 10h8M9 14h6
par|250|3|Top of the class|Reach the full-reward score 250 times|M1 9l11-5 11 5-11 5zM6 11.500V17q6 4 12 0v-5.500M21 10v7M20 19h2
par|750|4|A desk full of gold stars|Reach the full-reward score 750 times|M7 3l1.500 3 3.500.500-2.500 2.500.500 3.500-3-1.500-3 1.500.500-3.500L2 6.500 5.500 6zM17 9l1.200 2.500 2.800.300-2 2 .500 2.700-2.500-1.200-2.500 1.200.500-2.700-2-2 2.800-.300zM3 20h18
pargames|15|2|Jack of all games|Reach the full-reward score in 15 different games|M6 2h12v20H6zM9 5v3M7.500 6.500h3M12 8l3 4-3 4-3-4zM15 16v3
pargames|30|4|Master of most|Reach the full-reward score in 30 different games|M3 5h5v5H3zM10 5h5v5h-5zM17 5h4v5h-4zM3 13h5v5H3zM10 13h5v5h-5zM17 13l4 5M21 13l-4 5
pargames|37|5|The whole arcade|Reach the full-reward score in all 37 games|M2 21h20M4 21V10l8-7 8 7v11M9 21v-6h6v6M8 11h.010M12 9h.010M16 11h.010M12 3V1
parx|10|3|Extreme measures|Reach the full-reward score 10 times on Extreme|M2 17L17 2l5 5L7 22zM6 13l2 2M9 10l3 3M12 7l2 2M15 4l3 3
parx|50|5|Pain is a setting|Reach the full-reward score 50 times on Extreme|M4 19a10 10 0 1 1 16 0M12 13l6-6M12 13h.010M5 13h2M8 7l1 1.500M17 15h2M9 21h6
pargamesx|8|4|Extreme tourist|Reach the full-reward score on Extreme in 8 different games|M2 20l6-11 4 6 3-5 7 10zM8 9V3h5l-1.500 2L13 7H8
rec|100|4|Rival: yourself|Beat your own record 100 times|M12 2v20M9 7a3 3 0 1 0-4 0q-3 2-3 7h7M15 7a3 3 0 1 1 4 0q3 2 3 7h-7
winx|25|4|No mercy asked|Win 25 times on Extreme|M4 3l12 13M20 3L8 16M3 17l4 4M21 17l-4 4M6 14l4 4M18 14l-4 4
wingames|8|2|All-rounder|Win in 8 different games|M12 3a9 9 0 1 0 .1 0M12 3v18M3 12h18M5.500 6q6.500 5 13 0M5.500 18q6.500-5 13 0
d3|100|4|Lives on Extreme|Finish 100 games on Extreme|M3 21V10l9-7 9 7v11zM12 19q-4-1-3-5l2 1 1-5q5 4 3 7-1 2-3 2z
daykinds|12|2|Round trip|Play 12 different games in one day|M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5
daywins|10|3|Golden day|Collect 10 wins in one day|M5 17a7 7 0 0 1 14 0zM2 17h20M12 7V3M5 10L2.500 7.500M19 10l2.500-2.500M6 21h12
k.Arcade|7|3|Arcade royalty|Reach the full-reward score in all 7 Arcade games|M12 15V8M9.500 5.500a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0M4 21v-4q0-2 2-2h12q2 0 2 2v4zM15.500 18h2
k.Puzzle|8|3|Every piece fits|Reach the full-reward score in all 8 Puzzle games|M4 8h5q-2-4 1.500-4T12 8h6v5q4-2 4 1.500T18 16v5H4v-5q4 1 4-2t-4-2z
k.Sports|6|3|Varsity jacket|Reach the full-reward score in all 6 Sports games|M8 3l4 3 4-3 5 4-3 5v9H6v-9L3 7zM12 6v15M6 18h12M15 11h2
days|14|1|Two-week notice|Play on 14 different days|M4 5h16v16H4zM4 9h16M8 3v4M16 3v4M8 13h2M14 13h2M8 17h2M14 17h2
days|30|2|Month of play|Play on 30 different days|M14 3a9 9 0 1 0 7 13 8 8 0 0 1-7-13zM17 5l.800 1.700 1.800.300
days|100|4|Hundred sunrises|Play on 100 different days|M2 20h20M6 16a6 6 0 0 1 12 0M12 6V2M4 10L2 8M20 10l2-2M12 13v3M10 16h4
dstreak|7|2|Seven in a chain|Play on 7 days in a row|M9 8H6a4 4 0 0 0 0 8h3M15 8h3a4 4 0 0 1 0 8h-3M8 12h8
dstreak|30|4|Clockwork habit|Play on 30 days in a row|M12 7a6 6 0 1 0 .1 0M12 10v3l2 1.500M6 4L3 7M18 4l3 3M7 19l-2 2M17 19l2 2
daily|30|2|Morning paper|Complete 30 daily challenges|M3 5h14v15H5q-2 0-2-2zM17 9h4v9q0 2-2 2t-2-2M6 8h8M6 12h3M11 12h3M6 16h8
daily|100|4|Daily bread|Complete 100 daily challenges|M3 12q0-6 9-6t9 6q0 2-2 2v5H5v-5q-2 0-2-2zM9 9l-1 3M13 8.500l-1 3.500M17 9l-1 3
dailystreak|7|3|Seven for seven|Complete the daily challenge on 7 days in a row|M4 4h16l-9 17M8 12h9M2 4v3
weekend|50|2|Weekend warrior|Finish 50 games on Saturdays and Sundays|M12 3v7M12 10q-7 0-9 5h18q-2-5-9-5zM5 15l-2 6M19 15l2 6M12 15v6
weekly|50|3|Fifty errands|Claim 50 weekly challenges|M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8l1 1 2-2M9 13l1 1 2-2M14 8h2M14 13h2
weekfull|7|3|Clean sweep|Claim all 7 weekly challenges of one week|M14 2l-3 10M8 12h7l3 9H4zM8 21l1-4M12 21v-4M16 21l-1-4
level|25|1|Climbing|Reach level 25|M3 21h5v-5h5v-5h5V6h3M15 4l3-3 3 3
level|50|2|Halfway to the stars|Reach level 50|M12 2q5 4 5 11l-2 4H9l-2-4q0-7 5-11zM12 8a2 2 0 1 0 .1 0M7 13l-3 4 4 1M17 13l3 4-4 1M12 19v3
level|100|3|Triple digits|Reach level 100|M5 6v12M3 8l2-2M8 6h5v12H8zM16 6h5v12h-5z
level|200|5|Over the rainbow|Reach level 200|M2 19a10 10 0 0 1 20 0M5.500 19a6.500 6.500 0 0 1 13 0M9 19a3 3 0 0 1 6 0
earned|50000|2|Money tree|Earn 50,000 ARC in total|M12 22v-9M12 16l-4-3M12 13a6 6 0 1 0-.1 0M12 5v4M10.500 6.500h2.500M8 22h8
earned|1000000|5|First million|Earn 1,000,000 ARC in total|M4 9h16v12H4zM4 9l3-5h10l3 5M9 4V2M15 4V2M12 12v6M14 13.500h-3q-1.500 1.500 1 1.700t1 1.800h-3
own|50|1|Overstuffed closet|Own 50 items|M4 3h16v18H4zM12 3v18M10 11v3M14 11v3M20 17l3 2v3h-5
own|100|2|Needs a bigger room|Own 100 items|M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6M8 8h8v8H8z
own|200|3|Private museum|Own 200 items|M2 9l10-6 10 6zM4 9v9M9 9v9M15 9v9M20 9v9M2 21h20M3 18h18
own|350|5|The archive|Own 350 items|M4 3h16v5H4zM4 9.500h16v5H4zM4 16h16v5H4zM10 5.500h4M10 12h4M10 18.500h4
s.pet|5|1|Full kennel|Own 5 pets|M12 12q-5 1-5 5 0 3 3 3l2-1 2 1q3 0 3-3 0-4-5-5zM5 9v2M9 5v3M15 5v3M19 9v2
s.pet|15|3|Menagerie|Own 15 pets|M3 21V9q9-10 18 0v12zM8 21V6M12 21V4M16 21V6M3 15h18
s.hat|12|2|Hat stand|Own 12 pieces of headwear|M2 16q10 6 20 0M5 16V9q0-5 7-5t7 5v7M5 12q7 3 14 0
s.back|10|2|Baggage claim|Own 10 back accessories|M7 8V5q0-2 2-2h6q2 0 2 2v3M4 8h16v13H4zM9 8v13M15 8v13
s.aura|8|2|Glow in the dark|Own 8 auras|M12 9a3 3 0 1 0 .1 0M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2
s.bg|10|2|Change of scenery|Own 10 backgrounds|M3 4h18v14H3zM3 15l5-6 4 5 3-3 6 6M16 8h.010M8 21h8
r.4|10|2|Taste for gold|Own 10 Legendary items|M12 3l6 6-6 12L6 9zM6 9h12M9 9l3 12 3-12M3 4l2 1M21 4l-2 1
r.5|1|2|One of those|Own an ARCADIUM item|M12 2l2.500 7.500L22 12l-7.500 2.500L12 22l-2.500-7.500L2 12l7.500-2.500z
r.5|5|3|Handful of starlight|Own 5 ARCADIUM items|M7 21v-6l-3-4q2-1 4 1V6q1.500-1 2 0v5M10 5q1.500-1 2 0v5M12 6q1.500-1 2 0v6q2-1 3 0l-2 5v4zM18 3l.700 2 2 .700-2 .700L18 8.500l-.700-2-2-.700 2-.700z
r.5|15|5|Constellation|Own 15 ARCADIUM items|M4 5l6 4 8-5M10 9l2 7-7 4M12 16l8 3M4 5h.010M10 9h.010M18 4h.010M12 16h.010M5 20h.010M20 19h.010
slots|14|2|One of everything|Own an item in each of the 14 cosmetic categories|M4 4h4v4H4zM10 4h4v4h-4zM16 4h4v4h-4zM4 10h4v4H4zM10 10h4v4h-4zM16 10h4v4h-4zM4 16h4v4H4zM12 16h6M15 14v6
sets|1|3|Matching set|Own every piece of one collection that is for sale|M7 4l3 2 3-2 4 3-2 3v4H6v-4L3 7zM7 16h2v5H7zM12 16h2v5h-2zM18 14l1 1 3-3
sets|5|5|Curator|Own every piece of five collections|M5 4h14v11H5zM8 7h8v5H8zM12 15v6M8 21h8M2 8h1M21 8h1
bikes|3|2|Two wheels, three times|Buy every motorcycle|M5 13a4 4 0 1 0 .1 0M19 13a4 4 0 1 0 .1 0M5 17l4-7h6l4 7M9 10H6M15 10l-1-4h3
packs|25|2|Foil everywhere|Open 25 packs|M6 4l2 2 2-2 2 2 2-2 2 2 2-2v17H6zM9 12l6 5M15 12l-6 5
gemsbuy|3|2|Paid in sparkle|Buy 3 items with Gems|M7 4h10l4 5-9 12L3 9zM3 9h18M12 21L8 9l4-5 4 5z
spent|250000|3|Good for the economy|Spend 250,000 ARC|M3 4h3l3 11h9l3-8H7M10 18.500a1.500 1.500 0 1 0 .1 0M17 18.500a1.500 1.500 0 1 0 .1 0M13 9v4M16 9v4
friends|10|1|Full table|Have 10 friends|M12 8a4 4 0 1 0 .1 0M12 3v2M12 19v2M3 12h2M19 12h2M5.500 5.500L7 7M17 17l1.500 1.500M18.500 5.500L17 7M7 17l-1.500 1.500
pals30|1|2|Old friends|Stay friends with someone for 30 days|M12 21q-9-6-9-12 1-5 5-5 3 0 4 3 1-3 4-3 4 0 5 5 0 6-9 12zM12 10v4h3
gifted|1|0|A little something|Send a gift that a friend opens|M4 10h16v11H4zM3 6h18v4H3zM12 6v15M12 6Q7 6 7 3.500 9 1 12 6q3-5 5-2.500Q17 6 12 6
gifted|5|2|Ribbon supplier|Send 5 gifts that friends open|M12 10a2.500 2.500 0 1 0 .1 0M10 11Q3 4 3 11t7 2M14 11q7-7 7 0t-7 2M11 15l-3 7M13 15l3 7
trades|1|1|Fair deal|Finish a trade|M3 8h15l-4-4M21 16H6l4 4
trades|5|3|Market nose|Finish 5 trades|M10 3q2 6-3 9-2 4 3 5h5q4 0 3-4M9 17q0 2 2 2M4 5l2 2M3 10h2M15 4l1 2M19 6l-2 2
worn5|3|3|Dressed to be stared at|Wear three ARCADIUM items at once|M2 12q10-10 20 0-10 10-20 0zM12 9l.900 2.100L15 12l-2.100.900L12 15l-.900-2.100L9 12l2.100-.900z`;
  return { TIERS, PAY, HIDDEN, HOW, perGame, site, SITE_TIER, mastery, rest };
})();
