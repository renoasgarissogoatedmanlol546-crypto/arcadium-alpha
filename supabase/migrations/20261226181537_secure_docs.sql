-- One set of access rules for public.docs, private cloud saves, and matches only their players can change.

-- Remove the second, looser rule set. Policies are OR'd together, so it overrode the stricter one.
drop policy if exists r on public.docs;
drop policy if exists i on public.docs;
drop policy if exists u on public.docs;
drop policy if exists d on public.docs;
drop policy if exists docs_read on public.docs;
drop policy if exists docs_insert on public.docs;
drop policy if exists docs_update on public.docs;
drop policy if exists docs_delete on public.docs;
drop function if exists public.can_write(text);
drop function if exists public.is_owner();

-- Same result as codeOf() in index.html. Keep the two in step.
create or replace function public.friend_code(id uuid) returns text
language plpgsql immutable set search_path = '' as $$
declare
  h bigint := 7;
  s text := id::text;
  code text := '';
begin
  for n in 1..length(s) loop
    h := (h * 31 + ascii(substr(s, n, 1))) % 4294967296;
  end loop;
  for n in 1..6 loop
    code := substr('0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ', (h % 36)::int + 1, 1) || code;
    h := h / 36;
  end loop;
  return code;
end $$;

create policy docs_read on public.docs for select to authenticated using (
  parent in ('players', 'matches', 'announce')
  or path in ('saves/' || (select auth.uid()), 'sales/' || (select auth.uid()))
  or (parent = 'refunds' and data ->> 'code' = (select public.friend_code(auth.uid())))
  or (parent in ('sales', 'refunds', 'vault') and (select public.is_arcadium_admin()))
);

-- Matches pass here and are checked in detail by the trigger below, which can compare old and new values.
create policy docs_insert on public.docs for insert to authenticated with check (
  parent = 'matches'
  or path in ('saves/' || (select auth.uid()), 'sales/' || (select auth.uid()), 'players/' || (select auth.uid()))
  or (parent in ('announce', 'refunds', 'vault') and (select public.is_arcadium_admin()))
);

create policy docs_update on public.docs for update to authenticated using (
  parent = 'matches'
  or path in ('saves/' || (select auth.uid()), 'sales/' || (select auth.uid()), 'players/' || (select auth.uid()))
  or (parent in ('announce', 'refunds', 'vault') and (select public.is_arcadium_admin()))
) with check (
  parent = 'matches'
  or path in ('saves/' || (select auth.uid()), 'sales/' || (select auth.uid()), 'players/' || (select auth.uid()))
  or (parent in ('announce', 'refunds', 'vault') and (select public.is_arcadium_admin()))
);

-- The game never deletes matches, so only admins can.
create policy docs_delete on public.docs for delete to authenticated using (
  path in ('saves/' || (select auth.uid()), 'sales/' || (select auth.uid()), 'players/' || (select auth.uid()))
  or (parent in ('matches', 'announce', 'refunds', 'vault') and (select public.is_arcadium_admin()))
);

create or replace function public.check_match_write() returns trigger
language plpgsql set search_path = '' as $$
declare
  uid text := auth.uid()::text;
  me text;
  old_data jsonb;
  changed text[];
  ok boolean := false;
begin
  -- No signed-in user means the dashboard or a server key, which skip row rules anyway.
  if uid is null or public.is_arcadium_admin() then return new; end if;
  if tg_op = 'UPDATE' and new.path <> old.path then
    raise exception 'path cannot change' using errcode = '42501';
  end if;
  if split_part(new.path, '/', 1) <> 'matches' then return new; end if;
  if jsonb_typeof(new.data) is distinct from 'object' then
    raise exception 'match data must be an object' using errcode = '42501';
  end if;

  me := public.friend_code(uid::uuid);

  -- Invites: anyone may send one, but only a room code and a short name.
  if new.path ~ '^matches/I_[A-Z0-9]{6}$' then
    ok := new.data - '{room,from}'::text[] = '{}'::jsonb
      and new.data ->> 'room' ~ '^[A-Z0-9]{5}$'
      and length(new.data ->> 'from') <= 16;

  elsif tg_op = 'INSERT' then
    -- An upsert on an existing match continues as an UPDATE, which is checked below.
    if exists (select 1 from public.docs d where d.path = new.path) then return new; end if;
    if new.path ~ '^matches/[A-Z0-9]{5}$' then
      ok := new.data ->> 'p1' = uid and new.data ->> 'p2' = '';
    elsif new.path ~ '^matches/[TG]_[A-Z0-9]{5}$' then
      ok := new.data ->> 'host' = me;
    end if;

  else
    old_data := old.data;
    select coalesce(array_agg(k), '{}') into changed
      from jsonb_object_keys(old_data || new.data) k
      where old_data -> k is distinct from new.data -> k;

    if new.path ~ '^matches/[A-Z0-9]{5}$' then
      if uid in (old_data ->> 'p1', old_data ->> 'p2') then
        ok := not changed && '{p1,p2}';
      else
        -- Joining: take the empty seat and change nothing else.
        ok := old_data ->> 'p2' = '' and new.data ->> 'p2' = uid and changed <@ '{p2,n2}';
      end if;
    elsif new.path ~ '^matches/T_[A-Z0-9]{5}$' then
      ok := changed <@ (array['p_' || me, 's_' || me]
        || case when old_data ->> 'host' = me then '{started,ids}'::text[] else '{}' end);
    elsif new.path ~ '^matches/G_[A-Z0-9]{5}$' then
      -- Any player in the room may move the round on, because the drawer can disconnect.
      ok := not exists (
        select 1 from unnest(changed) k
        where k = 'host'
          or (k ~ '^[pg]_' and k not in ('p_' || me, 'g_' || me))
          or (k !~ '^[pg]_' and not old_data ? ('p_' || me))
      );
    end if;
  end if;

  if ok is not true then
    raise exception 'not allowed to change this match' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists check_match_write on public.docs;
create trigger check_match_write before insert or update on public.docs
  for each row execute function public.check_match_write();
