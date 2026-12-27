-- Every name belongs to one player, and the owner can warn players.

/* ---------- names ---------- */
-- Display names and usernames share this list, so nobody can use a name that is someone else's in either place.
create table public.names (key text primary key, player_id uuid not null references auth.users (id) on delete cascade);
create index names_player on public.names (player_id);
alter table public.names enable row level security;
revoke all on public.names from public, anon, authenticated;

-- "Jo Se", "jose", "JOSE" and "jo_se" with an invisible character are the same name.
-- shortcut: letters that only look alike (0 and o, or Cyrillic) count as different. Map them here if players start to abuse that.
create function public.name_key(n text) returns text
language sql immutable set search_path = '' as $$
  select lower(regexp_replace(normalize(coalesce(n, ''), NFKC), E'[[:space:][:cntrl:]_.\\-\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u3164\uFE00-\uFE0F\uFEFF]+', '', 'g'))
$$;
create function public.first_name(who uuid) returns text
language sql stable set search_path = '' as $$ select 'Player ' || coalesce((select p.code from public.profiles p where p.id = who), public.friend_code(who)) $$;

-- Takes the name for this player if it is free. The primary key decides when two players ask at the same moment.
create function public.hold_name(who uuid, n text) returns boolean
language plpgsql set search_path = '' as $$
declare k text := public.name_key(n);
begin
  if k = '' or char_length(trim(n)) > 16 then return false; end if;
  if k ~ '(admin|owner|moderator|arcadium|support|system)' and not exists (select 1 from public.site_owner o where o.user_id = who) then return false; end if;
  if k ~ '^player([a-z0-9]{6})?$' and k <> public.name_key(public.first_name(who)) then return false; end if;
  if exists (select 1 from public.profiles p where p.code = upper(k) and p.id <> who) then return false; end if;
  insert into public.names (key, player_id) values (k, who) on conflict do nothing;
  return exists (select 1 from public.names x where x.key = k and x.player_id = who);
end $$;
-- A name that is no longer used is free again.
create function public.free_names(who uuid, name text, username text) returns void
language sql set search_path = '' as $$
  delete from public.names x where x.player_id = who and x.key not in (public.name_key(name), public.name_key(username))
$$;

-- Usernames chosen earlier come first, then the names of the oldest accounts. A name that is already taken becomes "Player" and the friend code.
do $$ declare r record; n text; begin
  for r in select p.id, p.username from public.profiles p where p.username is not null order by p.created_at, p.id loop
    if not public.hold_name(r.id, r.username) then update public.profiles p set username = null where p.id = r.id; end if;
  end loop;
  for r in select d.path, u.id, left(trim(d.data ->> 'name'), 16) as name from public.docs d join auth.users u on d.path = 'saves/' || u.id order by u.created_at, u.id loop
    n := r.name;
    if n is null or not public.hold_name(r.id, n) then n := public.first_name(r.id); perform public.hold_name(r.id, n); end if;
    update public.docs d set data = d.data || jsonb_build_object('name', n) where d.path in (r.path, 'players/' || r.id);
  end loop;
end $$;

-- A save from the page may bring a new name. If it is not free, the old one stays, so saving never fails over a name.
create function public.guard_names() returns trigger
language plpgsql security definer set search_path = '' as $$
declare who uuid := auth.uid(); had text; want text := left(trim(new.data ->> 'name'), 16);
begin
  if new.path is distinct from 'saves/' || who then return new; end if;
  select d.data ->> 'name' into had from public.docs d where d.path = new.path;
  if want is null or want is distinct from had then
    if want is null or not public.hold_name(who, want) then want := coalesce(had, public.first_name(who)); perform public.hold_name(who, want); end if;
    perform public.free_names(who, want, (select p.username from public.profiles p where p.id = who));
  end if;
  new.data := new.data || jsonb_build_object('name', want);
  return new;
end $$;
create trigger guard_names before insert or update on public.docs for each row when (current_user in ('authenticated', 'anon')) execute function public.guard_names();

create function public.guard_username() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.username is not distinct from old.username then return new; end if;
  if new.username is not null and not public.hold_name(new.id, new.username) then raise exception 'username taken' using errcode = 'P0001'; end if;
  perform public.free_names(new.id, public.name_of(new.id), new.username);
  return new;
end $$;
create trigger guard_username before update of username on public.profiles for each row execute function public.guard_username();

create function public.set_name(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); n text := trim(regexp_replace(coalesce(name, ''), '[[:space:][:cntrl:]]+', ' ', 'g'));
begin
  if public.name_key(n) = '' or char_length(n) > 16 then raise exception 'odd name' using errcode = 'P0001'; end if;
  if not public.hold_name(me, n) then raise exception 'name taken' using errcode = 'P0001'; end if;
  update public.docs d set data = d.data || jsonb_build_object('name', n) where d.path in ('saves/' || me, 'players/' || me);
  perform public.free_names(me, public.name_of(me), (select p.username from public.profiles p where p.id = me));
  return n;
end $$;

/* ---------- warnings ---------- */
-- The player sees it in a window the next time the game is open. It stays in the owner log, which is also where they are counted.
create function public.owner_warn(who uuid, reason text) returns integer
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); why text := left(trim(coalesce(reason, '')), 200); n integer;
begin
  if who = me then raise exception 'that is you' using errcode = 'P0001'; end if;
  if why = '' then raise exception 'say why' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  perform public.owner_note('warn', who, jsonb_build_object('reason', why));
  select count(*) into n from public.owner_log l where l.target = who and l.action = 'warn';
  perform public.tell(who, 'warn', jsonb_build_object('reason', why, 'n', n));
  return n;
end $$;

revoke execute on function public.name_key(text), public.first_name(uuid), public.hold_name(uuid, text), public.free_names(uuid, text, text), public.guard_names(), public.guard_username(), public.set_name(text), public.owner_warn(uuid, text) from public, anon, authenticated;
grant execute on function public.set_name(text), public.owner_warn(uuid, text) to authenticated;
