-- Live events: multipliers, limited-time items, a special pack and challenges. The owner makes them (owner_event_save), the server checks the clock.

create table public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60), blurb text not null default '' check (char_length(blurb) <= 400), say text not null default '' check (char_length(say) <= 140),   -- say: told to every player when it starts
  look text not null default 'gold', banner text, art text,       -- pictures are small images stored as text. Without one the page draws its own in the look
  starts_at timestamptz not null, ends_at timestamptz not null, live boolean not null default false,   -- live: switched on. It runs when it is on and the time is right
  arc_x numeric not null default 1 check (arc_x between 1 and 5), xp_x numeric not null default 1 check (xp_x between 1 and 5),
  items jsonb not null default '[]',    -- [{"item": key, "price": ARC}]
  pack jsonb,                           -- {"name", "price", "items": [keys]}
  updated_at timestamptz not null default now(), check (ends_at > starts_at),
  check (banner is null or (banner ~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$' and length(banner) <= 400000)), check (art is null or (art ~ '^data:image/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$' and length(art) <= 400000))
);
create table public.event_challenges (
  id uuid primary key default gen_random_uuid(), event uuid not null references public.events (id) on delete cascade, n integer not null default 0,
  title text not null check (char_length(title) between 1 and 60), metric text not null, goal integer not null check (goal between 1 and 100000),
  arc integer not null default 0 check (arc between 0 and 100000), gems integer not null default 0 check (gems between 0 and 1000), xp integer not null default 0 check (xp between 0 and 20000), item text
);
create index event_challenges_event on public.event_challenges (event);
create table public.event_claims (player_id uuid not null references auth.users (id) on delete cascade, challenge uuid not null references public.event_challenges (id) on delete cascade, at timestamptz not null default now(), primary key (player_id, challenge));

create function public.events_now() returns setof public.events
language sql stable set search_path = '' as $$ select * from public.events e where e.live and now() >= e.starts_at and now() < e.ends_at $$;
-- The weekend and events do not stack: the highest one counts.
create or replace function public.reward_x(t timestamptz) returns integer
language sql stable set search_path = '' as $$ select case when extract(isodow from t at time zone 'UTC') >= 6 then (select (s.value #>> '{}')::integer from public.settings s where s.key = 'weekend_x') else 1 end $$;
create function public.arc_x() returns numeric
language sql stable set search_path = '' as $$ select greatest(public.reward_x(now()), (select max(e.arc_x) from public.events_now() e)) $$;
create function public.xp_x() returns numeric
language sql stable set search_path = '' as $$ select greatest(public.reward_x(now()), (select max(e.xp_x) from public.events_now() e)) $$;

/* ---------- counting: the same for weekly challenges and events ---------- */
create function public.have_between(who uuid, a timestamptz, b timestamptz, metric text) returns bigint
language plpgsql stable set search_path = '' as $$
declare n bigint;
begin
  if metric = 'streak' then
    -- Longest row of wins. Games without an opponent do not break it.
    select max(c) into n from (select count(*) filter (where z.won) c from (
      select q.won, sum(case when q.won then 0 else 1 end) over (order by q.finished_at, q.id) grp from public.game_runs q
      where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.won is not null) z group by z.grp) t;
  elsif metric like 'game:%' then
    select count(*) into n from public.game_runs q where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.counted and q.game = substr(metric, 6);
  else
    select case metric when 'runs' then count(*) when 'modes' then count(distinct q.game) when 'wins' then count(*) filter (where q.won) when 'arc' then sum(q.arc)
        when 'days' then count(distinct public.utc_day(q.finished_at)) when 'par' then count(*) filter (where q.par) when 'hard' then count(*) filter (where q.diff >= 2) when 'daily' then count(*) filter (where q.daily) end
      into n from public.game_runs q where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.counted;
  end if;
  return coalesce(n, 0);
end $$;
create or replace function public.weekly_have(who uuid, week date, metric text) returns integer
language plpgsql stable set search_path = '' as $$
begin
  if metric = 'done' then return (select count(*) from public.weekly_set(week) w where w.tier <> 'special' and public.weekly_have(who, week, w.metric) >= w.goal); end if;
  return public.have_between(who, week::timestamp at time zone 'UTC', (week + 7)::timestamp at time zone 'UTC', metric);
end $$;

/* ---------- rewards with the new multipliers ---------- */
create or replace function public.start_game(run uuid, game text, diff integer) returns boolean
language plpgsql security definer set search_path = '' as $$
declare who uuid := public.need_player();
begin
  if run is null or diff is null or diff not between 0 and 3 or not exists (select 1 from public.game_rules r where r.game = start_game.game) then raise exception 'unknown game' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text, 72032));   -- two tabs at once
  delete from public.game_runs g where g.player_id = who and g.finished_at is null;
  insert into public.game_runs (id, player_id, game, diff) values (run, who, start_game.game, start_game.diff);
  return true;
end $$;
create or replace function public.finish_game(request uuid, run uuid, score integer, won boolean default null, record boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; g public.game_runs; r public.game_rules; today public.game_rules; seconds numeric; mult numeric; raw numeric; x numeric := public.arc_x(); xx numeric := public.xp_x();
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
  -- Nobody finishes this many games in a day by hand. The game still counts, it just pays nothing.
  if (select count(*) from public.game_runs q where q.player_id = s.uid and public.utc_day(q.finished_at) = public.utc_day(now())) >= 300 then base := 0; more_xp := 0; gem := 0; notes := notes || 'daily limit'::text; end if;

  update public.game_runs q set finished_at = now(), score = finish_game.score, won = finish_game.won, counted = finish_game.score > 0, par = full_score, daily = is_daily, arc = base, gems = gem where q.id = run;
  return public.give(request, s, 'game', floor(base * x)::bigint, floor(more_xp * xx)::bigint, gem * public.reward_x(now()), '[]', jsonb_build_object('why', g.game, 'x', x, 'xx', xx, 'notes', to_jsonb(notes)));
end $$;
create or replace function public.claim_weekly(request uuid, challenge text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; w public.weekly_challenges; wk date := public.utc_week(now()); x numeric := public.arc_x(); xx numeric := public.xp_x();
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into w from public.weekly_set(wk) q where q.id = challenge;
  if not found then raise exception 'not this week' using errcode = 'P0001'; end if;
  if public.weekly_have(s.uid, wk, w.metric) < w.goal then raise exception 'not finished' using errcode = 'P0001'; end if;
  insert into public.weekly_claims (player_id, week, challenge) values (s.uid, wk, w.id) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  return public.give(request, s, 'weekly', floor(w.arc * x)::bigint, floor(w.xp * xx)::bigint, w.gems * public.reward_x(now()), '[]', jsonb_build_object('why', w.title, 'x', x, 'xx', xx, 'challenge', w.id));
end $$;
create or replace function public.claim_login(request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; today date := public.utc_day(now()); n integer; r public.login_rewards; x numeric := public.arc_x(); thing text; extra integer := 0;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  n := public.login_step(s.uid, today);
  insert into public.login_claims (player_id, day, step) values (s.uid, today, n) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  select * into r from public.login_rewards q where q.step = n;
  if r.cosmetic then
    -- A random Epic the player does not own and can wear. Never a pass or exclusive item.
    select i.item into thing from public.shop_items i join public.catalog c on c.item = i.item and c.enabled and c.rarity = 3 and not c.bound where i.item like 'w:%' and not s.own ? i.item
      and not exists (select 1 from public.pack_items p where 'w:' || p.item = i.item and p.category = public.other_body(s.save)) order by gen_random_uuid() limit 1;
    if thing is null then extra := 40; end if;
  end if;
  -- ARC and gems are multiplied once, the cosmetic is not.
  return public.give(request, s, 'login', floor(r.arc * x)::bigint, 0, (r.gems + extra) * public.reward_x(now()), case when thing is null then '[]'::jsonb else jsonb_build_array(thing) end, jsonb_build_object('why', 'Day ' || n, 'x', x, 'step', n));
end $$;
create or replace function public.buy_gems(request uuid, item text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost integer;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select i.gems into cost from public.gem_items i join public.catalog c on c.item = i.item and c.enabled where i.item = buy_gems.item;
  if not found then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if s.own ? buy_gems.item then raise exception 'already owned' using errcode = 'P0001'; end if;
  return public.give(request, s, 'gems', 0, 0, -cost, to_jsonb(array[buy_gems.item]), jsonb_build_object('why', buy_gems.item));
end $$;

/* ---------- event shop, pack and challenges ---------- */
create or replace function public.sale_price(thing text) returns bigint
language plpgsql set search_path = '' as $$
declare i public.shop_items; special bigint;
begin
  select min((x ->> 'price')::bigint) into special from public.events_now() e cross join lateral jsonb_array_elements(e.items) x join public.catalog c on c.item = thing and not c.bound where x ->> 'item' = thing;
  if special is not null then return special; end if;
  select s.* into i from public.shop_items s join public.catalog c on c.item = s.item and c.enabled where s.item = thing;
  if not found then raise exception 'not for sale' using errcode = 'P0001'; end if;
  if i.kind <> 'shop' and not thing = any (public.market_now()) then raise exception 'not in the market now' using errcode = 'P0001'; end if;
  return i.price;
end $$;
create function public.open_event_pack(request uuid, event uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; e public.events; cost bigint; won text; r integer;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into e from public.events_now() q where q.id = event;
  if not found or e.pack is null then raise exception 'event is over' using errcode = 'P0001'; end if;
  if s.save -> 'pend' ->> 'id' is not null then raise exception 'pack waiting' using errcode = 'P0001'; end if;
  cost := (e.pack ->> 'price')::bigint;
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  select c.item, c.rarity into won, r from jsonb_array_elements_text(e.pack -> 'items') x (item) join public.catalog c on c.item = x.item and not c.bound where not s.own ? c.item order by gen_random_uuid() limit 1;
  if won is null then raise exception 'nothing left' using errcode = 'P0001'; end if;
  won := substr(won, 3);
  return public.shop_finish(request, s.uid, s.save,
    jsonb_build_object('arc', s.balance - cost, 'own', s.own || to_jsonb('w:' || won), 'pend', jsonb_build_object('id', request, 'item', won, 'cat', e.pack ->> 'name', 'paid', true, 'sell', cost / 5)),
    'pack', jsonb_build_object('item', won, 'cat', e.pack ->> 'name', 'rarity', r, 'price', cost, 'sell', cost / 5));
end $$;
create function public.claim_event(request uuid, challenge uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; c public.event_challenges; e public.events; things jsonb;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into c from public.event_challenges q where q.id = challenge;
  select * into e from public.events_now() q where q.id = c.event;
  if e.id is null then raise exception 'event is over' using errcode = 'P0001'; end if;
  if public.have_between(s.uid, e.starts_at, e.ends_at, c.metric) < c.goal then raise exception 'not finished' using errcode = 'P0001'; end if;
  insert into public.event_claims (player_id, challenge) values (s.uid, c.id) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  things := case when c.item is null or s.own ? c.item then '[]'::jsonb else jsonb_build_array(c.item) end;
  -- What the owner typed is what is paid. The multipliers are for games.
  return public.give(request, s, 'event', c.arc, c.xp, c.gems, things, jsonb_build_object('why', c.title, 'x', 1, 'challenge', c.id));
end $$;
create function public.events_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object('now', floor(extract(epoch from now()) * 1000), 'arc_x', public.arc_x(), 'xp_x', public.xp_x(), 'events', coalesce((select jsonb_agg(to_jsonb(e) - 'updated_at' || jsonb_build_object('on', now() >= e.starts_at,
      -- Before the start the contents stay secret.
      'items', case when now() >= e.starts_at then e.items else '[]' end, 'pack', case when now() >= e.starts_at then e.pack end,
      'challenges', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('have', case when now() >= e.starts_at then least(c.goal, public.have_between(me, e.starts_at, e.ends_at, c.metric)) else 0 end,
        'claimed', exists (select 1 from public.event_claims k where k.player_id = me and k.challenge = c.id)) order by c.n, c.title) from public.event_challenges c where c.event = e.id), '[]')) order by e.starts_at)
    from public.events e where e.live and e.ends_at > now()), '[]'));
end $$;
-- The page adds this to what it already shows.
create or replace function public.rewards_state() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare who uuid := public.need_player(); today date := public.utc_day(now()); wk date := public.utc_week(now());
begin
  return jsonb_build_object(
    'now', floor(extract(epoch from now()) * 1000), 'arc_x', public.arc_x(), 'xp_x', public.xp_x(),
    'gems', coalesce((select w.gems from public.wallets w where w.player_id = who), 0),
    'login', jsonb_build_object('step', public.login_step(who, today), 'claimed', exists (select 1 from public.login_claims c where c.player_id = who and c.day = today),
      'days', (select jsonb_agg(jsonb_build_object('step', r.step, 'arc', r.arc, 'gems', r.gems, 'cosmetic', r.cosmetic) order by r.step) from public.login_rewards r)),
    'weekly', (select jsonb_agg(jsonb_build_object('id', w.id, 'tier', w.tier, 'title', w.title, 'detail', w.detail, 'goal', w.goal, 'arc', w.arc, 'gems', w.gems, 'xp', w.xp,
        'have', least(w.goal, public.weekly_have(who, wk, w.metric)), 'claimed', exists (select 1 from public.weekly_claims c where c.player_id = who and c.week = wk and c.challenge = w.id))
      order by array_position(array['easy', 'medium', 'hard', 'special'], w.tier), w.id) from public.weekly_set(wk) w),
    'market', to_jsonb(public.market_now()),
    'paid', coalesce((select jsonb_agg(a.name) from public.achievement_claims a where a.player_id = who), '[]'),
    -- What the owner changed since the page was made: prices, rarities, items that are off.
    'config', jsonb_build_object('settings', (select jsonb_object_agg(s.key, s.value) from public.settings s), 'packs', (select jsonb_agg(jsonb_build_array(p.price, p.sell) order by p.rarity) from public.pack_prices p),
      'items', coalesce((select jsonb_object_agg(c.item, jsonb_build_object('r', c.rarity, 'on', c.enabled, 'price', (select i.price from public.shop_items i where i.item = c.item), 'gems', (select g.gems from public.gem_items g where g.item = c.item))) from public.catalog c where c.changed), '{}')));
end $$;

do $$ declare t text; f text; begin
  foreach t in array array['events', 'event_challenges', 'event_claims'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  foreach f in array array['events_now()', 'arc_x()', 'xp_x()', 'have_between(uuid, timestamptz, timestamptz, text)'] loop execute 'revoke execute on function public.' || f || ' from public, anon, authenticated'; end loop;
  foreach f in array array['open_event_pack(uuid, uuid)', 'claim_event(uuid, uuid)', 'events_state()'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
