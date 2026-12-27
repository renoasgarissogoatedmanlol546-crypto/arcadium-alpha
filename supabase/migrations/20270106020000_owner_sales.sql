-- What players spend goes to the owner. The buyer pays the treasury as before, and the treasury pays the owner the same amount in the same transaction:
-- either the buyer has the item and the owner has the ARC, or neither happened. The ledger shows both steps ('buy' and then 'sale').
create or replace function public.shop_finish(request uuid, uid uuid, save jsonb, patch jsonb, kind text, result jsonb) returns jsonb
language plpgsql set search_path = '' as $$
declare answer jsonb := result || jsonb_build_object('id', request, 'kind', kind); diff bigint := 0; boss uuid;
begin
  if patch ? 'arc' then
    if (patch ->> 'arc')::numeric < 0 then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
    diff := floor((patch ->> 'arc')::numeric) - floor(case when jsonb_typeof(save -> 'arc') = 'number' then (save ->> 'arc')::numeric else 0 end);
  end if;
  insert into public.receipts (id, player_id, kind, result) values (request, uid, kind, answer);
  update public.docs d set data = save || patch || public.save_at(save) where d.path = 'saves/' || uid;
  if diff < 0 then
    -- The owner's save is taken before the treasury row, in the same order as when the owner buys something. The other way round two purchases could wait for each other.
    -- 'at' stays as it is: the balance is the server's in any case, and a newer 'at' would make the owner's page drop what it has not saved yet.
    select o.user_id into boss from public.site_owner o where o.user_id <> uid;
    if boss is not null then
      update public.docs d set data = d.data || jsonb_build_object('arc', floor(public.num(d.data -> 'arc')) - diff) where d.path = 'saves/' || boss;
      if not found then boss := null; end if;   -- an owner who never played has no save. The treasury keeps it
    end if;
    perform public.book(kind, 'ARC', 'player:' || uid, 'treasury', -diff, request, result ->> 'item', result ->> 'why');
    if boss is not null then perform public.book('sale', 'ARC', 'treasury', 'player:' || boss, -diff, request, result ->> 'item', kind); end if;
  end if;
  if diff > 0 then perform public.book(kind, 'ARC', 'system', 'player:' || uid, diff, request, result ->> 'item', result ->> 'why'); end if;
  return answer || public.purse(uid);   -- not stored: a repeated request gets the balance of that moment
end $$;
revoke execute on function public.shop_finish(uuid, uuid, jsonb, jsonb, text, jsonb) from public, anon, authenticated;

-- What came in, for the overview.
create function public.owner_sales(days integer default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return (select jsonb_build_object('total', coalesce(sum(l.amount), 0), 'n', count(*), 'today', coalesce(sum(l.amount) filter (where l.at >= date_trunc('day', now() at time zone 'UTC') at time zone 'UTC'), 0),
      'period', coalesce(sum(l.amount) filter (where l.at > now() - make_interval(days => least(greatest(days, 1), 365))), 0)) from public.ledger l where l.kind = 'sale' and l.currency = 'ARC')
    || jsonb_build_object('last', coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'arc', x.amount, 'what', x.note, 'item', x.item, 'who', x.who, 'name', public.name_of(x.who)) order by x.at desc) from (
      select l.at, l.amount, l.note, l.item, r.player_id who from public.ledger l join public.receipts r on r.id = l.request where l.kind = 'sale' order by l.at desc limit 10) x), '[]'));
end $$;
revoke execute on function public.owner_sales(integer) from public, anon;
grant execute on function public.owner_sales(integer) to authenticated;
