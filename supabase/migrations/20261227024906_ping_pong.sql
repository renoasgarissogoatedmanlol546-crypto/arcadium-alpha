-- Lets the server pay rewards for Ping Pong. Not a daily challenge game (goal is null), so the order of daily games stays the same.
insert into public.game_rules (game, par, goal, seq) values ('pong', 250, null, 21) on conflict (game) do nothing;
