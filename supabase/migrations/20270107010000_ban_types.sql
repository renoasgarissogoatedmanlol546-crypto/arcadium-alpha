-- Bans and suspensions for one part of ARCADIUM. Each can be temporary or permanent, and several can run at the same time.
-- mute: chat. social: chat, friend requests, gifts, trades and profile texts. trade: trades and gifts. ranked: the leaderboard. restrict: everything with others, so also online matches.
alter table public.penalties drop constraint penalties_kind_check, add constraint penalties_kind_check check (kind in ('warning', 'mute', 'restrict', 'social', 'trade', 'ranked', 'rename', 'suspend', 'ban', 'hold')),
  add column soft boolean not null default false;   -- only the word the player reads: "suspension" instead of "ban"
alter table public.player_status add column social_until timestamptz, add column trade_until timestamptz, add column ranked_until timestamptz;   -- 'infinity': permanent

create or replace function public.apply_status(who uuid) returns void
language plpgsql set search_path = '' as $$
declare b public.penalties; u jsonb;
begin
  -- The one that lasts longest counts. A short ban must not end a longer suspension early.
  select * into b from public.penalties p where p.player = who and p.ended_at is null and p.kind in ('suspend', 'ban', 'hold') and (p.until is null or p.until > now()) order by p.until desc nulls first, p.kind = 'ban' desc limit 1;
  select coalesce(jsonb_object_agg(x.kind, x.until), '{}') into u from (select p.kind, max(coalesce(p.until, 'infinity')) until from public.penalties p where p.player = who and p.ended_at is null and p.kind in ('mute', 'restrict', 'social', 'trade', 'ranked') group by p.kind) x;
  insert into public.player_status as s (player_id, state, until, reason, mute_until, restrict_until, social_until, trade_until, ranked_until)
    values (who, case when b.id is null then 'active' when b.kind = 'ban' then 'banned' else 'suspended' end, b.until, coalesce(b.reason, ''), (u ->> 'mute')::timestamptz, (u ->> 'restrict')::timestamptz, (u ->> 'social')::timestamptz, (u ->> 'trade')::timestamptz, (u ->> 'ranked')::timestamptz)
    on conflict (player_id) do update set state = excluded.state, until = excluded.until, reason = excluded.reason, mute_until = excluded.mute_until, restrict_until = excluded.restrict_until, social_until = excluded.social_until, trade_until = excluded.trade_until, ranked_until = excluded.ranked_until, updated_at = now();
end $$;

create or replace function public.need_player(perm text default null) returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare who uuid := auth.uid(); sid text := auth.jwt() ->> 'session_id';
begin
  if who is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if sid is not null and not exists (select 1 from auth.sessions s where s.id::text = sid) then raise exception 'signed out' using errcode = '42501'; end if;
  if public.standing(who) <> 'active' then raise exception 'account suspended' using errcode = '42501'; end if;
  if perm is not null and exists (select 1 from public.player_status p where p.player_id = who and (p.restrict_until > now() or (perm in ('chat', 'trade', 'gift') and p.social_until > now()) or (perm in ('trade', 'gift') and p.trade_until > now())
      or not case perm when 'chat' then p.can_chat and coalesce(p.mute_until <= now(), true) when 'trade' then p.can_trade when 'gift' then p.can_gift else true end))
    then raise exception 'not allowed for you' using errcode = '42501'; end if;
  return who;
end $$;
create or replace function public.guard_asking() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.state = 'pending' and exists (select 1 from public.player_status p where p.player_id = new.asked_by and greatest(p.restrict_until, p.social_until) > now()) then raise exception 'not allowed for you' using errcode = '42501'; end if;
  return new;
end $$;
-- A profile text is a way to write to everyone. Taking it away stays possible.
create function public.guard_words() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.bio <> '' and new.bio is distinct from old.bio and exists (select 1 from public.player_status p where p.player_id = new.id and p.social_until > now()) then raise exception 'not allowed for you' using errcode = '42501'; end if;
  return new;
end $$;
create trigger guard_words before update of bio on public.profiles for each row execute function public.guard_words();
-- The row is left out without an error, so the game of the player goes on as always.
create function public.skip_unranked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.player_status p where new.path = 'players/' || p.player_id and p.ranked_until > now()) then return null; end if;
  return new;
end $$;
create trigger skip_unranked before insert or update on public.docs for each row when (new.path like 'players/%') execute function public.skip_unranked();

do $$
declare f text; r text[]; begin
  foreach r slice 1 in array array[
    ['punish(uuid,text,numeric,text,uuid,uuid,text,boolean,uuid)', 'when kind in (''mute'', ''restrict'') or (kind in (''suspend'', ''ban'', ''hold'') and hours is not null) then', 'when hours is not null and kind not in (''warning'', ''rename'') then'],
    ['punish(uuid,text,numeric,text,uuid,uuid,text,boolean,uuid)', 'if (kind in (''mute'', ''restrict'') and hours is null) or (kind <> ''hold'' and (hours <= 0 or hours > 87600)) then', 'if kind <> ''hold'' and (hours <= 0 or hours > 87600) then'],
    ['punish(uuid,text,numeric,text,uuid,uuid,text,boolean,uuid)', '  if kind in (''suspend'', ''ban'', ''hold'') then', '  if kind = ''ranked'' then delete from public.docs d where d.path = ''players/'' || who; end if;
  if kind in (''social'', ''trade'', ''restrict'') then update public.trades t set state = ''cancelled'' where who in (t.a, t.b) and t.state in (''asked'', ''open''); end if;
  if kind in (''suspend'', ''ban'', ''hold'') then'],
    ['mod_act(uuid,text,text,jsonb)', 'when ''restrict'' then ''restrict''', 'when ''restrict'' then ''restrict'' when ''social'' then ''restrict'' when ''trade'' then ''restrict'' when ''ranked'' then ''restrict'''],
    ['mod_act(uuid,text,text,jsonb)', 'act in (''warning'', ''mute'', ''restrict'', ''rename'', ''suspend'', ''ban'')', 'act in (''warning'', ''mute'', ''restrict'', ''social'', ''trade'', ''ranked'', ''rename'', ''suspend'', ''ban'')'],
    ['mod_act(uuid,text,text,jsonb)', 'when ''restrict'' then m.restrict_hours', 'when ''restrict'' then m.restrict_hours when ''social'' then m.restrict_hours when ''trade'' then m.restrict_hours when ''ranked'' then m.restrict_hours'],
    ['mod_act(uuid,text,text,jsonb)', 'or act = ''suspend'' and coalesce((opts ->> ''forever'')::boolean, false)', 'or act <> ''ban'' and coalesce((opts ->> ''forever'')::boolean, false)'],
    ['mod_act(uuid,text,text,jsonb)', 'elsif act in (''ban'', ''suspend'') and hrs is null then', 'elsif act not in (''warning'', ''rename'') and hrs is null and (boss or act = ''ban'') then'],
    ['lift(uuid,text,uuid,text)', 'jsonb_build_object(''kind'', p.kind)', 'jsonb_build_object(''kind'', p.kind, ''soft'', p.soft)'],
    ['mod_record(uuid)', '''kind'', p.kind,', '''kind'', p.kind, ''soft'', p.soft,'],
    ['my_record()', '''kind'', p.kind,', '''kind'', p.kind, ''soft'', p.soft,'],
    ['mod_penalties(text,integer)', '''kind'', z.kind,', '''kind'', z.kind, ''soft'', z.soft,'],
    ['mod_penalties(text,integer)', 'p.kind in (''mute'', ''restrict'')', 'p.kind in (''mute'', ''restrict'', ''social'', ''trade'', ''ranked'')'],
    ['mod_stats(integer)', 'p.kind in (''mute'', ''restrict'')', 'p.kind in (''mute'', ''restrict'', ''social'', ''trade'', ''ranked'')'],
    ['mod_home()', '''mute'', ''restrict'', ''rename''', '''mute'', ''restrict'', ''social'', ''trade'', ''ranked'', ''rename'''],
    ['owner_player(uuid)', '''standing'', public.standing(who),', '''standing'', public.standing(who), ''limits'', coalesce((select jsonb_agg(jsonb_build_object(''id'', p.id, ''kind'', p.kind, ''soft'', p.soft, ''reason'', p.reason, ''until'', p.until) order by p.at desc) from public.penalties p where p.player = who and p.ended_at is null and p.kind in (''mute'', ''restrict'', ''social'', ''trade'', ''ranked'') and (p.until is null or p.until > now())), ''[]''),']
  ] loop
    f := pg_get_functiondef(('public.' || r[1])::regprocedure);
    if position(r[2] in f) = 0 then raise exception '% has changed: %', r[1], r[2]; end if;
    execute replace(f, r[2], r[3]);
  end loop;
end $$;

-- From the player list. hours null: permanent. Whole accounts go through owner_status().
create function public.owner_limit(who uuid, kind text, hours numeric, reason text, soft boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); pid uuid;
begin
  if kind is null or kind not in ('mute', 'restrict', 'social', 'trade', 'ranked') then raise exception 'odd action' using errcode = 'P0001'; end if;
  pid := public.punish(who, kind, hours, reason, null, me, 'owner');
  if soft then
    update public.penalties p set soft = true where p.id = pid;
    update public.inbox i set data = i.data || '{"soft": true}' where i.player_id = who and i.kind = 'penalty' and i.data ->> 'id' = pid::text;
  end if;
  return pid;
end $$;
revoke execute on function public.guard_words(), public.skip_unranked() from public, anon, authenticated;
revoke execute on function public.owner_limit(uuid, text, numeric, text, boolean) from public, anon;
grant execute on function public.owner_limit(uuid, text, numeric, text, boolean) to authenticated;
