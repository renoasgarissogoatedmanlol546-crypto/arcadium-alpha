-- Player search while typing, and "Allow friend requests" as a switch of its own.
-- No new table or column: the switch is the privacy setting 'ask' that friend_ask has always checked.

-- Finds usernames by their first letters without reading the whole table.
create index profiles_username_start on public.profiles (lower(username) text_pattern_ops);

-- A card tells the viewer if this player takes friend requests, so the page can switch the button off. friend_ask still decides.
do $$ declare f text := pg_get_functiondef('public.card(uuid,uuid,boolean)'::regprocedure); begin
  if position('if public.may_see(viewer, who, ''looks'')' in f) = 0 then raise exception 'card has changed'; end if;
  execute replace(f, 'if public.may_see(viewer, who, ''looks'')', 'if viewer <> who then r := r || jsonb_build_object(''takes'', coalesce(p.privacy ->> ''ask'', ''everyone'') <> ''nobody''); end if;
  if public.may_see(viewer, who, ''looks'')');
end $$;

-- Players whose username starts with these letters, A to Z, at most eight. A whole friend code finds its owner too.
-- Blocked in either direction, suspended and banned players are left out. card() keeps what each player hides hidden.
create function public.find_players(q text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player(); t text := lower(ltrim(trim(q), '@'));
begin
  if t is null or t !~ '^[a-z0-9_]{1,16}$' then return '[]'; end if;
  return coalesce((select jsonb_agg(public.card(me, x.id, false) - 'stats' - 'code' order by x.code_hit desc, x.u) from (
    (select p.id, lower(p.username) u, false code_hit from public.profiles p
      -- the range is the same as "like t%", and always uses the index
      where lower(p.username) ~>=~ t and lower(p.username) ~<~ (left(t, -1) || chr(ascii(right(t, 1)) + 1))
        and p.id <> me and not public.blocked_between(me, p.id) and public.standing(p.id) = 'active'
      order by lower(p.username) using operator(pg_catalog.~<~) limit 8)
    union all
    select p.id, lower(p.username), true from public.profiles p
      where p.code = upper(t) and p.id <> me and not coalesce(starts_with(lower(p.username), t), false) and not public.blocked_between(me, p.id) and public.standing(p.id) = 'active') x), '[]');
end $$;

-- Only this one setting, so the Settings page never has to send the username and text again. Friends and open requests stay.
create function public.set_friend_asks(allow boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  if allow is null then raise exception 'odd setting' using errcode = 'P0001'; end if;
  update public.profiles p set privacy = p.privacy || jsonb_build_object('ask', case when allow then 'everyone' else 'nobody' end), updated_at = now() where p.id = me;
  return allow;
end $$;

-- The owner's search works the same way: the letters are the start of the username or name.
do $$ declare f text := pg_get_functiondef('public.owner_players(text,text,text,integer)'::regprocedure);
  a text := 'position(lower(trim(q)) in lower(coalesce(p.username, ''''))) > 0'; b text := 'position(lower(trim(q)) in lower(coalesce(d.data ->> ''name'', ''''))) > 0'; begin
  if position(a in f) = 0 or position(b in f) = 0 then raise exception 'owner_players has changed'; end if;
  execute replace(replace(f, a, 'starts_with(lower(coalesce(p.username, '''')), lower(ltrim(trim(q), ''@'')))'), b, 'starts_with(lower(coalesce(d.data ->> ''name'', '''')), lower(trim(q)))');
end $$;

revoke execute on function public.find_players(text), public.set_friend_asks(boolean) from public, anon;
grant execute on function public.find_players(text), public.set_friend_asks(boolean) to authenticated;

-- XP travels with the balance, so the level and its color in the player card are always the ones the server has.
create or replace function public.purse(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('bal', jsonb_build_object('arc', floor(public.num(d.data -> 'arc')), 'xp', floor(public.num(d.data -> 'xp')),
    'gems', coalesce((select w.gems from public.wallets w where w.player_id = who), 0)))
  from (select (select x.data from public.docs x where x.path = 'saves/' || who) data) d
$$;
