# Cosmetics, shop and Arcadium Pass

460 cosmetics in 14 categories, at least five per rarity in each. Characters are SVG drawings made in code, so there are no image files.

| File | What it holds |
| --- | --- |
| `cosmetics/kit.js` | Drawing helpers, `add()`, `hero(wear, view)` (flat picture), `layers(wear)` (3D preview) |
| `cosmetics/hair.js` `tops.js` `legs.js` `outfits.js` `head.js` `makeup.js` `beards.js` `earrings.js` `back.js` `scenes.js` `pets.js` | The items |
| `cosmetics/catalog.js` | Prices, collections, market, pack pool, both Arcadium Pass tracks |
| `cosmetics/shop.js` | Character page, collection page, every request to the server |
| `cosmetics/pass.js` | Arcadium Pass page, 200 levels |
| `cosmetics/rewards.js` | Rewards page, ARC Market, Gem Exchange, X2 weekend, purchase buttons (`buyButton`) |
| `supabase/migrations/20261227024749_server_shop.sql` | The rules. The server charges, picks and grants |
| `supabase/migrations/20261227024902_rewards.sql` | Daily login, weekly challenges, game rewards, Gems, X2 weekend. Must be applied after the file above |

## Add an item

1. Add a row to the right file: `[id, name, rarity 0-5, colour, draw, options]`. The id must be new in the whole game, because owned items are stored by id.
2. Put moving parts inside `A(kind, svg, options)`. They are attached to the drawing, so they follow the character.
3. Run `node tools/build-catalog.cjs`. It rejects repeated ids, recolours, broken drawings, items nobody can get, and categories with fewer than five per rarity. Then it writes the rows the server does not have yet into the newest catalog migration (`file` at the top of the tool). Never edit a migration that was already applied: point `file` to a new one. Publish the page before applying the migration, because an older page does not know the new items.

Once that migration has been applied, a changed list needs a **new** migration; editing the old file does nothing.

## Prices

Common 300, Uncommon 750, Rare 1,500, Epic 3,500, Legendary 8,000 ARC. The premium pass is 50,000 (also set in the server's `buy_premium`). Legendary items also cost 200 Gems, or 300 when animated.

## Packs

| Pack | Price | Sells back for |
| --- | --- | --- |
| Common | 250 | 50 |
| Uncommon | 600 | 120 |
| Rare | 1,200 | 240 |
| Epic | 2,800 | 560 |
| Legendary | 6,400 | 1,280 |
| ARCADIUM | 25,000 | 5,000 |

A pack holds one item of its own rarity that the player does not own yet, each equally likely. Every wearable that is sold, traded for Gems or shown on the market is in the pack of its rarity. Pass rewards, avatars and titles are in none. Prices are in `PACKS` in `catalog.js`.

## Rarity rules

- A character is male or female (`S.wear.body`, no value means male). `bodyFor()` in `kit.js` says who can wear an item: makeup, lip colors and earrings are for female characters, beards for male ones, and an item can say it itself with `body` (the dresses listed in `outfits.js`). What the other body wears stays in the save but counts as not worn. Packs and login gifts skip it, on the page (`packPool`) and on the server (`catalog.body`, `can_wear`, `pack_pick`), except in a Makeup or Beards pack.
- Skin, eye colors (`iris`) and lip colors (`lip`) are free and not on the server. A chosen lip color goes over the lips of a makeup item.
- On the Character page a top without `full` is under Shirts and a full outfit under Outfits (`rackOf` in `shop.js`). Items with `market` have the moving purple tile and no other mark.
- Every Legendary and ARCADIUM makeup, beard and earring item moves. The build tool checks it.
- In new items use the outlined shapes from `kit.fine`: they respect a `stroke-width`.
- Clothing, hair and accessories below Epic never move; `frozen()` in `kit.js` removes the motion. A few Epics move, most Legendaries do, every ARCADIUM item does.
- `outfits.js` holds outfits that bring their own legs and shoes (`full: 1`). Other pants or shoes take such an outfit off.
- Long hair is drawn in the `hairb` layer: behind the body, in front of wings and capes.
- The sets in `EXCLUSIVE` (`catalog.js`) exist only on the premium track. The build tool refuses any other source, and the database removes them from a save that did not claim them. Players who owned one earlier keep it.

## Market

New items every six hours (00:00, 06:00, 12:00, 18:00 UTC), the same for everyone, chosen by `market_roll()` and kept in `market_refreshes`. 15 cosmetics: six that only the market and packs have, and nine from the regular catalogue (Common to Epic). On top of these a 20% chance of a Legendary (half of these animated, so 10%); 1% chance of an ARCADIUM item. `buy_market()` buys everything the player does not own yet, all or nothing. Nothing returns within two refreshes.

## Rewards

All days and weeks are UTC. `reward_x(time)` is the only place that decides X2: Saturday 00:00 to Monday 00:00. It counts once, at the moment a reward is given: ARC, Gems and XP of games and weekly challenges, ARC and Gems of login days. Prices, cosmetics, achievements and pass rewards are never doubled.

## How a purchase works

The page saves first, then sends a request with a random id. The database locks the save, checks it, charges it, grants the item and writes a receipt, all in one step. Asking again with the same id returns the same receipt, so a lost connection cannot charge twice. The page only shows the receipt.

Known limit: games run in the browser, so the score is reported by the player's browser. The server caps what one game can pay, checks its length and pays it once, but it cannot see whether the score is real. Since `20261228010000_secure_economy.sql` the page can no longer write ARC, XP or owned items into a save. Until that migration is applied, a player who edits their own save can still forge ARC.

## Try it locally

`node tools/test-server.cjs`, then open http://localhost:4173. It runs the real migrations in a small database on this PC. See [SOCIAL.md](SOCIAL.md).
