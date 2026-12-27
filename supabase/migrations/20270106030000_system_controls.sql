-- Emergency controls: the owner can switch any part of ARCADIUM off for everyone, with a reason, and on again. Nothing is deleted.
-- The page shows a maintenance screen, but the rules are here: the tables themselves refuse new rows of a part that is off, whatever function writes them.
create table public.systems (
  id text primary key, name text not null, area text not null, about text not null,
  major boolean not null default false,        -- the dashboard asks twice
  live boolean not null default true,
  mode text not null default 'maintenance' check (mode in ('maintenance', 'disabled')),
  message text not null default '' check (char_length(message) <= 240),
  back_at timestamptz,                         -- only what the owner entered. It never switches anything on by itself
  changed_at timestamptz, changed_by uuid references auth.users (id) on delete set null, seq integer generated always as identity
);
alter table public.systems enable row level security;
revoke all on public.systems from anon, authenticated;
grant select (id, live, mode, message, back_at) on public.systems to authenticated;
create policy systems_read on public.systems for select to authenticated using (true);
alter publication supabase_realtime add table public.systems;

insert into public.systems (id, name, area, about, major) values
  ('games', 'All mini-games', 'Games', 'No game can be started. Matches that are already running can be finished and are paid out.', true),
  ('online', 'Online matches', 'Games', 'No new online room can be opened or joined. Rooms that are open can finish.', true),
  ('friends', 'Friends', 'Social', 'No new requests or answers. Friendships stay.', true),
  ('profiles', 'Player profiles', 'Social', 'Profiles of other players cannot be opened.', true),
  ('search', 'Player search', 'Social', 'Nobody can be looked up by name.', false),
  ('messages', 'Private messages', 'Social', 'No new messages. Old ones stay.', true),
  ('matchchat', 'Match chat', 'Social', 'No chat during online games.', false),
  ('trades', 'Trading', 'Social', 'No trade can be started or completed. Open ones can be cancelled.', true),
  ('gifts', 'Gifts between players', 'Social', 'No gift can be sent. Gifts that arrived can still be opened.', false),
  ('board', 'Leaderboard', 'Social', 'The table is hidden and not updated.', false),
  ('flair', 'Statuses, nameplates and badges', 'Social', 'They are hidden everywhere and cannot be changed.', false),
  ('cosmetics', 'Changing cosmetics', 'Cosmetics', 'Nobody can change what they wear. What they own and wear now stays.', true),
  ('shop', 'Cosmetics shop', 'Cosmetics', 'Nothing can be bought in the shop.', true),
  ('market', 'ARC Market', 'Cosmetics', 'Nothing can be bought in the market.', true),
  ('packs', 'Pack opening', 'Cosmetics', 'No pack can be bought or opened. A pack that is already open can be kept or sold.', true),
  ('presets', 'Outfit presets', 'Cosmetics', 'Presets are hidden. They are kept.', false),
  ('pass', 'Arcadium Pass', 'Progress', 'The pass cannot be bought and its rewards cannot be claimed.', true),
  ('rewards', 'Daily and weekly rewards', 'Progress', 'Login and weekly rewards cannot be claimed.', false),
  ('achievements', 'Achievement rewards', 'Progress', 'Achievements cannot be claimed.', false),
  ('events', 'Events', 'Progress', 'Events are hidden and their rewards cannot be claimed.', false),
  ('fx.packs', '3D pack openings', 'Animations', 'Packs open with the simple animation.', false),
  ('fx.previews', 'Game previews', 'Animations', 'The clips on the game tiles do not play.', false),
  ('fx.cosmetics', 'Moving cosmetics', 'Animations', 'Cosmetics are shown without movement.', false),
  ('fx.background', 'Moving backgrounds', 'Animations', 'Themes rest.', false),
  ('fx.pages', 'Page and menu transitions', 'Animations', 'Pages change without movement.', false),
  ('fx.music', 'Music', 'Animations', 'No music plays.', false);
insert into public.systems (id, name, area, about) select 'game:' || g.game, coalesce(n.name, initcap(g.game)), 'Single games', 'This game cannot be started. Matches that are already running can be finished.' from public.game_rules g
  left join (values ('carhw', 'Highway Rush'), ('motohw', 'Moto Rush'), ('snake', 'Snake'), ('bricks', 'Brick Breaker'), ('blast', 'Star Blaster'), ('traffic', 'Traffic Dodge'), ('memory', 'Memory Match'), ('mole', 'Whack-a-Mole'), ('react', 'Reaction Test'), ('ttt', 'Tic-Tac-Toe'),
    ('flap', 'Sky Hopper'), ('runner', 'Neon Dash'), ('aim', 'Aim Trainer'), ('color', 'Color Match'), ('mines', 'Minesweeper'), ('slide', 'Slide Puzzle'), ('word', 'Word Scramble'), ('echo', 'Echo Pads'), ('four', 'Connect 4'), ('draw', 'Guess the Drawing'), ('pong', 'Ping Pong'),
    ('trivia', 'Trivia Clash'), ('buzzer', 'Buzzer Battle'), ('typing', 'Typing Race'), ('chess', 'Chess'), ('pool', '8-Ball Pool'), ('sudoku', 'Sudoku'), ('hockey', 'Air Hockey'), ('sort', 'Color Sort'), ('spot', 'Spot the Difference'), ('wordsearch', 'Word Search'),
    ('redlight', 'Red Light Green Light'), ('ghosts', 'Ghost Chase'), ('hoops', 'Basketball Duel'), ('soccer', 'Mini Soccer'), ('golf', 'Mini Golf'), ('maze', 'Maze Runner')) n (game, name) on n.game = g.game order by g.seq;

create function public.is_on(system text) returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((select s.live from public.systems s where s.id = system), true) $$;
create function public.need_on(system text) returns void
language plpgsql stable set search_path = '' as $$ begin if not public.is_on(system) then raise exception 'switched off: %', system using errcode = 'P0001'; end if; end $$;

-- One gate on the tables. The part comes as the trigger's argument, or from what is written.
create function public.gate() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text;
begin
  if tg_table_name = 'game_runs' then perform public.need_on('games'); perform public.need_on('game:' || new.game);
  elsif tg_table_name = 'receipts' then
    k := case new.kind when 'pack' then 'packs' when 'premium' then 'pass' when 'buy_all' then 'market' when 'gift' then 'gifts'
      when 'buy' then case when exists (select 1 from public.shop_items i where i.item = new.result ->> 'item' and i.kind <> 'shop') then 'market' else 'shop' end
      when 'gem' then 'shop' when 'gems' then 'shop' end;
    if k is not null then perform public.need_on(k); end if;
  else perform public.need_on(tg_argv[0]); end if;
  return new;
end $$;
create trigger gate before insert on public.game_runs for each row execute function public.gate();
create trigger gate before insert on public.receipts for each row execute function public.gate();
create trigger gate before insert or update of state on public.friendships for each row execute function public.gate('friends');
create trigger gate before insert on public.messages for each row execute function public.gate('messages');
create trigger gate before insert on public.match_chat for each row execute function public.gate('matchchat');
create trigger gate before insert on public.trades for each row execute function public.gate('trades');
create trigger gate_done before update of state on public.trades for each row when (new.state in ('open', 'done') and old.state <> new.state) execute function public.gate('trades');
create trigger gate before insert on public.login_claims for each row execute function public.gate('rewards');
create trigger gate before insert on public.weekly_claims for each row execute function public.gate('rewards');
create trigger gate before insert on public.achievement_claims for each row execute function public.gate('achievements');
create trigger gate before insert on public.event_claims for each row execute function public.gate('events');
create trigger gate before insert on public.pass_claims for each row execute function public.gate('pass');

-- docs hold several parts. A save must always work, so only the switched-off piece of it is left as it was.
create function public.gate_docs() returns trigger
language plpgsql security definer set search_path = '' as $$
declare had jsonb;
begin
  if new.path like 'matches/%' then
    if not exists (select 1 from public.docs d where d.path = new.path) then perform public.need_on('online'); perform public.need_on('games'); end if;
  elsif new.path like 'players/%' then
    if not public.is_on('board') then return null; end if;
  elsif new.path like 'saves/%' and not public.is_on('cosmetics') then
    select d.data into had from public.docs d where d.path = new.path;
    if had is not null then new.data := new.data || (select coalesce(jsonb_object_agg(k, had -> k), '{}') from unnest(array['wear', 'title', 'av']) k where had ? k); end if;
  end if;
  return new;
end $$;
create trigger zz_gate_docs before insert or update on public.docs for each row when (current_user in ('authenticated', 'anon')) execute function public.gate_docs();

-- Reading other players.
do $$ declare f text := pg_get_functiondef('public.find_players(text)'::regprocedure); g text := pg_get_functiondef('public.profile_of(text)'::regprocedure); begin
  if position('  if t is null' in f) = 0 or position('  return public.card(me, them, true);' in g) = 0 then raise exception 'the search or profile function has changed'; end if;
  execute replace(f, '  if t is null', E'  perform public.need_on(''search'');\n  if t is null');
  execute replace(g, '  return public.card(me, them, true);', E'  if them <> me then perform public.need_on(''profiles''); end if;\n  return public.card(me, them, true);');
end $$;

-- What is off right now. Anyone signed in may know, the page needs it for its maintenance screens.
create function public.systems_off() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_object_agg(s.id, jsonb_build_object('name', s.name, 'mode', s.mode, 'message', s.message, 'back', s.back_at)), '{}') from public.systems s where not s.live
$$;
create function public.owner_systems() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return (select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'area', s.area, 'about', s.about, 'major', s.major, 'live', s.live, 'mode', s.mode, 'message', s.message, 'back', s.back_at, 'at', s.changed_at,
    'by', case when s.changed_by is not null then public.name_of(s.changed_by) end) order by s.seq) from public.systems s);
end $$;
create function public.owner_system_set(system text, live boolean, mode text default 'maintenance', message text default '', back timestamptz default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s public.systems;
begin
  if live is null or coalesce(mode, '') not in ('maintenance', 'disabled') then raise exception 'odd setting' using errcode = 'P0001'; end if;
  if char_length(coalesce(message, '')) > 240 then raise exception 'odd message' using errcode = 'P0001'; end if;
  update public.systems x set live = owner_system_set.live, mode = owner_system_set.mode, message = case when owner_system_set.live then '' else trim(coalesce(owner_system_set.message, '')) end,
    back_at = case when owner_system_set.live then null else back end, changed_at = now(), changed_by = me where x.id = system returning * into s;
  if not found then raise exception 'no such system' using errcode = 'P0001'; end if;
  perform public.owner_note(case when live then 'system on' else 'system off' end, null, jsonb_build_object('system', s.id, 'name', s.name, 'mode', s.mode, 'message', s.message, 'back', s.back_at));
  return jsonb_build_object('id', s.id, 'live', s.live, 'at', s.changed_at);
end $$;

-- Every page learns it with the next sign of life, at the latest after 45 seconds. Live updates make it immediate.
do $$ declare f text := pg_get_functiondef('public.beat(text)'::regprocedure); begin
  if position('''state'', ''active'', ''now'', now(),' in f) = 0 then raise exception 'beat has changed'; end if;
  execute replace(f, '''state'', ''active'', ''now'', now(),', '''state'', ''active'', ''now'', now(), ''off'', public.systems_off(),');
end $$;
revoke execute on function public.is_on(text), public.need_on(text), public.gate(), public.gate_docs(), public.systems_off(), public.owner_systems(), public.owner_system_set(text, boolean, text, text, timestamptz) from public, anon, authenticated;
grant execute on function public.systems_off(), public.owner_systems(), public.owner_system_set(text, boolean, text, text, timestamptz) to authenticated;
