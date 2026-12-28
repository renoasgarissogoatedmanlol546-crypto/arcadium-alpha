-- Event quests: more things to do, several items as a reward, one last quest for finishing the others, and three days after the end to collect.
-- The table is still called event_challenges.
alter table public.event_challenges add column items text[] not null default '{}' check (cardinality(items) <= 8);
update public.event_challenges set items = array[item] where item is not null;
alter table public.event_challenges drop column item;

-- Progress of one quest. 'quests' counts the other quests of the event that this player has claimed.
create function public.quest_have(who uuid, c public.event_challenges, a timestamptz, b timestamptz) returns bigint
language plpgsql stable set search_path = '' as $$
declare n bigint; g text := split_part(c.metric, ':', 2);
begin
  if c.metric = 'quests' then
    select count(*) into n from public.event_claims k join public.event_challenges q on q.id = k.challenge where k.player_id = who and q.event = c.event and q.id <> c.id and q.metric <> 'quests';
  elsif c.metric like 'win:%' then
    select count(*) into n from public.game_runs q where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.won and q.game = g;
  elsif c.metric like 'score:%' then
    -- The best score in one game, without the bonus for the difficulty.
    select floor(max(q.score / (array[1, 1.25, 1.6, 2])[q.diff + 1])) into n from public.game_runs q where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.game = g;
  elsif c.metric in ('extreme', 'full', 'login') then
    if c.metric = 'login' then select count(*) into n from public.login_claims l where l.player_id = who and l.day >= public.utc_day(a) and l.day <= public.utc_day(b);
    else select case c.metric when 'extreme' then count(*) filter (where q.diff = 3) else count(distinct q.game) filter (where q.par) end into n from public.game_runs q where q.player_id = who and q.finished_at >= a and q.finished_at < b and q.counted; end if;
  else n := public.have_between(who, a, b, c.metric); end if;
  return coalesce(n, 0);
end $$;
create function public.quest_metric(m text) returns boolean
language sql stable set search_path = '' as $$
  select m in ('runs', 'modes', 'wins', 'arc', 'days', 'par', 'hard', 'daily', 'streak', 'extreme', 'full', 'login', 'quests')
    or (split_part(m, ':', 1) in ('game', 'win', 'score') and exists (select 1 from public.game_rules g where g.game = split_part(m, ':', 2)))
$$;

create or replace function public.claim_event(request uuid, challenge uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; c public.event_challenges; e public.events; things jsonb;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  select * into c from public.event_challenges q where q.id = challenge;
  -- What was finished in time can be collected for three more days. Progress stops at the end of the event.
  select * into e from public.events q where q.id = c.event and q.live and now() >= q.starts_at and now() < q.ends_at + interval '3 days';
  if e.id is null then raise exception 'event is over' using errcode = 'P0001'; end if;
  if public.quest_have(s.uid, c, e.starts_at, e.ends_at) < c.goal then raise exception 'not finished' using errcode = 'P0001'; end if;
  insert into public.event_claims (player_id, challenge) values (s.uid, c.id) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  select coalesce(jsonb_agg(x.i), '[]') into things from unnest(c.items) x (i) where not s.own ? x.i;
  -- What the owner typed is what is paid. The multipliers are for games.
  return public.give(request, s, 'event', c.arc, c.xp, c.gems, things, jsonb_build_object('why', c.title, 'x', 1, 'challenge', c.id));
end $$;

create or replace function public.events_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.need_player();
begin
  return jsonb_build_object('now', floor(extract(epoch from now()) * 1000), 'arc_x', public.arc_x(), 'xp_x', public.xp_x(), 'events', coalesce((select jsonb_agg(x.j order by x.at) from (
    select e.starts_at at, to_jsonb(e) - 'updated_at' || jsonb_build_object('on', now() >= e.starts_at, 'collect', e.ends_at + interval '3 days',
      -- Before the start the contents stay secret. After the end only quests can still be collected.
      'items', case when now() >= e.starts_at then e.items else '[]' end, 'pack', case when now() >= e.starts_at then e.pack end,
      'challenges', coalesce((select jsonb_agg(to_jsonb(c) || jsonb_build_object('have', case when now() >= e.starts_at then least(c.goal, public.quest_have(me, c, e.starts_at, e.ends_at)) else 0 end,
        'claimed', exists (select 1 from public.event_claims k where k.player_id = me and k.challenge = c.id)) order by c.n, c.title) from public.event_challenges c where c.event = e.id), '[]')) j
    from public.events e where e.live and e.ends_at + interval '3 days' > now()) x), '[]'));
end $$;

do $do$
declare was text := pg_get_functiondef('public.owner_event_save(jsonb)'::regprocedure); a text; b text; i integer; pairs text[] := array[
  $a$if n > 12 or not (x ->> 'metric' in ('runs', 'modes', 'wins', 'arc', 'days', 'par', 'hard', 'daily', 'streak') or (x ->> 'metric' like 'game:%' and exists (select 1 from public.game_rules g where g.game = substr(x ->> 'metric', 6))))$a$,
  $b$if n > 24 or not coalesce(public.quest_metric(x ->> 'metric'), false)$b$,
  -- Event items are bound, so they cannot be sold or traded. A quest is the one thing that gives them.
  $a$or (nullif(x ->> 'item', '') is not null and not exists (select 1 from public.catalog c where c.item = x ->> 'item' and not c.bound))$a$,
  $b$or exists (select 1 from jsonb_array_elements_text(coalesce(x -> 'items', '[]')) i (k) left join public.catalog c on c.item = i.k where c.item is null or c.owner_only or (c.bound and not c.event_only))$b$,
  $a$gems, xp, item) values$a$, $b$gems, xp, items) values$b$,
  $a$nullif(x ->> 'item', ''))$a$, $b$array(select distinct jsonb_array_elements_text(coalesce(x -> 'items', '[]'))))$b$,
  $a$item = excluded.item where$a$, $b$items = excluded.items where$b$];
begin
  for i in 1 .. cardinality(pairs) / 2 loop
    a := pairs[i * 2 - 1]; b := pairs[i * 2];
    if position(a in was) = 0 then raise exception 'owner_event_save has changed at step %, write this migration again', i; end if;
    was := replace(was, a, b);
  end loop;
  execute was;
end $do$;

revoke execute on function public.quest_have(uuid, public.event_challenges, timestamptz, timestamptz), public.quest_metric(text) from public, anon, authenticated;

-- CHRISTMAS START (made by tools/build-catalog.cjs from Cosmetics.XMAS_EVENT in cosmetics/xmas.js)
with e as (insert into public.events (name, look, blurb, say, starts_at, ends_at, live) values ('ARCADIUM Christmas', 'xmas', 'Finish quests to earn Christmas outfits for every character. Finish all of them and Beacon, the red-nosed reindeer, comes home with you.', 'ARCADIUM Christmas has started. New quests give limited outfits.', now(), now() + interval '21 days', true) returning id)
insert into public.event_challenges (event, n, title, metric, goal, arc, gems, xp, items) select e.id, v.* from e, (values
  (1, 'First snow', 'runs', 5, 250, 0, 100, array['w:x_sweater']),
  (2, 'Wrapping day', 'modes', 5, 300, 0, 150, array['w:x_elf', 'w:x_cookie']),
  (3, 'Letter to the North Pole', 'daily', 2, 300, 2, 150, array['w:x_santahat']),
  (4, 'An evening by the fire', 'days', 3, 400, 2, 200, array['w:x_fireside']),
  (5, 'Snowball fight', 'wins', 10, 500, 3, 250, array['w:x_snowman']),
  (6, 'Sweet tooth', 'full', 5, 500, 3, 250, array['w:x_candycane', 'w:x_nutcracker']),
  (7, 'Unwrap it already', 'runs', 40, 600, 3, 300, array['w:x_gift']),
  (8, 'Carry the sack', 'arc', 5000, 600, 5, 300, array['w:x_sack']),
  (9, 'Star on top', 'streak', 4, 700, 5, 300, array['w:x_treestar']),
  (10, 'Shake the globe', 'par', 25, 800, 5, 400, array['w:x_snowglobe']),
  (11, 'The gingerbread throne', 'modes', 20, 900, 8, 500, array['w:x_gingerking', 'w:x_treegown']),
  (12, 'Frozen solid', 'hard', 30, 1000, 8, 500, array['w:x_icequeen', 'w:x_warden']),
  (13, 'Dash through the snow', 'extreme', 10, 1200, 10, 600, array['w:x_sleigh']),
  (14, 'Midnight delivery', 'days', 7, 1500, 10, 700, array['w:x_santa']),
  (15, 'A red light in the fog', 'quests', 14, 5000, 100, 1500, array['w:x_reindeer'])) v;
-- CHRISTMAS END
