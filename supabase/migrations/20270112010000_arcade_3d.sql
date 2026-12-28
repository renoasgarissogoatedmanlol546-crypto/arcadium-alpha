-- Bowling, Hoop Masters, Perfect Stack, Ring Toss and Block Builder, and online matches in them. Same ids, rewards and highest scores as games/next.js, checked by tools/build-catalog.cjs.
insert into public.game_rules (game, par, goal, seq, cap, cat) values
  ('bowling', 110, null, 38, 300, 'Sports'),
  ('hoopm', 900, null, 39, 25000, 'Sports'),
  ('stack', 600, null, 40, 20000, 'Skill'),
  ('ringtoss', 250, null, 41, 3000, 'Arcade'),
  ('blocks', 3000, null, 42, 200000, 'Puzzle')
on conflict (game) do nothing;
insert into public.systems (id, name, area, about) values
  ('game:bowling', 'Bowling', 'Single games', 'This game cannot be started. Matches that are already running can be finished.'),
  ('game:hoopm', 'Hoop Masters', 'Single games', 'This game cannot be started. Matches that are already running can be finished.'),
  ('game:stack', 'Perfect Stack', 'Single games', 'This game cannot be started. Matches that are already running can be finished.'),
  ('game:ringtoss', 'Ring Toss', 'Single games', 'This game cannot be started. Matches that are already running can be finished.'),
  ('game:blocks', 'Block Builder', 'Single games', 'This game cannot be started. Matches that are already running can be finished.')
on conflict (id) do nothing;

/* ---------- online matches: two to four players play the same game at the same time, the server keeps time, scores and the winner ---------- */
-- pace: the most points a second of play can bring. A score from the page never counts beyond it.
create table public.duel_rules (game text primary key references public.game_rules (game), secs integer not null, pace integer not null);
insert into public.duel_rules (game, secs, pace) values ('bowling', 420, 300), ('hoopm', 75, 400), ('stack', 120, 130), ('ringtoss', 130, 130), ('blocks', 150, 450);
create table public.duels (code text primary key, game text not null references public.duel_rules (game), host uuid not null references auth.users (id) on delete cascade, open boolean not null, seats integer not null, seed integer not null,
  state text not null default 'lobby' check (state in ('lobby', 'play', 'done')), starts_at timestamptz, ends_at timestamptz, winner uuid, next text, made_at timestamptz not null default now());
create index duels_open on public.duels (game, made_at) where state = 'lobby' and open;
create index duels_made on public.duels (made_at);
create table public.duel_seats (code text not null references public.duels (code) on delete cascade, player_id uuid not null references auth.users (id) on delete cascade, score integer not null default 0, detail jsonb not null default '{}', done boolean not null default false, away boolean not null default false, joined_at timestamptz not null default clock_timestamp(), seen_at timestamptz not null default now(), primary key (code, player_id));
create index duel_seats_player on public.duel_seats (player_id);
alter table public.duel_rules enable row level security; alter table public.duels enable row level security; alter table public.duel_seats enable row level security;
revoke all on public.duel_rules, public.duels, public.duel_seats from public, anon, authenticated;

-- Bowling is counted here from the pins of each throw. Null: these throws are not possible.
create function public.bowling_score(rolls jsonb) returns integer
language plpgsql immutable set search_path = '' as $$
declare r integer[]; i integer := 1; f integer; total integer := 0; n integer;
begin
  if jsonb_typeof(rolls) is distinct from 'array' or jsonb_array_length(rolls) > 21 or exists (select 1 from jsonb_array_elements(rolls) x where jsonb_typeof(x) <> 'number' or x::text !~ '^(10|[0-9])$') then return null; end if;
  select coalesce(array_agg(x::text::integer order by o), '{}') into r from jsonb_array_elements(rolls) with ordinality q (x, o); n := cardinality(r);
  for f in 1..9 loop
    exit when i > n;
    if r[i] = 10 then if i + 2 <= n then total := total + 10 + r[i + 1] + r[i + 2]; end if; i := i + 1;
    else
      if i + 1 <= n then
        if r[i] + r[i + 1] > 10 then return null; end if;
        if r[i] + r[i + 1] = 10 then if i + 2 <= n then total := total + 10 + r[i + 2]; end if; else total := total + r[i] + r[i + 1]; end if;
      end if; i := i + 2;
    end if;
  end loop;
  if i <= n then
    if n - i > 2 or (n - i >= 1 and r[i] < 10 and r[i] + r[i + 1] > 10) or (n - i = 2 and r[i] < 10 and r[i] + r[i + 1] <> 10) or (n - i = 2 and r[i] = 10 and r[i + 1] < 10 and r[i + 1] + r[i + 2] > 10) then return null; end if;
    if n - i = 2 or (n - i = 1 and r[i] < 10 and r[i] + r[i + 1] < 10) then total := total + r[i] + r[i + 1] + coalesce(r[i + 2], 0); end if;
  end if;
  return total;
end $$;

-- Ends a match whose time is over, or where everyone who is still there has finished. Someone who left on purpose cannot win; a lost connection keeps its score.
create function public.duel_close(room text) returns void
language plpgsql set search_path = '' as $$
declare d public.duels; top integer;
begin
  select * into d from public.duels q where q.code = room for update;
  if d.state <> 'play' or (now() <= d.ends_at + interval '6 seconds' and exists (select 1 from public.duel_seats s where s.code = room and not s.done and not s.away and s.seen_at > now() - interval '30 seconds')) then return; end if;
  select max(s.score) into top from public.duel_seats s where s.code = room and not s.away;
  update public.duels q set state = 'done', winner = (select case when count(*) = 1 then (array_agg(s.player_id))[1] end from public.duel_seats s where s.code = room and not s.away and s.score = top) where q.code = room;
end $$;
create function public.duel_view(me uuid, room text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('code', d.code, 'game', d.game, 'host', d.host, 'open', d.open, 'seats', d.seats, 'seed', d.seed, 'state', d.state, 'starts', d.starts_at, 'ends', d.ends_at, 'now', clock_timestamp(), 'winner', d.winner, 'next', d.next,
    'won', case when d.state = 'done' then (select count(*) from public.duels w where w.winner = me) end,
    'people', (select jsonb_agg(jsonb_build_object('id', s.player_id, 'name', public.name_of(s.player_id), 'score', s.score, 'detail', s.detail, 'done', s.done, 'away', s.away or s.seen_at < now() - interval '30 seconds')
      || case when d.state <> 'play' then coalesce(public.card(me, s.player_id, false) - 'stats', '{}') else '{}' end order by s.joined_at) from public.duel_seats s where s.code = d.code))
  from public.duels d where d.code = room
$$;
create function public.duel_begin(room text) returns void
language sql set search_path = '' as $$
  update public.duels d set state = 'play', starts_at = now() + interval '6 seconds', ends_at = now() + interval '6 seconds' + r.secs * interval '1 second' from public.duel_rules r where d.code = room and d.state = 'lobby' and r.game = d.game
$$;

-- game with quick: joins someone who is waiting, or waits. game alone: a private match to share. room: joins that match, or comes back to it.
create function public.duel_open(game text default null, quick boolean default false, room text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels; k text; n integer;
begin
  perform public.need_on('games'); perform public.need_on('online'); perform pg_advisory_xact_lock(hashtextextended(me::text, 72050));
  if duel_open.room is not null then
    select * into d from public.duels q where q.code = upper(duel_open.room) for update;
    if d.code is null then raise exception 'no such match' using errcode = 'P0001'; end if;
    if exists (select 1 from public.duel_seats s where s.code = d.code and s.player_id = me) then update public.duel_seats s set seen_at = now() where s.code = d.code and s.player_id = me; return public.duel_view(me, d.code); end if;
    perform public.need_on('game:' || d.game);
    if exists (select 1 from public.duel_seats s where s.code = d.code and public.blocked_between(me, s.player_id)) then raise exception 'no such match' using errcode = 'P0001'; end if;
    delete from public.duel_seats s where s.code = d.code and d.state = 'lobby' and s.seen_at < now() - interval '30 seconds'; select count(*) into n from public.duel_seats s where s.code = d.code;
    if d.state <> 'lobby' then raise exception 'match started' using errcode = 'P0001'; end if; if n >= d.seats then raise exception 'match full' using errcode = 'P0001'; end if;
  else
    if not exists (select 1 from public.duel_rules r where r.game = duel_open.game) then raise exception 'unknown game' using errcode = 'P0001'; end if;
    perform public.need_on('game:' || duel_open.game); delete from public.duels q where q.made_at < now() - interval '30 days' or (q.state = 'lobby' and q.made_at < now() - interval '1 day');
    if quick then
      perform pg_advisory_xact_lock(hashtextextended(duel_open.game, 72051));   -- two players who look at the same moment find each other
      select q.* into d from public.duels q join public.duel_seats h on h.code = q.code where q.game = duel_open.game and q.open and q.state = 'lobby' and h.player_id <> me and h.seen_at > now() - interval '12 seconds'
        and not public.blocked_between(me, h.player_id) and (select count(*) from public.duel_seats c where c.code = q.code) = 1 order by q.made_at limit 1 for update of q;
      if d.code is null then delete from public.duels q where q.host = me and q.open and q.state = 'lobby'; end if;
    end if;
    if d.code is null then
      if (select count(*) from public.duels q where q.host = me and q.made_at > now() - interval '10 minutes') >= 30 then raise exception 'slow down' using errcode = 'P0001'; end if;
      loop select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::integer, 1), '') into k from generate_series(1, 5); exit when not exists (select 1 from public.duels q where q.code = k); end loop;
      insert into public.duels (code, game, host, open, seats, seed) values (k, duel_open.game, me, quick, case when quick then 2 else 4 end, floor(random() * 2000000000)::integer) returning * into d;
    end if;
  end if;
  insert into public.duel_seats (code, player_id) values (d.code, me);
  if d.open and (select count(*) from public.duel_seats s where s.code = d.code) >= d.seats then perform public.duel_begin(d.code); end if;
  return public.duel_view(me, d.code);
end $$;

-- What every page in a match asks about every second and a half: it says I am here, hands in my score, and brings back everyone else's.
create function public.duel_tell(room text, score integer default null, detail jsonb default null, done boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels; s public.duel_seats; r public.duel_rules; pts integer;
begin
  select * into s from public.duel_seats q where q.code = duel_tell.room and q.player_id = me; if s.code is null then raise exception 'not in this match' using errcode = 'P0001'; end if;
  select * into d from public.duels q where q.code = duel_tell.room for update; select * into s from public.duel_seats q where q.code = d.code and q.player_id = me; select * into r from public.duel_rules q where q.game = d.game;
  update public.duel_seats q set seen_at = now(), away = false where q.code = d.code and q.player_id = me and not (q.away and d.state = 'done');
  if d.state = 'lobby' then
    delete from public.duel_seats q where q.code = d.code and q.seen_at < now() - interval '30 seconds';
    if not exists (select 1 from public.duel_seats q where q.code = d.code and q.player_id = d.host) then update public.duels q set host = me where q.code = d.code; end if;
  elsif d.state = 'play' and not s.done and now() >= d.starts_at and now() <= d.ends_at + interval '6 seconds' then
    if detail is not null and (jsonb_typeof(detail) <> 'object' or length(detail::text) > 600) then raise exception 'odd score' using errcode = 'P0001'; end if;
    -- rubble sent to the others in Block Builder: no more than fast play can really send
    if d.game = 'blocks' and detail ? 'sent' then detail := detail || jsonb_build_object('sent', least(floor(extract(epoch from now() - d.starts_at) * 0.6), greatest(0, coalesce(public.num(detail -> 'sent'), 0)))); end if;
    if d.game = 'bowling' then
      -- throws can be added, never changed, and nobody throws faster than every two seconds
      if detail is not null then
        pts := public.bowling_score(detail -> 'rolls'); if pts is null or jsonb_array_length(detail -> 'rolls') > 1 + extract(epoch from now() - d.starts_at) / 2 or exists (select 1 from jsonb_array_elements(s.detail -> 'rolls') with ordinality a (x, o) where detail -> 'rolls' -> (o::integer - 1) is distinct from x) then raise exception 'odd score' using errcode = 'P0001'; end if;
      end if;
    elsif duel_tell.score is not null then pts := least(greatest(duel_tell.score, 0), (select g.cap from public.game_rules g where g.game = d.game), ceil((extract(epoch from now() - d.starts_at) + 2) * r.pace)::integer); end if;
    update public.duel_seats q set score = greatest(q.score, coalesce(pts, 0)), detail = coalesce(duel_tell.detail, q.detail), done = duel_tell.done where q.code = d.code and q.player_id = me;
  end if;
  perform public.duel_close(d.code); return public.duel_view(me, d.code);
end $$;

create function public.duel_go(room text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels;
begin
  select * into d from public.duels q where q.code = duel_go.room for update; if d.host is distinct from me then raise exception 'not in this match' using errcode = 'P0001'; end if;
  if d.state = 'lobby' then
    delete from public.duel_seats q where q.code = d.code and q.player_id <> me and q.seen_at < now() - interval '30 seconds';
    if (select count(*) from public.duel_seats s where s.code = d.code) < 2 then raise exception 'nobody else' using errcode = 'P0001'; end if;
    perform public.need_on('game:' || d.game); perform public.duel_begin(d.code);
  end if; return public.duel_view(me, d.code);
end $$;
create function public.duel_leave(room text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); d public.duels;
begin
  select * into d from public.duels q where q.code = duel_leave.room for update; if d.code is null then return; end if;
  if d.state = 'lobby' then
    delete from public.duel_seats s where s.code = d.code and s.player_id = me;
    if not exists (select 1 from public.duel_seats s where s.code = d.code) then delete from public.duels q where q.code = d.code; elsif d.host = me then update public.duels q set host = (select s.player_id from public.duel_seats s where s.code = d.code order by s.joined_at limit 1) where q.code = d.code; end if;
  elsif d.state = 'play' then update public.duel_seats s set away = true, done = true where s.code = d.code and s.player_id = me and not s.done; perform public.duel_close(d.code); end if;
end $$;
-- The first one who wants a rematch opens it, the others find the code in 'next'.
create function public.duel_again(room text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels; v jsonb;
begin
  if not exists (select 1 from public.duel_seats s where s.code = duel_again.room and s.player_id = me) then raise exception 'not in this match' using errcode = 'P0001'; end if;
  select * into d from public.duels q where q.code = duel_again.room for update; if d.state <> 'done' then raise exception 'match started' using errcode = 'P0001'; end if;
  if d.next is not null and exists (select 1 from public.duels q where q.code = d.next and q.state = 'lobby') then return public.duel_open(room => d.next); end if;
  v := public.duel_open(game => d.game); update public.duels q set next = v ->> 'code' where q.code = d.code; return v;
end $$;

-- The chat and the report button of a match know these matches too, as D_ and the code.
create or replace function public.match_players(room text) returns setof uuid
language sql stable set search_path = '' as $$
  select x::uuid from public.docs d, unnest(array[d.data ->> 'p1', d.data ->> 'p2']) x
    where room ~ '^[A-Z0-9]{5}$' and d.path = 'matches/' || room and x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  union
  select p.id from public.docs d, jsonb_object_keys(d.data) k join public.profiles p on p.code = substr(k, 3)
    where room ~ '^[TG]_[A-Z0-9]{5}$' and d.path = 'matches/' || room and k ~ '^p_[A-Z0-9]{6}$'
  union
  select s.player_id from public.duel_seats s where room ~ '^D_[A-Z0-9]{5}$' and s.code = substr(room, 3)
$$;
revoke execute on function public.bowling_score(jsonb), public.duel_close(text), public.duel_view(uuid, text), public.duel_begin(text), public.duel_open(text, boolean, text), public.duel_tell(text, integer, jsonb, boolean), public.duel_go(text), public.duel_leave(text), public.duel_again(text) from public, anon, authenticated;
grant execute on function public.duel_open(text, boolean, text), public.duel_tell(text, integer, jsonb, boolean), public.duel_go(text), public.duel_leave(text), public.duel_again(text) to authenticated;

select public.ship_update('2026-12-arcade-3d', $u${"title": "Five new 3D games", "kind": "major", "cats": ["games", "features"], "summary": "Bowling, Hoop Masters, Perfect Stack, Ring Toss and Block Builder are here, alone or online against up to three others.",
  "body": [{"cat": "games", "title": "New games", "items": [{"t": "Bowling", "d": "Ten frames on a neon lane, with curve, spares and strikes.", "star": true}, {"t": "Hoop Masters", "d": "One minute, three spots and a hoop that starts to move. Shots in a row multiply your points."}, {"t": "Perfect Stack", "d": "Drop each slab exactly on the tower and build from the city up to the stars."}, {"t": "Ring Toss", "d": "24 rings at a night fair, with a golden bottle to find in every round."}, {"t": "Block Builder", "d": "Turn falling shapes and clear full rows, faster with every level."}]},
    {"cat": "features", "title": "Play online", "items": [{"t": "Online matches", "d": "Find an opponent, or share a code with up to three friends. Everyone plays at the same time and sees the live scores.", "star": true}, {"t": "Your look", "d": "Choose the ball, the place and more for each new game under Look."}, {"t": "Best scores per game", "d": "The leaderboard can now show one game at a time."}]}]}$u$);
