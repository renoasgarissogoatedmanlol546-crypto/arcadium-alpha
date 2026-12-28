-- Holiday themes can start by themselves. Every row is one change: from that moment on this theme is on. An empty theme means none.
create table public.theme_plan (id bigint generated always as identity primary key, theme text not null, starts_at timestamptz not null, ends_at timestamptz);
alter table public.theme_plan enable row level security;
revoke all on public.theme_plan from public, anon, authenticated;
insert into public.theme_plan (theme, starts_at, ends_at) select s.value ->> 'id', now(), (s.value ->> 'until')::timestamptz from public.settings s where s.key = 'theme' and s.value ->> 'id' <> '';
delete from public.settings s where s.key = 'theme';

-- The theme that started last replaces the ones before it. When it is over there is none.
create or replace function public.theme_now() returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object('id', x.theme, 'until', x.ends_at) from (select * from public.theme_plan t where t.starts_at <= now() order by t.starts_at desc, t.id desc limit 1) x where x.theme <> '' and coalesce(x.ends_at > now(), true)
$$;

drop function public.owner_theme(text, timestamptz);
create function public.owner_theme(theme text, until timestamptz default null, starts timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_owner();
  if theme is null or theme !~ '^[a-z0-9]{0,20}$' or (theme = '' and starts is not null) then raise exception 'odd setting' using errcode = 'P0001'; end if;
  if until <= now() then raise exception 'odd date' using errcode = 'P0001'; end if;
  if starts <= now() or until <= starts or starts > now() + interval '2 years' then raise exception 'odd theme time' using errcode = 'P0001'; end if;
  -- Turning one on now replaces what is on. Planning one leaves it alone, and replaces only a plan for the same moment.
  delete from public.theme_plan t where case when starts is null then t.starts_at <= now() else t.starts_at = starts end;
  if theme <> '' then insert into public.theme_plan (theme, starts_at, ends_at) values (owner_theme.theme, coalesce(starts, now()), until); end if;
  -- Open pages listen to this table for changes by the owner: they ask again at once instead of within 45 seconds.
  if starts is null then update public.systems s set live = s.live where s.id = 'fx.background'; end if;
  perform public.owner_note(case when starts is null then 'theme changed' else 'theme planned' end, null, jsonb_build_object('to', theme, 'starts', starts, 'until', until));
  return public.theme_now();
end $$;
create function public.owner_theme_plan(cancel bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gone text;
begin
  perform public.need_owner();
  delete from public.theme_plan t where t.id = cancel and t.starts_at > now() returning t.theme into gone;
  if gone is not null then perform public.owner_note('theme plan cancelled', null, jsonb_build_object('theme', gone)); end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'theme', t.theme, 'starts', t.starts_at, 'until', t.ends_at) order by t.starts_at) from public.theme_plan t where t.starts_at > now()), '[]');
end $$;
revoke execute on function public.owner_theme(text, timestamptz, timestamptz), public.owner_theme_plan(bigint) from public, anon, authenticated;
grant execute on function public.owner_theme(text, timestamptz, timestamptz), public.owner_theme_plan(bigint) to authenticated;

select public.ship_update('2026-12-theme-dates', $u${"title": "Holiday themes on time", "kind": "small", "cats": ["improvements", "fixes"], "summary": "Holiday themes can now start by themselves on the right day, and long numbers fit their boxes.",
  "body": [{"cat": "improvements", "title": "Improved", "items": [{"t": "Themes that start on time", "d": "A holiday theme now switches on by itself when its day comes."}]}, {"cat": "fixes", "title": "Fixed", "items": [{"t": "Long numbers fit", "d": "Very large balances get smaller text on your profile and the leaderboard, so they stay inside their box."}]}]}$u$, true);
