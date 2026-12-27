# Players, trading, events and the owner

The pages are in `online/`. The rules are in the database: every action goes through a function that checks who asks. The page only shows the answer.

| Page | Code | Rules (`supabase/migrations/`) |
|---|---|---|
| Shared parts | `online/core.js`, `online/online.css` | `20261228010000_secure_economy.sql` |
| Profiles, friends, messages | `online/social.js` | `20261228020000_social.sql` |
| Trades, gifts | `online/trade.js` | `20261228030000_trades_gifts.sql` |
| Events | `online/events.js` | `20261228040000_live_events.sql` |
| Owner Dashboard | `online/owner.js` | `20261228050000_owner_tools.sql` |
| Account, passwords, devices | `online/security.js` | `20261228060000_account_security.sql` |

## Going live

Merging into `main` publishes the site, and Supabase then applies every new file in `supabase/migrations/` to the live database by itself. Test a new migration first: it cannot be taken back by reverting the merge.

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

## Moderation

Rules and tables: `20270102010000_moderation.sql`. The report page, your record, appeals and the guidelines are in `online/play.js` and `online/safety.js`. The Moderation Center is `online/moderation.js`, a tab for the owner and a page for moderators. What someone may do is decided on the server at every call (`mod_can`), so removing a moderator counts at once.

- **Reports** go from Submitted through review to a result. Reports of the same account are marked as repeated, as many, or as sent by linked players. That is only a hint and never raises a punishment.
- **Punishments**: warning, pause from chat, pause from playing with others, removed name, suspension and ban, all in `penalties`. They end by themselves, and `mod_log` keeps every action and cannot be changed.
- **Moderators** have a level (Junior, Moderator, Senior) or their own permissions. Only the owner appoints, changes and removes them. Nobody can act on their own case, on the owner or on another moderator.
- **Pictures** are made smaller in the browser, stored in the database and only shown to the owner and the moderator of the case. At most 150 MB in total.
- **Another account of a barred player** is only marked for the owner. Only a brand-new guest in the same browser has to wait for the owner. A shared network alone never does anything. Clearing the browser data avoids it.

### Switching the AI on

The AI is Claude, called by `supabase/functions/review-report`. Without a key, every report simply waits for a person.

1. Create an API key at https://platform.claude.com and set a spending limit there.
2. In Supabase, open Edge Functions, then Secrets, and add it as `ANTHROPIC_API_KEY`. Never put it in this repository.

Report texts and pictures are then sent to Anthropic, which the report form tells the player. The AI can close clear, small cases by the owner's rules (tab "AI and rules"). It can never suspend or ban.

## Money

Every change of ARC or Gems is a row in `ledger`, which can only grow. What players spend goes to the owner treasury in the same step. Real money has its own table, `payments`, and is never counted as ARC. No payment provider is connected, so that table stays empty.

The player card (`wallet.js`, `wallet.css`) shows balances only. Every answer about money carries `bal`, the balance the database has at that moment, and the card counts to it. If the page ever has another number, the next answer or the next `beat` corrects it.

## The owner's ARC, gifts and rankings

Rules: `20270101010000_wallet_gift_center.sql`.

- `owner_claim` adds exactly 100,000 ARC to the owner. The amount is in the database, not in the page. The same request number never pays twice.
- `owner_gift` sends ARC, Gems, XP, items, packs and the premium pass in one step: all of it arrives or none of it. Packs wait under Friends, Gifts. The history is the table `owner_gifts`, and each gift is also in `ledger` and in the owner log.
- The owner is on no ranking. A trigger refuses the owner's leaderboard row, and `xp_rank` does not count the owner. A new owner is taken off the leaderboard at once.

## Finding players, friend requests and Do Not Disturb

- `playerSearch()` in `online/social.js` is the live search. It calls `find_players` (`20270105010000_live_search.sql`), which returns at most 8 players whose username starts with the letters typed. Blocked and banned players are left out, and hidden levels and online status stay hidden.
- "Allow friend requests" is the `ask` setting in a player's privacy. `friend_ask` refuses requests when it is off, so changing the page cannot get around it.
- Do Not Disturb (`S.dnd`) only hides pop-ups. `hushed()` in `index.html` decides which ones; everything is still listed under Alerts.
- The level number's color comes from `TIERS` in `wallet.js` and the XP the server sends with each balance.

## Known limits

- Scores and achievements are judged in the browser. The server limits what they can pay, but cannot see whether they are real.
- The limits on sign-in attempts, the emails and their text are settings in the Supabase dashboard.

## Test on this PC

```
cd tools && npm install        once
node tools/test-db.cjs         checks the rules
node tools/test-moderation.cjs checks reports, moderators, appeals and the AI limits
node tools/test-server.cjs     then open http://localhost:4173
```

The test copy signs you in as the owner. Add `?as=nova`, `kai`, `mira`, `leo` or `guest` to be someone else. Nothing in it touches the live site. The AI there is a stand-in with made-up answers, not Claude. Live updates are off there, so pages ask again every few seconds.
