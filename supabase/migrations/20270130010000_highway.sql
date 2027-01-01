-- Highway Rush and Moto Rush were rebuilt. The cars have new names (same ids, prices and owners), and the entry for the Updates page.
update public.catalog c set name = n.name from (values ('coupe', 'Sport Coupe'), ('muscle', 'Porsche 911 GT3 RS'), ('sport', 'Lamborghini Aventador SVJ')) n (item, name) where c.item = n.item;
select public.ship_update('2027-01-highway', $u${"title": "Highway Rush and Moto Rush, rebuilt", "summary": "Five new cars, new roads and weather, driving that feels real, and sound that echoes in tunnels. Everything you own and your records stay.", "kind": "major", "cats": ["games", "gameplay", "features", "performance"],
  "body": [
    {"cat": "games", "title": "Five new cars", "items": [
      {"t": "A new garage", "d": "Luxury Sedan, Sport Coupe, Porsche 911 GT3 RS, Lamborghini Aventador SVJ and Bugatti Chiron. Each takes the place of one of the old cars, so if you had a car, you have the new one.", "star": true},
      {"t": "Paint, glass and lights", "d": "The bodywork reflects what is really around you: buildings, trees, other cars and the lights you pass. In the rain, drops collect on it and run off.", "star": true},
      {"t": "Flames from the exhaust", "d": "Let go of the gas at high revs and some cars and motorcycles spit fire. Each one has its own flames, and they light up the car and the road.", "star": true},
      {"t": "Rain lights", "d": "The Porsche, the Lamborghini and the two fastest motorcycles have a red light that flashes at the back in wet weather."},
      {"t": "New motorcycles and traffic", "d": "The motorcycles and the cars around you have new models too, with brake lights and turn signals."}]},
    {"cat": "games", "title": "A new highway", "items": [
      {"t": "Four places to drive", "d": "Coast, desert, forest and a city at night, with bridges, tunnels, overpasses and road signs along the way.", "star": true},
      {"t": "Weather", "d": "Clear skies, light to heavy rain, and fog, and it can change while you drive. Puddles grow the longer it rains.", "star": true},
      {"t": "Wet roads shine", "d": "Headlights, tail lights, street lamps and neon signs draw long reflections on the wet asphalt, and wheels throw up spray.", "star": true},
      {"t": "You see much further", "d": "Roads, traffic and scenery come into view far ahead instead of close by."},
      {"t": "Air, sun and sea", "d": "Hills turn blue in the distance, sunlight shines through haze and leaves, the sea has real waves, and grass moves in the wind.", "star": true},
      {"t": "Smoke and dust", "d": "Sliding tires smoke, sand blows up behind you in the desert, and steam rises from the city streets."}]},
    {"cat": "gameplay", "title": "Real driving", "items": [
      {"t": "Each car drives differently", "d": "Engine, gears, weight, tires, brakes and springs are all simulated. The top speeds from the shop are the same.", "star": true},
      {"t": "Motorcycles lean", "d": "You steer by leaning into the bend. Brake hard and the fork dives, and a deep lean leaves less grip for the throttle.", "star": true},
      {"t": "Rain matters", "d": "You need more room to stop and have less grip in bends. Traffic leaves larger gaps when it rains."},
      {"t": "Look around", "d": "Hold the right mouse button and move the mouse to look around your car, even behind you. Let go and the view swings back. Speed and range are under Settings, Graphics.", "star": true},
      {"t": "Points", "d": "You get more points for distance, and much more for passing close."}]},
    {"cat": "features", "title": "Sound", "items": [
      {"t": "Every engine sounds different", "d": "From a quiet six-cylinder to twelve and sixteen cylinders, and the sound follows revs, throttle and gear. You hear the starter, the gear changes, turbos and the bangs of the exhaust.", "star": true},
      {"t": "Tunnels echo", "d": "How a tunnel sounds depends on its size and its walls: a tiled city tunnel rings for a long time, a rock tunnel in the desert is short and dull.", "star": true},
      {"t": "The road around you", "d": "Cars rush past on the side where they drive, and you hear rain and wet tires."},
      {"t": "Your own mix", "d": "Under Settings, Sound you can set engine, tires and wind, traffic and rain, and crashes and pickups separately."}]},
    {"cat": "performance", "title": "Smooth on more devices", "items": [
      {"t": "Four graphics levels", "d": "Low, Medium, High and Ultra now look clearly different in these games. Under Settings, Graphics you can also set nine effects one by one, such as motion blur, water and smoke. If your device cannot keep up, the games ease off by themselves."},
      {"t": "The right level from the start", "d": "New players begin with a level that suits their device. A level you chose yourself stays."}]}]}$u$);
