-- Every release writes its own entry on the Updates page. The migration of a release calls ship_update once; merging into main publishes it with the rest.
-- key: a name of its own, so the same entry can never appear twice. Without "version" it takes the next number (1.4 → 1.5, a major update → 2.0).
-- u: {"title", "summary", "kind": "small|normal|major", "cats": [], "intro", "body": [{"cat", "title", "items": [{"t", "d", "star"}]}], "version", "at"}
-- quiet: no notice, no badge and not on the home page. For entries about the past.
create function public.ship_update(key text, u jsonb, quiet boolean default false) returns text
language plpgsql set search_path = '' as $$
declare k uuid := md5('ship:' || key)::uuid; v text := u ->> 'version'; a integer; b integer; big boolean := u ->> 'kind' = 'major'; body jsonb;
begin
  if coalesce(key, '') = '' or coalesce(u ->> 'title', '') = '' or coalesce(u ->> 'summary', '') = '' or coalesce(jsonb_array_length(u -> 'cats'), 0) = 0 then raise exception 'an update needs a key, a title, a summary and a category'; end if;
  if exists (select 1 from public.updates x where x.id = k) then return null; end if;
  if v is null then
    select split_part(x.version, '.', 1)::integer, split_part(x.version, '.', 2)::integer into a, b from public.updates x where x.state = 'live' and x.version ~ '^\d{1,6}\.\d{1,6}$' order by 1 desc, 2 desc limit 1;
    a := coalesce(a, 1); b := coalesce(b, -1);
    loop  -- a number the owner used for something archived stays free, one in use is skipped
      if big then a := a + 1; b := 0; else b := b + 1; end if; v := a || '.' || b;
      exit when not exists (select 1 from public.updates x where lower(x.version) = v);
    end loop;
  end if;
  body := public.update_body(k, u -> 'body');
  insert into public.updates (id, title, version, kind, cats, summary, intro, body, state, publish_at, note, badge, home, wave)
    values (k, u ->> 'title', v, coalesce(u ->> 'kind', 'normal'), array(select jsonb_array_elements_text(u -> 'cats')), u ->> 'summary', coalesce(u ->> 'intro', ''), body, 'live', coalesce((u ->> 'at')::timestamptz, now()), not quiet, not quiet, not quiet, 1);
  return v;
end $$;
revoke execute on function public.ship_update(text, jsonb, boolean) from public, anon, authenticated;

-- What came out before the page wrote itself.
select public.ship_update('2026-12-level-colors', $u${"version": "1.0", "at": "2026-12-27T17:39:16Z", "title": "Level colors and animation settings", "cats": ["features", "improvements"], "summary": "Your level has its own color, you choose which animations play, and players are found while you type.",
  "body": [{"cat": "features", "title": "New", "items": [{"t": "Level colors", "d": "The color of your level changes as you climb, with a moving rainbow from level 200.", "star": true}, {"t": "Animation settings", "d": "Switch single animations off, or rest them all with Reduced Motion."}, {"t": "Do Not Disturb", "d": "Requests, invitations and gifts wait under Alerts."}, {"t": "Open all gifts", "d": "Open three or more waiting gifts in one go."}]},
    {"cat": "improvements", "title": "Better", "items": [{"t": "Players are found while you type"}, {"t": "You decide if others can send you friend requests"}]}]}$u$, true);
select public.ship_update('2026-12-game-overhaul', $u${"version": "1.1", "at": "2026-12-27T19:53:58Z", "kind": "major", "title": "Every game rebuilt, 16 new ones", "cats": ["games", "gameplay", "features"], "summary": "ARCADIUM now has 37 games. Each one has a countdown, pause, results, statistics and a preview clip.",
  "body": [{"cat": "games", "title": "New games", "items": [{"t": "16 new games", "d": "Among them Chess, 8-Ball Pool, Trivia Clash, Mini Golf and Maze Runner.", "star": true}]}, {"cat": "gameplay", "title": "Every game", "items": [{"t": "Countdown, pause and results"}, {"t": "Your own statistics"}, {"t": "A preview clip when you point at a game"}]},
    {"cat": "features", "title": "For your profile", "items": [{"t": "Statuses, badges and nameplates"}, {"t": "Saved outfits"}, {"t": "Rewards for reports", "d": "A report that turns out to be right can earn you an Epic Pack."}]}]}$u$, true);
select public.ship_update('2026-12-cosmetics', $u${"version": "1.2", "at": "2026-12-28T04:13:18Z", "kind": "major", "title": "360 cosmetics and 300 achievements", "cats": ["cosmetics", "content", "features"], "summary": "20 new cosmetics in every category, 300 achievements, prices in ARC or Gems, weekend sales and Christmas quests.",
  "body": [{"cat": "cosmetics", "title": "Cosmetics", "items": [{"t": "20 new items in every category", "d": "Five of each are ARCADIUM, with their own effects.", "star": true}, {"t": "Limited Christmas items", "d": "Only from the Christmas quests, with a reindeer pet whose red nose glows."}]},
    {"cat": "content", "title": "Things to do", "items": [{"t": "300 achievements", "d": "Finish them all for 500,000 ARC and 20,000 Gems.", "star": true}, {"t": "Christmas event", "d": "15 quests with rewards. See Events."}]}, {"cat": "features", "title": "ARC Market", "items": [{"t": "Pay with ARC or Gems", "d": "Items show every price they can be bought for."}, {"t": "Weekend sale", "d": "The market is cheaper on Saturday and Sunday (UTC)."}]}]}$u$, true);

select public.ship_update('2026-12-holiday-themes', $u${"version": "1.3", "at": "2026-12-28T04:38:43Z", "title": "Holiday themes", "cats": ["features", "content"], "summary": "ARCADIUM can dress up for the holidays: 14 themes with swinging lights, flying visitors and moving backgrounds.",
  "body": [{"cat": "features", "title": "New", "items": [{"t": "14 holiday themes", "d": "From Christmas and New Year to Halloween and Diwali. A theme shows up by itself when it is switched on for everyone.", "star": true}, {"t": "Touch the decorations", "d": "Lights, lanterns and pumpkins swing when your pointer passes."}, {"t": "Your choice", "d": "Prefer your own theme? Switch holiday themes off under Settings, Themes."}]},
    {"cat": "content", "title": "Updates page", "items": [{"t": "Every update is listed here from now on", "d": "Each release of ARCADIUM comes with its own entry."}]}]}$u$, true);

-- The newest one: the only entry of this release that sends a notice and stands on the home page.
select public.ship_update('2026-12-christmas', $u${"title": "ARCADIUM Christmas is here", "cats": ["content", "cosmetics"], "summary": "15 Christmas quests are open. Finish them to earn 19 limited cosmetics, and take home a reindeer with a glowing red nose.",
  "intro": "Happy holidays from ARCADIUM! The event ends on January 18, 2027 at 04:13 UTC.",
  "body": [{"cat": "content", "title": "The event", "items": [{"t": "15 Christmas quests", "d": "Play games to finish them. You find them under Events.", "star": true}, {"t": "A Christmas look", "d": "Fairy lights, snow, and Santa flying past with his reindeer."}, {"t": "Time to collect", "d": "Rewards of finished quests can be collected for 3 days after the event."}]},
    {"cat": "cosmetics", "title": "Limited rewards", "items": [{"t": "Beacon the red-nosed reindeer", "d": "An ARCADIUM pet with a glowing red nose.", "star": true}, {"t": "Christmas outfits", "d": "Among them Santa of the northern lights, Queen of the first snowfall and The Gingerbread King."}, {"t": "Hats, a sack of toys and more", "d": "All of them come from the Christmas quests and are not sold in the shop."}]}]}$u$);
