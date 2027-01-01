-- Reports are read by people only, and the owner account cannot be punished by anything, not even by a change that goes past punish().

/* ---------- no AI ---------- */
do $$
declare f text; r text[]; begin
  -- the first quantifier decides for the whole pattern, so each one starts with a short match
  foreach r slice 1 in array array[
    ['mod_row(public.reports)', ',\s*?''ai'', \(select jsonb_build_object\(''verdict''.*? limit 1\)\)', ')'],
    ['mod_shows(public.reports,text,uuid)', ' when ''ai'' then r\.closed_at is null and r\.state = ''ai_reviewed''', ''],
    ['mod_home()', '''ai'', ', ''],
    ['mod_case(uuid)', ' ''reviews'', coalesce\(\(select .*? where a\.report = r\.id\), ''\[\]''\),', ''],
    ['mod_rules_save(jsonb)', 'ai_on = r\.ai_on, ai_auto = r\.ai_auto, ai_min = r\.ai_min, ai_daily = r\.ai_daily, ', ''],
    ['mod_stats(integer)', '\s*?\|\| \(select jsonb_build_object\(''ai'', count.*?\|\| jsonb_build_object\(''verdicts'', .*? group by 1\) x\),', E'\n    || jsonb_build_object(']
  ] loop
    f := pg_get_functiondef(('public.' || r[1])::regprocedure);
    if (select count(*) from regexp_matches(f, r[2], 'g')) <> 1 then raise exception '% has changed', r[1]; end if;
    execute regexp_replace(f, r[2], r[3]);
  end loop;
end $$;
-- It never ran on the live site, so no review is lost.
drop function public.ai_ask(uuid), public.ai_case(uuid), public.ai_fail(uuid, text), public.ai_save(uuid, jsonb, text), public.ai_text(public.reports);
drop table public.ai_reviews;
alter table public.mod_rules drop column ai_on, drop column ai_auto, drop column ai_min, drop column ai_daily;

/* ---------- the owner is untouchable ---------- */
-- punish() already refuses. These two hold whatever is written by any other way, now or later.
create function public.guard_owner_penalty() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.site_owner o where o.user_id = new.player) then raise exception 'that is you' using errcode = 'P0001'; end if;
  return new;
end $$;
create trigger guard_owner_penalty before insert on public.penalties for each row execute function public.guard_owner_penalty();

create function public.guard_owner_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.site_owner o where o.user_id = new.player_id) then
    new.state := 'active'; new.until := null; new.reason := ''; new.back_from := null;
    new.mute_until := null; new.restrict_until := null; new.social_until := null; new.trade_until := null; new.ranked_until := null;
    new.can_chat := true; new.can_trade := true; new.can_gift := true;
  end if;
  return new;
end $$;
create trigger guard_owner_status before insert or update on public.player_status for each row execute function public.guard_owner_status();

-- An account that was punished before it proved to be the owner's is free from that moment.
create function public.free_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  for p in select q.id from public.penalties q where q.player = new.user_id and q.ended_at is null and q.source is null loop perform public.lift(p.id, 'The owner account cannot be punished.', null, 'system'); end loop;
  for p in select q.id from public.penalties q where q.player = new.user_id and q.ended_at is null loop perform public.lift(p.id, 'The owner account cannot be punished.', null, 'system'); end loop;
  update public.player_status s set state = 'active' where s.player_id = new.user_id;
  return null;
end $$;
create trigger free_owner after update of user_id on public.site_owner for each row when (new.user_id is not null and new.user_id is distinct from old.user_id) execute function public.free_owner();
revoke all on function public.guard_owner_penalty(), public.guard_owner_status(), public.free_owner() from public, anon, authenticated;

select public.ship_update('2027-01-people-decide', $u${"title": "Your record is readable again", "summary": "A display fix, and reports are now read by people only.", "kind": "small", "cats": ["fixes", "improvements"],
  "body": [
    {"cat": "fixes", "title": "Fixed", "items": [{"t": "Your record", "d": "Warnings and bans that are over no longer cover the whole window."}]},
    {"cat": "improvements", "title": "Better", "items": [{"t": "People read reports", "d": "Every report is now read and decided by a moderator or the owner. No AI service takes part."}]}
  ]}$u$, true);
