-- Packs are decided here, not in the browser. open_pack checks the balance, picks the item, charges the save
-- and records the opening in one transaction, before any animation starts.

-- The reward pool. Same items as packPool('All') in index.html. Keep the two in step.
create table public.pack_items (
  item text primary key,
  category text not null
);
insert into public.pack_items (item, category) values
  ('arcadium', 'Other'),
  ('p_nebula', 'Pants'),
  ('s_hover', 'Shoes'),
  ('c_cc_top', 'Hoodies'),
  ('c_cc_pants', 'Pants'),
  ('c_cc_shoes', 'Shoes'),
  ('c_cc_hat', 'Headwear'),
  ('c_cc_eyes', 'Eyewear');

create table public.pack_openings (
  id uuid primary key,
  player_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  item text not null references public.pack_items (item),
  price bigint not null,
  created_at timestamptz not null default now()
);
create index pack_openings_player on public.pack_openings (player_id, created_at desc);

-- Players may read the pool and their own openings. Only open_pack writes.
alter table public.pack_items enable row level security;
alter table public.pack_openings enable row level security;
revoke all on public.pack_items, public.pack_openings from anon, authenticated;
grant select on public.pack_items, public.pack_openings to authenticated;
create policy pack_items_read on public.pack_items for select to authenticated using (true);
create policy pack_openings_read on public.pack_openings for select to authenticated using (player_id = (select auth.uid()));

-- request: an id the browser makes once per click. Repeating it returns the first result and never charges again.
-- pack: a pack category, or null to only look up an earlier request.
create or replace function public.open_pack(request uuid, pack text default null, free boolean default false)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  save jsonb;
  balance numeric;
  cost bigint := 75000;
  won text;
  done public.pack_openings;
begin
  if uid is null then raise exception 'sign in first' using errcode = '42501'; end if;

  -- Locking the save makes a player's openings run one at a time, from any tab or device.
  select d.data into save from public.docs d where d.path = 'saves/' || uid for update;

  select * into done from public.pack_openings o where o.id = request;
  if found then
    if done.player_id <> uid then raise exception 'not your pack' using errcode = '42501'; end if;
    return jsonb_build_object('id', done.id, 'item', done.item, 'cat', done.category, 'price', done.price);
  end if;
  if pack is null then return null; end if;

  if save is null then raise exception 'no save' using errcode = 'P0001'; end if;
  if pack not in ('All', 'Shirts', 'Hoodies', 'Pants', 'Headwear', 'Eyewear', 'Shoes', 'Accessories') then
    raise exception 'unknown pack' using errcode = 'P0001';
  end if;
  -- An opened pack must be kept or sold before the next one.
  if save -> 'pend' ->> 'id' is not null then raise exception 'pack waiting' using errcode = 'P0001'; end if;

  if free then
    if not public.is_arcadium_admin() then raise exception 'not allowed' using errcode = '42501'; end if;
    cost := 0;
  end if;
  balance := case when jsonb_typeof(save -> 'arc') = 'number' then (save ->> 'arc')::numeric else 0 end;
  if balance < cost then raise exception 'not enough ARC' using errcode = 'P0001'; end if;

  -- Every item the player does not own yet is equally likely. gen_random_uuid is cryptographically random.
  select p.item into won from public.pack_items p
    where (pack = 'All' or p.category = pack)
      and not coalesce(save -> 'own', '[]'::jsonb) ? ('w:' || p.item)
    order by gen_random_uuid() limit 1;
  if won is null then raise exception 'nothing left' using errcode = 'P0001'; end if;

  insert into public.pack_openings (id, player_id, category, item, price) values (request, uid, pack, won, cost);
  update public.docs d set data = save || jsonb_build_object(
      'arc', balance - cost,
      'own', coalesce(save -> 'own', '[]'::jsonb) || to_jsonb('w:' || won),
      'pend', jsonb_build_object('id', request, 'item', won, 'cat', pack, 'paid', cost > 0),
      'at', greatest(coalesce((save ->> 'at')::numeric, 0) + 1, floor(extract(epoch from now()) * 1000)))
    where d.path = 'saves/' || uid;

  return jsonb_build_object('id', request, 'item', won, 'cat', pack, 'price', cost);
end $$;

revoke execute on function public.open_pack(uuid, text, boolean) from public, anon;
grant execute on function public.open_pack(uuid, text, boolean) to authenticated;
