-- One pack per rarity with every category in it, and packs may hold what the player already has.
-- 'own' in a save stays the list of what a player has, each item once. 'dup' counts the spare copies: {"w:beanie": 2} is three beanies in all.

create function public.dup_move(dup jsonb, item text, n integer) returns jsonb language sql immutable set search_path = '' as $$
  select case when x.have + n > 0 then x.d || jsonb_build_object(item, x.have + n) else x.d - item end
  from (select y.d, coalesce((y.d ->> item)::integer, 0) have from (select case when jsonb_typeof(dup) = 'object' then dup else '{}'::jsonb end d) y) x
$$;
-- What changes in a save when one more of an item arrives.
create function public.copy_in(save jsonb, item text) returns jsonb language sql immutable set search_path = '' as $$
  select case when o.own ? item then jsonb_build_object('dup', public.dup_move(save -> 'dup', item, 1)) else jsonb_build_object('own', o.own || to_jsonb(item)) end
  from (select case when jsonb_typeof(save -> 'own') = 'array' then save -> 'own' else '[]'::jsonb end own) o
$$;
-- How many of an item a save holds.
create function public.copies(save jsonb, item text) returns integer language sql immutable set search_path = '' as $$
  select case when coalesce(save -> 'own', '[]') ? item then 1 + coalesce((save -> 'dup' ->> item)::integer, 0) else 0 end
$$;

-- Every item of the rarity that this character can wear, each equally likely, owned or not.
drop function public.pack_pick(jsonb, text, integer);
create function public.pack_pick(save jsonb, rarity integer) returns text language sql volatile set search_path = '' as $$
  select p.item from public.pack_items p join public.catalog c on c.item = 'w:' || p.item and c.enabled
  where p.rarity = pack_pick.rarity and public.can_wear(save, c.body) order by gen_random_uuid() limit 1
$$;

-- A trade or the owner takes one copy. The item only leaves the list, and the character, with the last one.
create or replace function public.swap_items(who uuid, save jsonb, gone text[], fresh text[]) returns void language plpgsql set search_path = '' as $$
declare x text; dup jsonb := case when jsonb_typeof(save -> 'dup') = 'object' then save -> 'dup' else '{}'::jsonb end; last text[] := '{}';
begin
  foreach x in array gone loop
    if dup ? x then dup := public.dup_move(dup, x, -1); else last := last || x; end if;
  end loop;
  update public.docs d set data = save || jsonb_build_object('own', (coalesce(save -> 'own', '[]') - last) || to_jsonb(fresh), 'dup', dup,
      'wear', coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(case when jsonb_typeof(save -> 'wear') = 'object' then save -> 'wear' else '{}' end) e where not ('w:' || (e.value #>> '{}')) = any (last)), '{}')) || public.save_at(save)
  where d.path = 'saves/' || who;
end $$;

revoke execute on function public.dup_move(jsonb, text, integer), public.copy_in(jsonb, text), public.copies(jsonb, text), public.pack_pick(jsonb, integer) from public, anon, authenticated;

do $patch$
declare p record; def text;
begin
  for p in select * from (values
    -- The page cannot write the counts, the same as the list itself.
    ('guard_docs', $a$'bp', 'pend'];$a$, $b$'bp', 'pend', 'dup'];$b$),
    ('guard_docs', $a$'pend', '{}'::jsonb)$a$, $b$'pend', '{}'::jsonb, 'dup', '{}'::jsonb)$b$),
    ('open_pack', $a$if pack is null or not exists (select 1 from public.pack_items p where p.rarity = open_pack.rarity and (pack = 'All' or p.category = pack)) then$a$,
      $b$if pack is distinct from 'All' or not exists (select 1 from public.pack_items p where p.rarity = open_pack.rarity) then$b$),
    ('open_pack', $a$public.pack_pick(s.save, pack, rarity)$a$, $b$public.pack_pick(s.save, rarity)$b$),
    ('open_pack', $a$'own', s.own || to_jsonb('w:' || won), 'pend', jsonb_build_object('id', request, 'item', won, 'cat', pack, 'paid', cost > 0)),$a$,
      $b$'pend', jsonb_build_object('id', request, 'item', won, 'cat', pack, 'paid', cost > 0)) || public.copy_in(s.save, 'w:' || won),$b$),
    ('open_pack', $a$'price', cost));$a$, $b$'price', cost, 'copies', public.copies(s.save, 'w:' || won) + 1));$b$),
    ('open_event_pack', $a$and not c.bound where not s.own ? c.item order by$a$, $b$and not c.bound order by$b$),
    ('open_event_pack', $a$'own', s.own || to_jsonb('w:' || won), 'pend', jsonb_build_object('id', request, 'item', won, 'cat', e.pack ->> 'name', 'paid', true, 'sell', cost / 5)),$a$,
      $b$'pend', jsonb_build_object('id', request, 'item', won, 'cat', e.pack ->> 'name', 'paid', true, 'sell', cost / 5)) || public.copy_in(s.save, 'w:' || won),$b$),
    ('open_event_pack', $a$'price', cost, 'sell', cost / 5));$a$, $b$'price', cost, 'sell', cost / 5, 'copies', public.copies(s.save, 'w:' || won) + 1));$b$),
    ('sell_pack', $a$'own', s.own - thing, 'pend', '{}'::jsonb),$a$,
      $b$'pend', '{}'::jsonb) || case when public.copies(s.save, thing) > 1 then jsonb_build_object('dup', public.dup_move(s.save -> 'dup', thing, -1)) else jsonb_build_object('own', s.own - thing) end,$b$),
    ('sell_pack', $a$'item', thing, 'arc', paid));$a$, $b$'item', thing, 'arc', paid, 'copies', public.copies(s.save, thing) - 1));$b$),
    ('gift_open', $a$prem boolean := false; res jsonb;$a$, $b$prem boolean := false; res jsonb; got jsonb;$b$),
    ('gift_open', $a$public.pack_pick(s.save, 'All', g.ref::integer)$a$, $b$public.pack_pick(s.save, g.ref::integer)$b$),
    ('gift_open', $a$  res := jsonb_build_object('gift', gift,$a$, $b$  got := case when g.what = 'pack' and cardinality(items) = 1 then public.copy_in(s.save, items[1]) else jsonb_build_object('own', s.own || to_jsonb(items)) end;
  res := jsonb_build_object('copies', case when g.what = 'pack' and cardinality(items) = 1 then public.copies(s.save, items[1]) + 1 else 1 end, 'gift', gift,$b$),
    ('gift_open', $a$jsonb_build_object('arc', s.balance + back, 'own', s.own || to_jsonb(items)) || case$a$, $b$jsonb_build_object('arc', s.balance + back) || got || case$b$),
    -- What the owner takes away is gone, with every copy.
    ('owner_take', $a$'{"pend": {}}'::jsonb$a$, $b$'{"pend": {}, "dup": {}}'::jsonb$b$),
    ('owner_item', $a$public.swap_items(who, s, case$a$, $b$public.swap_items(who, s || jsonb_build_object('dup', case when jsonb_typeof(s -> 'dup') = 'object' then (s -> 'dup') - item else '{}'::jsonb end), case$b$)
  ) v (fn, old, new) loop
    select pg_get_functiondef(f.oid) into strict def from pg_proc f where f.pronamespace = 'public'::regnamespace and f.proname = p.fn;
    if position(p.old in def) = 0 then raise exception 'unexpected text in %: %', p.fn, p.old; end if;
    execute replace(def, p.old, p.new);
  end loop;
end $patch$;

select public.ship_update('2026-12-one-pack-per-rarity', $u${"title": "New Packs and your Owned collection", "summary": "One pack for each rarity with every kind of cosmetic inside, spare copies, and a place to see everything you own.", "kind": "normal", "cats": ["cosmetics", "features", "improvements"],
  "body": [
    {"cat": "features", "title": "New", "items": [{"t": "Owned, in the Character tab", "d": "See everything you own in one place. Search it, sort it and put it on.", "star": true}, {"t": "Spare copies", "d": "Packs can now hold something you already have. You keep every copy, and the number shows on the item. You can trade a spare and still keep your own."}]},
    {"cat": "cosmetics", "title": "Packs", "items": [{"t": "One pack for each rarity", "d": "Hats, hair, outfits, pets and everything else are now in the same pack. Pick the rarity, and the pack always holds one item of it.", "star": true}, {"t": "Look before you open", "d": "Every pack shows the hardest items to find inside, how many there are and your chance."}]},
    {"cat": "improvements", "title": "Better", "items": [{"t": "New opening sounds", "d": "Each rarity has its own sound, from a light tap for Common to something you will not miss for ARCADIUM."}, {"t": "Simpler faces", "d": "Male characters now have a plain black mouth."}, {"t": "Easier to read on holidays", "d": "The moon and other decorations no longer shine through the tabs at the top of a page."}]}
  ]}$u$);
