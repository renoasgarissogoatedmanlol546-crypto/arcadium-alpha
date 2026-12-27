-- Every ARC purchase failed on the live site: Supabase refuses an update without a where when a player's request causes it. The treasury is one row, so name it.
create or replace function public.book(kind text, currency text, source text, dest text, amount bigint, request uuid default null, item text default null, note text default null) returns void
language plpgsql set search_path = '' as $$
begin
  if amount = 0 then return; end if;
  insert into public.ledger (kind, currency, source, dest, amount, request, item, note) values (kind, currency, source, dest, amount, request, item, note);
  if currency = 'ARC' and dest = 'treasury' then update public.treasury t set arc = t.arc + amount where t.one; end if;
  if currency = 'ARC' and source = 'treasury' then update public.treasury t set arc = t.arc - amount where t.one; end if;
end $$;
