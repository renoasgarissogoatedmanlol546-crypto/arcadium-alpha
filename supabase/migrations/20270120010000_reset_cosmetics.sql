-- The owner can also take every cosmetic, title and avatar at once, in the same step and with the same notice.
drop function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text);
create function public.owner_take(request uuid, who uuid, arc bigint default 0, gems bigint default 0, xp bigint default 0, why text default '', reason text default '', looks boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; was public.receipts; res jsonb; took jsonb; have numeric; had_gems bigint; line text; gone text[] := '{}';
  note text := left(trim(regexp_replace(coalesce(why, ''), '[[:cntrl:]]+', ' ', 'g')), 500);
begin
  arc := coalesce(arc, 0); gems := coalesce(gems, 0); xp := coalesce(xp, 0); reason := coalesce(nullif(reason, ''), 'Another reason');
  if request is null or least(arc, gems, xp) < 0 or (greatest(arc, gems, xp) = 0 and looks is not true) then raise exception 'odd amount' using errcode = 'P0001'; end if;
  if reason <> all (array['Added by mistake', 'Technical error', 'Account correction', 'You asked for it', 'Using a bug', 'Cheating or unfair play', 'Misuse of trades or gifts', 'Breaking the Community Guidelines', 'Another reason'])
    or (reason = 'Another reason' and char_length(note) < 3) then raise exception 'say why' using errcode = 'P0001'; end if;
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
  res := jsonb_build_object('id', request, 'kind', 'owner_take', 'who', who, 'took', took, 'items', to_jsonb(gone));
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_take', res);
  perform public.swap_items(who, s || jsonb_build_object('arc', have, 'xp', public.num(s -> 'xp') - xp) || case when s ->> 'title' = any (gone) then '{"title": ""}'::jsonb else '{}' end || case when s ->> 'av' = any (gone) then '{"av": "🙂"}'::jsonb else '{}' end || case when looks then '{"pend": {}}'::jsonb else '{}' end, gone, '{}');
  update public.docs d set data = d.data || jsonb_build_object('money', have) || (select jsonb_build_object('wear', coalesce(q.data -> 'wear', '{}'), 'av', coalesce(q.data -> 'av', '""')) from public.docs q where q.path = 'saves/' || who) where d.path = 'players/' || who;   -- the leaderboard, also while they are away
  perform public.book('owner_grant', 'ARC', 'player:' || who, 'system', arc, request, null, line);
  perform public.add_gems(who, -gems, 'owner_grant', line);
  perform public.owner_note('take', who, took || jsonb_build_object('why', line) || case when looks then jsonb_build_object('cosmetics', cardinality(gone)) else '{}' end);
  -- had and taken are text: a browser number is only exact up to about nine quadrillion.
  perform public.tell(who, 'grant', jsonb_build_object('arc', -arc, 'gems', -gems, 'xp', -xp, 'why', note, 'reason', reason, 'case', request, 'name', s ->> 'name', 'items', to_jsonb(gone),
    'had', jsonb_build_object('arc', floor(public.num(s -> 'arc'))::text, 'gems', had_gems::text, 'xp', floor(public.num(s -> 'xp'))::text), 'taken', jsonb_build_object('arc', arc::text, 'gems', gems::text, 'xp', xp::text)));
  return res;
end $$;
revoke execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text, boolean) from public, anon, authenticated;
grant execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text, boolean) to authenticated;

-- A notice counts as read when the player closes it, not when a page has fetched it: a page from before a release, or one that reloads, must not use it up.
create function public.my_notices(done bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if done is not null then update public.inbox i set data = i.data || '{"read": true}' where i.id = done and i.player_id = auth.uid() and i.kind = 'grant' and i.data ? 'case'; end if;
  return coalesce((select jsonb_agg(to_jsonb(x) - 'player_id' order by x.id) from (select * from public.inbox i where i.player_id = auth.uid() and i.kind = 'grant' and i.data ? 'case' and not i.data ? 'read' order by i.id desc limit 5) x), '[]');
end $$;
revoke execute on function public.my_notices(bigint) from public, anon, authenticated;
grant execute on function public.my_notices(bigint) to authenticated;

select public.ship_update('2026-12-character-prices', $u${"title": "Clearer prices on the Character page", "summary": "Prices on the Character page now show in the same ARC box as your balance.", "kind": "small", "cats": ["improvements", "fixes"],
  "body": [{"cat": "improvements", "title": "Improved", "items": [{"t": "Prices on the Character page", "d": "Each price now has the coin and the same box as your ARC balance in the top left."}]}, {"cat": "fixes", "title": "Fixed", "items": [{"t": "Account notices", "d": "A detailed notice about your account now stays until you have closed it, and opens again on your next visit if you missed it."}]}]}$u$, true);
