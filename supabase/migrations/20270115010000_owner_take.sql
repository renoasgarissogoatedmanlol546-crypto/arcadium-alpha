-- The owner can send larger gifts, and take ARC, Gems or XP away. The Hanukkah theme is gone.

update public.settings s set value = '{"id": "", "until": null}' where s.key = 'theme' and s.value ->> 'id' = 'hanukkah';

-- One gift: up to 999,999,999,999,999,999 ARC and as many Gems. A balance stops at nine quintillion, close to the most a bigint column can hold.
do $$ declare f text := pg_get_functiondef('public.owner_gift(uuid, uuid, jsonb, text)'::regprocedure); a constant text := 'greatest(arc, gems) > 1000000000000 '; b constant text := 'if arc + gems + xp + n + cardinality(items) = 0'; begin
  if position(a in f) = 0 or position(b in f) = 0 then raise exception 'owner_gift has changed'; end if;
  f := replace(f, a, 'greatest(arc, gems) > 999999999999999999 ');
  execute replace(f, b, 'if greatest(public.num(s -> ''arc'') + arc, coalesce((select w.gems from public.wallets w where w.player_id = who), 0)::numeric + gems) > 9000000000000000000 then raise exception ''balance is full'' using errcode = ''P0001''; end if;
  ' || b);
end $$;

-- The dashboard shows the real XP, also when the player hides their statistics.
do $$ declare f text := pg_get_functiondef('public.owner_player(uuid)'::regprocedure); a constant text := 'jsonb_build_object(''arc'', floor(public.num(s -> ''arc'')),'; begin
  if position(a in f) = 0 then raise exception 'owner_player has changed'; end if;
  execute replace(f, a, a || ' ''xp'', floor(public.num(s -> ''xp'')),');
end $$;

-- Takes at most what the player has, so a balance never goes below zero. The same request takes once.
create function public.owner_take(request uuid, who uuid, arc bigint default 0, gems bigint default 0, xp bigint default 0, why text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); s jsonb; was public.receipts; res jsonb; took jsonb; note text := left(trim(regexp_replace(coalesce(why, ''), '[[:cntrl:]]+', ' ', 'g')), 100); have numeric;
begin
  arc := coalesce(arc, 0); gems := coalesce(gems, 0); xp := coalesce(xp, 0);
  if request is null or least(arc, gems, xp) < 0 or greatest(arc, gems, xp) = 0 then raise exception 'odd amount' using errcode = 'P0001'; end if;
  select d.data into s from public.docs d where d.path = 'saves/' || who for update;
  select * into was from public.receipts r where r.id = request;
  if found then return was.result; end if;
  if s is null then raise exception 'no save' using errcode = 'P0001'; end if;
  arc := least(arc, floor(public.num(s -> 'arc'))); xp := least(xp, floor(public.num(s -> 'xp')));
  gems := least(gems, coalesce((select w.gems from public.wallets w where w.player_id = who for update), 0));
  if greatest(arc, gems, xp) <= 0 then raise exception 'nothing to take' using errcode = 'P0001'; end if;
  have := public.num(s -> 'arc') - arc; took := jsonb_build_object('arc', arc, 'gems', gems, 'xp', xp);
  res := jsonb_build_object('id', request, 'kind', 'owner_take', 'who', who, 'took', took);
  insert into public.receipts (id, player_id, kind, result) values (request, me, 'owner_take', res);
  update public.docs d set data = s || jsonb_build_object('arc', have, 'xp', public.num(s -> 'xp') - xp) || public.save_at(s) where d.path = 'saves/' || who;
  update public.docs d set data = d.data || jsonb_build_object('money', have) where d.path = 'players/' || who;   -- the leaderboard, also while they are away
  perform public.book('owner_grant', 'ARC', 'player:' || who, 'system', arc, request, null, coalesce(nullif(note, ''), 'Taken away'));
  perform public.add_gems(who, -gems, 'owner_grant', coalesce(nullif(note, ''), 'Taken away'));
  perform public.owner_note('take', who, took || jsonb_build_object('why', note));
  perform public.tell(who, 'grant', jsonb_build_object('arc', -arc, 'gems', -gems, 'xp', -xp, 'why', note));
  return res;
end $$;
revoke execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.owner_take(uuid, uuid, bigint, bigint, bigint, text) to authenticated;
