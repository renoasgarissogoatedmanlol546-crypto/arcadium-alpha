-- Statuses, nameplates, badges and the owner's news for "What's happening".
alter table public.profiles add column status text not null default '' check (char_length(status) <= 60), add column plate text not null default '', add column badges text[] not null default '{}' check (cardinality(badges) <= 3);

-- Everything that can be earned: b = badge, p = nameplate. What each one needs is in earned() below.
create table public.flair (id text primary key, kind text not null check (kind in ('b', 'p')), name text not null, need text not null, seq integer generated always as identity);
alter table public.flair enable row level security;
revoke all on public.flair from anon, authenticated;
insert into public.flair (id, kind, name, need) values
  ('rookie', 'b', 'Rookie', 'Finish your first game'), ('regular', 'b', 'Regular', 'Finish 100 games'), ('veteran', 'b', 'Veteran', 'Finish 1,000 games'),
  ('winner', 'b', 'Winner', 'Win 25 games'), ('champion', 'b', 'Champion', 'Win 250 games'), ('streak', 'b', 'Unstoppable', 'Win 10 games in a row'),
  ('explorer', 'b', 'Explorer', 'Finish 15 different games'), ('complete', 'b', 'Completionist', 'Finish every game once'),
  ('lvl10', 'b', 'Level 10', 'Reach level 10'), ('lvl25', 'b', 'Level 25', 'Reach level 25'), ('lvl50', 'b', 'Level 50', 'Reach level 50'), ('lvl100', 'b', 'Level 100', 'Reach level 100'),
  ('achiever', 'b', 'Achiever', 'Claim 25 achievements'), ('master', 'b', 'Achievement master', 'Claim 75 achievements'),
  ('friendly', 'b', 'Good company', 'Have 10 friends'), ('trader', 'b', 'Trader', 'Complete 10 trades'), ('stylist', 'b', 'Stylist', 'Own 50 cosmetics'), ('year', 'b', 'One year in', 'Be here for a year'),
  ('premium', 'b', 'Premium', 'Own the Premium Arcadium Pass'), ('guard', 'b', 'Moderator', 'Be a moderator'), ('founder', 'b', 'Founder', 'Be the owner of ARCADIUM'),
  ('plain', 'p', 'Plain', 'Everyone has it'), ('tide', 'p', 'Tide', 'Reach level 5'), ('ember', 'p', 'Ember', 'Reach level 10'), ('frost', 'p', 'Frost', 'Reach level 20'), ('circuit', 'p', 'Circuit', 'Reach level 30'), ('aurora', 'p', 'Aurora', 'Reach level 50'),
  ('laurel', 'p', 'Laurel', 'Win 100 games'), ('gilded', 'p', 'Gilded', 'Claim 50 achievements'), ('starlit', 'p', 'Starlit', 'Own the Premium Arcadium Pass'), ('shield', 'p', 'Shield', 'Be a moderator'), ('imperial', 'p', 'Imperial', 'Be the owner of ARCADIUM');

create function public.earned(who uuid) returns text[]
language sql stable set search_path = '' as $$
  with s as (select public.save_of(who) v), f as (select public.level_of(public.num(s.v -> 'xp')) lv, case when jsonb_typeof(s.v -> 'own') = 'array' then jsonb_array_length(s.v -> 'own') else 0 end own, public.game_stats(who) g,
      (select count(distinct r.game) from public.game_runs r where r.player_id = who and r.finished_at is not null) kinds, (select count(*) from public.game_rules) every,
      (select count(*) from public.achievement_claims c where c.player_id = who and c.name <> '*') ach, (select count(*) from public.friendships q where who in (q.a, q.b) and q.state = 'friends') pals,
      (select count(*) from public.trades t where who in (t.a, t.b) and t.state = 'done') deals, (select p.created_at < now() - interval '1 year' from public.profiles p where p.id = who) old,
      exists (select 1 from public.pass_owners o where o.player_id = who) prem, exists (select 1 from public.moderators m where m.player_id = who and m.state = 'active') guard, exists (select 1 from public.site_owner o where o.user_id = who) boss from s)
  select array_remove(array['plain', case when (g ->> 'games')::int >= 1 then 'rookie' end, case when (g ->> 'games')::int >= 100 then 'regular' end, case when (g ->> 'games')::int >= 1000 then 'veteran' end,
    case when (g ->> 'wins')::int >= 25 then 'winner' end, case when (g ->> 'wins')::int >= 250 then 'champion' end, case when (g ->> 'wins')::int >= 100 then 'laurel' end, case when (g ->> 'best_streak')::int >= 10 then 'streak' end,
    case when kinds >= 15 then 'explorer' end, case when kinds >= every then 'complete' end, case when lv >= 5 then 'tide' end, case when lv >= 10 then 'lvl10' end, case when lv >= 10 then 'ember' end, case when lv >= 20 then 'frost' end, case when lv >= 25 then 'lvl25' end,
    case when lv >= 30 then 'circuit' end, case when lv >= 50 then 'lvl50' end, case when lv >= 50 then 'aurora' end, case when lv >= 100 then 'lvl100' end, case when ach >= 25 then 'achiever' end, case when ach >= 50 then 'gilded' end, case when ach >= 75 then 'master' end,
    case when pals >= 10 then 'friendly' end, case when deals >= 10 then 'trader' end, case when own >= 50 then 'stylist' end, case when old then 'year' end, case when prem then 'premium' end, case when prem then 'starlit' end,
    case when guard then 'guard' end, case when guard then 'shield' end, case when boss then 'founder' end, case when boss then 'imperial' end], null) from f
$$;
create function public.flair_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player(); mine text[] := public.earned(me);
begin
  return (select jsonb_build_object('status', p.status, 'plate', p.plate, 'badges', to_jsonb(p.badges)) from public.profiles p where p.id = me)
    || jsonb_build_object('all', (select jsonb_agg(jsonb_build_object('id', f.id, 'kind', f.kind, 'name', f.name, 'need', f.need, 'got', f.id = any (mine)) order by f.seq) from public.flair f where f.id = any (mine) or f.id not in ('founder', 'imperial', 'guard', 'shield')));
end $$;
create function public.flair_set(status text, plate text, badges text[]) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); mine text[]; words text := left(trim(regexp_replace(coalesce(status, ''), '[[:cntrl:][:space:]]+', ' ', 'g')), 60); wants text[] := (select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(badges, '{}')) x);
begin
  perform public.need_on('flair');
  -- Whoever may not write to others may not write here either. Taking the text away is always possible.
  if words <> '' and words <> (select p.status from public.profiles p where p.id = me) then perform public.need_player('chat'); end if;
  mine := public.earned(me);
  if cardinality(wants) > 3 or not wants <@ mine or exists (select 1 from unnest(wants) x where not exists (select 1 from public.flair f where f.id = x and f.kind = 'b')) then raise exception 'not earned yet' using errcode = 'P0001'; end if;
  if coalesce(plate, '') <> '' and not (plate = any (mine) and exists (select 1 from public.flair f where f.id = plate and f.kind = 'p')) then raise exception 'not earned yet' using errcode = 'P0001'; end if;
  update public.profiles p set status = words, plate = coalesce(flair_set.plate, ''), badges = coalesce((select array_agg(x order by array_position(flair_set.badges, x)) from unnest(wants) x), '{}'), updated_at = now() where p.id = me;
  return public.flair_state();
end $$;
-- A moderator who removes a name and profile text removes the status too.
create function public.drop_status() returns trigger language plpgsql set search_path = '' as $$ begin if new.username is null and old.username is not null and new.bio = '' then new.status := ''; end if; return new; end $$;
create trigger drop_status before update of username on public.profiles for each row execute function public.drop_status();

-- Cards carry them. Those that belong to a role disappear with the role, on the next request.
create function public.flair_shown(p public.profiles) returns jsonb
language sql stable set search_path = '' as $$
  select case when not public.is_on('flair') then '{}'::jsonb else (with r as (select exists (select 1 from public.moderators m where m.player_id = p.id and m.state = 'active') guard, exists (select 1 from public.site_owner o where o.user_id = p.id) boss, exists (select 1 from public.pass_owners o where o.player_id = p.id) prem)
    select jsonb_build_object('status', p.status, 'plate', case when p.plate = 'shield' and not guard or p.plate = 'imperial' and not boss or p.plate = 'starlit' and not prem then '' else p.plate end,
      'badges', to_jsonb(array(select x from unnest(p.badges) with ordinality b (x, i) where not (x = 'guard' and not guard or x = 'founder' and not boss or x = 'premium' and not prem) order by i))) from r) end
$$;
do $$ declare f text := pg_get_functiondef('public.card(uuid,uuid,boolean)'::regprocedure); begin
  if position('if public.may_see(viewer, who, ''looks'') then r := r || jsonb_build_object(''wear'', coalesce(s -> ''wear'', ''{}''));' in f) = 0 then raise exception 'card has changed'; end if;
  execute replace(f, 'if public.may_see(viewer, who, ''looks'') then r := r || jsonb_build_object(''wear'', coalesce(s -> ''wear'', ''{}''));',
    E'r := r || public.flair_shown(p) || case when whole then jsonb_build_object(''since'', (select q.at from public.friendships q where q.a = least(viewer, who) and q.b = greatest(viewer, who) and q.state = ''friends'')) else ''{}'' end;\n  if public.may_see(viewer, who, ''looks'') then r := r || jsonb_build_object(''wear'', coalesce(s -> ''wear'', ''{}''), ''fit'', left(coalesce(s ->> ''fit'', ''''), 24));');
end $$;

/* ---------- news ---------- */
create table public.news (
  id uuid primary key default gen_random_uuid(), title text not null check (char_length(title) between 1 and 60), body text not null default '' check (char_length(body) <= 240),
  link text not null default '' check (link in ('', 'home', 'events', 'shop', 'packs', 'pass', 'rewards', 'board', 'net', 'char', 'ach')), color text not null default '#ffc53d' check (color ~ '^#[0-9a-f]{6}$'),
  live boolean not null default true, pinned boolean not null default false, at timestamptz not null default now(), until timestamptz
);
alter table public.news enable row level security;
revoke all on public.news from anon, authenticated;
-- The news and what players really did today. Counted, never made up.
create function public.news_now() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare d timestamptz := date_trunc('day', now() at time zone 'UTC') at time zone 'UTC';
begin
  perform public.need_player();
  return jsonb_build_object('news', coalesce((select jsonb_agg(to_jsonb(n) - 'live' order by n.pinned desc, n.at desc) from (select * from public.news x where x.live and (x.until is null or x.until > now()) order by x.pinned desc, x.at desc limit 6) n), '[]'),
    'games', (select count(*) from public.game_runs g where g.finished_at >= d), 'online', (select count(*) from public.presence p where p.seen_at > now() - interval '100 seconds'),
    'top', (select jsonb_build_object('game', t.game, 'n', t.n) from (select g.game, count(*) n from public.game_runs g where g.finished_at >= d group by 1 order by 2 desc, 1 limit 1) t));
end $$;
create function public.owner_news() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return jsonb_build_object('news', coalesce((select jsonb_agg(to_jsonb(n) order by n.pinned desc, n.at desc) from public.news n), '[]'),
    'said', coalesce((select jsonb_agg(d.data order by d.path desc) from (select * from public.docs q where q.parent = 'announce' order by q.path desc limit 30) d), '[]'));
end $$;
create function public.owner_news_save(n jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare k uuid := (n ->> 'id')::uuid;
begin
  perform public.need_owner();
  if char_length(trim(coalesce(n ->> 'title', ''))) not between 1 and 60 or char_length(coalesce(n ->> 'body', '')) > 240 then raise exception 'odd message' using errcode = 'P0001'; end if;
  if k is null then insert into public.news (title) values (trim(n ->> 'title')) returning id into k; elsif not exists (select 1 from public.news x where x.id = k) then raise exception 'not found' using errcode = 'P0001'; end if;
  update public.news x set title = trim(n ->> 'title'), body = trim(coalesce(n ->> 'body', '')), link = coalesce(n ->> 'link', ''), color = coalesce(n ->> 'color', '#ffc53d'), live = coalesce((n ->> 'live')::boolean, true), pinned = coalesce((n ->> 'pinned')::boolean, false), until = (n ->> 'until')::timestamptz where x.id = k;
  perform public.owner_note('news saved', null, jsonb_build_object('title', n ->> 'title', 'live', coalesce((n ->> 'live')::boolean, true)));
  return k;
end $$;
create function public.owner_news_delete(item uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  perform public.need_owner(); delete from public.news x where x.id = item returning x.title into t;
  if t is null then raise exception 'not found' using errcode = 'P0001'; end if;
  perform public.owner_note('news deleted', null, jsonb_build_object('title', t)); return true;
end $$;
create function public.owner_announce_delete(k text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  perform public.need_owner(); delete from public.docs d where d.path = 'announce/' || k and d.parent = 'announce' returning d.data ->> 'text' into t;
  if t is null then raise exception 'not found' using errcode = 'P0001'; end if;
  perform public.owner_note('announcement deleted', null, jsonb_build_object('text', t)); return true;
end $$;
do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('earned', 'flair_state', 'flair_set', 'drop_status', 'flair_shown', 'news_now', 'owner_news', 'owner_news_save', 'owner_news_delete', 'owner_announce_delete') loop
    execute 'revoke execute on function ' || f || ' from public, anon, authenticated';
    if f !~ '(earned|drop_status|flair_shown)\(' then execute 'grant execute on function ' || f || ' to authenticated'; end if;
  end loop;
end $$;
