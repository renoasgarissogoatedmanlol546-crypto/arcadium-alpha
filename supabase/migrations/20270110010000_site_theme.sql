-- Holiday themes: the owner puts one on for everyone, until they take it off or until a day they chose. How each one looks is in seasons/.
insert into public.settings values ('theme', '{"id": "", "until": null}');

-- The theme everyone sees at this moment, or null.
create function public.theme_now() returns jsonb
language sql stable set search_path = '' as $$
  select s.value from public.settings s where s.key = 'theme' and s.value ->> 'id' <> '' and coalesce((s.value ->> 'until')::timestamptz > now(), true)
$$;

create function public.owner_theme(theme text, until timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.need_owner();
  if theme is null or theme !~ '^[a-z0-9]{0,20}$' then raise exception 'odd setting' using errcode = 'P0001'; end if;
  if until <= now() then raise exception 'odd date' using errcode = 'P0001'; end if;
  update public.settings s set value = jsonb_build_object('id', theme, 'until', case when theme <> '' then owner_theme.until end) where s.key = 'theme';
  -- Open pages listen to this table for changes by the owner: they ask again at once instead of within 45 seconds.
  update public.systems s set live = s.live where s.id = 'fx.background';
  perform public.owner_note('theme changed', null, jsonb_build_object('to', theme, 'until', owner_theme.until));
  return public.theme_now();
end $$;

do $$ declare f text := pg_get_functiondef('public.beat(text)'::regprocedure); begin
  if position('''state'', ''active'', ''now'', now(),' in f) = 0 then raise exception 'beat has changed'; end if;
  execute replace(f, '''state'', ''active'', ''now'', now(),', '''state'', ''active'', ''now'', now(), ''theme'', public.theme_now(),');
end $$;
revoke execute on function public.theme_now(), public.owner_theme(text, timestamptz) from public, anon, authenticated;
grant execute on function public.owner_theme(text, timestamptz) to authenticated;
