-- Reconcile player balances against immutable, server-written currency history.
-- Owner grants, gifts, rewards, purchases and other recorded movements all count as legitimate ledger entries.

create table public.economy_flags (
  id bigint generated always as identity primary key,
  player uuid not null references auth.users (id) on delete cascade,
  currency text not null check (currency in ('ARC', 'GEMS')),
  observed numeric not null,
  ledger_balance numeric not null,
  difference numeric not null check (difference <> 0),
  detected_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  state text not null default 'open' check (state in ('open', 'cleared', 'confirmed')),
  resolved_at timestamptz,
  resolved_by uuid references auth.users (id) on delete set null,
  resolution_note text not null default '',
  check (difference = observed - ledger_balance),
  check ((state = 'open' and resolved_at is null and resolved_by is null) or state <> 'open')
);
create unique index economy_flags_one_open on public.economy_flags (player, currency) where state = 'open';
create index economy_flags_history on public.economy_flags (detected_at desc, id desc);
alter table public.economy_flags enable row level security;
revoke all on public.economy_flags from public, anon, authenticated;

-- The check runs at transaction end, after a balance mutation and its matching ledger entry have both committed.
create function public.economy_check_balance(who uuid, cur text) returns void
language plpgsql security definer set search_path = '' as $$
declare observed numeric; ledger_balance numeric; delta numeric; flag_id bigint; account text := 'player:' || who;
begin
  if cur = 'ARC' then
    select floor(public.num(d.data -> 'arc')) into observed from public.docs d where d.path = 'saves/' || who;
  elsif cur = 'GEMS' then
    select w.gems into observed from public.wallets w where w.player_id = who;
  else
    return;
  end if;
  observed := coalesce(observed, 0);
  select coalesce(sum(case when l.dest = account then l.amount else 0 end) - sum(case when l.source = account then l.amount else 0 end), 0)
    into ledger_balance
    from public.ledger l
    where l.currency = cur and (l.source = account or l.dest = account);
  delta := observed - ledger_balance;
  if delta = 0 then return; end if;

  insert into public.economy_flags (player, currency, observed, ledger_balance, difference)
    values (who, cur, observed, ledger_balance, delta)
    on conflict (player, currency) where state = 'open' do nothing
    returning id into flag_id;
  if flag_id is null then
    update public.economy_flags f set last_seen_at = now()
      where f.player = who and f.currency = cur and f.state = 'open';
  else
    perform public.tell(who, 'economy_review', jsonb_build_object('flag', flag_id, 'currency', cur, 'detected_at', now()));
  end if;
end $$;

create function public.economy_reconcile_row() returns trigger
language plpgsql security definer set search_path = '' as $$
declare path text; who uuid;
begin
  if tg_table_name = 'docs' then
    path := case when tg_op = 'DELETE' then old.path else new.path end;
    if path ~ '^saves/[0-9a-fA-F-]{36}$' then
      perform public.economy_check_balance(substring(path from 7)::uuid, 'ARC');
    end if;
  elsif tg_table_name = 'wallets' then
    who := case when tg_op = 'DELETE' then old.player_id else new.player_id end;
    if who is not null then perform public.economy_check_balance(who, 'GEMS'); end if;
  elsif tg_table_name = 'ledger' then
    if new.source ~ '^player:[0-9a-fA-F-]{36}$' then
      perform public.economy_check_balance(substring(new.source from 8)::uuid, new.currency);
    end if;
    if new.dest ~ '^player:[0-9a-fA-F-]{36}$' then
      perform public.economy_check_balance(substring(new.dest from 8)::uuid, new.currency);
    end if;
  end if;
  return null;
end $$;

create constraint trigger economy_docs_reconcile
  after insert or update or delete on public.docs
  deferrable initially deferred for each row execute function public.economy_reconcile_row();
create constraint trigger economy_wallets_reconcile
  after insert or update or delete on public.wallets
  deferrable initially deferred for each row execute function public.economy_reconcile_row();
create constraint trigger economy_ledger_reconcile
  after insert on public.ledger
  deferrable initially deferred for each row execute function public.economy_reconcile_row();

create function public.owner_economy_flags(p_show text default 'open', p_page integer default 0) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare total integer; rows jsonb;
begin
  perform public.need_owner();
  if p_show not in ('open', 'history') then raise exception 'unknown view' using errcode = 'P0001'; end if;
  select count(*) into total from public.economy_flags f where p_show = 'history' or f.state = 'open';
  select coalesce(jsonb_agg(q.row order by q.detected_at desc, q.id desc), '[]'::jsonb) into rows
    from (
      select f.id, f.detected_at, jsonb_build_object(
        'id', f.id, 'player', f.player, 'name', public.name_of(f.player), 'currency', f.currency,
        'observed', f.observed, 'ledger_balance', f.ledger_balance, 'difference', f.difference,
        'detected_at', f.detected_at, 'last_seen_at', f.last_seen_at, 'state', f.state,
        'resolved_at', f.resolved_at, 'resolved_by', f.resolved_by, 'resolution_note', f.resolution_note
      ) as row
      from public.economy_flags f
      where p_show = 'history' or f.state = 'open'
      order by f.detected_at desc, f.id desc
      limit 25 offset greatest(0, least(coalesce(p_page, 0), 1000)) * 25
    ) q;
  return jsonb_build_object('total', total, 'rows', rows);
end $$;

create function public.owner_economy_resolve(p_flag bigint, p_decision text, p_note text default '') returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); f public.economy_flags;
begin
  if p_decision not in ('cleared', 'confirmed') then raise exception 'choose cleared or confirmed' using errcode = 'P0001'; end if;
  select * into f from public.economy_flags q where q.id = p_flag for update;
  if f.id is null or f.state <> 'open' then return false; end if;
  update public.economy_flags q set state = p_decision, resolved_at = now(), resolved_by = me,
    resolution_note = left(trim(coalesce(p_note, '')), 500)
    where q.id = f.id;
  perform public.owner_note('economy_review_' || p_decision, f.player,
    jsonb_build_object('flag', f.id, 'currency', f.currency, 'observed', f.observed,
      'ledger_balance', f.ledger_balance, 'difference', f.difference, 'note', left(trim(coalesce(p_note, '')), 500)));
  return true;
end $$;

-- Preserve visibility for pre-existing discrepancies when this migration is installed.
do $$
declare account record;
begin
  for account in select u.id from auth.users u loop
    perform public.economy_check_balance(account.id, 'ARC');
    perform public.economy_check_balance(account.id, 'GEMS');
  end loop;
end $$;

revoke all on function public.economy_check_balance(uuid, text), public.economy_reconcile_row() from public, anon, authenticated;
revoke all on function public.owner_economy_flags(text, integer), public.owner_economy_resolve(bigint, text, text) from public, anon;
grant execute on function public.owner_economy_flags(text, integer), public.owner_economy_resolve(bigint, text, text) to authenticated;
