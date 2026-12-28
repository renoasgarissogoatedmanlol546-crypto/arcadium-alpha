-- Taking ARC, Gems or XP away needs a reason, and the player gets a full notice: what changed, from what to what, why, and a case number.
-- The reasons are also in online/safety.js (TAKEN), with the words the player reads.
drop function public.owner_take(uuid, uuid, bigint, bigint, bigint, text);
create function public.owner_take(request uuid, who uuid, arc bigint default 0, gems bigint default 0, xp bigint default 0, why text default '', reason text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; was public.receipts; res jsonb; took jsonb; have numeric; had_gems bigint; line text;
  note text := left(trim(regexp_replace(coalesce(why, ''), '[[:cntrl:]]+', ' ', 'g')), 500);
begin
  arc := coalesce(arc, 0); gems := coalesce(gems, 0); xp := coalesce(xp, 0); reason := coalesce(nullif(reason, ''), 'Another reason');
  if request is null or least(arc, gems, xp) < 0 or greatest(arc, gems, xp) = 0 then raise exception 'odd amount' using errcode = 'P0001'; end if;
  if reason <> all (array['Added by mistake', 'Technical error', 'Account correction', 'You asked for it', 'Using a bug', 'Cheating or unfair play', 'Misuse of trades or gifts', 'Breaking the Community Guidelines', 'Another reason'])
    or (reason = 'Another reason' and char_length(note) < 3) then raise exception 'say why' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  select * into was from public.receipts r where r.id = request;
  if found then return was.result; end if;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  had_gems := coalesce((select w.gems from public.wallets w where w.player_id = who for update), 0);
  arc := least(arc, floor(public.num(s -> 'arc'))); xp := least(xp, floor(public.num(s -> 'xp'))); gems := least(gems, had_gems);
  if greatest(arc, gems, xp) <= 0 then raise exception 'nothing to take' using errcode = 'P0001'; end if;
  have := public.num(s -> 'arc') - arc; took := jsonb_build_object('arc', arc, 'gems', gems, 'xp', xp); line := left(reason || case when note = '' then '' else ': ' || note end, 140);
  res := jsonb_build_object('id', request, 'kind', 'owner_take', 'who', who, 'took', took);
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_take', res);
  update public.docs d set data = s || jsonb_build_object('arc', have, 'xp', public.num(s -> 'xp') - xp) || public.save_at(s) where d.path = 'saves/' || who;
  update public.docs d set data = d.data || jsonb_build_object('money', have) where d.path = 'players/' || who;   -- the leaderboard, also while they are away
  perform public.book('owner_grant', 'ARC', 'player:' || who, 'system', arc, request, null, line);
  perform public.add_gems(who, -gems, 'owner_grant', line);
  perform public.owner_note('take', who, took || jsonb_build_object('why', line));
  -- had and taken are text: a browser number is only exact up to about nine quadrillion.
  perform public.tell(who, 'grant', jsonb_build_object('arc', -arc, 'gems', -gems, 'xp', -xp, 'why', note, 'reason', reason, 'case', request, 'name', s ->> 'name',
    'had', jsonb_build_object('arc', floor(public.num(s -> 'arc'))::text, 'gems', had_gems::text, 'xp', floor(public.num(s -> 'xp'))::text), 'taken', jsonb_build_object('arc', arc::text, 'gems', gems::text, 'xp', xp::text)));
  return res;
end $$;
revoke execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text, text) to authenticated;

select public.ship_update('2026-12-account-notices', $u${"title": "Clear account notices", "summary": "If your balance or XP is corrected, a detailed notice now tells you what changed and why.", "kind": "small", "cats": ["improvements"],
  "body": [{"cat": "improvements", "title": "Improved", "items": [{"t": "Account notices", "d": "The notice shows your balance before and after, the reason, the date and a case number. You can read it again under Alerts."}]}]}$u$, true);
