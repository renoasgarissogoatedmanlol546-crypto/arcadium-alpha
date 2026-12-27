-- Daily login rewards, weekly challenges, the X2 weekend and rewards for finished games.
-- All times are UTC. The day changes at 00:00 UTC, the week on Monday at 00:00 UTC, the X2 weekend is Saturday and Sunday.
-- Needs 20261227024749_server_shop.sql. Gems live in the existing wallets table, with one row per change in transactions.

create table public.login_rewards (step integer primary key check (step between 1 and 7), arc integer not null default 0, gems integer not null default 0, cosmetic boolean not null default false);
insert into public.login_rewards values (1, 250, 0, false), (2, 0, 10, false), (3, 500, 0, false), (4, 250, 15, false), (5, 1000, 0, false), (6, 0, 25, false), (7, 2500, 50, true);
create table public.login_claims (
  player_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  step integer not null,
  created_at timestamptz not null default now(),
  primary key (player_id, day)          -- one claim per player and day, whatever the browser sends
);

create table public.weekly_challenges (
  id text primary key, tier text not null check (tier in ('easy', 'medium', 'hard', 'special')), title text not null, detail text not null,
  metric text not null, goal integer not null, arc integer not null, gems integer not null, xp integer not null
);
insert into public.weekly_challenges values
  ('warmup', 'easy', 'Warm-up', 'Finish 10 mini-games of any kind.', 'runs', 10, 500, 0, 200),
  ('sampler', 'easy', 'Sampler', 'Play 5 different games.', 'modes', 5, 0, 15, 200),
  ('pocket', 'easy', 'Pocket money', 'Earn 500 ARC from finished games.', 'arc', 500, 500, 0, 200),
  ('regular', 'easy', 'Regular', 'Finish a game on 3 different days.', 'days', 3, 0, 15, 200),
  ('marathon', 'medium', 'Marathon', 'Finish 30 mini-games of any kind.', 'runs', 30, 1000, 0, 400),
  ('explorer', 'medium', 'Explorer', 'Play 10 different games.', 'modes', 10, 0, 30, 400),
  ('winner', 'medium', 'Winner', 'Win 5 games that end in a win or a loss, like Tic-Tac-Toe, Connect Four or Mines.', 'wins', 5, 1000, 0, 400),
  ('sharp', 'medium', 'On target', 'Reach the full-reward score in 10 games.', 'par', 10, 0, 30, 400),
  ('objective', 'medium', 'Game of the day', 'Complete the Game of the day on 3 different days.', 'daily', 3, 1000, 0, 400),
  ('earner', 'hard', 'High earner', 'Earn 3,000 ARC from finished games.', 'arc', 3000, 2500, 0, 800),
  ('streak', 'hard', 'Unbeaten', 'Win 5 games in a row without a loss.', 'streak', 5, 0, 60, 800),
  ('tough', 'hard', 'No mercy', 'Finish 10 games on Hard or Extreme.', 'hard', 10, 2500, 0, 800),
  ('tour', 'hard', 'World tour', 'Play 15 different games.', 'modes', 15, 0, 60, 800),
  ('everyday', 'hard', 'Every single day', 'Finish a game on 6 different days.', 'days', 6, 2500, 0, 800),
  ('milestone', 'special', 'Weekly milestone', 'Complete all six challenges of this week.', 'done', 6, 5000, 100, 2000);
create table public.weekly_claims (
  player_id uuid not null references auth.users (id) on delete cascade,
  week date not null,
  challenge text not null references public.weekly_challenges (id),
  created_at timestamptz not null default now(),
  primary key (player_id, week, challenge)
);

create table public.game_runs (
  id uuid primary key,
  player_id uuid not null references auth.users (id) on delete cascade,
  game text not null references public.game_rules (game),
  diff integer not null check (diff between 0 and 3),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score integer, won boolean, counted boolean not null default false,   -- counted: long enough and with a score, so it moves weekly challenges
  par boolean not null default false, daily boolean not null default false,
  arc integer not null default 0,       -- before the weekend multiplier, so challenges are the same on every day
  gems integer not null default 0
);
create index game_runs_player on public.game_runs (player_id, finished_at);
create unique index game_runs_open on public.game_runs (player_id) where finished_at is null;   -- one game at a time

alter table public.login_rewards enable row level security;
alter table public.login_claims enable row level security;
alter table public.weekly_challenges enable row level security;
alter table public.weekly_claims enable row level security;
alter table public.game_runs enable row level security;
revoke all on public.login_rewards, public.login_claims, public.weekly_challenges, public.weekly_claims, public.game_runs from anon, authenticated;
grant select on public.login_rewards, public.login_claims, public.weekly_challenges, public.weekly_claims, public.game_runs to authenticated;
create policy login_rewards_read on public.login_rewards for select to authenticated using (true);
create policy weekly_challenges_read on public.weekly_challenges for select to authenticated using (true);
create policy login_claims_read on public.login_claims for select to authenticated using (player_id = (select auth.uid()));
create policy weekly_claims_read on public.weekly_claims for select to authenticated using (player_id = (select auth.uid()));
create policy game_runs_read on public.game_runs for select to authenticated using (player_id = (select auth.uid()));

-- The one place that knows about the weekend. Every reward function multiplies by this once, when the reward is given.
create function public.reward_x(t timestamptz) returns integer
language sql immutable set search_path = '' as $$ select case when extract(isodow from t at time zone 'UTC') >= 6 then 2 else 1 end $$;
create function public.utc_day(t timestamptz) returns date language sql immutable set search_path = '' as $$ select (t at time zone 'UTC')::date $$;
create function public.utc_week(t timestamptz) returns date language sql immutable set search_path = '' as $$ select date_trunc('week', t at time zone 'UTC')::date $$;

-- Internal: change gems and write it down. The wallet cannot go below zero.
create function public.add_gems(uid uuid, n bigint, kind text, why text) returns bigint
language plpgsql set search_path = '' as $$
declare now_has bigint;
begin
  insert into public.wallets (player_id) values (uid) on conflict (player_id) do nothing;
  if n <> 0 then
    update public.wallets w set gems = w.gems + n, updated_at = now() where w.player_id = uid and w.gems + n >= 0;
    if not found then raise exception 'not enough gems' using errcode = 'P0001'; end if;
    insert into public.transactions (player_id, currency, amount, transaction_type, description) values (uid, 'GEMS', n, kind, why);
  end if;
  select w.gems into now_has from public.wallets w where w.player_id = uid;
  return now_has;
end $$;

-- Internal: ARC and XP into the save, gems into the wallet, all with one receipt.
create function public.give(request uuid, s record, kind text, arc bigint, xp bigint, gems bigint, things jsonb, extra jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare total bigint := public.add_gems(s.uid, gems, kind, extra ->> 'why');
begin
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance + arc, 'own', s.own || things,
      'xp', xp + case when jsonb_typeof(s.save -> 'xp') = 'number' then (s.save ->> 'xp')::numeric else 0 end,
      'earned', arc + case when jsonb_typeof(s.save -> 'earned') = 'number' then (s.save ->> 'earned')::numeric else 0 end),
    kind, extra || jsonb_build_object('arc', arc, 'xp', xp, 'gems', gems, 'wallet', total, 'items', things));
end $$;

/* ---------- finished games ---------- */
-- The day's game, the same way the page picks it: the letters of the date added up.
create function public.daily_game(t timestamptz) returns public.game_rules
language sql stable set search_path = '' as $$
  select r from public.game_rules r where r.goal is not null order by r.seq
  offset (select sum(ascii(c)) from regexp_split_to_table(to_char(t at time zone 'UTC', 'Dy Mon DD YYYY'), '') c) % (select count(*) from public.game_rules g where g.goal is not null) limit 1
$$;

create function public.start_game(run uuid, game text, diff integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid();
begin
  if who is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if run is null or diff is null or diff not between 0 and 3 or not exists (select 1 from public.game_rules r where r.game = start_game.game) then raise exception 'unknown game' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text, 72032));   -- two tabs at once
  delete from public.game_runs g where g.player_id = who and g.finished_at is null;
  insert into public.game_runs (id, player_id, game, diff) values (run, who, start_game.game, start_game.diff);
  return true;
end $$;

-- won: true, false, or null for games that have no opponent. record and score come from the page, so what a game can pay is limited here.
create function public.finish_game(request uuid, run uuid, score integer, won boolean default null, record boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; g public.game_runs; r public.game_rules; today public.game_rules; seconds numeric; mult numeric; raw numeric; x integer := public.reward_x(now());
  base integer; more_xp integer := 0; gem integer := 0; full_score boolean; is_daily boolean; notes text[] := '{}';
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into g from public.game_runs q where q.id = run and q.player_id = s.uid for update;
  if not found or g.finished_at is not null then raise exception 'no such game' using errcode = 'P0001'; end if;
  if score is null or score < 0 then raise exception 'odd score' using errcode = 'P0001'; end if;
  select * into r from public.game_rules q where q.game = g.game;
  mult := (array[1, 1.25, 1.6, 2])[g.diff + 1];
  seconds := extract(epoch from now() - g.started_at);
  if seconds < 4 then score := 0; won := case when won then null else won end; end if;   -- nobody scores this fast
  raw := score / mult;
  full_score := score > 0 and raw >= r.par;
  today := public.daily_game(now());
  is_daily := today.game = g.game and score > 0 and raw >= today.goal
    and not exists (select 1 from public.game_runs q where q.player_id = s.uid and q.daily and public.utc_day(q.finished_at) = public.utc_day(now()));

  base := round((case when score > 0 then 15 + least(1, raw / r.par) * 35 else 5 end) * mult);
  if score > 0 then more_xp := 10 + least(40, round(score::numeric / r.par * 20)); end if;
  if record and score > 0 and not exists (select 1 from public.game_runs q where q.player_id = s.uid and q.game = g.game and q.diff = g.diff and q.score >= finish_game.score) then base := base + 40; notes := notes || 'record'::text; end if;
  if is_daily then base := base + 100; more_xp := more_xp + 150; notes := notes || 'daily'::text; end if;
  -- One gem for a full score, for the first ten of the day.
  if full_score and (select count(*) from public.game_runs q where q.player_id = s.uid and q.gems > 0 and public.utc_day(q.finished_at) = public.utc_day(now())) < 10 then gem := 1; end if;

  update public.game_runs q set finished_at = now(), score = finish_game.score, won = finish_game.won, counted = finish_game.score > 0, par = full_score, daily = is_daily, arc = base, gems = gem where q.id = run;
  return public.give(request, s, 'game', base * x, more_xp * x, gem * x, '[]', jsonb_build_object('why', g.game, 'x', x, 'notes', to_jsonb(notes)));
end $$;

/* ---------- weekly challenges ---------- */
-- Two of each tier, chosen by the week, never two that count the same thing inside one tier.
create function public.weekly_set(week date) returns setof public.weekly_challenges
language sql stable set search_path = '' as $$
  select (c.x).* from (
    select w x, row_number() over (partition by w.tier order by md5(week::text || w.id)) n
    from (select distinct on (q.tier, q.metric) q.* from public.weekly_challenges q order by q.tier, q.metric, md5(week::text || q.id)) w) c
  where c.n <= 2
$$;
create function public.weekly_have(who uuid, week date, metric text) returns integer
language plpgsql stable set search_path = '' as $$
declare a timestamptz := week::timestamp at time zone 'UTC'; b timestamptz := (week + 7)::timestamp at time zone 'UTC'; n bigint;
begin
  if metric = 'done' then
    select count(*) into n from public.weekly_set(week) w where w.tier <> 'special' and public.weekly_have(who, week, w.metric) >= w.goal;
  elsif metric = 'streak' then
    -- Longest row of wins. Games without an opponent do not break it.
    select max(c) into n from (select count(*) filter (where z.won) c from (
      select q.won, sum(case when q.won then 0 else 1 end) over (order by q.finished_at, q.id) grp from public.game_runs q
      where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.won is not null) z group by z.grp) t;
  else
    select case metric when 'runs' then count(*) when 'modes' then count(distinct q.game) when 'wins' then count(*) filter (where q.won) when 'arc' then sum(q.arc)
        when 'days' then count(distinct public.utc_day(q.finished_at)) when 'par' then count(*) filter (where q.par) when 'hard' then count(*) filter (where q.diff >= 2) when 'daily' then count(*) filter (where q.daily) end
      into n from public.game_runs q where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.counted;
  end if;
  return coalesce(n, 0);
end $$;

create function public.claim_weekly(request uuid, challenge text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; w public.weekly_challenges; wk date := public.utc_week(now()); x integer := public.reward_x(now());
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into w from public.weekly_set(wk) q where q.id = challenge;
  if not found then raise exception 'not this week' using errcode = 'P0001'; end if;
  if public.weekly_have(s.uid, wk, w.metric) < w.goal then raise exception 'not finished' using errcode = 'P0001'; end if;
  insert into public.weekly_claims (player_id, week, challenge) values (s.uid, wk, w.id) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  return public.give(request, s, 'weekly', w.arc * x, w.xp * x, w.gems * x, '[]', jsonb_build_object('why', w.title, 'x', x, 'challenge', w.id));
end $$;

/* ---------- daily login ---------- */
-- Which of the seven days can be claimed today. Missing a day starts again at day 1.
create function public.login_step(who uuid, today date) returns integer
language sql stable set search_path = '' as $$
  select coalesce((select c.step from public.login_claims c where c.player_id = who and c.day = today), (select c.step % 7 + 1 from public.login_claims c where c.player_id = who and c.day = today - 1), 1)
$$;
create function public.claim_login(request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; today date := public.utc_day(now()); n integer; r public.login_rewards; x integer := public.reward_x(now()); thing text; extra integer := 0;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  n := public.login_step(s.uid, today);
  insert into public.login_claims (player_id, day, step) values (s.uid, today, n) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  select * into r from public.login_rewards q where q.step = n;
  if r.cosmetic then
    -- A random Epic the player does not own. Only things sold for ARC are in this list, so never a pass or exclusive item.
    select i.item into thing from public.shop_items i where i.price = 3500 and i.item like 'w:%' and not s.own ? i.item order by gen_random_uuid() limit 1;
    if thing is null then extra := 40; end if;
  end if;
  -- The fixed rule for weekends: ARC and gems are doubled once, the cosmetic is not.
  return public.give(request, s, 'login', r.arc * x, 0, (r.gems + extra) * x, case when thing is null then '[]'::jsonb else jsonb_build_array(thing) end, jsonb_build_object('why', 'Day ' || n, 'x', x, 'step', n));
end $$;

/* ---------- gem exchange ---------- */
create function public.buy_gems(request uuid, item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost integer;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select i.gems into cost from public.gem_items i where i.item = buy_gems.item;
  if not found then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if s.own ? buy_gems.item then raise exception 'already owned' using errcode = 'P0001'; end if;
  return public.give(request, s, 'gems', 0, 0, -cost, to_jsonb(array[buy_gems.item]), jsonb_build_object('why', buy_gems.item));
end $$;

/* ---------- everything the page shows ---------- */
create function public.rewards_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); today date := public.utc_day(now()); wk date := public.utc_week(now());
begin
  if who is null then raise exception 'sign in first' using errcode = '42501'; end if;
  return jsonb_build_object(
    'now', floor(extract(epoch from now()) * 1000),
    'gems', coalesce((select w.gems from public.wallets w where w.player_id = who), 0),
    'login', jsonb_build_object('step', public.login_step(who, today), 'claimed', exists (select 1 from public.login_claims c where c.player_id = who and c.day = today),
      'days', (select jsonb_agg(jsonb_build_object('step', r.step, 'arc', r.arc, 'gems', r.gems, 'cosmetic', r.cosmetic) order by r.step) from public.login_rewards r)),
    'weekly', (select jsonb_agg(jsonb_build_object('id', w.id, 'tier', w.tier, 'title', w.title, 'detail', w.detail, 'goal', w.goal, 'arc', w.arc, 'gems', w.gems, 'xp', w.xp,
        'have', least(w.goal, public.weekly_have(who, wk, w.metric)), 'claimed', exists (select 1 from public.weekly_claims c where c.player_id = who and c.week = wk and c.challenge = w.id))
      order by array_position(array['easy', 'medium', 'hard', 'special'], w.tier), w.id) from public.weekly_set(wk) w),
    'market', to_jsonb(public.market_now()));
end $$;

do $$ begin
  if exists (select 1 from public.exclusive_items e where e.item in (select item from public.shop_items union select item from public.gem_items union select 'w:' || item from public.pack_items union select item from public.pass_rewards where track = 'free'))
    then raise exception 'a premium-only item has a second source'; end if;
end $$;

revoke execute on function public.reward_x(timestamptz), public.utc_day(timestamptz), public.utc_week(timestamptz), public.add_gems(uuid, bigint, text, text), public.give(uuid, record, text, bigint, bigint, bigint, jsonb, jsonb),
  public.daily_game(timestamptz), public.weekly_set(date), public.weekly_have(uuid, date, text), public.login_step(uuid, date) from public, anon, authenticated;
revoke execute on function public.start_game(uuid, text, integer), public.finish_game(uuid, uuid, integer, boolean, boolean), public.claim_weekly(uuid, text), public.claim_login(uuid), public.buy_gems(uuid, text), public.rewards_state() from public, anon;
grant execute on function public.start_game(uuid, text, integer), public.finish_game(uuid, uuid, integer, boolean, boolean), public.claim_weekly(uuid, text), public.claim_login(uuid), public.buy_gems(uuid, text), public.rewards_state() to authenticated;
