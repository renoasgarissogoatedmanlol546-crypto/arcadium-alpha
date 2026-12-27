-- The premium Arcadium Pass costs 50,000 ARC (was 10,000). Keep equal to PREMIUM in cosmetics/catalog.js.
create or replace function public.buy_premium(request uuid, free boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record; cost bigint;
begin
  s := public.shop_begin(request);
  if s.answer is not null then return s.answer; end if;
  if exists (select 1 from public.pass_owners p where p.player_id = s.uid) then raise exception 'already premium' using errcode = 'P0001'; end if;
  cost := public.shop_price(50000, free);
  if s.balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;
  insert into public.pass_owners (player_id) values (s.uid);
  -- Level and earlier claims are left alone, so every premium reward up to the current level opens at once.
  return public.shop_finish(request, s.uid, s.save, jsonb_build_object('arc', s.balance - cost, 'prem', true), 'premium', jsonb_build_object('price', cost));
end $$;
