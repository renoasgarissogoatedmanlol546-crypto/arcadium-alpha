-- The Emperor outfit belongs to the owner's account and to nobody else. Not to a name or a role: to the account in site_owner.
alter table public.catalog add column owner_only boolean not null default false;   -- never sold, packed, traded, gifted or granted
create index catalog_owner_only on public.catalog (item) where owner_only;

-- ROYAL START (made by tools/build-catalog.cjs)
insert into public.catalog (item, name, slot, rarity, value, bound, owner_only) values
  ('w:emperor_top', 'Emperor’s regalia', 'top', 5, 25000, true, true),
  ('w:emperor_hat', 'Imperial crown', 'hat', 5, 25000, true, true),
  ('w:emperor_back', 'Coronation cape', 'back', 5, 25000, true, true),
  ('w:emperor_aura', 'Imperial presence', 'aura', 5, 25000, true, true),
  ('w:emperor_bg', 'The throne hall', 'bg', 5, 25000, true, true),
  ('Emperor of ARCADIUM', 'Title: Emperor of ARCADIUM', 'title', 5, 25000, true, true)
on conflict (item) do update set bound = true, owner_only = true;
-- ROYAL END

-- Every way an item can reach an account ends in the player's save, so the rule is on the save and holds for every function, also for the ones written later.
create function public.guard_royal() returns trigger
language plpgsql security definer set search_path = '' as $$
declare royal text[] := (select coalesce(array_agg(c.item), '{}') from public.catalog c where c.owner_only); mine jsonb; had jsonb; w text;
begin
  if cardinality(royal) = 0 or jsonb_typeof(new.data) <> 'object' then return new; end if;
  mine := case when jsonb_typeof(new.data -> 'own') = 'array' then new.data -> 'own' else '[]'::jsonb end;
  if new.path = 'saves/' || (select o.user_id from public.site_owner o) then
    -- The owner always has all of it, whatever another function took away.
    if not mine ?& royal then new.data := new.data || jsonb_build_object('own', mine || (select jsonb_agg(x) from unnest(royal) x where not mine ? x)); end if;
    return new;
  end if;
  if mine ?| royal then
    select d.data -> 'own' into had from public.docs d where d.path = new.path;
    -- Something tried to hand it out: the whole transaction stops, so nothing is paid either. Only an account that was the owner before loses it quietly.
    if not coalesce(had, '[]') ?| royal then raise exception 'owner only' using errcode = 'P0001'; end if;
    new.data := new.data || jsonb_build_object('own', mine - royal);
  end if;
  if jsonb_typeof(new.data -> 'wear') = 'object' then
    select coalesce(jsonb_object_agg(e.key, e.value), '{}') into had from jsonb_each(new.data -> 'wear') e where not ('w:' || (e.value #>> '{}')) = any (royal);
    if had <> new.data -> 'wear' then new.data := new.data || jsonb_build_object('wear', had); end if;
  end if;
  if new.data ->> 'title' = any (royal) then new.data := new.data || '{"title":""}'; end if;
  return new;
end $$;
-- zzz: after the other guards, so it sees what is really written. For every role, not only for the page.
create trigger zzz_guard_royal before insert or update on public.docs for each row when (new.path like 'saves/%') execute function public.guard_royal();
-- Never for sale, in a pack, in a pass or in an event.
create function public.guard_royal_lists() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i text := case when tg_table_name = 'pack_items' then 'w:' || new.item else new.item end;
begin if exists (select 1 from public.catalog c where c.item = i and c.owner_only) then raise exception 'owner only' using errcode = 'P0001'; end if; return new; end $$;
create trigger guard_royal before insert or update on public.shop_items for each row execute function public.guard_royal_lists();
create trigger guard_royal before insert or update on public.pack_items for each row execute function public.guard_royal_lists();
create trigger guard_royal before insert or update on public.gem_items for each row execute function public.guard_royal_lists();
create trigger guard_royal before insert or update on public.pass_rewards for each row execute function public.guard_royal_lists();
create function public.guard_royal_row() returns trigger
language plpgsql set search_path = '' as $$ begin if old.owner_only then new.owner_only := true; new.bound := true; new.enabled := true; end if; return new; end $$;
create trigger guard_royal before update on public.catalog for each row execute function public.guard_royal_row();
-- When the account becomes the owner's, its save is written once so it gets the outfit.
create function public.crown_owner() returns trigger
language plpgsql security definer set search_path = '' as $$ begin update public.docs d set data = d.data where d.path = 'saves/' || new.user_id; return new; end $$;
create trigger crown_owner after insert or update of user_id on public.site_owner for each row when (new.user_id is not null) execute function public.crown_owner();
update public.docs d set data = d.data || public.save_at(d.data) from public.site_owner o where d.path = 'saves/' || o.user_id;
revoke execute on function public.guard_royal(), public.guard_royal_lists(), public.guard_royal_row(), public.crown_owner() from public, anon, authenticated;
