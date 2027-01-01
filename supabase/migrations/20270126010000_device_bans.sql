-- Device bans and signs that a barred player came back. What this can and cannot do is written down in SOCIAL.md.
-- A "device" is one browser: a random number it keeps. Another browser is only ever recognized by its surroundings, which is a guess. A guess never bans anybody.

/* ---------- what is known about a browser ---------- */
-- place and build are keyed hashes: they can be compared with each other, but not read.
alter table public.devices add column label text not null default '', add column place text not null default '', add column build text not null default '', add column opens integer not null default 1;
create index devices_near on public.devices (place, build) where place <> '';
create table public.device_sessions (session uuid primary key, device uuid not null, player uuid not null references auth.users (id) on delete cascade, at timestamptz not null default now());
create index device_sessions_device on public.device_sessions (device);
create index device_sessions_player on public.device_sessions (player);
create table public.device_bans (
  id uuid primary key default gen_random_uuid(), device uuid not null, kind text not null check (kind in ('ban', 'limit')), reason text not null, at timestamptz not null default now(), until timestamptz,
  by_id uuid references auth.users (id) on delete set null, ended_at timestamptz, ended_by uuid references auth.users (id) on delete set null, end_reason text not null default '',
  asked text not null default '', asked_by uuid references auth.users (id) on delete set null, asked_at timestamptz, answered_at timestamptz
);
create unique index device_bans_one on public.device_bans (device) where ended_at is null;
create index device_bans_by on public.device_bans (by_id); create index device_bans_ended_by on public.device_bans (ended_by); create index device_bans_asked_by on public.device_bans (asked_by);
-- Everything that happened to a browser. Rows are only added.
create table public.device_log (id bigint generated always as identity primary key, at timestamptz not null default now(), device uuid not null, player uuid references auth.users (id) on delete set null, what text not null, by_id uuid references auth.users (id) on delete set null, note text not null default '');
create index device_log_device on public.device_log (device, id desc); create index device_log_player on public.device_log (player); create index device_log_by on public.device_log (by_id);
-- The points of the risk score. The owner can change them.
create table public.device_rules (
  one boolean primary key default true check (one), act boolean not null default true,
  same_browser integer not null default 50, same_network integer not null default 25, same_build integer not null default 20, after_ban integer not null default 15, permanent integer not null default 15, guest integer not null default 10, many integer not null default 15, changed integer not null default 20, older integer not null default 100,
  moderate integer not null default 40, high integer not null default 75, days integer not null default 30 check (days between 1 and 180), crowd integer not null default 5 check (crowd between 2 and 100),
  salt text not null default gen_random_uuid()::text || gen_random_uuid()::text,
  check (least(same_browser, same_network, same_build, after_ban, permanent, guest, many, changed, older) >= 0 and greatest(same_browser, same_network, same_build, after_ban, permanent, guest, many, changed, older) <= 100),
  check (moderate between 1 and 100 and high between 1 and 101 and moderate < high)
);
insert into public.device_rules default values;
alter table public.evasion_flags add column score integer not null default 0, add column level text not null default 'low' check (level in ('low', 'moderate', 'high')), add column parts jsonb not null default '{}', add column device uuid;
alter table public.evasion_flags drop constraint evasion_flags_signal_check, add constraint evasion_flags_signal_check check (signal in ('device', 'near', 'network'));
do $$ declare t text; begin foreach t in array array['device_sessions', 'device_bans', 'device_log', 'device_rules'] loop execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t); end loop; end $$;

create function public.device_hash(what text) returns text
language sql stable set search_path = '' as $$ select case when coalesce(what, '') = '' then '' else substr(encode(sha256(convert_to((select r.salt from public.device_rules r) || what, 'UTF8')), 'hex'), 1, 24) end $$;

/* ---------- a banned browser gets nothing ---------- */
-- The ban that counts for this sign-in. Never for the owner. A brand-new guest can still choose a username: they are told after that, not before.
create function public.device_stop(who uuid, sid text) returns setof public.device_bans
language sql stable set search_path = '' as $$
  select b.* from public.device_sessions s join public.device_bans b on b.device = s.device
  where s.session = sid::uuid and s.player = who and b.ended_at is null and (b.until is null or b.until > now())
    and not exists (select 1 from public.site_owner o where o.user_id = who)
    and not exists (select 1 from public.profiles p join auth.users u on u.id = p.id where p.id = who and p.username is null and u.created_at > now() - interval '1 hour')
$$;
do $$
declare f text; r text[]; begin
  foreach r slice 1 in array array[
    ['need_player(text)', 'if public.standing(who) <> ''active'' then raise exception ''account suspended'' using errcode = ''42501''; end if;',
      'if public.standing(who) <> ''active'' then raise exception ''account suspended'' using errcode = ''42501''; end if;
  if exists (select 1 from public.device_stop(who, sid) b where b.kind = ''ban'') then raise exception ''device banned'' using errcode = ''42501''; end if;
  if perm is not null and exists (select 1 from public.device_stop(who, sid)) then raise exception ''not allowed for you'' using errcode = ''42501''; end if;'],
    ['beat(text)', '  perform public.need_player();',
      '  if exists (select 1 from public.device_stop(me, auth.jwt() ->> ''session_id'') b where b.kind = ''ban'') then return (select jsonb_build_object(''state'', ''device'', ''id'', b.id, ''at'', b.at, ''until'', b.until, ''reason'', b.reason, ''asked'', b.asked_at is not null) from public.device_stop(me, auth.jwt() ->> ''session_id'') b where b.kind = ''ban''); end if;
  perform public.need_player();'],
    ['beat(text)', '''bars'', public.bars_now(me)', '''bars'', public.bars_now(me) || coalesce((select jsonb_agg(jsonb_build_object(''id'', b.id, ''kind'', ''restrict'', ''device'', true, ''soft'', true, ''reason'', b.reason, ''at'', b.at, ''until'', b.until)) from public.device_stop(me, auth.jwt() ->> ''session_id'') b where b.kind = ''limit''), ''[]'')'],
    ['beat(text)', '(select count(*) from public.evasion_flags e where e.state = ''open'')', '(select count(*) from public.evasion_flags e where e.state = ''open'') + (select count(*) from public.device_bans d where d.ended_at is null and d.asked_at is not null and d.answered_at is null)'],
    ['mod_evasion()', '''name'', public.name_of(f.player)', '''name'', public.name_of(f.player), ''username'', (select p.username from public.profiles p where p.id = f.player)'],
    ['mod_home()', '''evasion'', (select count(*) from public.evasion_flags f where f.state = ''open'')', '''evasion'', (select count(*) from public.evasion_flags f where f.state = ''open''), ''devices'', (select count(*) from public.device_bans d where d.ended_at is null and d.asked_at is not null and d.answered_at is null)']
  ] loop
    f := pg_get_functiondef(('public.' || r[1])::regprocedure);
    if position(r[2] in f) = 0 then raise exception '% has changed', r[1]; end if;
    execute replace(f, r[2], r[3]);
  end loop;
end $$;

/* ---------- did a barred player come back? ---------- */
-- Points for what this browser shares with one of a barred account. Without such a link there are no points at all, however many accounts a family has.
create function public.device_check(me uuid, dev uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare r public.device_rules; d public.devices; src record; u auth.users; parts jsonb := '{}'; total integer; lvl text; h uuid; fresh boolean; cleared boolean; verified boolean;
begin
  if exists (select 1 from public.site_owner o where o.user_id = me) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 72051));
  select * into r from public.device_rules; select * into d from public.devices q where q.device = dev and q.player = me; if d.player is null then return; end if;
  select * into u from auth.users q where q.id = me; verified := u.email_confirmed_at is not null;
  select q.player, q.device = dev same, q.place = d.place and d.place <> '' near, q.build = d.build and d.build <> '' alike, p.id pid, p.until ends, coalesce(p.at, b.at) since, b.id is not null or (p.kind = 'ban' and p.until is null) forever into src
    from public.devices q
    left join lateral (select * from public.penalties x where x.player = q.player and x.kind in ('suspend', 'ban') and x.ended_at is null and (x.until is null or x.until > now()) order by x.kind = 'ban' desc, x.until desc nulls first limit 1) p on true
    left join lateral (select * from public.device_bans x where x.device = q.device and x.kind = 'ban' and x.ended_at is null and (x.until is null or x.until > now())) b on true
    where q.player <> me and (p.id is not null or b.id is not null) and (q.device = dev or (q.place = d.place and q.build = d.build and d.place <> '' and d.build <> '' and q.last_at > now() - r.days * interval '1 day'))
      and not exists (select 1 from public.site_owner o where o.user_id = q.player)
    order by q.device = dev desc, p.id is not null desc, p.kind = 'ban' desc, p.until desc nulls first, q.last_at desc limit 1;
  if src.player is null or exists (select 1 from public.evasion_flags f where f.player = me and f.other = src.player) then return; end if;
  fresh := u.created_at > src.since;
  -- A school or a cafe: many accounts were on this network before the ban. Then another browser there says nothing.
  if not src.same and (select count(distinct q.player) from public.devices q where q.place = d.place and q.first_at < src.since and q.last_at > now() - r.days * interval '1 day') >= r.crowd then return; end if;
  parts := jsonb_strip_nulls(jsonb_build_object('same_browser', case when src.same then r.same_browser end, 'same_network', case when src.near then r.same_network end, 'same_build', case when src.alike then r.same_build end,
    'after_ban', case when fresh then r.after_ban end, 'permanent', case when src.forever then r.permanent end, 'guest', case when not verified then r.guest end, 'older', case when not fresh then -r.older end,
    'many', case when (select count(distinct q.player) from public.devices q join auth.users v on v.id = q.player where (q.device = dev or (q.place = d.place and q.build = d.build and d.place <> '' and d.build <> '')) and v.created_at > now() - interval '1 day') >= 3
      or (select count(*) from public.device_log l where l.device = dev and l.what = 'blocked' and l.at > now() - interval '1 day') >= 3 then r.many end,
    'changed', case when exists (select 1 from public.device_log l where l.player = me and l.what = 'changed' and l.at > now() - interval '7 days') then r.changed end));
  select greatest(0, least(100, sum(e.value::integer))) into total from jsonb_each_text(parts) e;
  lvl := case when total >= r.high then 'high' when total >= r.moderate then 'moderate' else 'low' end;
  -- The owner said once that this is another person: only make a note from now on.
  cleared := exists (select 1 from public.evasion_flags f where f.player = me and f.state = 'different');
  if r.act and not cleared and public.standing(me) = 'active' then
    if lvl = 'high' and fresh and not verified then h := public.punish(me, 'hold', extract(epoch from src.ends - now()) / 3600, case when src.same then 'An account that is suspended or banned was used in this browser. If that was not you, tell us below and we will look at it.' else 'This looks like a new account of a player who is suspended or banned. Another account cannot be used to get around that. If this is a mistake, tell us below and we will look at it.' end, null, null, 'system', false, src.pid);
    elsif lvl = 'high' and fresh then h := public.punish(me, 'restrict', null, 'This account looks connected to one that is suspended or banned. Online play and social features wait until we have looked at it. If this is a mistake, appeal it and tell us.', null, null, 'system', false, src.pid);
    elsif lvl = 'moderate' and not verified then h := public.punish(me, 'social', null, 'One more check is needed, because a suspended or banned player used a similar device. Add and confirm an email under Account, and this ends by itself. If you cannot do that, appeal it.', null, null, 'system', false, src.pid); end if;
    if h is not null then update public.penalties p set soft = true where p.id = h and p.kind <> 'hold'; end if;
  end if;
  insert into public.evasion_flags (player, other, signal, hold, score, level, parts, device) values (me, src.player, case when src.same then 'device' else 'near' end, h, total, lvl, parts, dev) on conflict do nothing;
  insert into public.device_log (device, player, what, note) values (dev, me, 'linked', lvl || ', ' || total);
end $$;

-- Called first when the page opens. about: {"screen", "zone", "touch", "brave"}, coarse things only. Old pages send nothing.
drop function public.hello(uuid);
create function public.hello(device uuid, about jsonb default '{}') returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_member(); dev uuid := hello.device; s auth.sessions; r public.device_rules; was uuid; f record; u auth.users; lab text; pl text; bu text; new_one boolean; pl16 text;
begin
  if dev is null then return true; end if;
  select * into r from public.device_rules; select * into u from auth.users q where q.id = me;
  -- what is old goes: the network after the days in the rules, a browser after 180 days, its history after a year
  update public.devices d set place = '' where d.place <> '' and d.last_at < now() - r.days * interval '1 day';
  delete from public.devices d where d.last_at < now() - interval '180 days' and not exists (select 1 from public.device_bans b where b.device = d.device and b.ended_at is null and (b.until is null or b.until > now()));
  delete from public.device_sessions d where not exists (select 1 from auth.sessions q where q.id = d.session);
  delete from public.device_log l where l.at < now() - interval '1 year'; delete from public.device_bans b where coalesce(b.ended_at, b.until) < now() - interval '1 year';
  select * into s from auth.sessions q where q.id::text = auth.jwt() ->> 'session_id' and q.user_id = me;
  lab := public.device_of(coalesce(s.user_agent, '')); if about ->> 'brave' = 'true' then lab := replace(lab, 'Chrome on', 'Brave on'); end if;
  pl := case when s.ip is null then '' else public.device_hash('net ' || host(network(set_masklen(s.ip, case when family(s.ip) = 4 then 32 else 64 end)))) end;
  bu := case when coalesce(about ->> 'screen', '') = '' then '' else public.device_hash('build ' || split_part(lab, ' on ', 2) || ' ' || left(about ->> 'screen', 20) || ' ' || left(coalesce(about ->> 'zone', ''), 60) || ' ' || left(coalesce(about ->> 'touch', ''), 5)) end;
  select q.device into was from public.device_sessions q where q.session = s.id;
  if was <> dev then   -- the same sign-in with another number: the number was deleted or changed by hand
    insert into public.device_log (device, player, what, note) select dev, me, 'changed', was::text where not exists (select 1 from public.device_log l where l.device = dev and l.player = me and l.what = 'changed' and l.at > now() - interval '1 hour');
    if exists (select 1 from public.device_bans b where b.device = was and b.ended_at is null and (b.until is null or b.until > now())) then dev := was; end if;
  end if;
  new_one := not exists (select 1 from public.devices d where d.device = dev and d.player = me);
  if not new_one or (select count(*) from public.devices d where d.player = me) < 50 then
    insert into public.devices as d (device, player, label, place, build) values (dev, me, lab, pl, bu) on conflict on constraint devices_pkey do update set last_at = now(), opens = d.opens + 1, label = excluded.label, place = case when excluded.place = '' then d.place else excluded.place end, build = case when excluded.build = '' then d.build else excluded.build end;
    if new_one then insert into public.device_log (device, player, what, note) values (dev, me, 'new', lab); end if;
  end if;
  if s.id is not null then insert into public.device_sessions as d (session, device, player) values (s.id, dev, me) on conflict (session) do update set device = excluded.device, at = now(); end if;
  if exists (select 1 from public.site_owner o where o.user_id = me) then return true; end if;
  if exists (select 1 from public.device_bans b where b.device = dev and b.kind = 'ban' and b.ended_at is null and (b.until is null or b.until > now())) then
    insert into public.device_log (device, player, what) select dev, me, 'blocked' where not exists (select 1 from public.device_log l where l.device = dev and l.what = 'blocked' and l.at > now() - interval '10 minutes');
    return true;
  end if;
  -- the extra check is done: they confirmed an email
  if u.email_confirmed_at is not null then
    for f in select e.id, e.hold from public.evasion_flags e join public.penalties p on p.id = e.hold where e.player = me and e.level = 'moderate' and e.state = 'open' and p.ended_at is null loop perform public.lift(f.hold, 'An email was confirmed.', null, 'system'); end loop;
  end if;
  -- Without a username nothing is decided yet: first_name_check does it as soon as they have one.
  if u.created_at < now() - interval '1 hour' or exists (select 1 from public.profiles p where p.id = me and p.username is not null) then perform public.device_check(me, dev); end if;
  if u.email_confirmed_at is null and u.created_at > now() - interval '1 day' and not exists (select 1 from public.evasion_flags e where e.player = me) then   -- weak: part of the network and the same kind of browser. It only makes a note.
    pl16 := public.place_of(s.ip);
    insert into public.evasion_flags (player, other, signal, device) select me, p.player, 'network', dev from public.penalties p join public.logins l on l.player_id = p.player
      where pl16 <> '' and l.place = pl16 and l.device = public.device_of(coalesce(s.user_agent, '')) and p.kind in ('suspend', 'ban') and p.ended_at is null and (p.until is null or p.until > now()) and u.created_at between p.at and p.at + interval '3 days' and p.player <> me limit 1 on conflict do nothing;
  end if;
  return true;
end $$;
create function public.first_name_check() returns trigger
language plpgsql security definer set search_path = '' as $$
declare dev uuid; begin
  select s.device into dev from public.device_sessions s where s.player = new.id order by s.at desc limit 1;
  if dev is not null and not exists (select 1 from public.device_bans b where b.device = dev and b.kind = 'ban' and b.ended_at is null and (b.until is null or b.until > now())) then
    delete from public.evasion_flags e where e.player = new.id and e.signal = 'network' and e.state = 'open';   -- the better check replaces the note
    perform public.device_check(new.id, dev);
  end if;
  return null;
end $$;
create trigger first_name_check after update of username on public.profiles for each row when (old.username is null and new.username is not null) execute function public.first_name_check();

-- A banned account is signed out everywhere but in the browser it used last, where the notice and the appeal are.
create function public.ban_signs_out() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from auth.sessions s where s.user_id = new.player and s.id <> (select q.id from auth.sessions q where q.user_id = new.player order by coalesce(q.refreshed_at at time zone 'UTC', q.created_at) desc limit 1);
  return null;
end $$;
create trigger ban_signs_out after insert on public.penalties for each row when (new.kind = 'ban') execute function public.ban_signs_out();

/* ---------- what a person behind a banned browser can say ---------- */
create function public.device_appeal(words text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_member(); b public.device_bans; t text := left(trim(coalesce(words, '')), 1000);
begin
  select * into b from public.device_stop(me, auth.jwt() ->> 'session_id') q where q.kind = 'ban';
  if b.id is null then raise exception 'already over' using errcode = 'P0001'; end if;
  if length(t) < 10 then raise exception 'say more' using errcode = 'P0001'; end if;
  update public.device_bans q set asked = t, asked_by = me, asked_at = now() where q.id = b.id and q.asked_at is null;
  if not found then raise exception 'already sent' using errcode = 'P0001'; end if;
  insert into public.device_log (device, player, what, note) values (b.device, me, 'asked', t);
  return true;
end $$;

/* ---------- the owner's Devices page ---------- */
create function public.owner_devices(find text default '', show text default 'all', page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t text := lower(trim(coalesce(find, ''))); rows jsonb; n integer;
begin
  perform public.need_owner();
  -- shortcut: groups every browser at each call. Fine up to some ten thousand, then keep the numbers in a table.
  with a as (
    select d.device, max(d.last_at) last_at, min(d.first_at) first_at, sum(d.opens) opens, count(*) n, (array_agg(d.label order by d.last_at desc))[1] label, bool_or(exists (select 1 from public.site_owner o where o.user_id = d.player)) mine,
      bool_or(public.standing(d.player) <> 'active') barred, bool_or(exists (select 1 from public.evasion_flags e where e.player = d.player and e.device = d.device and e.state = 'open')) doubt,
      bool_or(t = '' or d.device::text like t || '%' or d.player::text = t or strpos(lower(public.name_of(d.player)), t) > 0 or exists (select 1 from public.profiles p where p.id = d.player and (starts_with(lower(p.username), replace(t, '@', '')) or lower(p.code) = t))) hit
    from public.devices d group by d.device
  ), l as (
    select a.*, b.kind, b.until, b.reason, b.asked_at is not null and b.answered_at is null asks from a left join public.device_bans b on b.device = a.device and b.ended_at is null and (b.until is null or b.until > now())
    where a.hit and case show when 'banned' then b.kind = 'ban' when 'limited' then b.kind = 'limit' when 'doubt' then a.doubt when 'shared' then a.n > 1 when 'barred' then a.barred when 'asks' then b.asked_at is not null and b.answered_at is null else true end
  )
  select (select count(*) from l), coalesce((select jsonb_agg(to_jsonb(q) - 'hit' || jsonb_build_object('who', (select jsonb_agg(jsonb_build_object('id', d.player, 'name', public.name_of(d.player), 'state', public.standing(d.player)) order by d.last_at desc) from (select * from public.devices x where x.device = q.device order by x.last_at desc limit 4) d)) order by q.asks desc nulls last, q.last_at desc)
    from (select * from l order by asks desc nulls last, last_at desc limit 25 offset greatest(page, 0) * 25) q), '[]') into n, rows;
  return jsonb_build_object('rows', rows, 'total', n);
end $$;
create function public.owner_device(device uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return jsonb_build_object('device', owner_device.device, 'label', (select d.label from public.devices d where d.device = owner_device.device order by d.last_at desc limit 1), 'mine', exists (select 1 from public.devices d join public.site_owner o on o.user_id = d.player where d.device = owner_device.device),
    'now', (select to_jsonb(b) || jsonb_build_object('asked_name', public.name_of(b.asked_by)) from public.device_bans b where b.device = owner_device.device and b.ended_at is null and (b.until is null or b.until > now())),
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', d.player, 'name', public.name_of(d.player), 'username', p.username, 'state', public.standing(d.player), 'guest', u.email_confirmed_at is null, 'first', d.first_at, 'last', d.last_at, 'opens', d.opens, 'open', (select count(*) from public.device_sessions s where s.device = d.device and s.player = d.player)) order by d.last_at desc) from public.devices d join auth.users u on u.id = d.player left join public.profiles p on p.id = d.player where d.device = owner_device.device), '[]'),
    'bans', coalesce((select jsonb_agg(to_jsonb(b) || jsonb_build_object('by', public.name_of(b.by_id), 'over', b.ended_at is not null or b.until <= now()) order by b.at desc) from public.device_bans b where b.device = owner_device.device), '[]'),
    'near', coalesce((select jsonb_agg(x) from (select q.device, max(q.label) as label, max(q.last_at) as last, string_agg(distinct public.name_of(q.player), ', ') as names, bool_or(m.player = q.player) as account, bool_or(m.place = q.place and m.build = q.build and m.place <> '' and m.build <> '') as similar
      from public.devices m join public.devices q on q.device <> m.device and (q.player = m.player or (q.place = m.place and q.build = m.build and m.place <> '' and m.build <> '')) where m.device = owner_device.device group by q.device order by max(q.last_at) desc limit 20) x), '[]'),
    'flags', coalesce((select jsonb_agg(jsonb_build_object('at', f.at, 'name', public.name_of(f.player), 'other', public.name_of(f.other), 'score', f.score, 'level', f.level, 'parts', f.parts, 'state', f.state, 'signal', f.signal) order by f.at desc) from public.evasion_flags f where f.device = owner_device.device), '[]'),
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.at, 'what', l.what, 'note', l.note, 'name', case when l.player is not null then public.name_of(l.player) end, 'by', case when l.by_id is not null then public.name_of(l.by_id) end) order by l.id desc) from (select * from public.device_log q where q.device = owner_device.device order by q.id desc limit 80) l), '[]'));
end $$;
create function public.device_sign_out(dev uuid) returns integer
language plpgsql set search_path = '' as $$
declare n integer; begin
  -- A guest has no way to sign in again and would lose the account, so a guest stays and is refused instead.
  delete from auth.sessions s using public.device_sessions d, auth.users u where d.session = s.id and d.device = dev and u.id = s.user_id and u.email_confirmed_at is not null and not exists (select 1 from public.site_owner o where o.user_id = s.user_id);
  get diagnostics n = row_count; return n;
end $$;
-- act: ban, limit, free, keep (the answer to a message stays no), out (sign out), note
create function public.owner_device_act(device uuid, act text, why text default '', hours integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); dev uuid := owner_device_act.device; w text := left(trim(coalesce(why, '')), 300); b public.device_bans; n integer := 0;
begin
  if not exists (select 1 from public.devices d where d.device = dev) and not exists (select 1 from public.device_bans q where q.device = dev) then raise exception 'no such device' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(dev::text, 72052));
  select * into b from public.device_bans q where q.device = dev and q.ended_at is null for update;
  if act in ('ban', 'limit') then
    if exists (select 1 from public.devices d join public.site_owner o on o.user_id = d.player where d.device = dev) then raise exception 'that is your device' using errcode = 'P0001'; end if;
    if w = '' then raise exception 'say why' using errcode = 'P0001'; end if;
    if hours <= 0 or hours > 87600 then raise exception 'odd date' using errcode = 'P0001'; end if;
    update public.device_bans q set ended_at = case when q.until < now() then q.until else now() end, ended_by = me, end_reason = 'Replaced by a new decision' where q.id = b.id;
    insert into public.device_bans (device, kind, reason, until, by_id) values (dev, act, w, now() + hours * interval '1 hour', me);
    if act = 'ban' then n := public.device_sign_out(dev); end if;
  elsif act = 'free' then
    if b.id is null then raise exception 'already over' using errcode = 'P0001'; end if;
    update public.device_bans q set ended_at = now(), ended_by = me, end_reason = w, answered_at = coalesce(q.answered_at, case when q.asked_at is not null then now() end) where q.id = b.id;
  elsif act = 'keep' then update public.device_bans q set answered_at = now() where q.id = b.id and q.asked_at is not null;
  elsif act = 'out' then n := public.device_sign_out(dev);
  elsif act = 'note' then if w = '' then raise exception 'say why' using errcode = 'P0001'; end if;
  else raise exception 'odd choice' using errcode = 'P0001'; end if;
  insert into public.device_log (device, what, by_id, note) values (dev, act, me, w || case when act in ('ban', 'limit') then case when hours is null then ' (permanent)' else ' (' || hours || ' hours)' end else '' end);
  perform public.mod_note(me, 'owner', 'device ' || act, null, null, w, null, jsonb_build_object('device', dev, 'hours', hours));
  return jsonb_build_object('out', n);
end $$;
-- Every browser of one player that nobody else with a good standing uses. The others are counted, so the owner can look at them.
create function public.owner_ban_devices(who uuid, why text, hours integer default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare d record; done integer := 0; left_out integer := 0;
begin
  perform public.need_owner();
  for d in select q.device, exists (select 1 from public.devices x where x.device = q.device and x.player <> who and public.standing(x.player) = 'active') shared from public.devices q where q.player = who loop
    if d.shared then left_out := left_out + 1; else perform public.owner_device_act(d.device, 'ban', why, hours); done := done + 1; end if;
  end loop;
  return jsonb_build_object('done', done, 'shared', left_out);
end $$;
create function public.owner_device_rules(j jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); had jsonb; r public.device_rules;
begin
  select to_jsonb(x) - 'salt' into had from public.device_rules x; if j is null then return had; end if;
  begin
    r := jsonb_populate_record(null::public.device_rules, had || (j - 'salt' - 'one'));
    update public.device_rules x set act = r.act, same_browser = r.same_browser, same_network = r.same_network, same_build = r.same_build, after_ban = r.after_ban, permanent = r.permanent, guest = r.guest, many = r.many, changed = r.changed, older = r.older, moderate = r.moderate, high = r.high, days = r.days, crowd = r.crowd where x.one;
  exception when others then raise exception 'odd amount' using errcode = 'P0001'; end;
  perform public.mod_note(me, 'owner', 'change device rules', null, null, '', had, to_jsonb(r) - 'salt'); return to_jsonb(r) - 'salt';
end $$;

revoke execute on function public.device_hash(text), public.device_stop(uuid, text), public.device_check(uuid, uuid), public.first_name_check(), public.ban_signs_out(), public.device_sign_out(uuid) from public, anon, authenticated;
do $$ declare f text; begin
  foreach f in array array['hello(uuid, jsonb)', 'device_appeal(text)', 'owner_devices(text, text, integer)', 'owner_device(uuid)', 'owner_device_act(uuid, text, text, integer)', 'owner_ban_devices(uuid, text, integer)', 'owner_device_rules(jsonb)'] loop
    execute 'revoke execute on function public.' || f || ' from public, anon'; execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;

select public.ship_update('2027-01-device-safety', $u${"title": "Fairer and safer ARCADIUM", "summary": "Bans are harder to get around, and a mistake is easier to report.", "kind": "small", "cats": ["security", "improvements"],
  "body": [
    {"cat": "security", "title": "Safety", "items": [{"t": "Bans that hold", "d": "It is much harder for a banned player to come back with a new account.", "star": true}, {"t": "Sharing a computer is fine", "d": "Brothers, sisters and friends who already play on the same computer are not punished for someone else."}]},
    {"cat": "improvements", "title": "Better", "items": [{"t": "Tell us about a mistake", "d": "If a browser is stopped by mistake, you can write to the owner from that window."}, {"t": "What we keep", "d": "Report, Guidelines now explains what ARCADIUM remembers about a browser, and for how long."}]}
  ]}$u$, true);
