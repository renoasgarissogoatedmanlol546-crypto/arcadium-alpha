-- One match system for all fifteen online games. Tic-Tac-Toe, Connect 4, Memory Match and Guess the Drawing used documents that the pages wrote themselves
-- (matches/…): the page chose the game, the board and the winner. Now they are rows in duels like the others, and the server makes every move.

-- kind: score (everyone plays their own game, the highest score wins), turn (one after the other on one board), draw (one draws, the others guess)
alter table public.duel_rules add column kind text not null default 'score' check (kind in ('score', 'turn', 'draw')), add column seats integer not null default 4;
insert into public.duel_rules (game, secs, pace, kind, seats) values ('ttt', 900, 0, 'turn', 2), ('four', 1800, 0, 'turn', 2), ('memory', 1800, 0, 'turn', 2), ('draw', 1800, 0, 'draw', 8);
-- board: what everyone in the match may see. secret: the hidden cards and the word. ink: the drawing, ink_n counts its changes. why: how the match ended.
alter table public.duels add column board jsonb not null default '{}', add column secret jsonb not null default '{}', add column ink jsonb not null default '[]', add column ink_n integer not null default 0, add column moved_at timestamptz, add column why text;

/* ---------- what a page gets to see ---------- */
drop function public.duel_view(uuid, text);
-- known: the last change of the drawing this page already has. Without it the whole drawing comes along.
create function public.duel_view(me uuid, room text, known integer default null) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('code', d.code, 'game', d.game, 'kind', r.kind, 'mode', case when d.open then 'quick' else 'friends' end, 'host', d.host, 'open', d.open, 'seats', d.seats, 'seed', d.seed, 'state', d.state, 'made', d.made_at, 'starts', d.starts_at, 'ends', d.ends_at, 'now', clock_timestamp(), 'winner', d.winner, 'why', d.why, 'next', d.next,
    'won', case when d.state = 'done' then (select count(*) from public.duels w where w.winner = me) end,
    'people', (select jsonb_agg(jsonb_build_object('id', s.player_id, 'name', public.name_of(s.player_id), 'score', s.score, 'detail', s.detail, 'done', s.done, 'left', s.away, 'away', s.away or s.seen_at < now() - interval '30 seconds')
      || case when d.state <> 'play' then coalesce(public.card(me, s.player_id, false) - 'stats', '{}') else '{}' end order by s.joined_at) from public.duel_seats s where s.code = d.code))
    || case when r.kind = 'score' or d.state = 'lobby' then '{}' else jsonb_build_object('moved', d.moved_at, 'board', d.board
      -- only cards that are turned over have a face here
      || case when d.game = 'memory' then jsonb_build_object('faces', (select jsonb_agg(case when d.board -> 'cells' -> (i::integer - 1) <> '0' or d.board -> 'up' @> to_jsonb(i::integer - 1) then x end order by i) from jsonb_array_elements(d.secret -> 'deck') with ordinality q (x, i))) else '{}' end
      || case when r.kind = 'draw' and (d.board ->> 'drawer' = me::text or d.board -> 'ok' ? me::text) then jsonb_build_object('word', d.secret -> 'word') else '{}' end) end
    || case when r.kind = 'draw' and d.state <> 'lobby' then jsonb_build_object('ink_n', d.ink_n) || case when known is null or known < d.ink_n then jsonb_build_object('ink', d.ink) else '{}' end else '{}' end
  from public.duels d join public.duel_rules r on r.game = d.game where d.code = room
$$;

/* ---------- the start ---------- */
create function public.duel_word(used jsonb) returns text
language sql volatile set search_path = '' as $$
  select w from unnest(string_to_array('apple house tree fish star boat kite sun moon car bicycle guitar pizza rocket robot castle dragon snowman umbrella glasses crown ladder cactus spider balloon camera pencil bridge volcano penguin giraffe octopus rainbow anchor key drum hat shoe clock cloud', ' ')) w where not used ? w order by random() limit 1
$$;
create or replace function public.duel_begin(room text) returns void
language plpgsql set search_path = '' as $$
declare d public.duels; r public.duel_rules; p jsonb; word text;
begin
  select * into d from public.duels q where q.code = room for update; if d.state is distinct from 'lobby' then return; end if; select * into r from public.duel_rules q where q.game = d.game;
  select jsonb_agg(s.player_id order by s.joined_at) into p from public.duel_seats s where s.code = room;
  d.starts_at := now() + interval '6 seconds'; d.ends_at := d.starts_at + r.secs * interval '1 second';
  -- p: who sits where. turn: 1 is the first of them, 2 the second. Who begins is luck.
  if r.kind = 'turn' then d.board := jsonb_build_object('p', p, 'turn', 1 + d.seed % 2, 'cells', to_jsonb(array_fill(0, array[case d.game when 'ttt' then 9 when 'four' then 42 else 16 end])), 'up', '[]'::jsonb, 'last', null); end if;
  if d.game = 'memory' then d.secret := jsonb_build_object('deck', (select jsonb_agg(c order by random()) from (select i % 8 c from generate_series(0, 15) i) q)); end if;
  if r.kind = 'draw' then word := public.duel_word('[]'); d.secret := jsonb_build_object('word', word, 'used', jsonb_build_array(word)); d.board := jsonb_build_object('p', p, 'round', 1, 'rounds', jsonb_array_length(p) * 2, 'phase', 'draw', 'drawer', p -> 0, 'len', length(word), 'ok', '{}'::jsonb); end if;
  update public.duels q set state = 'play', starts_at = d.starts_at, ends_at = d.ends_at, moved_at = d.starts_at, board = d.board, secret = d.secret where q.code = room;
end $$;

/* ---------- the end ---------- */
create function public.duel_end(room text, who uuid, reason text) returns void
language sql set search_path = '' as $$ update public.duels q set state = 'done', winner = who, why = reason where q.code = room and q.state = 'play' $$;
-- The one with the most points among those who did not leave. Nobody if it is a tie.
create function public.duel_top(room text) returns uuid
language sql stable set search_path = '' as $$
  select case when count(*) = 1 then (array_agg(s.player_id))[1] end from public.duel_seats s where s.code = room and not s.away and s.score = (select max(t.score) from public.duel_seats t where t.code = room and not t.away)
$$;
-- Everything that happens without anyone pressing a button: the time is over, someone left or lost the connection, the next drawing begins.
create or replace function public.duel_close(room text) returns void
language plpgsql set search_path = '' as $$
declare d public.duels; r public.duel_rules; here jsonb; n integer; b jsonb; i integer; word text; slow boolean;
begin
  select * into d from public.duels q where q.code = room for update; if d.state is distinct from 'play' then return; end if; select * into r from public.duel_rules q where q.game = d.game;
  select coalesce(jsonb_agg(s.player_id order by s.joined_at), '[]') into here from public.duel_seats s where s.code = room and not s.away and s.seen_at > now() - interval '30 seconds'; n := jsonb_array_length(here); b := d.board;
  if r.kind = 'score' then
    if now() <= d.ends_at + interval '6 seconds' and exists (select 1 from public.duel_seats s where s.code = room and not s.done and not s.away and s.seen_at > now() - interval '30 seconds') then return; end if;
    perform public.duel_end(room, public.duel_top(room), case when now() > d.ends_at then 'time' else 'done' end); return;
  end if;
  if n < 2 then perform public.duel_end(room, case when n = 1 then (here ->> 0)::uuid end, case when exists (select 1 from public.duel_seats s where s.code = room and s.away) then 'left' else 'lost' end); return; end if;
  if now() > d.ends_at then perform public.duel_end(room, public.duel_top(room), 'time'); return; end if;
  if r.kind = 'turn' then
    if now() > d.moved_at + interval '60 seconds' then perform public.duel_end(room, (b -> 'p' ->> (2 - (b ->> 'turn')::integer))::uuid, 'slow'); return; end if; return;
  end if;
  slow := not here ? (b ->> 'drawer');
  if b ->> 'phase' = 'draw' and (now() > d.moved_at + interval '75 seconds' or slow or not exists (select 1 from jsonb_array_elements_text(here) x where x <> b ->> 'drawer' and not b -> 'ok' ? x)) then
    update public.duels q set board = b || jsonb_build_object('phase', 'reveal', 'word', d.secret -> 'word'), moved_at = now() where q.code = room;
  elsif b ->> 'phase' = 'reveal' and now() > d.moved_at + interval '5 seconds' then
    i := (b ->> 'round')::integer; if i >= (b ->> 'rounds')::integer then perform public.duel_end(room, public.duel_top(room), 'done'); return; end if;
    -- the next one in the order who is still here
    loop i := i + 1; exit when here ? (b -> 'p' ->> ((i - 1) % jsonb_array_length(b -> 'p'))); end loop; if i > (b ->> 'rounds')::integer then perform public.duel_end(room, public.duel_top(room), 'done'); return; end if;
    word := public.duel_word(d.secret -> 'used');
    update public.duels q set board = (b - 'word') || jsonb_build_object('round', i, 'phase', 'draw', 'drawer', b -> 'p' -> ((i - 1) % jsonb_array_length(b -> 'p')), 'len', length(word), 'ok', '{}'::jsonb), secret = jsonb_build_object('word', word, 'used', d.secret -> 'used' || to_jsonb(word)), ink = '[]', ink_n = q.ink_n + 1, moved_at = now() where q.code = room;
  end if;
end $$;

/* ---------- joining and leaving ---------- */
-- Takes a player out of one match. A waiting room gets a new host or disappears; a match that runs goes on without them, and they cannot win it any more.
create function public.duel_drop(me uuid, room text) returns void
language plpgsql set search_path = '' as $$
declare d public.duels;
begin
  select * into d from public.duels q where q.code = room for update; if d.code is null then return; end if;
  if d.state = 'lobby' then
    delete from public.duel_seats s where s.code = d.code and s.player_id = me;
    if not exists (select 1 from public.duel_seats s where s.code = d.code) then delete from public.duels q where q.code = d.code; elsif d.host = me then update public.duels q set host = (select s.player_id from public.duel_seats s where s.code = d.code order by s.seen_at < now() - interval '30 seconds', s.joined_at limit 1) where q.code = d.code; end if;
  elsif d.state = 'play' then update public.duel_seats s set away = true, done = true where s.code = d.code and s.player_id = me and not s.done; perform public.duel_close(d.code); end if;
end $$;
create or replace function public.duel_leave(room text) returns void
language plpgsql security definer set search_path = '' as $$ begin perform public.duel_drop(public.need_player(), duel_leave.room); end $$;

-- game with quick: joins someone who is waiting, or waits. game alone: a private match to share. room: joins that match, or comes back to it.
-- room together with game: only if that match really is this game. A player is in one match at a time.
create or replace function public.duel_open(game text default null, quick boolean default false, room text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels; r public.duel_rules; k text; n integer;
begin
  perform public.need_on('games'); perform public.need_on('online'); perform pg_advisory_xact_lock(hashtextextended(me::text, 72050));
  if duel_open.room is not null then
    select * into d from public.duels q where q.code = upper(duel_open.room) for update;
    if d.code is null then raise exception 'no such match' using errcode = 'P0001'; end if;
    if exists (select 1 from public.duel_seats s where s.code = d.code and s.player_id = me) then update public.duel_seats s set seen_at = now() where s.code = d.code and s.player_id = me; perform public.duel_close(d.code); return public.duel_view(me, d.code); end if;
    if exists (select 1 from public.duel_seats s where s.code = d.code and public.blocked_between(me, s.player_id)) then raise exception 'no such match' using errcode = 'P0001'; end if;
    if duel_open.game is not null and duel_open.game <> d.game then raise exception 'other game' using errcode = 'P0001', detail = d.game; end if;
    perform public.need_on('game:' || d.game);
    delete from public.duel_seats s where s.code = d.code and d.state = 'lobby' and s.seen_at < now() - interval '5 minutes'; select count(*) into n from public.duel_seats s where s.code = d.code;
    if d.state <> 'lobby' then raise exception 'match started' using errcode = 'P0001'; end if; if n >= d.seats then raise exception 'match full' using errcode = 'P0001'; end if;
  else
    select * into r from public.duel_rules q where q.game = duel_open.game; if r.game is null then raise exception 'unknown game' using errcode = 'P0001'; end if;
    perform public.need_on('game:' || duel_open.game);
    -- clean up: old matches, waiting rooms nobody is in any more, and matches everybody left without an end
    delete from public.duels q where q.made_at < now() - interval '30 days' or (q.state = 'lobby' and not exists (select 1 from public.duel_seats s where s.code = q.code and s.seen_at > now() - interval '30 minutes'));
    for k in select q.code from public.duels q where q.state = 'play' and q.ends_at < now() - interval '1 minute' limit 20 for update skip locked loop perform public.duel_close(k); end loop; k := null;
    if quick then
      perform pg_advisory_xact_lock(hashtextextended(duel_open.game, 72051));   -- two players who look at the same moment find each other
      select q.* into d from public.duels q join public.duel_seats h on h.code = q.code where q.game = duel_open.game and q.open and q.state = 'lobby' and h.player_id <> me and h.seen_at > now() - interval '12 seconds'
        and not public.blocked_between(me, h.player_id) and (select count(*) from public.duel_seats c where c.code = q.code) = 1 order by q.made_at limit 1 for update of q;
    end if;
    if d.code is null then
      if (select count(*) from public.duels q where q.host = me and q.made_at > now() - interval '10 minutes') >= 30 then raise exception 'slow down' using errcode = 'P0001'; end if;
      loop select string_agg(substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', 1 + floor(random() * 31)::integer, 1), '') into k from generate_series(1, 5); exit when not exists (select 1 from public.duels q where q.code = k); end loop;
      insert into public.duels (code, game, host, open, seats, seed) values (k, duel_open.game, me, quick, case when quick then 2 else r.seats end, floor(random() * 2000000000)::integer) returning * into d;
    end if;
  end if;
  for k in select s.code from public.duel_seats s join public.duels q on q.code = s.code where s.player_id = me and s.code <> d.code and q.state <> 'done' and not s.away loop perform public.duel_drop(me, k); end loop;
  insert into public.duel_seats (code, player_id) values (d.code, me);
  if d.open and (select count(*) from public.duel_seats s where s.code = d.code) >= d.seats then perform public.duel_begin(d.code); end if;
  return public.duel_view(me, d.code);
end $$;

do $$ declare x text[]; f text; begin
  foreach x slice 1 in array array[
    -- someone who pressed Leave stays gone, even if their page still sends a last score
    ['duel_tell', 'update public.duel_seats q set seen_at = now(), away = false where', 'update public.duel_seats q set seen_at = now() where'],
    -- a phone sleeps while its owner sends the code to a friend: the seat is kept for five minutes. Only someone who is there can be the host.
    ['duel_tell', $x$delete from public.duel_seats q where q.code = d.code and q.seen_at < now() - interval '30 seconds';$x$, $x$delete from public.duel_seats q where q.code = d.code and q.seen_at < now() - case when d.open then interval '30 seconds' else interval '5 minutes' end;$x$],
    ['duel_tell', $x$if not exists (select 1 from public.duel_seats q where q.code = d.code and q.player_id = d.host) then$x$, $x$if not exists (select 1 from public.duel_seats q where q.code = d.code and q.player_id = d.host and q.seen_at > now() - interval '1 minute') then$x$],
    ['duel_tell', $x$elsif d.state = 'play' and not s.done$x$, $x$elsif d.state = 'play' and r.kind = 'score' and not s.done$x$],
    ['duel_tell', 'return public.duel_view(me, d.code);', $x$return public.duel_view(me, d.code, case when r.kind = 'draw' then public.num(detail -> 'ink')::integer end);$x$],
    ['match_say', '  -- Whoever knows the word could give it away.', $x$  if exists (select 1 from public.duels q where match_say.room like 'D\_%' and q.code = substr(match_say.room, 3) and q.state = 'play' and q.board ->> 'phase' = 'draw' and (q.board ->> 'drawer' = me::text or q.board -> 'ok' ? me::text)) then raise exception 'you know the word' using errcode = 'P0001'; end if;
  -- Whoever knows the word could give it away.$x$]] loop
    select pg_get_functiondef(p.oid) into f from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = x[1];
    if position(x[2] in f) = 0 then raise exception '% has changed: %', x[1], x[2]; end if; execute replace(f, x[2], x[3]);
  end loop;
end $$;

/* ---------- playing on one board ---------- */
-- The row of k equal cells through cell i (counted from 0), or null.
create function public.duel_line(cells integer[], i integer, cols integer, k integer) returns integer[]
language plpgsql immutable set search_path = '' as $$
declare way integer[]; l integer[]; s integer; x integer; y integer; rows_ integer := cardinality(cells) / cols;
begin
  foreach way slice 1 in array array[[1, 0], [0, 1], [1, 1], [-1, 1]] loop
    l := array[i];
    foreach s in array array[1, -1] loop
      x := i % cols + way[1] * s; y := i / cols + way[2] * s;
      while x >= 0 and x < cols and y >= 0 and y < rows_ loop exit when cells[y * cols + x + 1] <> cells[i + 1]; l := l || (y * cols + x); x := x + way[1] * s; y := y + way[2] * s; end loop;
    end loop;
    if cardinality(l) >= k then return l; end if;
  end loop; return null;
end $$;
-- move: the square, the column, or the card, counted from 0
create function public.duel_move(room text, move integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels; b jsonb; c integer[]; up integer[]; side integer; i integer := move; l integer[];
begin
  if not exists (select 1 from public.duel_seats s where s.code = duel_move.room and s.player_id = me) then raise exception 'not in this match' using errcode = 'P0001'; end if;
  update public.duel_seats s set seen_at = now() where s.code = duel_move.room and s.player_id = me;
  perform public.duel_close(duel_move.room); select * into d from public.duels q where q.code = duel_move.room for update; if d.state <> 'play' then return public.duel_view(me, d.code); end if;
  if (select r.kind from public.duel_rules r where r.game = d.game) <> 'turn' then raise exception 'odd move' using errcode = 'P0001'; end if;
  b := d.board; side := case me::text when b -> 'p' ->> 0 then 1 when b -> 'p' ->> 1 then 2 end;
  if now() < d.starts_at or side is distinct from (b ->> 'turn')::integer then raise exception 'not your turn' using errcode = 'P0001'; end if;
  select array_agg(x::integer order by o) into c from jsonb_array_elements_text(b -> 'cells') with ordinality q (x, o);
  if d.game = 'four' and i between 0 and 6 then i := (select max(y * 7 + duel_move.move) from generate_series(0, 5) y where c[y * 7 + duel_move.move + 1] = 0); elsif d.game = 'four' then i := null; end if;
  if i is null or i < 0 or i >= cardinality(c) or c[i + 1] <> 0 then raise exception 'odd move' using errcode = 'P0001'; end if;
  if d.game = 'memory' then
    select coalesce(array_agg(x::integer), '{}') into up from jsonb_array_elements_text(b -> 'up') x; if cardinality(up) > 1 then up := '{}'; end if;
    if i = any (up) then raise exception 'odd move' using errcode = 'P0001'; end if; up := up || i;
    if cardinality(up) = 2 then
      if d.secret -> 'deck' -> up[1] = d.secret -> 'deck' -> up[2] then c[up[1] + 1] := side; c[up[2] + 1] := side; l := up; up := '{}'; update public.duel_seats s set score = s.score + 1 where s.code = d.code and s.player_id = me;
      else side := 3 - side; end if;   -- both cards stay up until the other one turns a card
    end if;
  else c[i + 1] := side; l := public.duel_line(c, i, case d.game when 'ttt' then 3 else 7 end, case d.game when 'ttt' then 3 else 4 end); side := 3 - side; end if;
  update public.duels q set board = b || jsonb_build_object('cells', to_jsonb(c), 'up', to_jsonb(coalesce(up, '{}')), 'turn', side, 'last', i, 'line', to_jsonb(l)), moved_at = now() where q.code = d.code;
  if d.game = 'memory' then if not 0 = any (c) then perform public.duel_end(d.code, public.duel_top(d.code), 'done'); end if;
  elsif l is not null then update public.duel_seats s set score = 1 where s.code = d.code and s.player_id = me; perform public.duel_end(d.code, me, 'done');
  elsif not 0 = any (c) then perform public.duel_end(d.code, null, 'done'); end if;
  return public.duel_view(me, d.code);
end $$;

/* ---------- drawing and guessing ---------- */
create function public.duel_ink(room text, strokes jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); n integer;
begin
  if jsonb_typeof(strokes) is distinct from 'array' or jsonb_array_length(strokes) > 200 or length(strokes::text) > 60000 or exists (select 1 from jsonb_array_elements(strokes) x where jsonb_typeof(x) <> 'string' or x #>> '{}' !~ '^#[0-9a-f]{6}\|[0-9]{1,2}\|-?[0-9]{1,4}( -?[0-9]{1,4})*$') then raise exception 'odd drawing' using errcode = 'P0001'; end if;
  update public.duels q set ink = strokes, ink_n = q.ink_n + 1 where q.code = duel_ink.room and q.state = 'play' and q.board ->> 'phase' = 'draw' and q.board ->> 'drawer' = me::text and now() >= q.starts_at returning q.ink_n into n;
  return n;
end $$;
-- Right: 50 points and one for every second left. Whoever draws gets 25 for each player who finds it.
create function public.duel_guess(room text, word text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels; s public.duel_seats; hit boolean := false;
begin
  select * into d from public.duels q where q.code = duel_guess.room for update; select * into s from public.duel_seats q where q.code = d.code and q.player_id = me; if s.code is null then raise exception 'not in this match' using errcode = 'P0001'; end if;
  if d.state = 'play' and now() >= d.starts_at and now() <= d.moved_at + interval '75 seconds' and d.board ->> 'phase' = 'draw' and d.board ->> 'drawer' <> me::text and not d.board -> 'ok' ? me::text then
    if extract(epoch from clock_timestamp()) - coalesce(public.num(s.detail -> 'g'), 0) < .5 then raise exception 'slow down' using errcode = 'P0001'; end if;
    hit := lower(trim(left(word, 40))) = d.secret ->> 'word';
    update public.duel_seats q set detail = jsonb_build_object('g', round(extract(epoch from clock_timestamp())::numeric, 2)), seen_at = now(), score = q.score + case when hit then 50 + greatest(0, 75 - floor(extract(epoch from now() - d.moved_at)))::integer else 0 end where q.code = d.code and q.player_id = me;
    if hit then
      update public.duel_seats q set score = q.score + 25 where q.code = d.code and q.player_id::text = d.board ->> 'drawer';
      update public.duels q set board = jsonb_set(q.board, array['ok', me::text], 'true') where q.code = d.code; perform public.duel_close(d.code);
    end if;
  end if;
  return public.duel_view(me, d.code) || jsonb_build_object('hit', hit);
end $$;

/* ---------- inviting a friend ---------- */
create function public.duel_invite(room text, who uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels;
begin
  perform public.need_player('chat'); select * into d from public.duels q where q.code = duel_invite.room;
  if not exists (select 1 from public.duel_seats s where s.code = d.code and s.player_id = me) then raise exception 'not in this match' using errcode = 'P0001'; end if; if d.state <> 'lobby' then raise exception 'match started' using errcode = 'P0001'; end if;
  if not public.are_friends(me, who) or public.blocked_between(me, who) then raise exception 'not friends' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 72052));
  if (select count(*) from public.inbox i where i.player_id = who and i.kind = 'play_ask' and i.data ->> 'id' = me::text and i.at > now() - interval '10 minutes') >= 5 or exists (select 1 from public.inbox i where i.player_id = who and i.kind = 'play_ask' and i.data ->> 'code' = d.code and i.at > now() - interval '20 seconds') then raise exception 'slow down' using errcode = 'P0001'; end if;
  perform public.tell(who, 'play_ask', jsonb_build_object('id', me, 'name', public.name_of(me), 'code', d.code, 'game', d.game));
end $$;

revoke execute on function public.duel_view(uuid, text, integer), public.duel_word(jsonb), public.duel_begin(text), public.duel_end(text, uuid, text), public.duel_top(text), public.duel_close(text), public.duel_drop(uuid, text), public.duel_line(integer[], integer, integer, integer), public.duel_move(text, integer), public.duel_ink(text, jsonb), public.duel_guess(text, text), public.duel_invite(text, uuid) from public, anon, authenticated;
grant execute on function public.duel_move(text, integer), public.duel_ink(text, jsonb), public.duel_guess(text, text), public.duel_invite(text, uuid) to authenticated;

select public.ship_update('2027-01-online-repair', $u${"title": "Online games, repaired", "kind": "major", "cats": ["fixes", "games", "features"], "summary": "All fifteen online games now share one reliable match system. The game you choose is the game everyone gets, and invitations work for every online game.",
  "body": [{"cat": "fixes", "title": "Fixed", "items": [{"t": "The right game, always", "d": "Play online opens the game you were looking at, for you and for everyone who joins. If a code belongs to another game, you are told which one before you join.", "star": true}, {"t": "Invitation links", "d": "A friend who is new here chooses a username first and then lands in your match."}, {"t": "Coming back", "d": "If the page reloads or the connection drops, you return to your waiting room or match."}, {"t": "Seeing what happens", "d": "You are told when someone leaves, loses the connection or comes back."}]},
    {"cat": "features", "title": "New", "items": [{"t": "Invite friends to any online game", "d": "Choose the game on your friend’s card, or press Invite in the waiting room.", "star": true}, {"t": "Find an opponent in four more games", "d": "Tic-Tac-Toe, Connect 4, Memory Match and Guess the Drawing can now look for an opponent too."}, {"t": "All online games in one place", "d": "See them under Friends, Play together, or choose Online in the list of games."}]}]}$u$);
