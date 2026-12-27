-- Sessions the player can see and end, a sign-in history, and a warning for a sign-in from a new place.
-- Passwords, email links and the limits on sign-in attempts are Supabase Auth's own.

create table public.logins (
  id bigint generated always as identity primary key, player_id uuid not null references auth.users (id) on delete cascade, session uuid not null unique,
  at timestamptz not null default now(), device text not null, place text not null default '', odd boolean not null default false
);
create index logins_player on public.logins (player_id, id desc);
alter table public.logins enable row level security;
revoke all on public.logins from public, anon, authenticated;

create function public.device_of(agent text) returns text
language sql immutable set search_path = '' as $$
  select case when agent ~ 'Edg/' then 'Edge' when agent ~ 'OPR/' then 'Opera' when agent ~ 'Firefox/' then 'Firefox' when agent ~ 'Chrome/' then 'Chrome' when agent ~ 'Safari/' then 'Safari' else 'A browser' end
    || ' on ' || case when agent ~ 'iPhone|iPad' then 'iOS' when agent ~ 'Android' then 'Android' when agent ~ 'Windows' then 'Windows' when agent ~ 'Mac OS' then 'Mac' when agent ~ 'Linux|CrOS' then 'Linux' else 'an unknown device' end
$$;
-- Part of the address: enough to notice a different network, not enough to find someone.
create function public.place_of(ip inet) returns text
language sql immutable set search_path = '' as $$ select coalesce(host(network(set_masklen(ip, case when family(ip) = 4 then 16 else 32 end))), '') $$;

-- Called when the page opens. Ends sessions nobody used for 30 days, and writes a new one down.
create function public.note_login() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); s auth.sessions; dev text; pl text; strange boolean;
begin
  delete from auth.sessions q where q.user_id = me and coalesce(q.refreshed_at at time zone 'UTC', q.created_at) < now() - interval '30 days' and q.id::text <> coalesce(auth.jwt() ->> 'session_id', '');
  select * into s from auth.sessions q where q.id::text = auth.jwt() ->> 'session_id' and q.user_id = me;
  if s.id is null then return '{}'; end if;
  dev := public.device_of(coalesce(s.user_agent, '')); pl := public.place_of(s.ip);
  strange := exists (select 1 from public.logins l where l.player_id = me) and not exists (select 1 from public.logins l where l.player_id = me and l.device = dev) and not exists (select 1 from public.logins l where l.player_id = me and l.place = pl);
  insert into public.logins (player_id, session, device, place, odd) values (me, s.id, dev, pl, strange) on conflict (session) do nothing;
  if found and exists (select 1 from public.logins l where l.player_id = me and l.session <> s.id) then perform public.tell(me, 'login', jsonb_build_object('session', s.id, 'device', dev, 'odd', strange)); end if;
  return jsonb_build_object('session', s.id);
end $$;
create function public.my_sessions() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object(
    'open', coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'device', public.device_of(coalesce(s.user_agent, '')), 'since', s.created_at, 'used', coalesce(s.refreshed_at at time zone 'UTC', s.created_at), 'here', s.id::text = auth.jwt() ->> 'session_id',
        'odd', coalesce((select l.odd from public.logins l where l.session = s.id), false)) order by s.id::text = auth.jwt() ->> 'session_id' desc, coalesce(s.refreshed_at at time zone 'UTC', s.created_at) desc) from auth.sessions s where s.user_id = me), '[]'),
    'history', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'device', l.device, 'odd', l.odd) order by l.id desc) from (select * from public.logins q where q.player_id = me order by q.id desc limit 20) l), '[]'));
end $$;
-- The session stops at once for everything in the game: need_player() looks for it on every action.
create function public.end_session(session uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  delete from auth.sessions s where s.id = session and s.user_id = me;
  return found;
end $$;
revoke execute on function public.device_of(text), public.place_of(inet) from public, anon, authenticated;
revoke execute on function public.note_login(), public.my_sessions(), public.end_session(uuid) from public, anon;
grant execute on function public.note_login(), public.my_sessions(), public.end_session(uuid) to authenticated;
