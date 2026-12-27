-- Moderation: evidence, AI reviews, one list of punishments, moderators with permissions, appeals and ban evasion. See SOCIAL.md.
-- Every function starts with need_player(), need_member(), need_mod() or need_owner(), so nothing here trusts the page.

/* ---------- reports get more states, evidence and a snapshot ---------- */
alter table public.reports drop constraint reports_state_check, drop constraint reports_reason_check;
update public.reports set state = case state when 'open' then 'submitted' when 'resolved' then 'closed' else 'no_violation' end;
alter table public.reports alter column state set default 'submitted',
  add constraint reports_state_check check (state in ('submitted', 'reviewing', 'ai_reviewed', 'await_mod', 'await_owner', 'action', 'no_violation', 'no_evidence', 'closed')),
  add constraint reports_reason_check check (reason in ('harassment', 'bullying', 'hate', 'threats', 'name', 'profile', 'look', 'cheating', 'exploit', 'scam', 'posing', 'spam', 'private', 'other')),
  add column high boolean not null default false, add column flags text[] not null default '{}', add column context jsonb not null default '{}', add column nofile text not null default '',
  add column extra jsonb not null default '[]', add column need text not null default '', add column assigned uuid, add column claimed_at timestamptz, add column closed_by uuid, add column changed_at timestamptz not null default now();
create index reports_target on public.reports (target, at desc);
create index reports_assigned on public.reports (assigned) where closed_at is null;
-- What was sent stays as it was sent. Later additions go to extra and report_files.
create function public.keep_report() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.id, new.at, new.target, new.reason, new.detail, new.context, new.nofile, new.place) is distinct from (old.id, old.at, old.target, old.reason, old.detail, old.context, old.nofile, old.place)
    or new.evidence is distinct from old.evidence or new.room is distinct from old.room or (new.reporter is not null and new.reporter is distinct from old.reporter) then raise exception 'a report cannot be changed' using errcode = '42501'; end if;
  return new;
end $$;
create trigger keep_report before update on public.reports for each row execute function public.keep_report();

/* ---------- punishments: one list, and player_status is worked out from it ---------- */
create table public.penalties (
  id uuid primary key default gen_random_uuid(), player uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('warning', 'mute', 'restrict', 'rename', 'suspend', 'ban', 'hold')),   -- hold: a new guest on the device of a barred account, until someone looked at it
  reason text not null, report uuid references public.reports (id) on delete set null, source uuid references public.penalties (id) on delete cascade,
  by_id uuid, by_role text not null check (by_role in ('owner', 'moderator', 'ai', 'system')), at timestamptz not null default now(), until timestamptz,
  ended_at timestamptz, ended_by uuid, end_reason text not null default ''
);
create index penalties_player on public.penalties (player, at desc);
create index penalties_active on public.penalties (kind, at desc) where ended_at is null;
create index penalties_by on public.penalties (by_id, at desc);
alter table public.player_status add column mute_until timestamptz, add column restrict_until timestamptz;
insert into public.penalties (player, kind, reason, by_role, at, until) select p.player_id, case p.state when 'banned' then 'ban' else 'suspend' end, p.reason, 'owner', p.updated_at, p.until from public.player_status p where p.state <> 'active';
insert into public.penalties (player, kind, reason, by_role, at) select l.target, 'warning', coalesce(l.detail ->> 'reason', ''), 'owner', l.at from public.owner_log l join auth.users u on u.id = l.target where l.action = 'warn';

-- The history of everything. It can only grow.
create table public.mod_log (
  id bigint generated always as identity primary key, at timestamptz not null default now(), actor uuid, role text not null, action text not null,
  report uuid, appeal uuid, target uuid, note text not null default '', was jsonb, became jsonb
);
create index mod_log_report on public.mod_log (report, id);
create index mod_log_actor on public.mod_log (actor, id desc);
create index mod_log_target on public.mod_log (target, id desc);
create function public.log_is_final() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'the moderation log is final' using errcode = '42501'; end $$;
create trigger log_is_final before update or delete on public.mod_log for each row execute function public.log_is_final();
create trigger log_is_kept before truncate on public.mod_log for each statement execute function public.log_is_final();
create function public.mod_note(actor uuid, role text, action text, report uuid default null, target uuid default null, note text default '', was jsonb default null, became jsonb default null, appeal uuid default null) returns void
language sql set search_path = '' as $$ insert into public.mod_log (actor, role, action, report, target, note, was, became, appeal) values (actor, role, action, report, target, left(coalesce(note, ''), 1000), was, became, appeal) $$;

create function public.bar_of(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((select jsonb_strip_nulls(jsonb_build_object('state', public.standing(who), 'until', case when public.standing(who) <> 'active' then p.until end, 'mute_until', case when p.mute_until > now() then p.mute_until end, 'restrict_until', case when p.restrict_until > now() then p.restrict_until end))
    from public.player_status p where p.player_id = who), '{"state": "active"}')
$$;
create function public.apply_status(who uuid) returns void
language plpgsql set search_path = '' as $$
declare b public.penalties; mu timestamptz; re timestamptz;
begin
  -- The strongest one counts: a ban, then the suspension that lasts longest.
  select * into b from public.penalties p where p.player = who and p.ended_at is null and p.kind in ('suspend', 'ban', 'hold') and (p.until is null or p.until > now()) order by p.kind = 'ban' desc, p.until desc nulls first limit 1;
  select max(p.until) filter (where p.kind = 'mute'), max(p.until) filter (where p.kind = 'restrict') into mu, re from public.penalties p where p.player = who and p.ended_at is null;
  insert into public.player_status as s (player_id, state, until, reason, mute_until, restrict_until) values (who, case when b.id is null then 'active' when b.kind = 'ban' then 'banned' else 'suspended' end, b.until, coalesce(b.reason, ''), mu, re)
    on conflict (player_id) do update set state = excluded.state, until = excluded.until, reason = excluded.reason, mute_until = excluded.mute_until, restrict_until = excluded.restrict_until, updated_at = now();
end $$;

-- The only place that punishes. Whoever calls it has checked who asks.
create function public.punish(who uuid, kind text, hours numeric, why text, report uuid, actor uuid, role text, sign_out boolean default false, source uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare was jsonb; pid uuid; ends timestamptz := case when kind in ('mute', 'restrict', 'suspend') or (kind = 'hold' and hours is not null) then now() + hours * interval '1 hour' end;
begin
  why := left(trim(coalesce(why, '')), 300);
  if who = actor or exists (select 1 from public.site_owner o where o.user_id = who) then raise exception 'that is you' using errcode = 'P0001'; end if;
  if why = '' then raise exception 'say why' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  if kind in ('mute', 'restrict', 'suspend') and (hours is null or hours <= 0 or hours > 87600) then raise exception 'odd date' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text, 72050));
  was := public.bar_of(who);
  insert into public.penalties (player, kind, reason, report, by_id, by_role, until, source) values (who, punish.kind, why, punish.report, actor, role, ends, punish.source) returning id into pid;
  if kind = 'rename' then
    update public.profiles p set username = null, bio = '' where p.id = who;
    update public.docs d set data = d.data || jsonb_build_object('name', public.first_name(who)) || case when d.parent = 'saves' then public.save_at(d.data) else '{}'::jsonb end where d.path in ('saves/' || who, 'players/' || who);
    perform public.free_names(who, public.name_of(who), null);
  elsif kind <> 'warning' then perform public.apply_status(who); end if;
  if kind in ('suspend', 'ban', 'hold') then
    delete from public.docs d where d.path = 'players/' || who;      -- off the leaderboard
    update public.trades t set state = 'cancelled' where who in (t.a, t.b) and t.state in ('asked', 'open');
    -- A guest has no password to come back with, so a guest would lose the way to appeal.
    if sign_out then delete from auth.sessions s where s.user_id = who and exists (select 1 from auth.users u where u.id = who and u.email_confirmed_at is not null); end if;
  end if;
  perform public.mod_note(actor, role, kind, punish.report, who, why, was, public.bar_of(who) || jsonb_build_object('penalty', pid, 'kind', kind, 'ends', ends));
  if role = 'owner' then perform public.owner_note(case kind when 'warning' then 'warn' when 'suspend' then 'suspended' when 'ban' then 'banned' else kind end, who, jsonb_build_object('until', ends, 'reason', why)); end if;
  perform public.tell(who, 'penalty', jsonb_build_object('id', pid, 'kind', kind, 'reason', why, 'until', ends, 'n', (select count(*) from public.penalties p where p.player = who and p.kind = 'warning' and p.ended_at is null)));
  return pid;
end $$;
create function public.lift(penalty uuid, why text, actor uuid, role text) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.penalties; was jsonb; h record;
begin
  select * into p from public.penalties q where q.id = penalty for update;
  if p.id is null then raise exception 'no such penalty' using errcode = 'P0001'; end if;
  if p.ended_at is not null then raise exception 'already lifted' using errcode = 'P0001'; end if;
  was := public.bar_of(p.player);
  update public.penalties q set ended_at = now(), ended_by = actor, end_reason = left(coalesce(why, ''), 300) where q.id = penalty;
  if p.kind not in ('warning', 'rename') then perform public.apply_status(p.player); end if;
  perform public.mod_note(actor, role, 'lift ' || p.kind, p.report, p.player, why, was, public.bar_of(p.player) || jsonb_build_object('penalty', p.id));
  if role = 'owner' and p.kind in ('suspend', 'ban') then perform public.owner_note('active', p.player, jsonb_build_object('reason', why)); end if;
  perform public.tell(p.player, 'lifted', jsonb_build_object('kind', p.kind));
  for h in select q.id from public.penalties q where q.source = p.id and q.ended_at is null loop perform public.lift(h.id, 'The other account may play again.', actor, role); end loop;
end $$;

-- The buttons the owner already had now write to the same list.
create or replace function public.owner_status(who uuid, state text, until timestamptz, reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); p record;
begin
  if who = me then raise exception 'that is you' using errcode = 'P0001'; end if;
  if state = 'suspended' and (until is null or until <= now()) then raise exception 'odd date' using errcode = 'P0001'; end if;
  if state = 'active' then for p in select q.id from public.penalties q where q.player = who and q.kind in ('suspend', 'ban', 'hold') and q.ended_at is null and (q.until is null or q.until > now()) loop perform public.lift(p.id, coalesce(nullif(trim(owner_status.reason), ''), 'Lifted by the owner'), me, 'owner'); end loop;
  else perform public.punish(who, case state when 'banned' then 'ban' else 'suspend' end, extract(epoch from until - now()) / 3600, coalesce(nullif(trim(reason), ''), 'Breaking the rules'), null, me, 'owner'); end if;
  return true;
end $$;
create or replace function public.owner_warn(who uuid, reason text) returns integer
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner();
begin
  perform public.punish(who, 'warning', null, reason, null, me, 'owner');
  return (select count(*) from public.penalties p where p.player = who and p.kind = 'warning' and p.ended_at is null);
end $$;
do $$ declare f text := pg_get_functiondef('public.owner_overview(integer)'::regprocedure); begin
  if position('r.state = ''open''' in f) = 0 then raise exception 'owner_overview has changed'; end if; execute replace(f, 'r.state = ''open''', 'r.closed_at is null');
end $$;
drop function public.owner_reports(text), public.owner_report(uuid, text, text);

-- Restrictions with an end. A restricted account can play alone, but not chat, trade, gift, ask for friends or join matches.
create or replace function public.need_player(perm text default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid(); sid text := auth.jwt() ->> 'session_id';
begin
  if who is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if sid is not null and not exists (select 1 from auth.sessions s where s.id::text = sid) then raise exception 'signed out' using errcode = '42501'; end if;
  if public.standing(who) <> 'active' then raise exception 'account suspended' using errcode = '42501'; end if;
  if perm is not null and exists (select 1 from public.player_status p where p.player_id = who and (p.restrict_until > now() or not case perm when 'chat' then p.can_chat and coalesce(p.mute_until <= now(), true) when 'trade' then p.can_trade when 'gift' then p.can_gift else true end))
    then raise exception 'not allowed for you' using errcode = '42501'; end if;
  return who;
end $$;
create function public.guard_company() returns trigger
language plpgsql security definer set search_path = '' as $$ begin perform public.need_player('company'); return new; end $$;
create trigger guard_company before insert or update on public.docs for each row when (current_user in ('authenticated', 'anon') and new.path like 'matches/%') execute function public.guard_company();
create function public.guard_asking() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.state = 'pending' and exists (select 1 from public.player_status p where p.player_id = new.asked_by and p.restrict_until > now()) then raise exception 'not allowed for you' using errcode = '42501'; end if;
  return new;
end $$;
create trigger guard_asking before insert on public.friendships for each row execute function public.guard_asking();
-- Signed in, but maybe suspended or banned: only for reading one's own record and for appeals.
create function public.need_member() returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid(); sid text := auth.jwt() ->> 'session_id';
begin
  if who is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if sid is not null and not exists (select 1 from auth.sessions s where s.id::text = sid) then raise exception 'signed out' using errcode = '42501'; end if;
  return who;
end $$;

/* ---------- moderators ---------- */
create table public.mod_levels (level text primary key, title text not null, n smallint not null, perms text[] not null);
insert into public.mod_levels values
  ('junior', 'Junior Moderator', 1, '{review,warn,note,escalate}'),
  ('moderator', 'Moderator', 2, '{review,claim,warn,note,escalate,mute,rename,resolve}'),
  ('senior', 'Senior Moderator', 3, '{review,claim,warn,note,escalate,mute,rename,resolve,restrict,high,suspend,peers,appeals}');
-- perms: null follows the level. Otherwise it is this moderator's own list.
create table public.moderators (
  player_id uuid primary key references auth.users (id) on delete cascade, level text not null references public.mod_levels (level), perms text[],
  state text not null default 'active' check (state in ('active', 'paused', 'revoked')), appointed_at timestamptz not null default now(), changed_at timestamptz not null default now()
);
create table public.mod_rules (
  one boolean primary key default true check (one), ai_on boolean not null default true, ai_auto text[] not null default '{no_violation,no_evidence}' check (ai_auto <@ '{no_violation,no_evidence,warning}'),
  ai_min numeric not null default .9 check (ai_min between .5 and 1), ai_daily integer not null default 50 check (ai_daily between 0 and 1000),
  mute_hours integer not null default 72 check (mute_hours between 1 and 720), restrict_hours integer not null default 72 check (restrict_hours between 1 and 720), suspend_hours integer not null default 168 check (suspend_hours between 1 and 720)
);
insert into public.mod_rules default values;
create function public.all_perms() returns text[] language sql immutable set search_path = '' as $$ select '{review,claim,high,warn,mute,restrict,rename,suspend,ban,resolve,note,escalate,peers,appeals}'::text[] $$;
create function public.mod_perms(who uuid) returns text[]
language sql stable security definer set search_path = '' as $$
  select case when exists (select 1 from public.site_owner o where o.user_id = who) then public.all_perms()
    else coalesce((select coalesce(m.perms, l.perms) from public.moderators m join public.mod_levels l on l.level = m.level where m.player_id = who and m.state = 'active'), '{}') end
$$;
-- Looked up on every request, so a revoked moderator is out at once, on every open session.
create function public.need_mod(perm text default 'review') returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  if not perm = any (public.mod_perms(me)) then raise exception 'not allowed' using errcode = '42501'; end if;
  return me;
end $$;
-- May this person open this report? Never one about themselves, one they sent, or one about the owner or another moderator.
create function public.mod_can(me uuid, r public.reports) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_owner() or ('review' = any (public.mod_perms(me)) and me <> r.target and me is distinct from r.reporter
    and not exists (select 1 from public.site_owner o where o.user_id = r.target) and not exists (select 1 from public.moderators m where m.player_id = r.target and m.state <> 'revoked')
    and (not r.high or 'high' = any (public.mod_perms(me)))
    and case when r.closed_at is not null then r.closed_by = me or 'peers' = any (public.mod_perms(me)) when r.state = 'await_owner' then false else r.assigned = me or (r.assigned is null and 'claim' = any (public.mod_perms(me))) end), false)   -- null must mean no
$$;
create function public.mod_set(who uuid, level text, perms text[] default null, state text default 'active') returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); had jsonb; r record;
begin
  if who = me then raise exception 'that is you' using errcode = 'P0001'; end if;
  if not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  if state not in ('active', 'paused', 'revoked') or not exists (select 1 from public.mod_levels l where l.level = mod_set.level) or not coalesce(perms, '{}') <@ public.all_perms() then raise exception 'odd role' using errcode = 'P0001'; end if;
  if state = 'active' and public.standing(who) <> 'active' then raise exception 'account barred' using errcode = 'P0001'; end if;
  select to_jsonb(m) - 'player_id' into had from public.moderators m where m.player_id = who for update;
  insert into public.moderators as m (player_id, level, perms, state) values (who, mod_set.level, mod_set.perms, mod_set.state)
    on conflict (player_id) do update set level = excluded.level, perms = excluded.perms, state = excluded.state, changed_at = now(), appointed_at = case when m.state = 'revoked' and excluded.state = 'active' then now() else m.appointed_at end;
  if state <> 'active' then   -- their open cases go back to the others
    for r in update public.reports q set assigned = null, claimed_at = null, state = case when q.state = 'reviewing' then 'await_mod' else q.state end where q.assigned = who and q.closed_at is null returning q.id, q.target loop perform public.mod_note(me, 'owner', 'release', r.id, r.target, 'The moderator is no longer active.'); end loop;
    update public.appeals a set assigned = null where a.assigned = who and a.closed_at is null;
  end if;
  perform public.mod_note(me, 'owner', case when had is null or (had ->> 'state' = 'revoked' and state = 'active') then 'appoint' when state = 'revoked' then 'revoke' when state = 'paused' then 'pause' when had ->> 'state' = 'paused' then 'restore' else 'change role' end, null, who, '', had, jsonb_build_object('level', level, 'perms', perms, 'state', state));
  perform public.tell(who, 'role', jsonb_build_object('state', state, 'title', (select l.title from public.mod_levels l where l.level = mod_set.level), 'had', had ->> 'state'));
  return true;
end $$;
create function public.mod_level_save(level text, perms text[]) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); had text[];
begin
  select l.perms into had from public.mod_levels l where l.level = mod_level_save.level for update;
  if had is null or perms is null or not perms <@ public.all_perms() then raise exception 'odd role' using errcode = 'P0001'; end if;
  update public.mod_levels l set perms = mod_level_save.perms where l.level = mod_level_save.level;
  perform public.mod_note(me, 'owner', 'change level', null, null, level, to_jsonb(had), to_jsonb(perms));
  return true;
end $$;
create function public.mod_rules_save(j jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); had jsonb; r public.mod_rules;
begin
  select to_jsonb(m) into had from public.mod_rules m for update;
  begin
    r := jsonb_populate_record(null::public.mod_rules, had || j || '{"one": true}');
    update public.mod_rules m set ai_on = r.ai_on, ai_auto = r.ai_auto, ai_min = r.ai_min, ai_daily = r.ai_daily, mute_hours = r.mute_hours, restrict_hours = r.restrict_hours, suspend_hours = r.suspend_hours where m.one;
  exception when others then raise exception 'odd amount' using errcode = 'P0001'; end;
  perform public.mod_note(me, 'owner', 'change rules', null, null, '', had, to_jsonb(r));
  return true;
end $$;

/* ---------- appeals ---------- */
create table public.appeals (
  id uuid primary key default gen_random_uuid(), penalty uuid not null unique references public.penalties (id) on delete cascade, player uuid not null references auth.users (id) on delete cascade,
  at timestamptz not null default now(), words text not null, extra jsonb not null default '[]',
  state text not null default 'submitted' check (state in ('submitted', 'reviewing', 'more', 'accepted', 'rejected', 'closed')),
  need text not null default '', answer text not null default '', assigned uuid, closed_at timestamptz, closed_by uuid
);
create index appeals_state on public.appeals (state, at desc);
create index appeals_player on public.appeals (player);

/* ---------- pictures ---------- */
-- shortcut: pictures are kept in the database, up to 150 MB in total. Move them to Supabase Storage when that is not enough.
create table public.report_files (
  id uuid primary key default gen_random_uuid(), report uuid references public.reports (id) on delete cascade, appeal uuid references public.appeals (id) on delete cascade,
  by_id uuid, at timestamptz not null default now(), mime text not null, size integer not null, sha256 text not null, body bytea not null, check (num_nonnulls(report, appeal) = 1)
);
create index report_files_report on public.report_files (report);
create index report_files_appeal on public.report_files (appeal);
create function public.keep_file() returns trigger language plpgsql set search_path = '' as $$ begin raise exception 'evidence cannot be changed' using errcode = '42501'; end $$;
create trigger keep_file before update on public.report_files for each row execute function public.keep_file();
create function public.save_files(files jsonb, me uuid, report uuid, appeal uuid) returns integer
language plpgsql set search_path = '' as $$
declare f jsonb; b bytea; kind text; had integer;
begin
  if files is null or files = '[]' then return 0; end if;
  select count(*) into had from public.report_files q where q.report = save_files.report or q.appeal = save_files.appeal;
  if jsonb_typeof(files) <> 'array' or jsonb_array_length(files) > 3 or had + jsonb_array_length(files) > 6 then raise exception 'too many pictures' using errcode = 'P0001'; end if;
  if (select coalesce(sum(q.size), 0) from public.report_files q) > 150000000 then raise exception 'no room for pictures' using errcode = 'P0001'; end if;
  for f in select x from jsonb_array_elements(files) x loop
    begin b := decode(f #>> '{}', 'base64'); exception when others then raise exception 'odd picture' using errcode = 'P0001'; end;
    kind := case when substr(b, 1, 3) = '\xffd8ff' then 'image/jpeg' when substr(b, 1, 8) = '\x89504e470d0a1a0a' then 'image/png' when substr(b, 1, 4) = '\x52494646' and substr(b, 9, 4) = '\x57454250' then 'image/webp' end;
    if kind is null or length(b) > 900000 then raise exception 'odd picture' using errcode = 'P0001'; end if;
    insert into public.report_files (report, appeal, by_id, mime, size, sha256, body) values (save_files.report, save_files.appeal, me, kind, length(b), encode(sha256(b), 'hex'), b);
  end loop;
  return jsonb_array_length(files);
end $$;
create function public.files_of(report uuid, appeal uuid) returns jsonb
language sql stable set search_path = '' as $$ select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'at', f.at, 'mime', f.mime, 'size', f.size, 'sha256', f.sha256) order by f.at, f.id), '[]') from public.report_files f where f.report = files_of.report or f.appeal = files_of.appeal $$;

/* ---------- sending a report ---------- */
drop function public.report_player(uuid, text, text, uuid, text, text);
create function public.report_player(who uuid, reason text, detail text, message uuid default null, place text default '', room text default null, files jsonb default '[]', nofile text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); proof text; said text; spot text := coalesce(report_player.place, ''); marks text[] := '{}'; crowd uuid[]; rid uuid; s jsonb; words text := left(trim(coalesce(nofile, '')), 400);
begin
  if who = me or not exists (select 1 from public.profiles p where p.id = who) then raise exception 'no such player' using errcode = 'P0001'; end if;
  if reason = 'other' and char_length(trim(coalesce(detail, ''))) < 10 then raise exception 'say more' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text, 72041));
  if (select count(*) from public.reports r where r.reporter = me and r.at > now() - interval '1 day') >= 10 or exists (select 1 from public.reports r where r.reporter = me and r.target = who and r.closed_at is null and r.at > now() - interval '10 minutes')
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
  if reason in ('harassment', 'bullying', 'hate', 'threats', 'name', 'profile', 'look', 'cheating', 'exploit') and proof is null and coalesce(files, '[]') = '[]' and char_length(words) < 10 then raise exception 'need evidence' using errcode = 'P0001'; end if;
  -- Hints for the reviewer. They are never proof of guilt and never decide anything.
  if exists (select 1 from public.reports r where r.reporter = me and r.target = who and r.reason = report_player.reason and r.at > now() - interval '7 days') then marks := marks || 'repeat'::text; end if;
  select array_agg(distinct r.reporter) || me into crowd from public.reports r where r.target = who and r.reporter <> me and r.at > now() - interval '1 day';
  if cardinality(crowd) >= 3 then
    marks := marks || 'many'::text;
    if (select count(*) from public.friendships f where f.state = 'friends' and f.a = any (crowd) and f.b = any (crowd)) >= 2 or exists (select 1 from public.devices d where d.player = any (crowd) group by d.device having count(distinct d.player) > 1) then marks := marks || 'linked'::text; end if;
  end if;
  s := public.save_of(who);
  insert into public.reports (reporter, target, reason, detail, evidence, place, room, nofile, high, flags, context) values (me, who, reason, left(trim(coalesce(detail, '')), 1000), proof, spot, report_player.room, words, reason = 'threats', marks,
    (select jsonb_build_object('name', public.name_of(who), 'username', p.username, 'bio', p.bio, 'title', left(coalesce(s ->> 'title', ''), 40), 'level', public.level_of(public.num(s -> 'xp')), 'wear', coalesce(s -> 'wear', '{}')) from public.profiles p where p.id = who)
    || case when reason in ('cheating', 'exploit') then jsonb_build_object('runs', coalesce((select jsonb_agg(jsonb_build_object('game', g.game, 'score', g.score, 'seconds', round(extract(epoch from g.finished_at - g.started_at)), 'at', g.finished_at) order by g.finished_at desc)
        from (select * from public.game_runs q where q.player_id = who and q.finished_at is not null order by q.finished_at desc limit 10) g), '[]')) else '{}'::jsonb end) returning id into rid;
  perform public.save_files(files, me, rid, null);
  perform public.mod_note(me, 'player', 'report', rid, who, reason);
  return rid;
end $$;
create function public.report_more(report uuid, words text, files jsonb default '[]') returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); r public.reports; n integer;
begin
  select * into r from public.reports q where q.id = report and q.reporter = me for update;
  if r.id is null or r.need = '' or r.closed_at is not null then raise exception 'no such report' using errcode = 'P0001'; end if;
  n := public.save_files(files, me, r.id, null); words := left(trim(coalesce(words, '')), 1000);
  if n = 0 and char_length(words) < 10 then raise exception 'say more' using errcode = 'P0001'; end if;
  update public.reports q set extra = q.extra || jsonb_build_array(jsonb_build_object('at', now(), 'asked', q.need, 'text', words, 'files', n)), need = '', changed_at = now() where q.id = r.id;
  perform public.mod_note(me, 'player', 'more evidence', r.id, r.target, words);
  return true;
end $$;
-- The Report page: who you met in matches lately, and what became of your reports. It never says how a player was punished.
create or replace function public.report_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object(
    'left', greatest(0, 10 - (select count(*) from public.reports r where r.reporter = me and r.at > now() - interval '1 day')),
    'met', coalesce((select jsonb_agg(public.card(me, x.player_id, false) || jsonb_build_object('room', x.room, 'met', x.at) order by x.at desc) from (
      select * from (select distinct on (t.player_id) t.player_id, t.room, least(t.at, s.at) at from public.match_seats s join public.match_seats t on t.room = s.room and t.player_id <> me
        where s.player_id = me and s.at > now() - interval '30 days' order by t.player_id, least(t.at, s.at) desc) y order by y.at desc limit 12) x), '[]'),
    'mine', coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.at, 'about', coalesce(r.context ->> 'name', public.name_of(r.target)), 'reason', r.reason, 'place', r.place, 'detail', r.detail, 'state', r.state, 'answer', r.answer, 'closed_at', r.closed_at, 'need', r.need,
        'files', (select count(*) from public.report_files f where f.report = r.id)) order by r.at desc)
      from (select * from public.reports q where q.reporter = me order by q.at desc limit 30) r), '[]'));
end $$;

/* ---------- one's own record, and appeals ---------- */
create function public.my_record() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_member();
begin
  return public.bar_of(me) || jsonb_build_object('guest', (select u.email_confirmed_at is null from auth.users u where u.id = me), 'penalties', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'reason', p.reason, 'at', p.at, 'until', p.until, 'ended_at', p.ended_at,
      'appeal', (select jsonb_build_object('id', a.id, 'at', a.at, 'state', a.state, 'need', a.need, 'answer', a.answer, 'words', a.words) from public.appeals a where a.penalty = p.id)) order by p.at desc) from (select * from public.penalties q where q.player = me order by q.at desc limit 50) p), '[]'));
end $$;
create function public.appeal_send(penalty uuid, words text, files jsonb default '[]') returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_member(); p public.penalties; aid uuid;
begin
  select * into p from public.penalties q where q.id = penalty and q.player = me for update; words := left(trim(coalesce(words, '')), 1500);
  if p.id is null then raise exception 'no such penalty' using errcode = 'P0001'; end if;
  if p.ended_at is not null or p.until < now() then raise exception 'already over' using errcode = 'P0001'; end if;
  if char_length(words) < 20 then raise exception 'say more about it' using errcode = 'P0001'; end if;
  if exists (select 1 from public.appeals a where a.penalty = p.id) then raise exception 'already appealed' using errcode = 'P0001'; end if;
  insert into public.appeals (penalty, player, words) values (p.id, me, words) returning id into aid;
  perform public.save_files(files, me, null, aid);
  perform public.mod_note(me, 'player', 'appeal', p.report, me, words, null, null, aid);
  return aid;
end $$;
create function public.appeal_more(appeal uuid, words text, files jsonb default '[]') returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_member(); a public.appeals; n integer;
begin
  select * into a from public.appeals q where q.id = appeal and q.player = me for update;
  if a.id is null or a.state <> 'more' then raise exception 'no such appeal' using errcode = 'P0001'; end if;
  n := public.save_files(files, me, null, a.id); words := left(trim(coalesce(words, '')), 1500);
  if n = 0 and char_length(words) < 10 then raise exception 'say more' using errcode = 'P0001'; end if;
  update public.appeals q set state = 'reviewing', extra = q.extra || jsonb_build_array(jsonb_build_object('at', now(), 'asked', q.need, 'text', appeal_more.words, 'files', n)), need = '' where q.id = a.id;
  perform public.mod_note(me, 'player', 'appeal answer', null, me, words, null, null, a.id);
  return true;
end $$;

/* ---------- ban evasion ---------- */
-- device: a random number the browser keeps. No fingerprint, and rows nobody used for 180 days are deleted.
create table public.devices (device uuid not null, player uuid not null references auth.users (id) on delete cascade, first_at timestamptz not null default now(), last_at timestamptz not null default now(), primary key (device, player));
create index devices_player on public.devices (player);
create table public.evasion_flags (
  id uuid primary key default gen_random_uuid(), at timestamptz not null default now(), player uuid not null references auth.users (id) on delete cascade, other uuid not null references auth.users (id) on delete cascade,
  signal text not null check (signal in ('device', 'network')), hold uuid references public.penalties (id) on delete set null, state text not null default 'open' check (state in ('open', 'same', 'different')), closed_at timestamptz, unique (player, other)
);
create index evasion_open on public.evasion_flags (at desc) where state = 'open';
create index evasion_other on public.evasion_flags (other);
-- Called before anything else when the page opens. A brand-new guest in the browser of a barred account waits for a review. Everyone else is only pointed out to the owner, because people share computers and networks.
create function public.hello(device uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_member(); src public.penalties; guest boolean; born timestamptz; h uuid; pl text;
begin
  if device is null or exists (select 1 from public.site_owner o where o.user_id = me) then return true; end if;
  delete from public.devices d where d.last_at < now() - interval '180 days';
  if (select count(*) from public.devices d where d.player = me) < 50 then insert into public.devices as d (device, player) values (hello.device, me) on conflict on constraint devices_pkey do update set last_at = now(); end if;
  select u.email_confirmed_at is null, u.created_at into guest, born from auth.users u where u.id = me;
  select p.* into src from public.devices d join public.penalties p on p.player = d.player where d.device = hello.device and d.player <> me and p.kind in ('suspend', 'ban') and p.ended_at is null and (p.until is null or p.until > now()) order by p.kind = 'ban' desc, p.until desc nulls first limit 1;
  if src.id is not null then
    if exists (select 1 from public.evasion_flags f where f.player = me and f.other = src.player) then return true; end if;
    if guest and born > src.at and public.standing(me) = 'active' then
      h := public.punish(me, 'hold', extract(epoch from src.until - now()) / 3600, 'An account that is suspended or banned was used in this browser. If that was not you, tell us below and we will look at it.', null, null, 'system', false, src.id);
    end if;
    insert into public.evasion_flags (player, other, signal, hold) values (me, src.player, 'device', h);
    return true;
  end if;
  if guest and born > now() - interval '1 day' then   -- weak: same kind of device and part of the network. It only makes a note.
    select public.place_of(s.ip) into pl from auth.sessions s where s.id::text = auth.jwt() ->> 'session_id';
    insert into public.evasion_flags (player, other, signal) select me, p.player, 'network' from public.penalties p join public.logins l on l.player_id = p.player join auth.sessions s on s.id::text = auth.jwt() ->> 'session_id'
      where pl <> '' and l.place = pl and l.device = public.device_of(coalesce(s.user_agent, '')) and p.kind in ('suspend', 'ban') and p.ended_at is null and (p.until is null or p.until > now()) and born between p.at and p.at + interval '3 days' and p.player <> me limit 1 on conflict do nothing;
  end if;
  return true;
end $$;
create function public.evasion_act(flag uuid, same boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); f public.evasion_flags; src public.penalties;
begin
  select * into f from public.evasion_flags q where q.id = flag and q.state = 'open' for update;
  if f.id is null then raise exception 'already decided' using errcode = 'P0001'; end if;
  if same then
    select * into src from public.penalties p where p.player = f.other and p.kind in ('suspend', 'ban') and p.ended_at is null and (p.until is null or p.until > now()) order by p.kind = 'ban' desc, p.until desc nulls first limit 1;
    if src.id is null then raise exception 'already over' using errcode = 'P0001'; end if;
    perform public.punish(f.player, src.kind, extract(epoch from src.until - now()) / 3600, 'Playing on with another account during a suspension or ban.', null, me, 'owner', false, src.id);
  end if;
  if f.hold is not null and exists (select 1 from public.penalties p where p.id = f.hold and p.ended_at is null) then perform public.lift(f.hold, case when same then 'Decided by the owner' else 'Another person' end, me, 'owner'); end if;
  update public.evasion_flags q set state = case when same then 'same' else 'different' end, closed_at = now() where q.id = f.id;
  return true;
end $$;

/* ---------- working on reports ---------- */
create function public.decide(r public.reports, new_state text, actor uuid, role text, why text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.reports q set state = new_state, closed_at = now(), closed_by = actor, need = '', changed_at = now(),
    answer = case new_state when 'action' then 'We found a violation and took action. For privacy we do not say which.' when 'no_violation' then 'We found nothing against the rules.' when 'no_evidence' then 'There was not enough evidence to decide.' else 'This report was closed.' end where q.id = r.id;
  if new_state <> 'action' then perform public.mod_note(actor, role, new_state, r.id, r.target, why, jsonb_build_object('state', r.state), jsonb_build_object('state', new_state)); end if;   -- an action has its own line from punish()
  if r.reporter is not null then perform public.tell(r.reporter, 'report', jsonb_build_object('state', new_state)); end if;
end $$;
create function public.mod_act(report uuid, act text, why text default '', opts jsonb default '{}') returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_mod(); boss boolean := public.is_owner(); perms text[] := public.mod_perms(me); role text := case when boss then 'owner' else 'moderator' end; r public.reports; hrs numeric; cap integer; need_perm text; other uuid;
begin
  select * into r from public.reports q where q.id = report for update;
  if r.id is null or not public.mod_can(me, r) then raise exception 'not allowed' using errcode = '42501'; end if;
  need_perm := case act when 'claim' then case when r.assigned = me then 'review' else 'claim' end when 'release' then 'review' when 'more' then 'review' when 'note' then 'note' when 'escalate' then 'escalate' when 'no_violation' then 'resolve' when 'no_evidence' then 'resolve' when 'closed' then 'resolve'
    when 'warning' then 'warn' when 'mute' then 'mute' when 'restrict' then 'restrict' when 'rename' then 'rename' when 'suspend' then 'suspend' when 'ban' then 'ban' end;
  if not boss and (need_perm is null or not need_perm = any (perms)) then raise exception 'not allowed' using errcode = '42501'; end if;
  why := left(trim(coalesce(why, '')), 1000);
  if act = 'note' then
    if why = '' then raise exception 'say why' using errcode = 'P0001'; end if;
    perform public.mod_note(me, role, 'note', r.id, r.target, why); return true;
  end if;
  if act = 'reopen' then
    if r.closed_at is null then raise exception 'not closed' using errcode = 'P0001'; end if;
    update public.reports q set state = 'reviewing', closed_at = null, closed_by = null, answer = '', assigned = me, claimed_at = now(), changed_at = now() where q.id = r.id;
    perform public.mod_note(me, role, 'reopen', r.id, r.target, why, jsonb_build_object('state', r.state, 'closed_by', r.closed_by)); return true;
  end if;
  if r.closed_at is not null then raise exception 'already decided' using errcode = 'P0001'; end if;
  if act = 'claim' then
    update public.reports q set assigned = me, claimed_at = now(), state = case when boss and q.state = 'await_owner' then q.state else 'reviewing' end, changed_at = now() where q.id = r.id;
    perform public.mod_note(me, role, 'claim', r.id, r.target); return true;
  elsif act = 'assign' then
    other := (opts ->> 'to')::uuid;
    if not 'review' = any (public.mod_perms(other)) or other in (r.target, r.reporter) then raise exception 'odd role' using errcode = 'P0001'; end if;
    update public.reports q set assigned = other, claimed_at = null, state = case when q.state = 'await_owner' then 'await_mod' else q.state end, high = q.high and 'high' = any (public.mod_perms(other)), changed_at = now() where q.id = r.id;
    perform public.mod_note(me, role, 'assign', r.id, r.target, public.name_of(other)); perform public.tell(other, 'assigned', '{}'); return true;
  end if;
  if not boss and r.assigned is distinct from me then raise exception 'claim it first' using errcode = 'P0001'; end if;
  if act = 'release' then
    update public.reports q set assigned = null, claimed_at = null, state = 'await_mod', changed_at = now() where q.id = r.id;
    perform public.mod_note(me, role, 'release', r.id, r.target, why); return true;
  end if;
  if why = '' then raise exception 'say why' using errcode = 'P0001'; end if;
  if act = 'escalate' then
    update public.reports q set state = 'await_owner', high = true, assigned = null, claimed_at = null, changed_at = now() where q.id = r.id;
    perform public.mod_note(me, role, 'escalate', r.id, r.target, why, jsonb_build_object('state', r.state), '{"state": "await_owner"}');
  elsif act = 'more' then
    if r.reporter is null then raise exception 'no such player' using errcode = 'P0001'; end if;
    update public.reports q set need = left(why, 300), changed_at = now() where q.id = r.id;
    perform public.mod_note(me, role, 'ask for more', r.id, r.target, why); perform public.tell(r.reporter, 'report_need', jsonb_build_object('need', left(why, 300)));
  elsif act in ('no_violation', 'no_evidence', 'closed') then perform public.decide(r, act, me, role, why);
  elsif act in ('warning', 'mute', 'restrict', 'rename', 'suspend', 'ban') then
    hrs := (opts ->> 'hours')::numeric; select case act when 'mute' then m.mute_hours when 'restrict' then m.restrict_hours when 'suspend' then m.suspend_hours end into cap from public.mod_rules m;
    if not boss and cap is not null and coalesce(hrs, cap + 1) > cap then raise exception 'too long' using errcode = 'P0001'; end if;
    perform public.punish(r.target, act, hrs, why, r.id, me, role, boss and coalesce((opts ->> 'sign_out')::boolean, false));
    perform public.decide(r, 'action', me, role, why);
  else raise exception 'odd action' using errcode = 'P0001'; end if;
  return true;
end $$;
-- The owner may lift anything. A moderator may only take back what they gave.
create function public.mod_lift(penalty uuid, why text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_mod();
begin
  if trim(coalesce(why, '')) = '' then raise exception 'say why' using errcode = 'P0001'; end if;
  if not public.is_owner() and not exists (select 1 from public.penalties p where p.id = penalty and p.by_id = me) then raise exception 'not allowed' using errcode = '42501'; end if;
  perform public.lift(penalty, trim(why), me, case when public.is_owner() then 'owner' else 'moderator' end); return true;
end $$;
-- Bans, holds, long suspensions and anything the owner gave are for the owner. Nobody judges an appeal against their own decision.
create function public.appeal_can(me uuid, p public.penalties) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.is_owner() or ('appeals' = any (public.mod_perms(me)) and p.player <> me and p.by_id is distinct from me and p.by_role in ('moderator', 'ai') and p.kind not in ('ban', 'hold') and (p.kind <> 'suspend' or p.until - p.at <= interval '7 days 1 minute')
    and not exists (select 1 from public.moderators m where m.player_id = p.player and m.state <> 'revoked')), false)
$$;
create function public.appeal_act(appeal uuid, act text, answer text default '') returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_mod('appeals'); a public.appeals; p public.penalties; role text := case when public.is_owner() then 'owner' else 'moderator' end;
begin
  select * into a from public.appeals q where q.id = appeal for update; select * into p from public.penalties q where q.id = a.penalty;
  if a.id is null or not public.appeal_can(me, p) then raise exception 'not allowed' using errcode = '42501'; end if;
  if a.closed_at is not null then raise exception 'already decided' using errcode = 'P0001'; end if;
  answer := left(trim(coalesce(answer, '')), 500);
  if act not in ('reviewing', 'more', 'accepted', 'rejected', 'closed') then raise exception 'odd action' using errcode = 'P0001'; end if;
  if act <> 'reviewing' and answer = '' then raise exception 'say why' using errcode = 'P0001'; end if;
  update public.appeals q set state = act, assigned = me, need = case when act = 'more' then appeal_act.answer else '' end, answer = case when act in ('accepted', 'rejected', 'closed') then appeal_act.answer else q.answer end,
    closed_at = case when act in ('accepted', 'rejected', 'closed') then now() end, closed_by = case when act in ('accepted', 'rejected', 'closed') then me end where q.id = a.id;
  perform public.mod_note(me, role, 'appeal ' || act, p.report, a.player, answer, null, null, a.id);
  if act = 'accepted' and p.ended_at is null then perform public.lift(p.id, 'Appeal accepted: ' || answer, me, role); end if;
  perform public.tell(a.player, 'appeal', jsonb_build_object('state', act, 'answer', answer));
  return true;
end $$;

/* ---------- AI reviews ---------- */
create table public.ai_reviews (
  id uuid primary key default gen_random_uuid(), report uuid not null references public.reports (id) on delete cascade, at timestamptz not null default now(), asked_by uuid,
  state text not null default 'queued' check (state in ('queued', 'done', 'failed')), model text not null default '', verdict text check (verdict in ('no_violation', 'no_evidence', 'warning', 'mute', 'suspend', 'escalate', 'ban')),
  confidence numeric check (confidence between 0 and 1), severity text check (severity in ('low', 'medium', 'high')), why text not null default '', findings jsonb not null default '[]', dropped integer not null default 0,
  tampering text, missing text not null default '', next_state text, auto boolean not null default false, error text not null default '', done_at timestamptz
);
create index ai_reviews_report on public.ai_reviews (report, at desc);
create index ai_reviews_at on public.ai_reviews (at desc);
-- The person who reported, or someone who may work on the report, starts a review. The answer says why there is none.
create function public.ai_ask(report uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); r public.reports; m public.mod_rules; aid uuid; staff boolean;
begin
  perform pg_advisory_xact_lock(72042);
  select * into r from public.reports q where q.id = report; select * into m from public.mod_rules; staff := r.id is not null and public.mod_can(me, r);
  if r.id is null or (r.reporter is distinct from me and not staff) then raise exception 'not allowed' using errcode = '42501'; end if;
  if not m.ai_on then return '{"no": "off"}'; end if;
  if r.closed_at is not null then return '{"no": "closed"}'; end if;
  if exists (select 1 from public.ai_reviews a where a.report = r.id and (a.state = 'queued' and a.at > now() - interval '3 minutes' or a.state = 'done' and a.at > r.changed_at - interval '1 second' and not staff)) then return '{"no": "busy"}'; end if;
  if (select count(*) from public.ai_reviews a where a.report = r.id and a.state <> 'failed') >= 4 or (select count(*) from public.ai_reviews a where a.report = r.id) >= 10 or (select count(*) from public.ai_reviews a where a.at > now() - interval '1 day') >= m.ai_daily then return '{"no": "limit"}'; end if;
  insert into public.ai_reviews (report, asked_by) values (r.id, me) returning id into aid;
  return jsonb_build_object('review', aid);
end $$;
-- The next three are only for the server function review-report (service_role). No names or ids of accounts leave the database except the public names in the evidence.
create function public.ai_text(r public.reports) returns text
language sql stable set search_path = '' as $$ select concat_ws(E'\n', r.evidence, r.detail, r.nofile, (select string_agg(x ->> 'text', E'\n') from jsonb_array_elements(r.extra) x), r.context ->> 'name', r.context ->> 'username', r.context ->> 'bio', r.context ->> 'title') $$;
create function public.ai_case(review uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('category', r.reason, 'at', r.at, 'place', r.place, 'description', r.detail, 'why_no_screenshot', r.nofile, 'added_later', r.extra, 'messages_copied_by_server', r.evidence, 'profile_copied_by_server', r.context, 'hints', r.flags,
    'verified_violations', coalesce((select jsonb_agg(jsonb_build_object('kind', p.kind, 'reason', p.reason, 'at', p.at) order by p.at desc) from (select * from public.penalties q where q.player = r.target and q.kind <> 'hold' and q.ended_at is null order by q.at desc limit 10) p), '[]'),
    'files', coalesce((select jsonb_agg(jsonb_build_object('mime', f.mime, 'at', f.at, 'data', translate(encode(f.body, 'base64'), E'\n', '')) order by f.at, f.id) from public.report_files f where f.report = r.id), '[]'))
  from public.ai_reviews a join public.reports r on r.id = a.report where a.id = review and a.state = 'queued'
$$;
create function public.ai_fail(review uuid, error text) returns void
language sql security definer set search_path = '' as $$ update public.ai_reviews a set state = 'failed', error = left(ai_fail.error, 300), done_at = now() where a.id = review and a.state = 'queued' $$;
-- The answer of the AI is only a recommendation. What happens with it is decided here, by the owner's rules.
create function public.ai_save(review uuid, j jsonb, model text) returns text
language plpgsql security definer set search_path = '' as $$
declare a public.ai_reviews; r public.reports; m public.mod_rules; t text; good jsonb := '[]'; f jsonb; bad integer := 0; copied boolean := false; v text := j ->> 'verdict'; c numeric := least(1, greatest(0, (j ->> 'confidence')::numeric)); grave boolean; unsure boolean; nxt text; self boolean := false;
begin
  select * into a from public.ai_reviews q where q.id = review and q.state = 'queued' for update;
  if a.id is null then return 'gone'; end if;
  select * into r from public.reports q where q.id = a.report for update; select * into m from public.mod_rules;
  t := lower(regexp_replace(public.ai_text(r), '\s+', ' ', 'g'));
  -- A quotation has to be in the report word for word. Made-up ones are thrown away, and then a person has to look.
  for f in select x from jsonb_array_elements(coalesce(j -> 'findings', '[]')) x loop
    if f ->> 'source' = 'screenshot' then if exists (select 1 from public.report_files q where q.report = r.id) then good := good || f; else bad := bad + 1; end if;
    elsif char_length(trim(coalesce(f ->> 'quote', ''))) > 1 and position(lower(regexp_replace(trim(f ->> 'quote'), '\s+', ' ', 'g')) in t) > 0 then good := good || f; copied := copied or position(lower(regexp_replace(trim(f ->> 'quote'), '\s+', ' ', 'g')) in lower(regexp_replace(coalesce(r.evidence, ''), '\s+', ' ', 'g'))) > 0;
    else bad := bad + 1; end if;
  end loop;
  grave := v in ('suspend', 'ban') or j ->> 'severity' = 'high' or r.reason = 'threats';
  unsure := c < m.ai_min or v = 'escalate' or bad > 0 or coalesce(j ->> 'tampering', 'unclear') <> 'none' or (v not in ('no_violation', 'no_evidence') and good = '[]');
  self := not grave and not unsure and v = any (m.ai_auto) and not r.high and cardinality(r.flags) = 0 and r.assigned is null and r.state in ('submitted', 'ai_reviewed', 'await_mod')
    and not exists (select 1 from public.moderators q where q.player_id = r.target and q.state <> 'revoked') and not exists (select 1 from public.site_owner o where o.user_id = r.target)
    and (v <> 'warning' or copied);   -- a warning by itself only for words the server copied, never for a picture or a claim
  nxt := case when r.closed_at is not null or r.state = 'await_owner' or r.assigned is not null then r.state when grave then 'await_owner' when unsure then 'await_mod' when self then case v when 'warning' then 'action' else v end else 'ai_reviewed' end;
  if r.closed_at is not null then self := false; end if;
  update public.ai_reviews q set state = 'done', done_at = now(), model = left(ai_save.model, 60), verdict = v, confidence = c, severity = j ->> 'severity', why = left(j ->> 'explanation', 2000), findings = good, dropped = bad, tampering = j ->> 'tampering', missing = left(coalesce(j ->> 'missing', ''), 500), next_state = nxt, auto = self where q.id = a.id;
  perform public.mod_note(null, 'ai', 'ai review', r.id, r.target, left(j ->> 'explanation', 1000), jsonb_build_object('state', r.state), jsonb_build_object('state', nxt, 'verdict', v, 'confidence', c, 'dropped', bad));
  if self then
    if v = 'warning' then perform public.punish(r.target, 'warning', null, coalesce(nullif(left(j ->> 'message_to_player', 200), ''), 'Your messages broke the Community Guidelines.'), r.id, null, 'ai'); end if;
    perform public.decide(r, nxt, null, 'ai', left(j ->> 'explanation', 1000));
  else update public.reports q set state = nxt, high = q.high or (grave and q.closed_at is null), changed_at = case when nxt = q.state then q.changed_at else now() end where q.id = r.id; end if;
  return nxt;
end $$;

/* ---------- what the dashboards show ---------- */
create function public.mod_row(r public.reports) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'at', r.at, 'reason', r.reason, 'place', r.place, 'state', r.state, 'high', r.high, 'flags', r.flags, 'need', r.need <> '', 'closed_at', r.closed_at, 'target', r.target, 'about', public.name_of(r.target), 'reporter', r.reporter, 'by', public.name_of(r.reporter),
    'assigned', r.assigned, 'worker', case when r.assigned is not null then public.name_of(r.assigned) end, 'closer', case when r.closed_by is not null then public.name_of(r.closed_by) end, 'files', (select count(*) from public.report_files f where f.report = r.id), 'text', left(coalesce(nullif(r.detail, ''), r.evidence, r.nofile), 160),
    'ai', (select jsonb_build_object('verdict', a.verdict, 'confidence', a.confidence, 'auto', a.auto) from public.ai_reviews a where a.report = r.id and a.state = 'done' order by a.at desc limit 1))
$$;
create function public.mod_shows(r public.reports, show text, me uuid) returns boolean
language sql stable set search_path = '' as $$
  select case show when 'pending' then r.closed_at is null when 'high' then r.closed_at is null and r.high when 'ai' then r.closed_at is null and r.state = 'ai_reviewed' when 'mod' then r.closed_at is null and r.state = 'await_mod' when 'owner' then r.closed_at is null and r.state = 'await_owner'
    when 'mine' then r.closed_at is null and r.assigned = me when 'free' then r.closed_at is null and r.assigned is null when 'done' then r.closed_at is not null when 'reviewed' then r.closed_by = me else false end
$$;
create function public.mod_list(show text default 'pending', page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_mod();
begin
  return (with x as (select r.id, r.at, r.high, r.closed_at from public.reports r where public.mod_shows(r, show, me) and public.mod_can(me, r))
    select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce(jsonb_agg(public.mod_row(r) order by y.o), '[]'))
    from (select x.id, row_number() over (order by x.closed_at desc nulls first, x.high desc, case when x.closed_at is null then x.at end) o from x order by 2 limit 20 offset greatest(0, page) * 20) y join public.reports r on r.id = y.id);
end $$;
create function public.mod_home() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_mod(); boss boolean := public.is_owner();
begin
  return jsonb_build_object('owner', boss, 'perms', public.mod_perms(me), 'title', case when boss then 'Owner' else (select l.title from public.moderators m join public.mod_levels l on l.level = m.level where m.player_id = me) end, 'since', (select m.appointed_at from public.moderators m where m.player_id = me),
    'rules', (select to_jsonb(m) - 'one' from public.mod_rules m),
    'counts', (select jsonb_object_agg(s, (select count(*) from public.reports r where public.mod_shows(r, s, me) and public.mod_can(me, r))) from unnest(array['pending', 'high', 'ai', 'mod', 'owner', 'mine', 'free']) s)
      || jsonb_build_object('appeals', (select count(*) from public.appeals a join public.penalties p on p.id = a.penalty where a.closed_at is null and public.appeal_can(me, p))) || case when boss then jsonb_build_object('evasion', (select count(*) from public.evasion_flags f where f.state = 'open')) else '{}'::jsonb end,
    'week', (select jsonb_build_object('reviewed', count(distinct l.report) filter (where l.action in ('no_violation', 'no_evidence', 'closed', 'warning', 'mute', 'restrict', 'rename', 'suspend', 'ban')), 'escalated', count(*) filter (where l.action = 'escalate'), 'notes', count(*) filter (where l.action = 'note')) from public.mod_log l where l.actor = me and l.at > now() - interval '7 days'));
end $$;
create function public.mod_record(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'reason', p.reason, 'at', p.at, 'until', p.until, 'ended_at', p.ended_at, 'end_reason', p.end_reason, 'by', p.by_role, 'by_id', p.by_id, 'by_name', case when p.by_id is not null then public.name_of(p.by_id) end) order by p.at desc), '[]') from (select * from public.penalties q where q.player = who order by q.at desc limit 30) p
$$;
create function public.log_rows(l public.mod_log) returns jsonb
language sql stable set search_path = '' as $$ select to_jsonb(l) || jsonb_build_object('who', case when l.actor is not null then public.name_of(l.actor) when l.role = 'ai' then 'AI' else 'ARCADIUM' end, 'about', case when l.target is not null then public.name_of(l.target) end) $$;
create function public.mod_case(report uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_mod(); r public.reports; boss boolean := public.is_owner();
begin
  select * into r from public.reports q where q.id = report;
  if r.id is null or not public.mod_can(me, r) then raise exception 'not allowed' using errcode = '42501'; end if;
  return public.mod_row(r) || jsonb_build_object('detail', r.detail, 'evidence', r.evidence, 'context', r.context, 'nofile', r.nofile, 'extra', r.extra, 'ask', r.need, 'room', r.room, 'answer', r.answer, 'changed_at', r.changed_at, 'pictures', public.files_of(r.id, null),
    'by_user', (select p.username from public.profiles p where p.id = r.reporter), 'by_reports', (select jsonb_build_object('sent', count(*), 'action', count(*) filter (where q.state = 'action'), 'nothing', count(*) filter (where q.state = 'no_violation')) from public.reports q where q.reporter = r.reporter),
    'now', public.card(me, r.target, false) - 'stats' || jsonb_build_object('bio', (select p.bio from public.profiles p where p.id = r.target)), 'bar', public.bar_of(r.target), 'record', public.mod_record(r.target),
    'others', (select count(*) from public.reports q where q.target = r.target and q.id <> r.id), 'reviews', coalesce((select jsonb_agg(to_jsonb(a) - 'asked_by' order by a.at desc) from public.ai_reviews a where a.report = r.id), '[]'),
    'log', coalesce((select jsonb_agg(public.log_rows(l) order by l.id) from public.mod_log l where l.report = r.id), '[]'),
    'team', case when boss then coalesce((select jsonb_agg(jsonb_build_object('id', m.player_id, 'name', public.name_of(m.player_id))) from public.moderators m where m.state = 'active' and m.player_id <> r.target and m.player_id is distinct from r.reporter), '[]') end);
end $$;
create function public.mod_file(file uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_mod(); f public.report_files; ok boolean;
begin
  select * into f from public.report_files q where q.id = file;
  ok := case when f.report is not null then (select public.mod_can(me, r) from public.reports r where r.id = f.report) else 'appeals' = any (public.mod_perms(me)) and (select public.appeal_can(me, p) from public.appeals a join public.penalties p on p.id = a.penalty where a.id = f.appeal) end;
  if ok is not true then raise exception 'not allowed' using errcode = '42501'; end if;
  return jsonb_build_object('mime', f.mime, 'data', translate(encode(f.body, 'base64'), E'\n', ''));
end $$;
create function public.mod_penalties(show text default 'suspended', page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_mod(); boss boolean := public.is_owner();
begin
  return (with x as (select p.* from public.penalties p where (boss or p.by_id = me) and case show when 'suspended' then p.kind in ('suspend', 'hold') when 'banned' then p.kind = 'ban' when 'limits' then p.kind in ('mute', 'restrict') else true end and (show = 'all' or (p.ended_at is null and (p.until is null or p.until > now()))))
    select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'player', z.player, 'name', public.name_of(z.player), 'kind', z.kind, 'reason', z.reason, 'at', z.at, 'until', z.until, 'ended_at', z.ended_at, 'end_reason', z.end_reason, 'by', z.by_role, 'by_name', case when z.by_id is not null then public.name_of(z.by_id) end) order by z.at desc), '[]'))
    from (select * from x order by x.at desc limit 25 offset greatest(0, page) * 25) z);
end $$;
create function public.mod_appeals(show text default 'open', page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_mod('appeals');
begin
  return (with x as (select a.* from public.appeals a join public.penalties p on p.id = a.penalty where public.appeal_can(me, p) and (a.closed_at is null) = (show = 'open'))
    select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce(jsonb_agg(to_jsonb(z) || jsonb_build_object('name', public.name_of(z.player), 'penalty', to_jsonb(p) || jsonb_build_object('by_name', case when p.by_id is not null then public.name_of(p.by_id) end), 'record', public.mod_record(z.player), 'pictures', public.files_of(null, z.id)) order by z.at), '[]'))
    from (select * from x order by x.at limit 20 offset greatest(0, page) * 20) z join public.penalties p on p.id = z.penalty);
end $$;
create function public.mod_history(who uuid default null, page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_mod(); worker uuid := case when public.is_owner() then who else me end;
begin
  return (with x as (select l.* from public.mod_log l where case when worker is null then l.role <> 'player' else l.actor = worker end)
    select jsonb_build_object('total', (select count(*) from x), 'rows', coalesce(jsonb_agg(public.log_rows(z) order by z.id desc), '[]')) from (select * from x order by x.id desc limit 40 offset greatest(0, page) * 40) z);
end $$;
create function public.mod_evasion() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return coalesce((select jsonb_agg(to_jsonb(f) || jsonb_build_object('name', public.name_of(f.player), 'other_name', public.name_of(f.other), 'joined', (select u.created_at from auth.users u where u.id = f.player), 'guest', (select u.email_confirmed_at is null from auth.users u where u.id = f.player), 'bar', public.bar_of(f.other), 'held', exists (select 1 from public.penalties p where p.id = f.hold and p.ended_at is null)) order by f.state = 'open' desc, f.at desc) from (select * from public.evasion_flags q order by q.state = 'open' desc, q.at desc limit 60) f), '[]');
end $$;
-- Moderators with what they did. The marks are for the owner to look into, not proof.
create function public.mod_team() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return jsonb_build_object('all', public.all_perms(), 'levels', (select jsonb_agg(to_jsonb(l) order by l.n) from public.mod_levels l), 'rules', (select to_jsonb(m) - 'one' from public.mod_rules m), 'people', coalesce((select jsonb_agg(x.j || jsonb_build_object('marks',
      array_remove(array[case when x.given >= 3 and x.back * 10 >= x.given * 3 then 'reversed' end, case when x.quick >= 3 then 'quick' end, case when x.same >= 3 then 'same_player' end], null)) order by x.st, x.nm) from (
    select m.state st, public.name_of(m.player_id) nm, y.given, y.back, y.quick, y.same, public.card(m.player_id, m.player_id, false) - 'stats' - 'relation' || jsonb_build_object('level_name', l.title, 'mod_level', m.level, 'perms', coalesce(m.perms, l.perms), 'own_perms', m.perms is not null, 'state', m.state, 'appointed_at', m.appointed_at, 'changed_at', m.changed_at, 'barred', public.standing(m.player_id), 'guest', (select u.email_confirmed_at is null from auth.users u where u.id = m.player_id),
      'reviewed', y.reviewed, 'given', y.given, 'reversed', y.back, 'quick', y.quick, 'same', y.same, 'escalated', y.up, 'minutes', y.mins, 'open', (select count(*) from public.reports r where r.assigned = m.player_id and r.closed_at is null), 'last', (select max(g.at) from public.mod_log g where g.actor = m.player_id and g.role = 'moderator')) j
    from public.moderators m join public.mod_levels l on l.level = m.level cross join lateral (select
      (select count(*) from public.reports r where r.closed_by = m.player_id) reviewed, (select count(*) from public.penalties p where p.by_id = m.player_id) given, (select count(*) from public.penalties p where p.by_id = m.player_id and p.ended_at is not null and p.ended_by is distinct from m.player_id) back,
      (select count(*) from public.reports r where r.closed_by = m.player_id and r.closed_at - r.claimed_at < interval '10 seconds') quick, coalesce((select max(k.n) from (select count(*) n from public.penalties p where p.by_id = m.player_id group by p.player) k), 0) same,
      (select count(*) from public.mod_log g where g.actor = m.player_id and g.action = 'escalate') up, (select round(avg(extract(epoch from r.closed_at - r.claimed_at)) / 60, 1) from public.reports r where r.closed_by = m.player_id and r.claimed_at is not null) mins) y) x), '[]'));
end $$;
create function public.mod_stats(days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t0 timestamptz := now() - least(greatest(days, 1), 3650) * interval '1 day';
begin
  perform public.need_owner();
  return (select jsonb_build_object('reports', count(*), 'resolved', count(*) filter (where r.closed_at is not null), 'pending', count(*) filter (where r.closed_at is null), 'hours', round(avg(extract(epoch from r.closed_at - r.at)) / 3600, 1), 'action', count(*) filter (where r.state = 'action')) from public.reports r where r.at > t0)
    || (select jsonb_build_object('warnings', count(*) filter (where p.kind = 'warning'), 'limits', count(*) filter (where p.kind in ('mute', 'restrict')), 'suspensions', count(*) filter (where p.kind = 'suspend'), 'bans', count(*) filter (where p.kind = 'ban'), 'given', count(*), 'reversed', count(*) filter (where p.ended_at is not null)) from public.penalties p where p.at > t0 and p.kind <> 'hold')
    || (select jsonb_build_object('appeals', count(*), 'accepted', count(*) filter (where a.state = 'accepted'), 'rejected', count(*) filter (where a.state = 'rejected')) from public.appeals a where a.at > t0)
    || (select jsonb_build_object('ai', count(*) filter (where a.state = 'done'), 'ai_failed', count(*) filter (where a.state = 'failed'), 'ai_auto', count(*) filter (where a.auto), 'ai_human', count(*) filter (where a.state = 'done' and not a.auto)) from public.ai_reviews a where a.at > t0)
    -- Last recommendation of the AI against what a person decided.
    || (select jsonb_build_object('ai_judged', count(*), 'ai_false', count(*) filter (where r.state in ('no_violation', 'no_evidence')), 'ai_missed', (select count(*) from public.reports q join lateral (select * from public.ai_reviews b where b.report = q.id and b.state = 'done' order by b.at desc limit 1) b on b.verdict in ('no_violation', 'no_evidence') and not b.auto where q.at > t0 and q.state = 'action'))
        from public.reports r join lateral (select * from public.ai_reviews b where b.report = r.id and b.state = 'done' order by b.at desc limit 1) a on a.verdict in ('warning', 'mute', 'suspend', 'ban') and not a.auto where r.at > t0 and r.state in ('action', 'no_violation', 'no_evidence'))
    || jsonb_build_object('verdicts', (select coalesce(jsonb_agg(jsonb_build_object('k', x.verdict, 'n', x.n) order by x.n desc), '[]') from (select a.verdict, count(*) n from public.ai_reviews a where a.at > t0 and a.state = 'done' group by 1) x),
      'reasons', (select coalesce(jsonb_agg(jsonb_build_object('k', x.reason, 'n', x.n, 'action', x.a) order by x.n desc), '[]') from (select r.reason, count(*) n, count(*) filter (where r.state = 'action') a from public.reports r where r.at > t0 group by 1) x),
      'people', (select coalesce(jsonb_agg(jsonb_build_object('name', public.name_of(x.closed_by), 'n', x.n) order by x.n desc), '[]') from (select r.closed_by, count(*) n from public.reports r where r.closed_by is not null and r.closed_at > t0 group by 1) x));
end $$;

/* ---------- the sign of life tells who is a moderator ---------- */
do $$ declare f text := pg_get_functiondef('public.beat(text)'::regprocedure); begin
  if position('''owner'', public.is_owner(),' in f) = 0 then raise exception 'beat has changed'; end if;
  execute replace(f, '''owner'', public.is_owner(),', '''owner'', public.is_owner(), ''staff'', (select jsonb_build_object(''title'', l.title, ''n'', (select count(*) from public.reports r where r.assigned = me and r.closed_at is null)) from public.moderators m join public.mod_levels l on l.level = m.level where m.player_id = me and m.state = ''active''),
    ''cases'', case when public.is_owner() then (select count(*) from public.reports r where r.closed_at is null) + (select count(*) from public.appeals a where a.closed_at is null) + (select count(*) from public.evasion_flags e where e.state = ''open'') end, ''limits'', public.bar_of(me),');
end $$;

/* ---------- access ---------- */
do $$ declare t text; begin
  foreach t in array array['penalties', 'mod_log', 'mod_levels', 'moderators', 'mod_rules', 'appeals', 'report_files', 'devices', 'evasion_flags', 'ai_reviews'] loop
    execute format('alter table public.%I enable row level security', t); execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  for t in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('keep_report', 'log_is_final', 'mod_note', 'bar_of', 'apply_status', 'punish', 'lift', 'guard_company', 'guard_asking', 'need_member', 'all_perms', 'mod_perms', 'need_mod', 'mod_can', 'keep_file', 'save_files', 'files_of', 'decide', 'appeal_can',
    'ai_text', 'ai_case', 'ai_fail', 'ai_save', 'mod_row', 'mod_shows', 'mod_record', 'log_rows', 'report_player', 'report_more', 'report_state', 'my_record', 'appeal_send', 'appeal_more', 'hello', 'evasion_act', 'mod_act', 'mod_lift', 'appeal_act', 'ai_ask', 'mod_list', 'mod_home', 'mod_case', 'mod_file', 'mod_penalties', 'mod_appeals', 'mod_history', 'mod_evasion', 'mod_team', 'mod_stats', 'mod_set', 'mod_level_save', 'mod_rules_save') loop
    execute 'revoke execute on function ' || t || ' from public, anon, authenticated';
  end loop;
  for t in select p.oid::regprocedure::text from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in ('report_player', 'report_more', 'report_state', 'my_record', 'appeal_send', 'appeal_more', 'hello', 'evasion_act', 'mod_act', 'mod_lift', 'appeal_act', 'ai_ask',
    'mod_list', 'mod_home', 'mod_case', 'mod_file', 'mod_penalties', 'mod_appeals', 'mod_history', 'mod_evasion', 'mod_team', 'mod_stats', 'mod_set', 'mod_level_save', 'mod_rules_save') loop
    execute 'grant execute on function ' || t || ' to authenticated';
  end loop;
end $$;
grant execute on function public.ai_case(uuid), public.ai_fail(uuid, text), public.ai_save(uuid, jsonb, text) to service_role;
