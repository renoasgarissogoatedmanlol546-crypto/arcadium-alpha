-- Earrings and outfits shaped like a dress are for female characters only. Tournaments are gone, and so is their achievement.
alter table public.catalog add column body text check (body in ('female', 'male'));
comment on column public.catalog.body is 'Who can wear it. Empty: everyone. Same as bodyFor() in cosmetics/kit.js.';
-- BODY START (made by tools/build-catalog.cjs)
update public.catalog set body = 'female' where slot in ('makeup', 'ear') or item in ('w:e_honey', 'w:e_crane', 'w:l_peacock', 'w:l_glass', 'w:l_sand', 'w:l_kitsune', 'w:l_carousel', 'w:l_koi', 'w:l_garden', 'w:a_library', 'w:a_city', 'w:a_sun', 'w:a_moth', 'w:a_theatre', 'w:a_seasons', 'w:a_porcelain', 'w:a_cards');
update public.catalog set body = 'male' where slot in ('beard');
-- BODY END

-- Internal: can the character in this save wear something made for this body?
create function public.can_wear(save jsonb, body text) returns boolean
language sql immutable set search_path = '' as $$ select body is null or body = case when save -> 'wear' ->> 'body' = 'female' then 'female' else 'male' end $$;
revoke execute on function public.can_wear(jsonb, text) from public, anon, authenticated;

-- What a pack can hold for this player: nothing the character cannot wear, unless the whole category is for the other body and was chosen on purpose.
create or replace function public.pack_pick(save jsonb, pack text, rarity integer) returns text
language sql volatile set search_path = '' as $$
  select p.item from public.pack_items p join public.catalog c on c.item = 'w:' || p.item and c.enabled
  where p.rarity = pack_pick.rarity and (pack = 'All' or p.category = pack) and (public.can_wear(save, c.body) or pack in ('Makeup', 'Beards'))
    and not case when jsonb_typeof(save -> 'own') = 'array' then save -> 'own' else '[]'::jsonb end ? ('w:' || p.item)
  order by gen_random_uuid() limit 1
$$;

-- Same as before, except that the day 7 cosmetic follows the same rule.
create or replace function public.claim_login(request uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; today date := public.utc_day(now()); n integer; r public.login_rewards; x numeric := public.arc_x(); thing text; extra integer := 0;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  n := public.login_step(s.uid, today);
  insert into public.login_claims (player_id, day, step) values (s.uid, today, n) on conflict do nothing;
  if not found then raise exception 'already claimed' using errcode = 'P0001'; end if;
  select * into r from public.login_rewards q where q.step = n;
  if r.cosmetic then
    -- A random Epic the player does not own and can wear. Never a pass or exclusive item.
    select i.item into thing from public.shop_items i join public.catalog c on c.item = i.item and c.enabled and c.rarity = 3 and not c.bound where i.item like 'w:%' and not s.own ? i.item
      and public.can_wear(s.save, c.body) order by gen_random_uuid() limit 1;
    if thing is null then extra := 40; end if;
  end if;
  -- ARC and gems are multiplied once, the cosmetic is not.
  return public.give(request, s, 'login', floor(r.arc * x)::bigint, 0, (r.gems + extra) * public.reward_x(now()), case when thing is null then '[]'::jsonb else jsonb_build_array(thing) end, jsonb_build_object('why', 'Day ' || n, 'x', x, 'step', n));
end $$;
drop function public.other_body(jsonb);

-- The achievements that exist. Whoever has all of them gets the completion prize.
-- ACHIEVEMENTS START (made by tools/build-catalog.cjs)
insert into public.achievements (name) values ('First bite'), ('Long boi'), ('Venom'), ('Ouroboros'), ('Chip away'), ('Demolition'), ('Hard hat'), ('Wrecking ball'), ('Pew pew'), ('Belt cleaner'), ('Ace pilot'), ('Last starfighter'), ('Look both ways'), ('Untouchable'), ('Rush hour'), ('Gridlock ghost'), ('Sharp eye'), ('Art critic'), ('Quick read'), ('Mind reader'), ('Flashback'), ('Elephant mind'), ('Sharp recall'), ('Total recall'), ('Bonk'), ('Mole patrol'), ('Quick mallet'), ('Whack legend'), ('Awake'), ('Lightning nerves'), ('Twitch'), ('Precognition'), ('Stalemate'), ('Three in a row'), ('Outsmarted'), ('Unbeatable you'), ('Liftoff'), ('Sky captain'), ('Headwind'), ('Storm rider'), ('Warm-up jog'), ('Marathon'), ('Sprinter'), ('Blur'), ('On target'), ('Sharpshooter'), ('Steady hand'), ('Needle eye'), ('True colors'), ('Chromatic'), ('Focused'), ('Unfoolable'), ('Safe step'), ('Bomb squad'), ('Defuser'), ('Nerves of steel'), ('In order'), ('Slick slider'), ('Shuffle master'), ('Grand unscrambler'), ('Spelled out'), ('Wordsmith'), ('Lexicon'), ('Human dictionary'), ('Repeat after me'), ('Total echo'), ('Good ear'), ('Perfect pitch'), ('Full board'), ('Connected'), ('Strategist'), ('Grandmaster'), ('Learner permit'), ('Road legend'), ('Daredevil'), ('Death wish'), ('Kickstart'), ('Iron rider'), ('Lane splitter'), ('Ghost rider'), ('First serve'), ('Table titan'), ('Spin doctor'), ('Paddle master'), ('First steps'), ('Arcade regular'), ('Score hunter'), ('Rising star'), ('Grand tour'), ('One more run'), ('Regular'), ('Challenger'), ('Daily devotee'), ('Hot streak'), ('Winner''s circle'), ('Gentle start'), ('Into the fire'), ('Every setting'), ('Plus one'), ('Squad'), ('Public figure'), ('Picking favorites'), ('New wheels'), ('Royalty'), ('Angelic'), ('Knighted'), ('Spacefarer'), ('Punk''s not dead'), ('Cyborg'), ('Head to toe'), ('Two wheels'), ('Full garage'), ('Collector'), ('Entitled'), ('Pocket change'), ('Saver'), ('Pass holder'), ('Pass veteran') on conflict do nothing;
delete from public.achievements where name not in ('First bite', 'Long boi', 'Venom', 'Ouroboros', 'Chip away', 'Demolition', 'Hard hat', 'Wrecking ball', 'Pew pew', 'Belt cleaner', 'Ace pilot', 'Last starfighter', 'Look both ways', 'Untouchable', 'Rush hour', 'Gridlock ghost', 'Sharp eye', 'Art critic', 'Quick read', 'Mind reader', 'Flashback', 'Elephant mind', 'Sharp recall', 'Total recall', 'Bonk', 'Mole patrol', 'Quick mallet', 'Whack legend', 'Awake', 'Lightning nerves', 'Twitch', 'Precognition', 'Stalemate', 'Three in a row', 'Outsmarted', 'Unbeatable you', 'Liftoff', 'Sky captain', 'Headwind', 'Storm rider', 'Warm-up jog', 'Marathon', 'Sprinter', 'Blur', 'On target', 'Sharpshooter', 'Steady hand', 'Needle eye', 'True colors', 'Chromatic', 'Focused', 'Unfoolable', 'Safe step', 'Bomb squad', 'Defuser', 'Nerves of steel', 'In order', 'Slick slider', 'Shuffle master', 'Grand unscrambler', 'Spelled out', 'Wordsmith', 'Lexicon', 'Human dictionary', 'Repeat after me', 'Total echo', 'Good ear', 'Perfect pitch', 'Full board', 'Connected', 'Strategist', 'Grandmaster', 'Learner permit', 'Road legend', 'Daredevil', 'Death wish', 'Kickstart', 'Iron rider', 'Lane splitter', 'Ghost rider', 'First serve', 'Table titan', 'Spin doctor', 'Paddle master', 'First steps', 'Arcade regular', 'Score hunter', 'Rising star', 'Grand tour', 'One more run', 'Regular', 'Challenger', 'Daily devotee', 'Hot streak', 'Winner''s circle', 'Gentle start', 'Into the fire', 'Every setting', 'Plus one', 'Squad', 'Public figure', 'Picking favorites', 'New wheels', 'Royalty', 'Angelic', 'Knighted', 'Spacefarer', 'Punk''s not dead', 'Cyborg', 'Head to toe', 'Two wheels', 'Full garage', 'Collector', 'Entitled', 'Pocket change', 'Saver', 'Pass holder', 'Pass veteran');
-- ACHIEVEMENTS END
