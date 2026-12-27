-- Suspensions and bans can both be temporary (with an end) or permanent (no end, until someone lifts them).
create or replace function public.standing(who uuid) returns text
language sql stable set search_path = '' as $$
  select coalesce((select case when p.until <= now() then 'active' else p.state end from public.player_status p where p.player_id = who), 'active')
$$;
do $$
declare f text; r text[]; begin
  foreach r slice 1 in array array[
    -- The one that lasts longest counts. A short ban must not end a longer suspension early.
    ['apply_status(uuid)', 'order by p.kind = ''ban'' desc, p.until desc nulls first limit 1', 'order by p.until desc nulls first, p.kind = ''ban'' desc limit 1'],
    ['hello(uuid)', 'order by p.kind = ''ban'' desc, p.until desc nulls first limit 1', 'order by p.until desc nulls first, p.kind = ''ban'' desc limit 1'],
    ['punish(uuid,text,numeric,text,uuid,uuid,text,boolean,uuid)', 'when kind in (''mute'', ''restrict'', ''suspend'') or (kind = ''hold'' and hours is not null) then', 'when kind in (''mute'', ''restrict'') or (kind in (''suspend'', ''ban'', ''hold'') and hours is not null) then'],
    ['punish(uuid,text,numeric,text,uuid,uuid,text,boolean,uuid)', 'if kind in (''mute'', ''restrict'', ''suspend'') and (hours is null or hours <= 0 or hours > 87600) then', 'if (kind in (''mute'', ''restrict'') and hours is null) or (kind <> ''hold'' and (hours <= 0 or hours > 87600)) then'],
    ['owner_status(uuid,text,timestamptz,text)', 'if state = ''suspended'' and (until is null or until <= now()) then', 'if state <> ''active'' and until <= now() then'],
    -- A page from before this change sends a length with every ban. Only "temp" makes it count, and only "forever" leaves it out for a suspension.
    ['mod_act(uuid,text,text,jsonb)', 'hrs := (opts ->> ''hours'')::numeric;', 'hrs := (opts ->> ''hours'')::numeric; if act = ''ban'' and not coalesce((opts ->> ''temp'')::boolean, false) or act = ''suspend'' and coalesce((opts ->> ''forever'')::boolean, false) then hrs := null; elsif act in (''ban'', ''suspend'') and hrs is null then raise exception ''odd date'' using errcode = ''P0001''; end if;']
  ] loop
    f := pg_get_functiondef(('public.' || r[1])::regprocedure);
    if position(r[2] in f) = 0 then raise exception '% has changed', r[1]; end if;
    execute replace(f, r[2], r[3]);
  end loop;
end $$;
