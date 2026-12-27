-- Public profiles, friends, presence, private messages, blocking and reports.
-- The page reads other players only through the functions here, which apply each player's privacy settings.
-- Messages can be read by their two players and nobody else. The owner sees a message only when a player reports it.

/* ---------- profiles ---------- */
alter table public.profiles add column username text, add column code text, add column bio text not null default '', add column privacy jsonb not null default '{}';
create unique index profiles_username on public.profiles (lower(username));
create index profiles_code on public.profiles (code);
update public.profiles p set code = public.friend_code(p.id);
create function public.profile_code() returns trigger language plpgsql security definer set search_path = '' as $$ begin new.code := public.friend_code(new.id); return new; end $$;
create trigger profile_code before insert on public.profiles for each row execute function public.profile_code();
-- Players who had not turned on "Let friends see my profile" start with friends only.
update public.profiles p set privacy = '{"stats":"friends","looks":"friends","ach":"friends","joined":"friends"}'
  where not exists (select 1 from public.docs d where d.path = 'saves/' || p.id and d.data -> 'share' = 'true'::jsonb);
drop policy "Players can view profiles" on public.profiles;
create policy profiles_own on public.profiles for select to authenticated using (id = (select auth.uid()));

create table public.presence (player_id uuid primary key references auth.users (id) on delete cascade, seen_at timestamptz not null default now(), playing text not null default '');
create table public.activity (player_id uuid not null references auth.users (id) on delete cascade, day date not null, primary key (player_id, day));
create index activity_day on public.activity (day);
create table public.friendships (
  a uuid not null references auth.users (id) on delete cascade, b uuid not null references auth.users (id) on delete cascade,
  state text not null check (state in ('pending', 'friends')), asked_by uuid not null, at timestamptz not null default now(),
  primary key (a, b), check (a < b), check (asked_by in (a, b))      -- one row for two players, whoever asked
);
create index friendships_b on public.friendships (b);
create table public.blocks (blocker uuid not null references auth.users (id) on delete cascade, blocked uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now(), primary key (blocker, blocked), check (blocker <> blocked));
create index blocks_blocked on public.blocks (blocked);
create table public.reports (
  id uuid primary key default gen_random_uuid(), at timestamptz not null default now(),
  reporter uuid references auth.users (id) on delete set null, target uuid not null references auth.users (id) on delete cascade,
  reason text not null check (reason in ('harassment', 'spam', 'cheating', 'name', 'scam', 'other')), detail text not null default '',
  evidence text,                        -- the reported message, copied, because the owner cannot open chats
  state text not null default 'open' check (state in ('open', 'resolved', 'dismissed')), answer text not null default '', closed_at timestamptz
);
create index reports_state on public.reports (state, at desc);
-- What the page has to be told: requests, gifts, trades, sign-ins.
create table public.inbox (id bigint generated always as identity primary key, player_id uuid not null references auth.users (id) on delete cascade, kind text not null, data jsonb not null default '{}', at timestamptz not null default now(), seen boolean not null default false);
create index inbox_player on public.inbox (player_id, id desc);
create function public.tell(who uuid, kind text, data jsonb) returns void
language sql set search_path = '' as $$ insert into public.inbox (player_id, kind, data) values (who, kind, data) $$;

create function public.are_friends(x uuid, y uuid) returns boolean
language sql stable set search_path = '' as $$ select exists (select 1 from public.friendships f where f.a = least(x, y) and f.b = greatest(x, y) and f.state = 'friends') $$;
create function public.blocked_between(x uuid, y uuid) returns boolean
language sql stable set search_path = '' as $$ select exists (select 1 from public.blocks k where (k.blocker = x and k.blocked = y) or (k.blocker = y and k.blocked = x)) $$;
-- what: stats, looks, ach, joined, seen (online and last active), ask (who may send a friend request)
create function public.may_see(viewer uuid, who uuid, what text) returns boolean
language sql stable set search_path = '' as $$
  select viewer = who or exists (select 1 from public.site_owner o where o.user_id = viewer)
    or case coalesce((select p.privacy ->> what from public.profiles p where p.id = who), case what when 'seen' then 'friends' else 'everyone' end)
      when 'everyone' then true when 'friends' then public.are_friends(viewer, who) else false end
$$;
create function public.save_of(who uuid) returns jsonb
language sql stable set search_path = '' as $$ select coalesce((select d.data from public.docs d where d.path = 'saves/' || who), '{}') $$;
create function public.name_of(who uuid) returns text
language sql stable set search_path = '' as $$ select coalesce(nullif(left(trim(public.save_of(who) ->> 'name'), 16), ''), 'Player') $$;
-- An id, a username or a friend code.
create function public.find_player(who text) returns uuid
language sql stable set search_path = '' as $$
  select p.id from public.profiles p where p.id::text = who or lower(p.username) = lower(ltrim(trim(who), '@')) or p.code = upper(trim(who))
  order by (p.id::text = who) desc, (lower(p.username) = lower(ltrim(trim(who), '@'))) desc nulls last limit 1
$$;

-- Wins and losses are counted from games finished on the server that have an opponent.
create function public.game_stats(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  with g as (select q.won, q.finished_at, q.id, sum(case when q.won then 0 else 1 end) over (order by q.finished_at, q.id) grp from public.game_runs q where q.player_id = who and q.finished_at is not null and q.won is not null),
  runs as (select grp, count(*) filter (where won) n from g group by grp)
  select jsonb_build_object('games', (select count(*) from public.game_runs q where q.player_id = who and q.finished_at is not null),
    'wins', (select count(*) from g where won), 'losses', (select count(*) from g where not won),
    'streak', coalesce((select n from runs order by grp desc limit 1), 0), 'best_streak', coalesce((select max(n) from runs), 0))
$$;
-- shortcut: the rank reads every save. Fine for some thousands of players; keep XP in its own indexed column after that.
create function public.xp_rank(xp numeric) returns bigint
language sql stable set search_path = '' as $$ select count(*) + 1 from public.docs d where d.parent = 'saves' and jsonb_typeof(d.data -> 'xp') = 'number' and (d.data ->> 'xp')::numeric > xp $$;
create function public.level_of(xp numeric) returns integer
language sql immutable set search_path = '' as $$ select (case when xp < 585 then 1 + floor(sqrt(greatest(0, xp) / 65)) else 4 + floor((xp - 585) / 400) end)::integer $$;

-- Everything one player may see about another. Never the balance, the email, messages or items that are not worn.
create function public.card(viewer uuid, who uuid, whole boolean) returns jsonb
language plpgsql stable set search_path = '' as $$
declare s jsonb := public.save_of(who); p public.profiles; r jsonb; xp numeric := case when jsonb_typeof(s -> 'xp') = 'number' then (s ->> 'xp')::numeric else 0 end; pr public.presence;
begin
  select * into p from public.profiles q where q.id = who;
  if p.id is null then return null; end if;
  r := jsonb_build_object('id', who, 'code', p.code, 'username', p.username, 'name', public.name_of(who), 'av', left(coalesce(s ->> 'av', ''), 8), 'title', left(coalesce(s ->> 'title', ''), 40),
    'owner', exists (select 1 from public.site_owner o where o.user_id = who), 'relation', case when viewer = who then 'self' else coalesce(
      (select case when f.state = 'friends' then 'friends' when f.asked_by = viewer then 'asked' else 'asks' end from public.friendships f where f.a = least(viewer, who) and f.b = greatest(viewer, who)), 'none') end);
  if public.may_see(viewer, who, 'looks') then r := r || jsonb_build_object('wear', coalesce(s -> 'wear', '{}')); end if;
  if public.may_see(viewer, who, 'stats') then
    r := r || jsonb_build_object('level', public.level_of(xp), 'stats', public.game_stats(who) || jsonb_build_object('xp', xp, 'rank', public.xp_rank(xp)));
    if whole then r := r || jsonb_build_object('best', (select jsonb_object_agg(b.game, b.score) from (select g.game, max(g.score) score from public.game_runs g where g.player_id = who and g.score > 0 group by 1) b)); end if;
  end if;
  if public.may_see(viewer, who, 'seen') then
    select * into pr from public.presence q where q.player_id = who;
    r := r || jsonb_build_object('online', coalesce(pr.seen_at > now() - interval '100 seconds', false), 'playing', case when pr.seen_at > now() - interval '100 seconds' then pr.playing else '' end, 'last', pr.seen_at);
  end if;
  if whole then
    r := r || jsonb_build_object('bio', p.bio);
    if public.may_see(viewer, who, 'joined') then r := r || jsonb_build_object('joined', p.created_at); end if;
    if public.may_see(viewer, who, 'ach') then r := r || jsonb_build_object('ach', coalesce((select jsonb_agg(c.name order by c.at desc) from public.achievement_claims c where c.player_id = who and c.name <> '*'), '[]')); end if;
    r := r || jsonb_build_object('blocked', exists (select 1 from public.blocks k where k.blocker = viewer and k.blocked = who));
    if viewer = who then r := r || jsonb_build_object('privacy', '{"stats":"everyone","looks":"everyone","ach":"everyone","joined":"everyone","seen":"friends","ask":"everyone"}'::jsonb || p.privacy); end if;
  end if;
  return r;
end $$;
create function public.profile_of(who text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player(); them uuid := public.find_player(who);
begin
  -- A player who blocked you looks the same as one that does not exist.
  if them is null or (exists (select 1 from public.blocks k where k.blocker = them and k.blocked = me) and not public.is_owner()) then raise exception 'no such player' using errcode = 'P0001'; end if;
  return public.card(me, them, true);
end $$;
create function public.save_profile(username text, bio text, privacy jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); u text := nullif(trim(username), ''); clean jsonb;
begin
  if u is not null and u !~ '^[A-Za-z0-9_]{3,16}$' then raise exception 'odd username' using errcode = 'P0001'; end if;
  if u ~* '(admin|owner|moderator|arcadium|support|system)' and not public.is_owner() then raise exception 'username taken' using errcode = 'P0001'; end if;
  -- A username that looks like someone's friend code would let one player pose as another.
  if exists (select 1 from public.profiles p where p.code = upper(u) and p.id <> me) then raise exception 'username taken' using errcode = 'P0001'; end if;
  select coalesce(jsonb_object_agg(e.key, e.value), '{}') into clean from jsonb_each(coalesce(save_profile.privacy, '{}')) e
    where e.key in ('stats', 'looks', 'ach', 'joined', 'seen', 'ask') and e.value #>> '{}' in ('everyone', 'friends', 'nobody');
  update public.profiles p set username = u, bio = left(trim(regexp_replace(coalesce(save_profile.bio, ''), '[[:cntrl:]]+', ' ', 'g')), 160), privacy = p.privacy || clean, updated_at = now() where p.id = me;
  return public.card(me, me, true);
exception when unique_violation then raise exception 'username taken' using errcode = 'P0001';
end $$;

/* ---------- friends ---------- */
create function public.friend_ask(who text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); them uuid := public.find_player(who); f public.friendships;
begin
  if them is null or public.blocked_between(me, them) then raise exception 'no such player' using errcode = 'P0001'; end if;
  if them = me then raise exception 'that is you' using errcode = 'P0001'; end if;
  select * into f from public.friendships q where q.a = least(me, them) and q.b = greatest(me, them) for update;
  if f.state = 'friends' then raise exception 'already friends' using errcode = 'P0001'; end if;
  if f.asked_by = me then raise exception 'already asked' using errcode = 'P0001'; end if;
  if (select count(*) from public.friendships q where me in (q.a, q.b)) >= 300 or (select count(*) from public.friendships q where q.asked_by = me and q.state = 'pending') >= 30 then raise exception 'too many' using errcode = 'P0001'; end if;
  if f.asked_by = them then return public.friend_answer(them, true); end if;   -- both asked: that is a yes
  if coalesce((select p.privacy ->> 'ask' from public.profiles p where p.id = them), 'everyone') = 'nobody' then raise exception 'takes no requests' using errcode = 'P0001'; end if;
  insert into public.friendships (a, b, state, asked_by) values (least(me, them), greatest(me, them), 'pending', me);
  perform public.tell(them, 'friend_ask', jsonb_build_object('from', me, 'name', public.name_of(me)));
  return jsonb_build_object('state', 'asked', 'name', public.name_of(them));
end $$;
create function public.friend_answer(who uuid, yes boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  if yes then
    update public.friendships q set state = 'friends', at = now() where q.a = least(me, who) and q.b = greatest(me, who) and q.state = 'pending' and q.asked_by = who;
    if not found then raise exception 'no such request' using errcode = 'P0001'; end if;
    perform public.tell(who, 'friend_yes', jsonb_build_object('from', me, 'name', public.name_of(me)));
  else
    delete from public.friendships q where q.a = least(me, who) and q.b = greatest(me, who) and q.state = 'pending';   -- decline, or take back an own request
    if not found then raise exception 'no such request' using errcode = 'P0001'; end if;
  end if;
  return jsonb_build_object('state', case when yes then 'friends' else 'none' end, 'name', public.name_of(who));
end $$;
create function public.friend_remove(who uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  delete from public.friendships q where q.a = least(me, who) and q.b = greatest(me, who);
  return found;
end $$;
create function public.block_player(who uuid, on_off boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  if who = me or not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  if not on_off then delete from public.blocks k where k.blocker = me and k.blocked = who; return false; end if;
  insert into public.blocks (blocker, blocked) values (me, who) on conflict do nothing;
  delete from public.friendships q where q.a = least(me, who) and q.b = greatest(me, who);
  return true;
end $$;
create function public.friends_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return (select jsonb_build_object(
      'friends', coalesce(jsonb_agg(public.card(me, x.them, false) || jsonb_build_object('since', x.at)) filter (where x.state = 'friends'), '[]'),
      'incoming', coalesce(jsonb_agg(public.card(me, x.them, false) || jsonb_build_object('asked', x.at)) filter (where x.state = 'pending' and x.asked_by <> me), '[]'),
      'outgoing', coalesce(jsonb_agg(public.card(me, x.them, false) || jsonb_build_object('asked', x.at)) filter (where x.state = 'pending' and x.asked_by = me), '[]'))
    from (select f.*, case when f.a = me then f.b else f.a end them from public.friendships f where me in (f.a, f.b)) x)
    || jsonb_build_object('blocked', coalesce((select jsonb_agg(jsonb_build_object('id', k.blocked, 'name', public.name_of(k.blocked), 'at', k.at) order by k.at desc) from public.blocks k where k.blocker = me), '[]'));
end $$;
-- The old list lived in each save as friend codes. Codes on both sides become friends, one side becomes a request.
insert into public.friendships (a, b, state, asked_by)
  select least(x.me, x.them), greatest(x.me, x.them), case when count(*) > 1 then 'friends' else 'pending' end, (array_agg(x.me order by x.me))[1]
  from (select distinct p.id me, q.id them from public.docs d join public.profiles p on d.path = 'saves/' || p.id
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(d.data -> 'friends') = 'array' then d.data -> 'friends' else '[]' end) c (code) join public.profiles q on q.code = c.code and q.id <> p.id) x
  group by 1, 2 on conflict do nothing;

/* ---------- private messages ---------- */
create table public.messages (
  id uuid primary key, n bigint generated always as identity, at timestamptz not null default clock_timestamp(),
  sender uuid not null references auth.users (id) on delete cascade, recipient uuid not null references auth.users (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500), reactions jsonb not null default '{}', check (sender <> recipient)
);
create index messages_pair on public.messages (least(sender, recipient), greatest(sender, recipient), n desc);
create index messages_sender on public.messages (sender, at desc);
create index messages_recipient on public.messages (recipient, n desc);
-- One row per player and friend: how far the player has received and read, whether they are typing, and how the chat looks to them.
create table public.chats (
  player_id uuid not null references auth.users (id) on delete cascade, friend_id uuid not null references auth.users (id) on delete cascade,
  got bigint not null default 0, read bigint not null default 0, typing_at timestamptz, look jsonb not null default '{}', primary key (player_id, friend_id)
);
create index chats_friend on public.chats (friend_id);

create function public.message_send(id uuid, who uuid, body text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('chat'); txt text := trim(regexp_replace(coalesce(body, ''), '[\u0001-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]', '', 'g')); m public.messages;
begin
  select * into m from public.messages q where q.id = message_send.id;
  if found then if m.sender <> me then raise exception 'not your message' using errcode = '42501'; end if; return to_jsonb(m); end if;   -- sent again after a lost answer
  if not public.are_friends(me, who) or public.blocked_between(me, who) then raise exception 'friends only' using errcode = 'P0001'; end if;
  if txt = '' or char_length(txt) > 500 then raise exception 'odd message' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 72040));   -- so two tabs cannot pass the limits together
  if (select count(*) from public.messages q where q.sender = me and q.at > now() - interval '10 seconds') >= 8 or (select count(*) from public.messages q where q.sender = me and q.at > now() - interval '5 minutes') >= 60
    or (select count(*) from public.messages q where q.sender = me and q.at > now() - interval '1 minute' and q.body = txt) >= 3 then raise exception 'slow down' using errcode = 'P0001'; end if;
  insert into public.messages (id, sender, recipient, body) values (message_send.id, me, who, txt) returning * into m;
  insert into public.chats (player_id, friend_id, got, read) values (me, who, m.n, m.n) on conflict (player_id, friend_id) do update set got = excluded.got, read = excluded.read, typing_at = null;
  return to_jsonb(m);
end $$;
-- The newest 40 messages, or the 40 before a given one.
create function public.chat_open(who uuid, before bigint default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object('messages', coalesce((select jsonb_agg(to_jsonb(x) order by x.n) from (select q.* from public.messages q
      where least(q.sender, q.recipient) = least(me, who) and greatest(q.sender, q.recipient) = greatest(me, who) and q.n < coalesce(before, 9223372036854775807) order by q.n desc limit 40) x), '[]'),
    'mine', (select to_jsonb(c) from public.chats c where c.player_id = me and c.friend_id = who),
    'theirs', (select jsonb_build_object('got', c.got, 'read', c.read, 'typing_at', c.typing_at) from public.chats c where c.player_id = who and c.friend_id = me),
    'open', public.are_friends(me, who) and not public.blocked_between(me, who));
end $$;
create function public.chat_mark(who uuid, what text) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); last bigint;
begin
  if not public.are_friends(me, who) and what = 'typing' then return; end if;
  if not exists (select 1 from public.profiles p where p.id = who) or who = me then return; end if;
  select coalesce(max(q.n), 0) into last from public.messages q where q.sender = who and q.recipient = me;
  insert into public.chats (player_id, friend_id) values (me, who) on conflict do nothing;
  update public.chats c set typing_at = case what when 'typing' then now() when 'stopped' then null else c.typing_at end,
    got = greatest(c.got, last), read = case when what = 'read' then greatest(c.read, last) else c.read end
    where c.player_id = me and c.friend_id = who and (what in ('typing', 'stopped') or (what = 'read' and c.read < last));
end $$;
create function public.chat_look(who uuid, look jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  if not exists (select 1 from public.profiles p where p.id = who) or who = me then return; end if;
  insert into public.chats (player_id, friend_id, look) values (me, who, jsonb_build_object('bg', left(look ->> 'bg', 20), 'tone', left(look ->> 'tone', 20), 'size', left(look ->> 'size', 10)))
    on conflict (player_id, friend_id) do update set look = excluded.look;
end $$;
create function public.message_react(id uuid, emoji text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('chat'); m public.messages;
begin
  if emoji is not null and not emoji = any (array['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '🎮']) then raise exception 'odd message' using errcode = 'P0001'; end if;
  update public.messages q set reactions = case when emoji is null then q.reactions - me::text else q.reactions || jsonb_build_object(me::text, emoji) end
    where q.id = message_react.id and me in (q.sender, q.recipient) and public.are_friends(q.sender, q.recipient) returning * into m;
  if not found then raise exception 'no such message' using errcode = 'P0001'; end if;
  return m.reactions;
end $$;
create function public.chats_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return coalesce((select jsonb_agg(public.card(me, x.them, false) || jsonb_build_object('last', to_jsonb(x.m), 'unread', (select count(*) from public.messages q where q.sender = x.them and q.recipient = me and q.n > coalesce((select c.read from public.chats c where c.player_id = me and c.friend_id = x.them), 0))) order by (x.m).n desc nulls last)
    from (select t.them, (select q from public.messages q where least(q.sender, q.recipient) = least(me, t.them) and greatest(q.sender, q.recipient) = greatest(me, t.them) order by q.n desc limit 1) m
      from (select case when f.a = me then f.b else f.a end them from public.friendships f where me in (f.a, f.b) and f.state = 'friends'
        union select case when q.sender = me then q.recipient else q.sender end from public.messages q where me in (q.sender, q.recipient)) t) x), '[]');
end $$;
create function public.message_find(words text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  if char_length(trim(coalesce(words, ''))) < 2 then return '[]'; end if;
  return coalesce((select jsonb_agg(x) from (select q.id, q.n, q.at, q.body, case when q.sender = me then q.recipient else q.sender end friend from public.messages q
    where me in (q.sender, q.recipient) and position(lower(trim(words)) in lower(q.body)) > 0 order by q.n desc limit 30) x), '[]');
end $$;

/* ---------- reports ---------- */
create function public.report_player(who uuid, reason text, detail text, message uuid default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); proof text;
begin
  if who = me or not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  if (select count(*) from public.reports r where r.reporter = me and r.at > now() - interval '1 day') >= 10 or exists (select 1 from public.reports r where r.reporter = me and r.target = who and r.state = 'open' and r.at > now() - interval '10 minutes')
    then raise exception 'slow down' using errcode = 'P0001'; end if;
  if message is not null then
    select q.body into proof from public.messages q where q.id = message and q.sender = who and q.recipient = me;
    if proof is null then raise exception 'no such message' using errcode = 'P0001'; end if;
  end if;
  insert into public.reports (reporter, target, reason, detail, evidence) values (me, who, reason, left(coalesce(detail, ''), 400), proof);
  return true;
end $$;

/* ---------- the page calls this every 45 seconds ---------- */
create function public.beat(playing text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); st public.player_status;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into st from public.player_status p where p.player_id = me;
  if public.standing(me) <> 'active' then return jsonb_build_object('state', st.state, 'until', st.until, 'reason', st.reason); end if;
  perform public.need_player();
  insert into public.presence (player_id, playing) values (me, case when exists (select 1 from public.game_rules g where g.game = beat.playing) then beat.playing else '' end)
    on conflict (player_id) do update set seen_at = now(), playing = excluded.playing;
  insert into public.activity (player_id, day) values (me, public.utc_day(now())) on conflict do nothing;
  -- Being online means the messages have arrived.
  insert into public.chats (player_id, friend_id, got) select me, q.sender, max(q.n) from public.messages q where q.recipient = me group by q.sender
    on conflict (player_id, friend_id) do update set got = excluded.got where public.chats.got < excluded.got;
  return jsonb_build_object('state', 'active', 'now', now(), 'owner', public.is_owner(),
    'unread', (select count(*) from public.messages q left join public.chats c on c.player_id = me and c.friend_id = q.sender where q.recipient = me and q.n > coalesce(c.read, 0)),
    'asks', (select count(*) from public.friendships f where me in (f.a, f.b) and f.state = 'pending' and f.asked_by <> me),
    'friends', (select count(*) from public.friendships f where me in (f.a, f.b) and f.state = 'friends'),
    'inbox', coalesce((select jsonb_agg(to_jsonb(i) - 'player_id' order by i.id) from (select * from public.inbox b where b.player_id = me and not b.seen order by b.id desc limit 20) i), '[]'));
end $$;
create function public.inbox_seen(upto bigint) returns void
language sql security definer set search_path = '' as $$ update public.inbox i set seen = true where i.player_id = auth.uid() and i.id <= upto and not i.seen $$;

/* ---------- access ---------- */
do $$ declare t text; begin
  foreach t in array array['presence', 'activity', 'friendships', 'blocks', 'reports', 'inbox', 'messages', 'chats'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;
-- Read access is only there for live updates. Every change goes through a function.
grant select on public.inbox, public.messages, public.chats to authenticated;
create policy inbox_read on public.inbox for select to authenticated using (player_id = (select auth.uid()));
create policy messages_read on public.messages for select to authenticated using ((select auth.uid()) in (sender, recipient));
create policy chats_read on public.chats for select to authenticated using ((select auth.uid()) in (player_id, friend_id));
alter publication supabase_realtime add table public.inbox, public.messages, public.chats;

revoke execute on function public.profile_code(), public.tell(uuid, text, jsonb), public.are_friends(uuid, uuid), public.blocked_between(uuid, uuid), public.may_see(uuid, uuid, text), public.save_of(uuid), public.name_of(uuid),
  public.find_player(text), public.game_stats(uuid), public.xp_rank(numeric), public.level_of(numeric), public.card(uuid, uuid, boolean) from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['profile_of(text)', 'save_profile(text, text, jsonb)', 'friend_ask(text)', 'friend_answer(uuid, boolean)', 'friend_remove(uuid)', 'block_player(uuid, boolean)', 'friends_state()', 'message_send(uuid, uuid, text)',
    'chat_open(uuid, bigint)', 'chat_mark(uuid, text)', 'chat_look(uuid, jsonb)', 'message_react(uuid, text)', 'chats_state()', 'message_find(text)', 'report_player(uuid, text, text, uuid)', 'beat(text)', 'inbox_seen(bigint)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
