-- A thank-you gift for reports that turned out to be true, and a complete notice for suspended and banned accounts.

/* ---------- the gift ---------- */
alter table public.reports add column reward uuid references public.owner_gifts (id) on delete set null, add column rewarded_at timestamptz;
create index reports_rewarded on public.reports (reporter, rewarded_at) where rewarded_at is not null;

-- Everyone gets the same gift, whatever happened to the reported player: its size would give the punishment away.
-- One gift for a report (also when it is opened again), one for the same player in 30 days, three in 7 days. Nothing for someone who shares a browser with
-- the reported player, because then both accounts may belong to one person. Returns what was given, or null.
create function public.reward_report(rid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.reports; boss uuid; gave jsonb := '{"arc": 0, "gems": 0, "xp": 0, "premium": false, "items": [], "packs": {"3": 1}}'; words text := 'Thank you for helping to keep ARCADIUM fair.'; g uuid := gen_random_uuid();
begin
  select * into r from public.reports q where q.id = rid;
  select o.user_id into boss from public.site_owner o;   -- gifts by ARCADIUM are kept under the owner, like those from the Gift Center
  if r.reporter is null or r.rewarded_at is not null or boss is null or r.reporter = boss or public.standing(r.reporter) <> 'active' then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended(r.reporter::text, 72060));
  if (select count(*) from public.reports q where q.reporter = r.reporter and q.rewarded_at > now() - interval '7 days') >= 3
    or exists (select 1 from public.reports q where q.reporter = r.reporter and q.target = r.target and q.rewarded_at > now() - interval '30 days')
    or exists (select 1 from public.devices a join public.devices b on b.device = a.device where a.player = r.reporter and b.player = r.target) then return null; end if;
  insert into public.owner_gifts (id, recipient, gave, message) values (g, r.reporter, gave, words);
  insert into public.gifts (id, sender, recipient, what, ref, price, message, batch) select gen_random_uuid(), boss, r.reporter, 'pack', p.rarity::text, p.price, words, g from public.pack_prices p where p.rarity = 3;
  update public.reports q set reward = g, rewarded_at = now() where q.id = rid;
  return gave;
end $$;

create or replace function public.decide(r public.reports, new_state text, actor uuid, role text, why text) returns void
language plpgsql security definer set search_path = '' as $$
declare gave jsonb; note bigint;
begin
  update public.reports q set state = new_state, closed_at = now(), closed_by = actor, need = '', changed_at = now(),
    answer = case new_state when 'action' then 'We found a violation and took action. For privacy we do not say which.' when 'no_violation' then 'We found nothing against the rules.' when 'no_evidence' then 'There was not enough evidence to decide.' else 'This report was closed.' end where q.id = r.id;
  if new_state <> 'action' then perform public.mod_note(actor, role, new_state, r.id, r.target, why, jsonb_build_object('state', r.state), jsonb_build_object('state', new_state)); end if;   -- an action has its own line from punish()
  if r.reporter is null then return; end if;
  if new_state = 'action' then gave := public.reward_report(r.id); end if;
  insert into public.inbox (player_id, kind, data) values (r.reporter, 'report', jsonb_strip_nulls(jsonb_build_object('state', new_state, 'about', coalesce(r.context ->> 'name', public.name_of(r.target)), 'gave', gave))) returning id into note;
  if gave is not null then update public.owner_gifts g set inbox = note where g.id = (select q.reward from public.reports q where q.id = r.id); end if;
end $$;

-- Which of one's own reports brought a gift.
do $$ declare f text := pg_get_functiondef('public.report_state()'::regprocedure); begin
  if position('''need'', r.need,' in f) = 0 then raise exception 'report_state has changed'; end if;
  execute replace(f, '''need'', r.need,', '''need'', r.need, ''gift'', r.rewarded_at is not null,');
end $$;
-- Gifts from ARCADIUM carry its name, not the one of the owner's player.
do $$ declare f text := pg_get_functiondef('public.gifts_state()'::regprocedure); begin
  if position('public.name_of(g.sender)' in f) = 0 then raise exception 'gifts_state has changed'; end if;
  execute replace(f, 'public.name_of(g.sender)', 'case when g.batch is null then public.name_of(g.sender) else ''ARCADIUM'' end, ''official'', g.batch is not null');
end $$;

/* ---------- the notice ---------- */
-- What the reported player may know: the rule and the decision. Never who reported it, and not the name of the moderator.
create or replace function public.my_record() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_member();
begin
  return public.bar_of(me) || jsonb_build_object('name', public.name_of(me), 'guest', (select u.email_confirmed_at is null from auth.users u where u.id = me),
    -- the one that counts right now, chosen as in apply_status() of the next migration
    'main', (select p.id from public.penalties p where p.player = me and p.ended_at is null and p.kind in ('suspend', 'ban', 'hold') and (p.until is null or p.until > now()) order by p.until desc nulls first, p.kind = 'ban' desc limit 1),
    'penalties', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'reason', p.reason, 'at', p.at, 'until', p.until, 'ended_at', p.ended_at, 'by', p.by_role, 'rule', (select r.reason from public.reports r where r.id = p.report),
      'appeal', (select jsonb_build_object('id', a.id, 'at', a.at, 'state', a.state, 'need', a.need, 'answer', a.answer, 'words', a.words) from public.appeals a where a.penalty = p.id)) order by p.at desc) from (select * from public.penalties q where q.player = me order by q.at desc limit 50) p), '[]'));
end $$;

revoke execute on function public.reward_report(uuid) from public, anon, authenticated;
