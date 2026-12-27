-- Chat inside online matches, drawing rooms and tournaments, and reports that say where it happened.
-- room is the path of the match without "matches/": ABCDE (two players), G_ABCDE (drawing) or T_ABCDE (tournament).

create table public.match_seats (room text not null, player_id uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now(), primary key (room, player_id));
create index match_seats_player on public.match_seats (player_id, at desc);
create table public.match_chat (
  id uuid primary key, n bigint generated always as identity, room text not null, sender uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 200), at timestamptz not null default now()
);
create index match_chat_room on public.match_chat (room, n desc);
create index match_chat_sender on public.match_chat (sender, at desc);
create index match_chat_at on public.match_chat (at);

-- Who is in a match, read from the match itself. check_match_write() makes sure players can only seat themselves.
create function public.match_players(room text) returns setof uuid
language sql stable set search_path = '' as $$
  select x::uuid from public.docs d, unnest(array[d.data ->> 'p1', d.data ->> 'p2']) x
    where room ~ '^[A-Z0-9]{5}$' and d.path = 'matches/' || room and x ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  union
  select p.id from public.docs d, jsonb_object_keys(d.data) k join public.profiles p on p.code = substr(k, 3)
    where room ~ '^[TG]_[A-Z0-9]{5}$' and d.path = 'matches/' || room and k ~ '^p_[A-Z0-9]{6}$'
$$;

create function public.match_open(room text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  if me not in (select public.match_players(match_open.room)) then raise exception 'not in this match' using errcode = 'P0001'; end if;
  insert into public.match_seats as s (room, player_id) values (match_open.room, me) on conflict on constraint match_seats_pkey do update set at = now() where s.at < now() - interval '1 minute';
  return jsonb_build_object(
    'people', (select jsonb_agg(jsonb_build_object('id', x, 'name', public.name_of(x)) order by x) from public.match_players(match_open.room) x),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'n', m.n, 'sender', m.sender, 'name', public.name_of(m.sender), 'body', m.body, 'at', m.at) order by m.n)
      from (select * from public.match_chat q where q.room = match_open.room and not public.blocked_between(me, q.sender) order by q.n desc limit 60) m), '[]'));
end $$;

create function public.match_say(id uuid, room text, body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('chat'); code text := public.friend_code(me); m public.match_chat; d jsonb;
  txt text := trim(regexp_replace(coalesce(body, ''), '[\u0001-\u001f\u007f\u202a-\u202e\u2066-\u2069]+', ' ', 'g'));
begin
  select * into m from public.match_chat q where q.id = match_say.id;
  if found then if m.sender <> me then raise exception 'not your message' using errcode = '42501'; end if; return to_jsonb(m); end if;   -- sent again after a lost answer
  if me not in (select public.match_players(match_say.room)) then raise exception 'not in this match' using errcode = 'P0001'; end if;
  if txt = '' or char_length(txt) > 200 then raise exception 'odd chat' using errcode = 'P0001'; end if;
  -- Whoever knows the word could give it away.
  if match_say.room like 'G\_%' then
    select q.data into d from public.docs q where q.path = 'matches/' || match_say.room;
    if d ->> 'phase' = 'draw' and (d ->> 'drawer' = code or coalesce(d -> 'ok', '{}') ? code) then raise exception 'you know the word' using errcode = 'P0001'; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 72040));   -- so two tabs cannot pass the limits together
  if (select count(*) from public.match_chat q where q.sender = me and q.at > now() - interval '10 seconds') >= 6 or (select count(*) from public.match_chat q where q.sender = me and q.at > now() - interval '5 minutes') >= 60
    or (select count(*) from public.match_chat q where q.sender = me and q.at > now() - interval '1 minute' and q.body = txt) >= 3 then raise exception 'slow down' using errcode = 'P0001'; end if;
  delete from public.match_chat q where q.at < now() - interval '30 days';
  insert into public.match_chat (id, room, sender, body) values (match_say.id, match_say.room, me, txt) returning * into m;
  return to_jsonb(m);
end $$;

/* ---------- reports ---------- */
alter table public.reports drop constraint reports_reason_check, add constraint reports_reason_check check (reason in ('harassment', 'threats', 'spam', 'cheating', 'name', 'scam', 'private', 'posing', 'other')),
  add column place text not null default '' check (place in ('', 'match', 'chat', 'profile', 'trade', 'gift', 'elsewhere')), add column room text;
create index reports_reporter on public.reports (reporter, at desc);

drop function public.report_player(uuid, text, text, uuid);
-- message: a private message, or a line of the match chat when room is given. The server copies the proof itself, so it cannot be made up.
create function public.report_player(who uuid, reason text, detail text, message uuid default null, place text default '', room text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); proof text; said text; spot text := coalesce(report_player.place, '');
begin
  if who = me or not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  if reason = 'other' and char_length(trim(coalesce(detail, ''))) < 10 then raise exception 'say more' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 72041));
  if (select count(*) from public.reports r where r.reporter = me and r.at > now() - interval '1 day') >= 10 or exists (select 1 from public.reports r where r.reporter = me and r.target = who and r.state = 'open' and r.at > now() - interval '10 minutes')
    then raise exception 'slow down' using errcode = 'P0001'; end if;
  if report_player.room is not null then
    if (select count(*) from public.match_players(report_player.room) x where x in (me, who)) < 2 then raise exception 'not in this match' using errcode = 'P0001'; end if;
    if message is not null then
      select q.body into said from public.match_chat q where q.id = message and q.sender = who and q.room = report_player.room;
      if said is null then raise exception 'no such message' using errcode = 'P0001'; end if;
    end if;
    select string_agg(public.name_of(c.sender) || ': ' || c.body, E'\n' order by c.n) into proof from (select * from public.match_chat q where q.room = report_player.room order by q.n desc limit 20) c;
    proof := nullif(concat_ws(E'\n\n', 'Reported message: ' || said, E'Match chat:\n' || proof), ''); spot := 'match';
  elsif message is not null then
    select q.body into proof from public.messages q where q.id = message and q.sender = who and q.recipient = me;
    if proof is null then raise exception 'no such message' using errcode = 'P0001'; end if; spot := 'chat';
  end if;
  insert into public.reports (reporter, target, reason, detail, evidence, place, room) values (me, who, reason, left(trim(coalesce(detail, '')), 1000), proof, spot, report_player.room);
  return true;
end $$;

-- The Report page: who you met in matches lately, and what became of your reports. It never says how a player was punished.
create function public.report_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object(
    'left', greatest(0, 10 - (select count(*) from public.reports r where r.reporter = me and r.at > now() - interval '1 day')),
    'met', coalesce((select jsonb_agg(public.card(me, x.player_id, false) || jsonb_build_object('room', x.room, 'met', x.at) order by x.at desc) from (
      select * from (select distinct on (t.player_id) t.player_id, t.room, least(t.at, s.at) at from public.match_seats s join public.match_seats t on t.room = s.room and t.player_id <> me
        where s.player_id = me and s.at > now() - interval '30 days' order by t.player_id, least(t.at, s.at) desc) y order by y.at desc limit 12) x), '[]'),
    'mine', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.at, 'about', public.name_of(r.target), 'reason', r.reason, 'place', r.place, 'detail', r.detail, 'state', r.state, 'answer', r.answer, 'closed_at', r.closed_at) order by r.at desc)
      from (select * from public.reports q where q.reporter = me order by q.at desc limit 30) r), '[]'));
end $$;

/* ---------- access ---------- */
alter table public.match_seats enable row level security;
alter table public.match_chat enable row level security;
revoke all on public.match_seats, public.match_chat from public, anon, authenticated;
-- Read access is only there for live updates. Every change goes through a function.
grant select on public.match_seats, public.match_chat to authenticated;
create policy match_seats_read on public.match_seats for select to authenticated using (player_id = (select auth.uid()));
create policy match_chat_read on public.match_chat for select to authenticated using (exists (select 1 from public.match_seats s where s.room = match_chat.room and s.player_id = (select auth.uid())));
alter publication supabase_realtime add table public.match_chat;

revoke execute on function public.match_players(text), public.match_open(text), public.match_say(uuid, text, text), public.report_player(uuid, text, text, uuid, text, text), public.report_state() from public, anon, authenticated;
grant execute on function public.match_open(text), public.match_say(uuid, text, text), public.report_player(uuid, text, text, uuid, text, text), public.report_state() to authenticated;
