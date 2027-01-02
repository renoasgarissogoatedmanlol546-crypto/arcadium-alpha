# Car models

The `.car` files are made by `models/source/build_cars.py` from five models the owner supplied. Changes: unseen parts removed, fewer triangles, wheels separated, materials replaced by our own, several levels of detail. The originals stay in `models/source/cars/` (not in git, 84 MB) and are not changed.

Each original names the license Creative Commons Attribution 4.0 (https://creativecommons.org/licenses/by/4.0/) in the file itself. It asks for credit, which the garage of Highway Rush shows.

| File | Original | Author |
|---|---|---|
| sedan | [Midsize luxury sedan](https://sketchfab.com/3d-models/midsize-luxury-sedan-dab00c8791c34b6aab2130e68de6c2cb) | [MaG80](https://sketchfab.com/MaG80) |
| coupe | [Generic Sport Coupé Car](https://sketchfab.com/3d-models/generic-sport-coupe-car-820a13c4831c41959ce75e6c2014e882) | [Márcio Meireles](https://sketchfab.com/marciomeireles) |
| porsche | [Porsche 911 Gt3 Rs](https://sketchfab.com/3d-models/porsche-911-gt3-rs-73a595bff7d5498fa1891c4a78787d26) | [musiss](https://sketchfab.com/musiss) |
| lambo | [Lamborghini Aventador SVJ SDC ( FREE )](https://sketchfab.com/3d-models/lamborghini-aventador-svj-sdc-free-784e4656aca649cca55d6b18740a19b2) | [SDC PERFORMANCE™️](https://sketchfab.com/Lambo_SC04) |
| chiron | [Free Bugatti Chiron](https://sketchfab.com/3d-models/free-bugatti-chiron-374890e62c5a44e9a739ca638b6e0a18) | [ALIEEEN](https://sketchfab.com/ALIEEEN) |

Open question: material names inside the Porsche ("TwiXeR_992…", "ID05_…", "amdb11_…") and some in the Lamborghini look like parts taken from game mods. If so, the uploader could not give this license. Porsche, Lamborghini and Bugatti are also trademarks. Check both before a commercial release.

## Cockpits and hands

The `*-cab.car` files (view from the driver's seat) are made by `models/source/build_cabs.py`. Coupe, Porsche and Chiron use the interior of the models above. The Lamborghini has no interior and the sedan only a rough one, so both were modelled for this game. `arm.car` (arms and gloves) is made by `models/source/build_hands.py`. The shape and the bones of the hands come from the base mesh of MakeHuman (https://github.com/makehumancommunity/makehuman, `base.obj`, `default.mhskel`, `default_weights.mhw`, released under CC0); gloves, sleeves and materials were made for this game. To build it again, put those three files in `models/source/hands/` (not in the repository). The steering wheels of the Porsche and the Chiron show the emblems of their makers: part of the open question above.
