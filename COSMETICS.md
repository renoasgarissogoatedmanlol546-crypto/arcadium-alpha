# Cosmetics, shop and Arcadium Pass

784 cosmetics, avatars and titles included, at least five per rarity in each category. Characters are SVG drawings made in code, so there are no image files.

| File | What it holds |
| --- | --- |
| `cosmetics/kit.js` | Drawing helpers, `add()`, `hero(wear, view)` (flat picture), `layers(wear)` (3D preview) |
| `cosmetics/hair.js` `tops.js` `legs.js` `outfits.js` `head.js` `makeup.js` `beards.js` `earrings.js` `back.js` `scenes.js` `pets.js` | The items |
| `cosmetics/new-hair.js` `new-wear.js` `new-face.js` `new-world.js` | The January 2027 expansion: 20 new items in every category, five of them ARCADIUM. Those carry `fx` (their element) and `lore` (their line) |
| `cosmetics/xmas.js` | The Christmas items (`ev`: only from event quests) and `XMAS_EVENT`, the ready-made event |
| `cosmetics/checkout.js` | `prices(i)`: what an item costs now in ARC and in Gems. The buy buttons, the purchase window, and `Aura`: how ARCADIUM items present themselves |
| `achievements/` | `list.js` the 300 achievements, `achievements.js` their page, the unlock scenes and the 300/300 finale |
| `cosmetics/packs.js` | The Packs page, and the Owned section of the Character tab |
| `cosmetics/catalog.js` | Prices, collections, market, pack pool, both Arcadium Pass tracks |
| `cosmetics/shop.js` | Character page, collection page, every request to the server |
| `cosmetics/pass.js` | Arcadium Pass page, 200 levels |
| `cosmetics/rewards.js` | Rewards page, X2 weekend, purchase buttons (`buyButton`) |
| `cosmetics/market.js` | ARC Market: featured items, categories, item tiles, Buy all. Everything for sale has a price in ARC and in Gems |
| `supabase/migrations/20261227024749_server_shop.sql` | The rules. The server charges, picks and grants |
| `supabase/migrations/20261227024902_rewards.sql` | Daily login, weekly challenges, game rewards, Gems, X2 weekend. Must be applied after the file above |

## Add an item

1. Add a row to the right file: `[id, name, rarity 0-5, colour, draw, options]`. The id must be new in the whole game, because owned items are stored by id.
2. Put moving parts inside `A(kind, svg, options)`. They are attached to the drawing, so they follow the character.
3. Run `node tools/build-catalog.cjs`. It rejects repeated ids, recolours, broken drawings, items nobody can get, and categories with fewer than five per rarity. Then it writes the rows the server does not have yet into the newest catalog migration (`file` at the top of the tool). Never edit a migration that was already applied: point `file` to a new one. Publish the page before applying the migration, because an older page does not know the new items.

Once that migration has been applied, a changed list needs a **new** migration; editing the old file does nothing.

## Prices

Common 300, Uncommon 750, Rare 1,500, Epic 3,500, Legendary 8,000 ARC. The premium pass is 50,000 (also set in the server's `buy_premium`). Legendary items also cost 200 Gems, or 300 when animated. The newer market items (`x2_` ids) cost 15 to 120 Gems, ARCADIUM ones 1,000.

The owner decides per item (Owner Dashboard, Content, Cosmetics): sold for ARC, for Gems, for both, and at which price. `sale_price()` and `gem_price()` on the server decide; `prices()` on the page follows them. The page sends the price it showed, and the server refuses the purchase if its own price is different.

On Saturday and Sunday (UTC) everything in the ARC Market is cheaper, in both currencies: 25%, or what the owner sets under Packs and pass (`weekend_off`, 0 switches it off).

## Packs

| Pack | Price | Sells back for |
| --- | --- | --- |
| Common | 250 | 50 |
| Uncommon | 600 | 120 |
| Rare | 1,200 | 240 |
| Epic | 2,800 | 560 |
| Legendary | 6,400 | 1,280 |
| ARCADIUM | 25,000 | 5,000 |

There is one pack per rarity, with every category in it. It holds one item of its own rarity. First the server decides between something new and a duplicate, then every item of that kind is equally likely. The chance of a duplicate is highest chance × (owned / all) ^ curve, per rarity (`pack_odds`, in the Owner Dashboard under Content, Packs and pass, with a test that opens packs on paper). It is 0 for someone who owns nothing of the pack and 100% only for someone who owns all of it. Event packs stay equally likely. The reveal draws the item on a plain figure (`onBlank`), never on the player. `own` in a save lists each item once; `dup` counts the spare copies (`{"w:long": 2}` is three in all). Selling and trading use up a spare first. Only the server writes both. The page (`cosmetics/packs.js`) shows the pool, the chance and the hardest items to find from the same rule as the server. Every wearable that is sold, traded for Gems or shown on the market is in the pack of its rarity. Pass rewards, avatars and titles are in none. Prices are in `PACKS` in `catalog.js`.

## Rarity rules

- A character is male or female (`S.wear.body`, no value means male). `bodyFor()` in `kit.js` says who can wear an item: makeup, lip colors and earrings are for female characters, beards for male ones, and an item can say it itself with `body` (the dresses listed in `outfits.js`). What the other body wears stays in the save but counts as not worn. Packs and login gifts skip it, on the page (`packPool`) and on the server (`catalog.body`, `can_wear`, `pack_pick`). Switching is free, so nothing is out of reach.
- Skin, eye colors (`iris`) and lip colors (`lip`) are free and not on the server. A chosen lip color goes over the lips of a makeup item.
- On the Character page a top without `full` is under Shirts and a full outfit under Outfits (`rackOf` in `shop.js`). ARCADIUM items have a tile in the moving colors of their tag.
- Every Legendary and ARCADIUM makeup, beard and earring item moves. The build tool checks it.
- In new items use the outlined shapes from `kit.fine`: they respect a `stroke-width`.
- Clothing, hair and accessories below Epic never move; `frozen()` in `kit.js` removes the motion. A few Epics move, most Legendaries do, every ARCADIUM item does.
- `outfits.js` holds outfits that bring their own legs and shoes (`full: 1`). Other pants or shoes take such an outfit off.
- Long hair is drawn in the `hairb` layer: behind the body, in front of wings and capes.
- The sets in `EXCLUSIVE` (`catalog.js`) exist only on the premium track. The build tool refuses any other source, and the database removes them from a save that did not claim them. Players who owned one earlier keep it.

## Market

New items every six hours (00:00, 06:00, 12:00, 18:00 UTC), the same for everyone, chosen by `market_roll()` and kept in `market_refreshes`. Exactly 30 cosmetics, at least one from every category (`market_regular()`). Among these a 20% chance of a Legendary (half of these animated, so 10%); 1% chance of an ARCADIUM item. `buy_market()` buys everything the player does not own yet, all or nothing. Nothing returns within two refreshes.

## Rewards

All days and weeks are UTC. `reward_x(time)` is the only place that decides X2: Saturday 00:00 to Monday 00:00. It counts once, at the moment a reward is given: ARC, Gems and XP of games and weekly challenges, ARC and Gems of login days. Prices, cosmetics, achievements and pass rewards are never doubled.

## Achievements

Exactly 300: `achievements/list.js` builds them and the build tool checks the count, unique names, conditions and drawings, then writes them for the server. `ach_values()` counts only what the server knows (finished games, purchases, friends, trades), `claim_achievements()` pays every one once, `claim_legend()` pays 500,000 ARC and 20,000 Gems once per account when all 300 are claimed. Hidden ones are sent to the page only after they are found.

## How a purchase works

The page saves first, then sends a request with a random id. The database locks the save, checks it, charges it, grants the item and writes a receipt, all in one step. Asking again with the same id returns the same receipt, so a lost connection cannot charge twice. The page only shows the receipt.

Known limit: games run in the browser, so the score is reported by the player's browser. The server caps what one game can pay, checks its length and pays it once, but it cannot see whether the score is real. Since `20261228010000_secure_economy.sql` the page can no longer write ARC, XP or owned items into a save. Until that migration is applied, a player who edits their own save can still forge ARC.

## Try it locally

`node tools/test-server.cjs`, then open http://localhost:4173. It runs the real migrations in a small database on this PC. See [SOCIAL.md](SOCIAL.md).
