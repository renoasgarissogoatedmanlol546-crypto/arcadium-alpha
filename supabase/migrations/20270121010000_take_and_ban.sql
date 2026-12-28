-- The owner can ban a player in the same step as taking things away. The player reads one notice about both.
drop function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text, boolean);
create function public.owner_take(request uuid, who uuid, arc bigint default 0, gems bigint default 0, xp bigint default 0, why text default '', reason text default '', looks boolean default false, ban text default '', hours numeric default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; was public.receipts; res jsonb; took jsonb; have numeric; had_gems bigint; line text; gone text[] := '{}'; pid uuid;
  note text := left(trim(regexp_replace(coalesce(why, ''), '[[:cntrl:]]+', ' ', 'g')), 500);
begin
  arc := coalesce(arc, 0); gems := coalesce(gems, 0); xp := coalesce(xp, 0); reason := coalesce(nullif(reason, ''), 'Another reason');
  if request is null or least(arc, gems, xp) < 0 or (greatest(arc, gems, xp) = 0 and looks is not true) then raise exception 'odd amount' using errcode = 'P0001'; end if;
  if reason <> all (array['Added by mistake', 'Technical error', 'Account correction', 'You asked for it', 'Using a bug', 'Cheating or unfair play', 'Misuse of trades or gifts', 'Breaking the Community Guidelines', 'Another reason'])
    or (reason = 'Another reason' and char_length(note) < 3) then raise exception 'say why' using errcode = 'P0001'; end if;
  -- A mistake or a wish of the player is no reason for a ban.
  if coalesce(ban, '') not in ('', 'temp', 'ever') or (ban = 'temp' and hours is null) then raise exception 'odd date' using errcode = 'P0001'; end if;
  if ban <> '' and reason = any (array['Added by mistake', 'Technical error', 'Account correction', 'You asked for it']) then raise exception 'say why' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  select * into was from public.receipts r where r.id = request;
  if found then return was.result; end if;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  had_gems := coalesce((select w.gems from public.wallets w where w.player_id = who for update), 0);
  arc := least(arc, floor(public.num(s -> 'arc'))); xp := least(xp, floor(public.num(s -> 'xp'))); gems := least(gems, had_gems);
  -- Cars and motorcycles stay, and so does what only the owner can have.
  if looks then select coalesce(array_agg(c.item order by c.rarity desc, c.name), '{}') into gone from public.catalog c where coalesce(s -> 'own', '[]') ? c.item and c.slot not in ('car', 'bike') and not c.owner_only; end if;
  if greatest(arc, gems, xp, cardinality(gone)) <= 0 then raise exception 'nothing to take' using errcode = 'P0001'; end if;
  have := public.num(s -> 'arc') - arc; took := jsonb_build_object('arc', arc, 'gems', gems, 'xp', xp); line := left(reason || case when note = '' then '' else ': ' || note end, 140);
  res := jsonb_build_object('id', request, 'kind', 'owner_take', 'who', who, 'took', took, 'items', to_jsonb(gone), 'ban', coalesce(ban, ''));
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_take', res);
  perform public.swap_items(who, s || jsonb_build_object('arc', have, 'xp', public.num(s -> 'xp') - xp) || case when s ->> 'title' = any (gone) then '{"title": ""}'::jsonb else '{}' end || case when s ->> 'av' = any (gone) then '{"av": "🙂"}'::jsonb else '{}' end || case when looks then '{"pend": {}}'::jsonb else '{}' end, gone, '{}');
  update public.docs d set data = d.data || jsonb_build_object('money', have) || (select jsonb_build_object('wear', coalesce(q.data -> 'wear', '{}'), 'av', coalesce(q.data -> 'av', '""')) from public.docs q where q.path = 'saves/' || who) where d.path = 'players/' || who;   -- the leaderboard, also while they are away
  perform public.book('owner_grant', 'ARC', 'player:' || who, 'system', arc, request, null, line);
  perform public.add_gems(who, -gems, 'owner_grant', line);
  perform public.owner_note('take', who, took || jsonb_build_object('why', line) || case when looks then jsonb_build_object('cosmetics', cardinality(gone)) else '{}' end);
  -- In the same transaction, so there is never only half of it.
  if ban <> '' then pid := public.punish(who, 'ban', case when ban = 'temp' then hours end, case when reason = 'Another reason' then note else reason end, null, me, 'owner'); end if;
  -- had and taken are text: a browser number is only exact up to about nine quadrillion.
  perform public.tell(who, 'grant', jsonb_build_object('arc', -arc, 'gems', -gems, 'xp', -xp, 'why', note, 'reason', reason, 'case', request, 'name', s ->> 'name', 'items', to_jsonb(gone), 'penalty', pid,
    'had', jsonb_build_object('arc', floor(public.num(s -> 'arc'))::text, 'gems', had_gems::text, 'xp', floor(public.num(s -> 'xp'))::text), 'taken', jsonb_build_object('arc', arc::text, 'gems', gems::text, 'xp', xp::text)));
  return res;
end $$;
revoke execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text, boolean, text, numeric) from public, anon, authenticated;
grant execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text, boolean, text, numeric) to authenticated;

-- What was taken together with a ban, for the notice a banned player sees instead of the page.
do $$ declare f text := pg_get_functiondef('public.my_record()'::regprocedure); begin
  if position('''penalties'', coalesce(' in f) = 0 then raise exception 'my_record has changed'; end if;
  execute replace(f, '''penalties'', coalesce(', '''took'', coalesce((select jsonb_agg(i.data || jsonb_build_object(''at'', i.at, ''note'', i.id)) from public.inbox i where i.player_id = me and i.kind = ''grant'' and i.data ->> ''penalty'' is not null), ''[]''), ''penalties'', coalesce(');
end $$;

select public.ship_update('2026-12-account-notices', $u${"title": "Clearer account notices", "summary": "A notice about your account now explains the whole decision in one place.", "kind": "small", "cats": ["improvements"],
  "body": [{"cat": "improvements", "title": "Improved", "items": [{"t": "Account notices", "d": "A notice about your account now shows what changed, why, and what you can do next, all in one place."}]}]}$u$, true);
