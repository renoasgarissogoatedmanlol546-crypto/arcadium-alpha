# Cosmetics, shop and Battle Pass

336 cosmetics in 11 categories, at least five per rarity in each. Characters are SVG drawings made in code, so there are no image files.

| File | What it holds |
| --- | --- |
| `cosmetics/kit.js` | Drawing helpers, `add()`, `hero(wear, view)` (flat picture), `layers(wear)` (3D preview) |
| `cosmetics/hair.js` `tops.js` `legs.js` `head.js` `back.js` `scenes.js` `pets.js` | The items |
| `cosmetics/catalog.js` | Prices, collections, market, pack pool, both Battle Pass tracks |
| `cosmetics/shop.js` | Character page, collection page, every request to the server |
| `cosmetics/pass.js` | Battle Pass page |
| `supabase/migrations/20261226230000_server_shop.sql` | The rules. The server charges, picks and grants |

## Add an item

1. Add a row to the right file: `[id, name, rarity 0-5, colour, draw, options]`. The id must be new in the whole game, because owned items are stored by id.
2. Put moving parts inside `A(kind, svg, options)`. They are attached to the drawing, so they follow the character.
3. Run `node tools/build-catalog.cjs`. It rejects repeated ids, recolours, broken drawings, items nobody can get, and categories with fewer than five per rarity. Then it writes the server's list into the migration.

Once that migration has been applied, a changed list needs a **new** migration; editing the old file does nothing.

## Prices

Common 300, Uncommon 750, Rare 1,500, Epic 3,500, Legendary 8,000 ARC. A pack is 25,000 and sells back for 5,000. The premium pass is 10,000. ARCADIUM items come from packs, the pass, or a 1% market day.

## How a purchase works

The page saves first, then sends a request with a random id. The database locks the save, checks it, charges it, grants the item and writes a receipt, all in one step. Asking again with the same id returns the same receipt, so a lost connection cannot charge twice. The page only shows the receipt.

Known limit: ARC and XP earned in games are still reported by the player's browser, so a player who edits their own save can forge a balance.

## Try it locally

`node tools/test-server.cjs`, then open http://localhost:4173. It has endless ARC and a pretend server.
