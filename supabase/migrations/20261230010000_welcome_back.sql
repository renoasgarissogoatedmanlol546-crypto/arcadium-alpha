-- After a suspension or ban is over, the player is told once, when the game opens again.
alter table public.player_status add column back_from text check (back_from in ('suspended', 'banned'));
update public.player_status p set back_from = p.state where p.state <> 'active';
-- A trigger, so it does not matter what set the status, or whether the time simply ran out.
create function public.note_bar() returns trigger language plpgsql set search_path = '' as $$
begin if new.state <> 'active' then new.back_from := new.state; end if; return new; end $$;
create trigger note_bar before insert or update of state on public.player_status for each row execute function public.note_bar();

-- What the player came back from, or null. It is asked again on every visit until they press "I understand" (seen).
create function public.welcome_back(seen boolean default false) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); was text;   -- refused while still suspended or banned
begin
  select p.back_from into was from public.player_status p where p.player_id = me;
  if seen and was is not null then update public.player_status p set state = 'active', until = null, reason = '', back_from = null where p.player_id = me; end if;
  return was;
end $$;
revoke execute on function public.note_bar(), public.welcome_back(boolean) from public, anon, authenticated;
grant execute on function public.welcome_back(boolean) to authenticated;
