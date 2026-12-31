# Players, trading, events and the owner

The pages are in `online/`. The rules are in the database: every action goes through a function that checks who asks. The page only shows the answer.

| Page | Code | Rules (`supabase/migrations/`) |
|---|---|---|
| Shared parts | `online/core.js`, `online/online.css` | `20261228010000_secure_economy.sql` |
| Profiles, friends, messages | `online/social.js` | `20261228020000_social.sql` |
| Trades, gifts | `online/trade.js` | `20261228030000_trades_gifts.sql` |
| Events | `online/events.js` | `20261228040000_live_events.sql`, quests: `20270109030000_event_quests.sql` |
| Owner Dashboard | `online/owner.js` | `20261228050000_owner_tools.sql` |
| Holiday themes for everyone | `seasons/seasons.js` (colors, when it shows), `seasons/scenes.js` (the 13 scenes) | `20270110010000_site_theme.sql`, `20270116010000_theme_plan.sql` (start times) |
| Update History and its editor | `online/updates.js`, `online/updates.css`, `online/update-desk.js` | `20270108010000_updates.sql` |
| Account, passwords, devices | `online/security.js` | `20261228060000_account_security.sql` |

## Going live

Merging into `main` publishes the site, and Supabase then applies every new file in `supabase/migrations/` to the live database by itself. Test a new migration first: it cannot be taken back by reverting the merge.

## Event quests

An event can have up to 24 quests (Owner Dashboard, Events, Special quests). Each has something to do, a goal, and gives ARC, Gems, XP and up to 8 cosmetics. `quest_have()` counts from the server's own records, `claim_event()` pays each quest once per player. Rewards can be collected until three days after the end. Items marked as event items can be given by quests only: they are never sold, packed or traded. "Christmas quests" fills in the ready-made Christmas event.

## Choosing the owner

The address is never in the code. Run this once in the Supabase SQL editor, with the real address in small letters:

```sql
update public.site_owner set email_hash = encode(sha256(convert_to('YOUR ADDRESS', 'UTF8')), 'hex');
```

Then add that address on the Account page and open the link in the email. The first account that confirms it becomes the owner. If the address was already confirmed before, run this too:

```sql
update auth.users set email_confirmed_at = email_confirmed_at where email = 'YOUR ADDRESS';
```

## Names, warnings and bans

Display names and usernames share the table `names`, so a name in use belongs to one player. Capitals, spaces, dots, dashes and invisible characters do not make a name different. When a player changes their name, the old one is free again. Rules: `20261229010000_unique_names_warnings.sql`.

The owner can warn, suspend and ban from the player list, a player's page and a report. A warning opens in the player's game. All of it is written to the owner log. After a suspension or ban ends, the player sees one window about it on the next visit (`welcome_back`, in `20261230010000_welcome_back.sql`).

## Match chat and reports

`online/safety.js` also has the first visit: the Community Guidelines once in each browser, then a username for everyone who has none (`askUsername`). Nothing can be opened or played before that, except the account page.

`online/play.js` has the chat in two-player matches, drawing rooms, and the Report page. Rules: `20261231010000_match_chat_reports.sql`. Only the players of a match can read or write its chat (tables `match_chat` and `match_seats`). Messages are deleted after 30 days, when someone next writes. In a drawing room, whoever knows the word cannot write until the round is over. A report from a match carries the last 20 messages, copied by the server. Each player can send 10 reports a day.

`online/duel.js` runs online matches in the 3D games (`games/next.js`, `games/stage.js`): lobby, live scores, result, rematch. Everyone plays their own board with the same seed, and the page asks `duel_tell()` every 1.5 seconds. Rules: `20270112010000_arcade_3d.sql`. The server keeps the time and picks the winner; bowling is counted there from the pins, other scores are limited by `duel_rules.pace`. Games where players meet (Kart Clash: `games/kart-rules.js` drives, `games/kart.js` shows) also use `a.duel.link()`: a private Realtime channel `duel-<code>` that only the players of the match may join (`duel_here()` and two policies on `realtime.messages`, `20270114010000_kart_clash.sql`). It only carries what is seen. The server counts checkpoints and checks the time. The free Supabase plan allows 100 channel messages a second for the whole site; `link()` keeps one match under about 65. The test copy has its own small version of the channel in `tools/test-server.cjs`. A new 3D game needs a line in `games/next.js`, the same numbers in a migration, and its picture and clip from `node tools/record-previews.cjs <id>`.

## Moderation

Rules and tables: `20270102010000_moderation.sql`. The report page, your record, appeals and the guidelines are in `online/play.js` and `online/safety.js`. The Moderation Center is `online/moderation.js`, a tab for the owner and a page for moderators. What someone may do is decided on the server at every call (`mod_can`), so removing a moderator counts at once.

- **Reports** go from Submitted through review to a result. Reports of the same account are marked as repeated, as many, or as sent by linked players. That is only a hint and never raises a punishment.
- **Punishments**: warning, removed name, bans for one part (chat, social, trade, online, leaderboard), suspension and ban of the whole account, all in `penalties`. The owner can call a ban for one part a suspension (`soft`), which only changes the word. `need_player()` and the triggers `guard_*` and `skip_unranked` enforce them. Suspensions and bans are temporary (they end by themselves) or permanent (until someone lifts them, only the owner can give a suspension or a ban for one part without an end). The one that lasts longest counts. `mod_log` keeps every action and cannot be changed.
- **A gift for true reports**: when a report ends with action, ARCADIUM sends the reporter an Epic Pack (`reward_report`). Once per report, once in 30 days for the same player, at most three in 7 days, and never when both used the same browser. The amount is always the same, because a different one would give the punishment away. To change the gift, edit `gave` in `reward_report`.
- **The notice** a suspended or banned player sees is `notice()` in `online/safety.js`. It shows the reason, rule, length, date, who decided (owner, moderator or automatic), a case number and the way to appeal. It never names the reporter or the moderator. The Moderation Center shows the same case number.
- **Moderators** have a level (Junior, Moderator, Senior) or their own permissions. Only the owner appoints, changes and removes them. Nobody can act on their own case, on the owner or on another moderator.
- **Pictures** are made smaller in the browser, stored in the database and only shown to the owner and the moderator of the case. At most 150 MB in total.
- **Another account of a barred player** is only marked for the owner. Only a brand-new guest in the same browser has to wait for the owner. A shared network alone never does anything. Clearing the browser data avoids it.

### Switching the AI on

The AI is Claude, called by `supabase/functions/review-report`. Without a key, every report simply waits for a person.

1. Create an API key at https://platform.claude.com and set a spending limit there.
2. In Supabase, open Edge Functions, then Secrets, and add it as `ANTHROPIC_API_KEY`. Never put it in this repository.

Report texts and pictures are then sent to Anthropic, which the report form tells the player. The AI can close clear, small cases by the owner's rules (tab "AI and rules"). It can never suspend or ban.

## Automatic moderation

Rules: `20270122010000_auto_moderation.sql`. Owner page: Moderation, Auto moderation.

- **Where.** `message_send`, `match_say` and `gift_send` ask `message_check` before anything is stored, so a refused message reaches nobody. Names, usernames, profile texts and statuses ask `text_bad`. Reports and appeals are never checked: they are evidence. A new way to write to others must call `message_check` too.
- **How.** `word_plain` turns other alphabets, accents and invisible characters into plain letters, `word_pattern` allows signs for letters, repeats and gaps. The words are the table `word_rules`. After a change by hand, run `select word_build()`.
- **Sure or doubtful.** `block` refuses. `review` lets it through, punishes nobody and shows it to the owner under To check. `allow` is a harmless word that contains another one.
- **Strikes.** Violations 1 to 3 within 30 days are warnings, the 4th is a social suspension of 7 days (`auto_rules`; the owner changes the numbers). A suspension uses up the strikes before it. The same message id, or the same text to the same place within 10 minutes, counts once. A refused name never counts. The owner is never punished.
- **Answer, not error.** `message_check` returns `{blocked: true, ...}`, because an error would undo the strike as well.
- **Mistakes.** "This was a mistake", or lifting the warning after an appeal, takes the strike back, and ends the suspension if it depended on it.
- **Privacy.** Only the owner can read stopped texts. Of a doubtful message only the part around the word is kept. Texts are erased after 90 days, the rows after 400.
- **Notices.** `beat()` sends `bars`: which parts are stopped. `barNote()` and `barStop()` in `online/safety.js` explain it on each page.
- **Limits.** It knows words, not meaning: English first, a few Spanish words. A word split over several messages, or a new code word, gets through until the owner adds it or someone reports it.

## Money

Every change of ARC or Gems is a row in `ledger`, which can only grow. What players spend goes to the owner treasury in the same step. Real money has its own table, `payments`, and is never counted as ARC. No payment provider is connected, so that table stays empty.

The player card (`wallet.js`, `wallet.css`) shows balances only. Every answer about money carries `bal`, the balance the database has at that moment, and the card counts to it. If the page ever has another number, the next answer or the next `beat` corrects it.

## The owner's ARC, gifts and rankings

Rules: `20270101010000_wallet_gift_center.sql`.

- `owner_claim` adds exactly 100,000 ARC to the owner. The amount is in the database, not in the page. The same request number never pays twice.
- `owner_gift` sends ARC, Gems, XP, items, packs and the premium pass in one step: all of it arrives or none of it. Packs wait under Friends, Gifts. The history is the table `owner_gifts`, and each gift is also in `ledger` and in the owner log. One gift holds up to 999,999,999,999,999,999 ARC and Gems; the page sends such amounts as text, since a browser number is only exact up to about 9 quadrillion.
- `owner_take` (tab Take away) removes ARC, Gems or XP, never more than the player has. A reason from the list `TAKEN` in `online/safety.js` is required; the server checks the same names, and "Another reason" needs the owner's own words (up to 500 characters). It is in `ledger` and in the owner log. The player gets a letter with the balance before and after, the reason and a case number, and can open it again under Alerts. `my_notices` keeps it until they have closed it, so it opens again on the next visit. With `looks` it also removes every cosmetic, title and avatar; cars, motorcycles and the owner's own items stay. With `ban` (`temp` and `hours`, or `ever`) it bans the player in the same transaction, only for reasons about the rules; `my_record` then gives the notice what was taken (`took`).
- What players spend goes to the owner. `shop_finish` (`20270106020000_owner_sales.sql`) books the price in the treasury and pays it to the owner's balance in the same transaction. Gems are not paid out, and ARC spent before this migration stays in the treasury.
- The owner is on no ranking. A trigger refuses the owner's leaderboard row, and `xp_rank` does not count the owner. A new owner is taken off the leaderboard at once.

## Finding players, friend requests and Do Not Disturb

- `playerSearch()` in `online/social.js` is the live search. It calls `find_players` (`20270105010000_live_search.sql`), which returns at most 8 players whose username starts with the letters typed. Blocked and banned players are left out, and hidden levels and online status stay hidden.
- "Allow friend requests" is the `ask` setting in a player's privacy. `friend_ask` refuses requests when it is off, so changing the page cannot get around it.
- Do Not Disturb (`S.dnd`) only hides pop-ups. `hushed()` in `index.html` decides which ones; everything is still listed under Alerts.
- The level number's color comes from `TIERS` in `wallet.js` and the XP the server sends with each balance.

## System Controls

Owner Dashboard, System Controls. Each row of the table `systems` (`20270106030000_system_controls.sql`) is one part of ARCADIUM: a single game, all games, friends, the market and so on.

- The server enforces it. `need_on('packs')` at the start of a function, or the trigger `gate` on a table, refuses with `switched off: packs`. A match that is already running can still be finished and is paid.
- `beat()` sends what is off to every page. `online/systems.js` shows the maintenance screen and opens the page again when the part is back. The `fx.*` rows only rest animations, so they work on the page alone.
- Nothing is switched on by itself. The expected return time is only shown. Each change is in the owner log.
- A new part: add a row to `systems`, call `need_on` where the server does the work, and add its page to `VIEW` in `online/systems.js`.

## Status, badges, outfits and news

- `earned(who)` in `20270106040000_flair_news.sql` decides which badges and nameplates a player has. `flair_set` refuses the others. `online/flair.js` draws them.
- Saved outfits are `fits` in the player's save, at most 12. Putting one on leaves out what the player no longer owns, and the server checks what is worn again.
- "What's happening" on the home page comes from `news_now()`: the owner's news and counts of today's finished games. The owner writes news under Content.

## Update History

The owner writes updates in the Owner Dashboard, Updates. Players read them under Updates in the menu. The preview in the editor is drawn by the same functions as the player's page, so both always look the same.

- An update is out when it is live, not archived and its date has come (`update_out`). Every player function asks that, also for pictures. A draft or a scheduled update cannot be read early, not even by its id.
- A scheduled update opens by itself. Its notices go out with the first `beat()` of any player after that moment. `told_at` makes sure each publication is told once. Saving a change never tells anyone; unpublishing and publishing again does.
- Every release adds its own entry with `ship_update()` in a migration (`20270111010000_auto_updates.sql`, rules in `CLAUDE.md`). `node tools/check-update.cjs` complains when it is missing.
- Two published updates cannot have the same version. Saving from an old window is refused (`rev`), so nothing is overwritten by accident.
- Everything is text, never HTML. The server builds the sections again from the parts it knows and drops the rest.
- Pictures are made smaller in the browser and checked again by the server. They are kept in the database, up to 120 MB together. Pictures that are no longer used are removed at a later save.

## The Emperor outfit

`cosmetics/emperor.js` draws it, `20270106050000_emperor.sql` guards it. The trigger `zzz_guard_royal` gives the pieces to the account in `site_owner` on every save and strips them from everyone else. They cannot be put in the market, packs, events, gifts, trades or the pass.

## Known limits

- Scores and achievements are judged in the browser. The server limits what they can pay, but cannot see whether they are real.
- The limits on sign-in attempts, the emails and their text are settings in the Supabase dashboard.

## Test on this PC

```
cd tools && npm install        once
node tools/test-db.cjs         checks the rules
node tools/test-games.cjs      checks the marble tracks, pipe boards, words and fish odds
node tools/test-moderation.cjs checks reports, moderators, appeals and the AI limits
node tools/test-server.cjs     then open http://localhost:4173
```

The test copy signs you in as the owner. Add `?as=nova`, `kai`, `mira`, `leo` or `guest` to be someone else. Nothing in it touches the live site. The AI there is a stand-in with made-up answers, not Claude. Live updates are off there, so pages ask again every few seconds.
