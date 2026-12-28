-- Kart Clash, and the live channel for games where players meet. Same id, rewards and highest score as games/next.js, checked by tools/build-catalog.cjs.
insert into public.game_rules (game, par, goal, seq, cap, cat) values
  ('kart', 900, null, 47, 2000, 'Racing')
on conflict (game) do nothing;
insert into public.systems (id, name, area, about) values
  ('game:kart', 'Kart Clash', 'Single games', 'This game cannot be started. Matches that are already running can be finished.')
on conflict (id) do nothing;
insert into public.duel_rules (game, secs, pace) values ('kart', 150, 20) on conflict (game) do nothing;

/* ---------- the live channel ---------- */
-- A match has the topic 'duel-' and its code. Only the players in it can listen and speak there, and only while it runs. Nothing is stored.
create function public.duel_here(topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.duel_seats s join public.duels d on d.code = s.code where topic ~ '^duel-[A-Z0-9]{5}$' and s.code = substr(topic, 6) and s.player_id = (select auth.uid()) and not s.away and d.state <> 'done')
$$;
revoke execute on function public.duel_here(text) from public, anon; grant execute on function public.duel_here(text) to authenticated;
create policy "Players of a match hear each other" on realtime.messages for select to authenticated using (extension = 'broadcast' and (select public.duel_here((select realtime.topic()))));
create policy "Players of a match tell each other" on realtime.messages for insert to authenticated with check (extension = 'broadcast' and (select public.duel_here((select realtime.topic()))));

/* ---------- the race: the server counts checkpoints and keeps the time ---------- */
create or replace function public.duel_tell(room text, score integer default null, detail jsonb default null, done boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player('match'); d public.duels; s public.duel_seats; r public.duel_rules; pts integer; g numeric; ran numeric; line numeric;
begin
  select * into s from public.duel_seats q where q.code = duel_tell.room and q.player_id = me; if s.code is null then raise exception 'not in this match' using errcode = 'P0001'; end if;
  select * into d from public.duels q where q.code = duel_tell.room for update; select * into s from public.duel_seats q where q.code = d.code and q.player_id = me; select * into r from public.duel_rules q where q.game = d.game;
  update public.duel_seats q set seen_at = now(), away = false where q.code = d.code and q.player_id = me and not (q.away and d.state = 'done');
  if d.state = 'lobby' then
    delete from public.duel_seats q where q.code = d.code and q.seen_at < now() - interval '30 seconds';
    if not exists (select 1 from public.duel_seats q where q.code = d.code and q.player_id = d.host) then update public.duels q set host = me where q.code = d.code; end if;
  elsif d.state = 'play' and not s.done and now() >= d.starts_at and now() <= d.ends_at + interval '6 seconds' then
    ran := extract(epoch from now() - d.starts_at);
    if detail is not null and (jsonb_typeof(detail) <> 'object' or length(detail::text) > 600) then raise exception 'odd score' using errcode = 'P0001'; end if;
    -- rubble sent to the others in Block Builder: no more than fast play can really send
    if d.game = 'blocks' and detail ? 'sent' then detail := detail || jsonb_build_object('sent', least(floor(extract(epoch from now() - d.starts_at) * 0.6), greatest(0, coalesce(public.num(detail -> 'sent'), 0)))); end if;
    if d.game = 'bowling' then
      -- throws can be added, never changed, and nobody throws faster than every two seconds
      if detail is not null then
        pts := public.bowling_score(detail -> 'rolls'); if pts is null or jsonb_array_length(detail -> 'rolls') > 1 + extract(epoch from now() - d.starts_at) / 2 or exists (select 1 from jsonb_array_elements(s.detail -> 'rolls') with ordinality a (x, o) where detail -> 'rolls' -> (o::integer - 1) is distinct from x) then raise exception 'odd score' using errcode = 'P0001'; end if;
      end if;
    elsif d.game = 'kart' then
      -- a race: how many of the 24 checkpoints were passed, and the time at the line. Nobody is faster than two seconds a checkpoint, and the time has to fit the clock here
      if detail is not null then
        g := public.num(detail -> 'g'); if g <> floor(g) or g < coalesce(public.num(s.detail -> 'g'), 0) or g > 24 or g > 1 + ran / 2 then raise exception 'odd score' using errcode = 'P0001'; end if;
        line := public.num(detail -> 't'); detail := detail - 't'; if g = 24 and duel_tell.done then detail := detail || jsonb_build_object('t', round(least(greatest(line, ran - 2.5, 48), ran), 2)); end if;
        pts := g * 5 + case when detail ? 't' then greatest(0, round((r.secs - public.num(detail -> 't')) * 20)) else 0 end;
      end if;
    elsif duel_tell.score is not null then pts := least(greatest(duel_tell.score, 0), (select g.cap from public.game_rules g where g.game = d.game), ceil((extract(epoch from now() - d.starts_at) + 2) * r.pace)::integer); end if;
    update public.duel_seats q set score = greatest(q.score, coalesce(pts, 0)), detail = coalesce(duel_tell.detail, q.detail), done = duel_tell.done where q.code = d.code and q.player_id = me;
  end if;
  perform public.duel_close(d.code); return public.duel_view(me, d.code);
end $$;


select public.ship_update('2026-12-kart-clash', $u${"title":"Kart Clash is here","kind":"major","cats":["games","features"],"summary":"Race karts over three tracks, against five computer drivers or live against up to three other players.","body":[{"cat":"games","title":"New game","items":[{"t":"Kart Clash","d":"Drift through bends for a turbo, jump ramps, find the shortcut on every track and use what the boxes give you: a turbo, a slick, a zap or a bubble.","star":true},{"t":"Three tracks","d":"Sunset Bay by the sea, the ice of Frostpeak Pass and the Neon Skyway high above the city. The best three of the cup stand on the podium."}]},{"cat":"features","title":"Play online","items":[{"t":"Live races","d":"See the other players drive, bump and drift on the same track, and use boxes on them. The first across the line wins.","star":true},{"t":"Your kart","d":"Choose its color and your driver under Look."}]}]}$u$);
