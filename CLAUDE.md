# ARCADIUM

## Every release tells players what is new

Before anything is merged into `main`, add an entry for the Updates page. The owner asked for this to happen every time, without being asked again.

1. Add a new file in `supabase/migrations/` (or use the release's own new migration) with one call. The newest number and the examples are in `20270111010000_auto_updates.sql`:

   ```sql
   select public.ship_update('2027-01-short-name', $u${"title": "...", "summary": "...", "kind": "normal", "cats": ["features"],
     "body": [{"cat": "features", "title": "New", "items": [{"t": "What it is", "d": "What it does for the player", "star": true}]}]}$u$);
   ```

2. `kind`: `small` for fixes, `normal`, or `major`. `cats`: content, games, gameplay, cosmetics, features, improvements, fixes, performance, security, announcements, maintenance. Leave `version` out: it takes the next number.
3. Write for players: plain words, only what they can see and what is really in the release. Leave out owner tools, moderation details and security weaknesses.
4. For a small fix, pass `true` as the third argument: it is listed, but nobody gets a notice.
5. Run `node tools/check-update.cjs` (is there an entry?) and `node tools/test-db.cjs` (does it load?).

Changes to `tools/` or to documentation alone need no entry.
