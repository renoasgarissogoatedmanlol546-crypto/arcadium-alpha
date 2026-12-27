-- Update History: the owner writes updates in the dashboard, players read them. Nobody reads or writes the tables directly.
-- An update is out when it is live, not archived and its date has come. So a scheduled one opens by itself, and never early.
create table public.updates (
  id uuid primary key, rev integer not null default 1,
  title text not null default '' check (char_length(title) <= 90), version text not null default '' check (version ~ '^([A-Za-z0-9][A-Za-z0-9 ._+-]{0,23})?$'),
  kind text not null default 'normal' check (kind in ('small', 'normal', 'major')),
  cats text[] not null default '{}' check (cats <@ array['content', 'games', 'gameplay', 'cosmetics', 'features', 'improvements', 'fixes', 'performance', 'security', 'announcements', 'maintenance']),
  summary text not null default '' check (char_length(summary) <= 240), intro text not null default '' check (char_length(intro) <= 3000),
  body jsonb not null default '[]' check (jsonb_typeof(body) = 'array' and pg_column_size(body) < 600000), banner uuid,
  state text not null default 'draft' check (state in ('draft', 'live')), archived boolean not null default false, publish_at timestamptz,
  say text not null default '' check (char_length(say) <= 140), note boolean not null default false, badge boolean not null default false, home boolean not null default false,
  wave integer not null default 0,             -- counts publications, so each one is told once
  told_at timestamptz,                         -- when players first could read this publication
  made_at timestamptz not null default now(), changed_at timestamptz not null default now(),
  check (state = 'draft' or (publish_at is not null and title <> '' and version <> '' and summary <> ''))
);
create unique index updates_version on public.updates (lower(version)) where state = 'live' and not archived;
create index updates_out on public.updates (publish_at desc) where state = 'live' and not archived;
-- shortcut: pictures are kept in the database, up to 120 MB in total. Move them to Supabase Storage when that is not enough.
create table public.update_pictures (id uuid primary key default gen_random_uuid(), update_id uuid not null references public.updates (id) on delete cascade, mime text not null, body bytea not null, small bytea not null, at timestamptz not null default now());
create index update_pictures_of on public.update_pictures (update_id);
alter table public.updates enable row level security; alter table public.update_pictures enable row level security;
revoke all on public.updates, public.update_pictures from anon, authenticated;
insert into public.systems (id, name, area, about) values ('updates', 'Update History', 'News', 'Players cannot open it, and the highlight on the home page is hidden. You can still write updates.');

create function public.update_out(u public.updates) returns boolean language sql stable set search_path = '' as $$ select u.state = 'live' and not u.archived and u.publish_at <= now() $$;
create function public.update_card(u public.updates) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', u.id, 'title', u.title, 'version', u.version, 'kind', u.kind, 'cats', to_jsonb(u.cats), 'summary', u.summary, 'at', u.publish_at, 'banner', u.banner,
    'n', (select coalesce(sum(jsonb_array_length(s -> 'items')), 0) from jsonb_array_elements(u.body) s))
$$;
-- Text without control characters. Line breaks stay where they make sense.
create function public.plain(t text, lines boolean default false) returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(case when lines then replace(coalesce(t, ''), E'\r', '') else coalesce(t, '') end, case when lines then '[\x01-\x09\x0b-\x1f\x7f]+' else '[[:cntrl:]]+' end, ' ', 'g'))
$$;
-- Builds the sections again from the parts that are known. Everything else is dropped, and every picture must belong to this update.
create function public.update_body(u uuid, body jsonb) returns jsonb language plpgsql stable set search_path = '' as $$
declare s jsonb; x jsonb; r jsonb := '[]'; items jsonb; pics jsonb;
begin
  if body is null then return r; end if;
  if jsonb_typeof(body) <> 'array' then raise exception 'odd update' using errcode = 'P0001'; end if;
  for s in select * from jsonb_array_elements(body) loop
    if jsonb_typeof(s) <> 'object' or jsonb_typeof(coalesce(s -> 'items', '[]')) <> 'array' or jsonb_typeof(coalesce(s -> 'pics', '[]')) <> 'array' then raise exception 'odd update' using errcode = 'P0001'; end if;
    items := '[]'; pics := '[]';
    for x in select * from jsonb_array_elements(coalesce(s -> 'items', '[]')) loop
      if char_length(x ->> 't') > 160 or char_length(x ->> 'd') > 800 then raise exception 'too much text' using errcode = 'P0001'; end if;
      if public.plain(x ->> 't') <> '' then items := items || jsonb_build_array(jsonb_build_object('t', public.plain(x ->> 't'), 'd', public.plain(x ->> 'd', true), 'star', coalesce(x -> 'star' = 'true', false))); end if;
    end loop;
    for x in select * from jsonb_array_elements(coalesce(s -> 'pics', '[]')) loop
      if not exists (select 1 from public.update_pictures p where p.id::text = x ->> 'id' and p.update_id = u) then raise exception 'odd picture' using errcode = 'P0001'; end if;
      if char_length(x ->> 'alt') > 160 then raise exception 'too much text' using errcode = 'P0001'; end if;
      pics := pics || jsonb_build_array(jsonb_build_object('id', x ->> 'id', 'alt', public.plain(x ->> 'alt')));
    end loop;
    if char_length(s ->> 'title') > 100 or char_length(s ->> 'text') > 4000 then raise exception 'too much text' using errcode = 'P0001'; end if;
    if coalesce(s ->> 'cat', '') not in ('', 'content', 'games', 'gameplay', 'cosmetics', 'features', 'improvements', 'fixes', 'performance', 'security', 'announcements', 'maintenance') then raise exception 'odd update' using errcode = 'P0001'; end if;
    r := r || jsonb_build_array(jsonb_build_object('cat', coalesce(s ->> 'cat', ''), 'title', public.plain(s ->> 'title'), 'text', public.plain(s ->> 'text', true), 'items', items, 'pics', pics));
  end loop;
  return r;
end $$;

/* ---------- players ---------- */
create function public.updates_find(q text default '', cat text default '', since timestamptz default null, till timestamptz default null, oldest boolean default false, page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare w text := lower(left(trim(coalesce(q, '')), 80)); top public.updates; all_of boolean;
begin
  perform public.need_player(); perform public.need_on('updates');
  select * into top from public.updates u where public.update_out(u) order by u.publish_at desc, u.id limit 1;
  all_of := w = '' and coalesce(cat, '') = '' and since is null and till is null;     -- without a filter the newest stands on its own
  return (with o as (select u.* from public.updates u where public.update_out(u)),
    -- "v2.1" finds version 2.1 too
    f as (select u.* from o u where (w = '' or position(w in lower(u.title || E'\n' || u.summary || E'\n' || u.intro)) > 0 or position(regexp_replace(w, '^(version|v)[ .]*(?=[0-9])', '') in lower(u.version)) > 0)
      and (since is null or u.publish_at >= since) and (till is null or u.publish_at < till)),
    r as (select u.* from f u where (coalesce(cat, '') = '' or cat = any (u.cats)) and not (all_of and u.id = top.id))
    select jsonb_build_object('total', (select count(*) from r), 'all', (select count(*) from o), 'latest', case when top.id is not null then public.update_card(top) end,
      'cats', coalesce((select jsonb_object_agg(c.k, c.n) from (select k, count(*) n from f, unnest(f.cats) k group by k) c), '{}'),
      'years', coalesce((select jsonb_agg(y order by y desc) from (select distinct extract(year from publish_at at time zone 'UTC')::integer y from o) z), '[]'),
      'rows', coalesce((select jsonb_agg(public.update_card(t) order by case when oldest then t.publish_at end, t.publish_at desc, t.id) from (select * from r order by case when oldest then r.publish_at end, r.publish_at desc, r.id limit 12 offset greatest(coalesce(page, 0), 0) * 12) t), '[]')));
end $$;
create function public.update_read(item uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u public.updates;
begin
  perform public.need_player(); perform public.need_on('updates');
  select * into u from public.updates x where x.id = item and public.update_out(x);
  if u.id is null then raise exception 'no such update' using errcode = 'P0001'; end if;
  return public.update_card(u) || jsonb_build_object('intro', u.intro, 'body', u.body,
    'related', coalesce((select jsonb_agg(public.update_card(t)) from (select x.* from public.updates x where x.id <> u.id and public.update_out(x)
      order by (select count(*) from unnest(x.cats) k where k = any (u.cats)) desc, abs(extract(epoch from x.publish_at - u.publish_at)), x.id limit 3) t), '[]'));
end $$;
create function public.update_picture(item uuid, tiny boolean default false) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform public.need_player();
  select jsonb_build_object('mime', p.mime, 'data', translate(encode(case when tiny then p.small else p.body end, 'base64'), E'\n', '')) into r from public.update_pictures p join public.updates u on u.id = p.update_id
    where p.id = item and (public.is_owner() or (public.is_on('updates') and public.update_out(u) and (u.banner = p.id or u.body @> jsonb_build_array(jsonb_build_object('pics', jsonb_build_array(jsonb_build_object('id', p.id)))))));
  if r is null then raise exception 'no such picture' using errcode = 'P0001'; end if;
  return r;
end $$;
-- Tells about updates whose time has come. told_at makes sure that happens once for each publication, whoever comes by first.
create function public.release_updates() returns void
language plpgsql set search_path = '' as $$
declare u public.updates; k text;
begin
  if not exists (select 1 from public.updates x where x.told_at is null and public.update_out(x)) then return; end if;
  for u in update public.updates x set told_at = now() where x.told_at is null and public.update_out(x) returning x.* loop
    if u.say = '' then continue; end if;
    k := to_char(now(), 'YYYYMMDDHH24MISSMS') || 'u' || left(u.id::text, 8);
    insert into public.docs (path, data) values ('announce/' || k, jsonb_build_object('id', k, 'text', u.say, 'at', floor(extract(epoch from now()) * 1000), 'update', u.id)) on conflict do nothing;
  end loop;
end $$;
-- What the page is told with every sign of life: the highlight for the home page, and what is new since this player joined.
create function public.updates_now(me uuid) returns jsonb
language plpgsql set search_path = '' as $$
begin
  perform public.release_updates();
  if not public.is_on('updates') then return '{"fresh": []}'; end if;
  return jsonb_build_object('home', (select public.update_card(x) from public.updates x where x.home and public.update_out(x) order by x.publish_at desc, x.id limit 1),
    'fresh', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'k', left(t.id::text, 8) || t.wave, 'title', t.title, 'version', t.version, 'kind', t.kind, 'note', t.note, 'badge', t.badge) order by t.told_at) from
      (select x.* from public.updates x where (x.note or x.badge) and public.update_out(x) and x.told_at > greatest(now() - interval '30 days', (select a.created_at from auth.users a where a.id = me)) order by x.told_at desc limit 8) t), '[]'));
end $$;
do $$ declare f text := pg_get_functiondef('public.beat(text)'::regprocedure); begin
  if position('''state'', ''active'', ''now'', now(),' in f) = 0 then raise exception 'beat has changed'; end if;
  execute replace(f, '''state'', ''active'', ''now'', now(),', '''state'', ''active'', ''now'', now(), ''updates'', public.updates_now(me),');
end $$;

/* ---------- the owner ---------- */
create function public.owner_updates() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return coalesce((select jsonb_agg(public.update_card(u) || jsonb_build_object('state', case when u.archived then 'archived' when u.state = 'draft' then 'draft' when u.publish_at > now() then 'planned' else 'out' end, 'home', u.home, 'note', u.note, 'badge', u.badge, 'say', u.say, 'told_at', u.told_at, 'changed_at', u.changed_at)
    order by u.archived, u.state = 'live', coalesce(u.publish_at, u.changed_at) desc) from public.updates u), '[]');
end $$;
create function public.owner_update(item uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u public.updates;
begin
  perform public.need_owner(); select * into u from public.updates x where x.id = item; if u.id is null then raise exception 'no such update' using errcode = 'P0001'; end if;
  return to_jsonb(u) || jsonb_build_object('out', public.update_out(u), 'at', u.publish_at);
end $$;
-- Creates the update with the id the page chose, so sending the same one twice makes one. Nobody is told anything about a change.
create function public.owner_update_save(u jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare k uuid; was public.updates; pic uuid; r public.updates; seen integer; again text;
begin
  perform public.need_owner();
  begin k := (u ->> 'id')::uuid; pic := nullif(u ->> 'banner', '')::uuid; seen := coalesce((u ->> 'rev')::integer, 0); exception when others then raise exception 'odd update' using errcode = 'P0001'; end;
  if k is null then raise exception 'odd update' using errcode = 'P0001'; end if;
  insert into public.updates (id) values (k) on conflict do nothing;
  select * into was from public.updates x where x.id = k for update;
  if was.rev <> seen and not (seen = 0 and was.rev = 1) then raise exception 'changed elsewhere' using errcode = 'P0001'; end if;
  if pic is not null and not exists (select 1 from public.update_pictures p where p.id = pic and p.update_id = k) then raise exception 'odd picture' using errcode = 'P0001'; end if;
  if char_length(u ->> 'title') > 90 or char_length(u ->> 'summary') > 240 or char_length(u ->> 'intro') > 3000 then raise exception 'too much text' using errcode = 'P0001'; end if;
  if public.plain(u ->> 'version') !~ '^([A-Za-z0-9][A-Za-z0-9 ._+-]{0,23})?$' then raise exception 'odd version' using errcode = 'P0001'; end if;
  if was.state = 'live' and (public.plain(u ->> 'title') = '' or public.plain(u ->> 'version') = '' or public.plain(u ->> 'summary') = '') then raise exception 'needs text' using errcode = 'P0001'; end if;
  update public.updates x set rev = x.rev + 1, title = public.plain(u ->> 'title'), version = public.plain(u ->> 'version'), kind = coalesce(u ->> 'kind', 'normal'), cats = array(select c.k from jsonb_array_elements_text(coalesce(u -> 'cats', '[]')) with ordinality c(k, i) group by c.k order by min(c.i)),
    summary = public.plain(u ->> 'summary'), intro = public.plain(u ->> 'intro', true), body = public.update_body(k, u -> 'body'), banner = pic, changed_at = now(),
    publish_at = coalesce(nullif(u ->> 'at', '')::timestamptz, case when x.state = 'live' then x.publish_at end) where x.id = k returning * into r;
  -- Pictures that are no longer used. The hour protects one that was just sent and is not in the text yet.
  delete from public.update_pictures p where p.update_id = k and p.at < now() - interval '1 hour' and p.id is distinct from r.banner and not r.body @> jsonb_build_array(jsonb_build_object('pics', jsonb_build_array(jsonb_build_object('id', p.id))));
  if was.state = 'live' then perform public.owner_note('update changed', null, jsonb_build_object('title', r.title, 'version', r.version)); end if;
  return jsonb_build_object('id', k, 'rev', r.rev);
exception when unique_violation then raise exception 'version used' using errcode = 'P0001';
  when check_violation or invalid_text_representation or datetime_field_overflow or invalid_datetime_format then raise exception 'odd update' using errcode = 'P0001';
end $$;
create function public.owner_update_picture(item uuid, body text, small text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare b bytea; s bytea; kind text; r uuid;
begin
  perform public.need_owner();
  if not exists (select 1 from public.updates u where u.id = item) then raise exception 'no such update' using errcode = 'P0001'; end if;
  begin b := decode(body, 'base64'); s := decode(small, 'base64'); exception when others then raise exception 'odd picture' using errcode = 'P0001'; end;
  kind := case when substr(b, 1, 3) = '\xffd8ff' then 'image/jpeg' when substr(b, 1, 4) = '\x52494646' and substr(b, 9, 4) = '\x57454250' then 'image/webp' end;
  if kind is null or length(b) > 900000 or length(s) > 200000 or (kind = 'image/jpeg') <> (substr(s, 1, 3) = '\xffd8ff') or (kind = 'image/webp') <> (substr(s, 9, 4) = '\x57454250') then raise exception 'odd picture' using errcode = 'P0001'; end if;
  if (select coalesce(sum(length(p.body) + length(p.small)), 0) from public.update_pictures p) > 120000000 then raise exception 'no room for pictures' using errcode = 'P0001'; end if;
  insert into public.update_pictures (update_id, mime, body, small) values (item, kind, b, s) returning id into r; return r;
end $$;
-- Publishes now, or by itself at the date of the update. Which notices go with it is chosen here, for this publication only.
create function public.owner_update_publish(item uuid, seen integer, say text default '', note boolean default false, badge boolean default false, home boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u public.updates;
begin
  perform public.need_owner(); select * into u from public.updates x where x.id = item for update;
  if u.id is null then raise exception 'no such update' using errcode = 'P0001'; end if;
  if u.rev <> seen or u.state = 'live' or u.archived then raise exception 'changed elsewhere' using errcode = 'P0001'; end if;
  if u.title = '' or u.version = '' or u.summary = '' or cardinality(u.cats) = 0 then raise exception 'needs text' using errcode = 'P0001'; end if;
  if char_length(trim(coalesce(say, ''))) > 140 then raise exception 'odd message' using errcode = 'P0001'; end if;
  update public.updates x set state = 'live', publish_at = coalesce(x.publish_at, now()), rev = x.rev + 1, wave = x.wave + 1, told_at = null, changed_at = now(), say = public.plain(owner_update_publish.say), note = coalesce(owner_update_publish.note, false), badge = coalesce(owner_update_publish.badge, false), home = coalesce(owner_update_publish.home, false) where x.id = item returning * into u;
  perform public.release_updates(); perform public.owner_note('update published', null, jsonb_build_object('title', u.title, 'version', u.version, 'from', u.publish_at));
  return jsonb_build_object('rev', u.rev, 'at', u.publish_at, 'out', public.update_out(u));
exception when unique_violation then raise exception 'version used' using errcode = 'P0001';
end $$;
create function public.owner_update_do(item uuid, act text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u public.updates; was_out boolean;
begin
  perform public.need_owner(); select * into u from public.updates x where x.id = item for update;
  if u.id is null then raise exception 'no such update' using errcode = 'P0001'; end if;
  was_out := public.update_out(u);
  if act = 'unpublish' and u.state = 'live' and not u.archived then update public.updates x set state = 'draft', home = false, rev = x.rev + 1, changed_at = now() where x.id = item;
  elsif act = 'archive' and not u.archived then update public.updates x set archived = true, home = false, state = case when was_out then x.state else 'draft' end, rev = x.rev + 1, changed_at = now() where x.id = item;     -- a planned one must not open the day it is restored
  elsif act = 'restore' and u.archived then update public.updates x set archived = false, rev = x.rev + 1, changed_at = now() where x.id = item;
  elsif act in ('home_on', 'home_off') and u.state = 'live' and not u.archived then update public.updates x set home = act = 'home_on' where x.id = item; return true;
  elsif act = 'delete' then delete from public.updates x where x.id = item;
  else raise exception 'odd action' using errcode = 'P0001'; end if;
  -- An announcement must not lead to something that is gone.
  if act <> 'restore' then delete from public.docs d where d.parent = 'announce' and d.data ->> 'update' = item::text; end if;
  perform public.owner_note('update ' || case act when 'delete' then 'deleted' when 'archive' then 'archived' when 'restore' then 'restored' else 'unpublished' end, null, jsonb_build_object('title', u.title, 'version', u.version)); return true;
exception when unique_violation then raise exception 'version used' using errcode = 'P0001';
end $$;
do $$ declare f text; n text; begin
  for f, n in select p.oid::regprocedure::text, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('update_out', 'update_card', 'plain', 'update_body', 'updates_find', 'update_read', 'update_picture', 'release_updates', 'updates_now', 'owner_updates', 'owner_update', 'owner_update_save', 'owner_update_picture', 'owner_update_publish', 'owner_update_do') loop
    execute 'revoke execute on function ' || f || ' from public, anon, authenticated';
    if n in ('updates_find', 'update_read', 'update_picture') or n like 'owner\_%' then execute 'grant execute on function ' || f || ' to authenticated'; end if;
  end loop;
end $$;
