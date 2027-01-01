-- Automatic moderation: names and every message are checked here before anyone else can see them.
-- A term is sure (refused, and a message counts against the player), or only marked for the owner. Doubtful words never punish anyone.
-- Steps: warnings first, then a social suspension that ends by itself. The owner sets the numbers and the words. See SOCIAL.md.

/* ---------- the word list ---------- */
create table public.word_rules (
  id bigint generated always as identity primary key, term text not null check (char_length(term) between 2 and 60),
  cat text not null default 'other' check (cat in ('slur', 'sexual', 'threat', 'harass', 'hate', 'profanity', 'minors', 'other')),
  place text not null default 'both' check (place in ('both', 'names', 'messages')),
  act text not null default 'block' check (act in ('block', 'review', 'allow')),   -- allow: a harmless word that contains one of the others
  loose boolean not null default false,                                             -- also inside a longer word
  live boolean not null default true, at timestamptz not null default now(), unique (term, place)
);
create table public.auto_rules (
  one boolean primary key default true check (one), messages_on boolean not null default true, names_on boolean not null default true,
  strikes integer not null default 4 check (strikes between 2 and 20), window_days integer not null default 30 check (window_days between 1 and 365),
  hours integer not null default 168 check (hours between 1 and 8760), keep_days integer not null default 90 check (keep_days between 7 and 365),
  pats jsonb not null default '{}'   -- the word list as one pattern for each question, made by word_build()
);
insert into public.auto_rules default values;
-- What was refused or marked. The text is private: only the owner's page reads it, and it is erased after keep_days.
create table public.violations (
  id uuid primary key default gen_random_uuid(), player uuid not null references public.profiles (id) on delete cascade, at timestamptz not null default now(),
  place text not null check (place in ('chat', 'match', 'gift', 'name', 'username', 'bio', 'status')), message uuid, target text not null default '',
  term text not null, cat text not null, body text, same text not null default '', times integer not null default 1,
  state text not null check (state in ('counted', 'refused', 'open', 'seen', 'cleared')),   -- counted: a strike. refused: not sent or saved, no strike. open: delivered, waits for the owner
  penalty uuid references public.penalties (id) on delete set null, sentence uuid references public.penalties (id) on delete set null,   -- its warning, and the suspension it led to
  answer jsonb, unique (player, message)
);
create index violations_player on public.violations (player, at desc);
create index violations_state on public.violations (state, at desc);
create index violations_sentence on public.violations (sentence) where sentence is not null;
alter table public.word_rules enable row level security; alter table public.auto_rules enable row level security; alter table public.violations enable row level security;
revoke all on public.word_rules, public.auto_rules, public.violations from public, anon, authenticated;

/* ---------- reading through tricks ---------- */
-- One plain form for many ways to write a word: other alphabets, fancy letters, accents, invisible characters.
create function public.word_plain(t text) returns text
language sql immutable set search_path = '' as $$
  select lower(translate(regexp_replace(normalize(normalize(coalesce(t, ''), NFKC), NFKD), E'[\u0001-\u0008\u000E-\u001F\u007F\u00AD\u0300-\u036F\u0483-\u0489\u061C\u115F\u1160\u17B4\u17B5\u180B-\u180E\u200B-\u200F\u202A-\u202E\u2060-\u206F\u20D0-\u20FF\u3164\uFE00-\uFE0F\uFEFF]+', '', 'g'),
    'аАαΑɑᴀ∂вВьЬБβΒʙßсСςϲᴄ¢©ԁđðᴅеЕεΕєЄᴇ€ƒꜰɡɢһнНҺΗʜħіІιΙıɪ¡јЈᴊкКκΚᴋӏłŁʟ£мМΜᴍпПηΝɴŋоОοΟσøØᴏрРρΡᴘþԛгГʀ®ѕЅꜱтТτΤᴛŧ†υμᴜνᴠԝԜωᴡхХχΧуУγΥʏ¥ᴢΖ🅐🅑🅒🅓🅔🅕🅖🅗🅘🅙🅚🅛🅜🅝🅞🅟🅠🅡🅢🅣🅤🅥🅦🅧🅨🅩🅰🅱🅲🅳🅴🅵🅶🅷🅸🅹🅺🅻🅼🅽🅾🅿🆀🆁🆂🆃🆄🆅🆆🆇🆈🆉🇦🇧🇨🇩🇪🇫🇬🇭🇮🇯🇰🇱🇲🇳🇴🇵🇶🇷🇸🇹🇺🇻🇼🇽🇾🇿', 'aaaaaaabbbbbbbbbcccccccddddeeeeeeeeffgghhhhhhhiiiiiiijjjkkkkklllllmmmmnnnnnnooooooooppppppqrrrrssstttttttuuuvvwwwwxxxxyyyyyyzzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyzabcdefghijklmnopqrstuvwxyz'))
$$;
-- s h i t and s.h.i.t: single letters in a row are read as one word.
create function public.word_join(t text) returns text
language sql immutable set search_path = '' as $$
  select regexp_replace(t, '(?<=(?:^|[^a-z0-9@$!*])[a-z0-9@$!*])[^a-z0-9@$!*]{1,4}(?=[a-z0-9@$!*](?:[^a-z0-9@$!*]|$))', '', 'g')
$$;
-- The pattern of one term: digits and signs that stand for letters, repeated letters, and something put between them.
create function public.word_pattern(term text, loose boolean) returns text
language plpgsql immutable set search_path = '' as $$
declare res text := ''; c text; n integer; i integer := 1; len integer := char_length(term); gap text := case when loose then '[-._~,/]{0,2}' when char_length(term) > 4 then '[-_~]{0,2}' else '' end;
begin
  while i <= len loop
    c := substr(term, i, 1); n := 1;
    while c <> ' ' and substr(term, i + n, 1) = c loop n := n + 1; end loop;
    if res <> '' and c <> ' ' and substr(term, i - 1, 1) <> ' ' then res := res || gap; end if;
    res := res || case c when ' ' then '[^a-z0-9]+' when 'a' then '[a4@*]' when 'b' then '[b8]' when 'e' then '[e3*]' when 'g' then '[g9]' when 'i' then '[i1!|*]' when 'l' then '[l1|]' when 'o' then '[o0*]' when 's' then '[s5$]' when 't' then '[t7+]' when 'u' then '[uv*]' when 'z' then '[z2]'
      else regexp_replace(c, '([^[:alnum:]])', '\\\1') end || case when c = ' ' then '' when n > 1 then '{' || n || ',}' else '+' end;
    i := i + n;
  end loop;
  return res;
end $$;
-- a whole word, with a plural s at most
create function public.word_whole(pattern text) returns text language sql immutable set search_path = '' as $$ select '(?:^|[^a-z])(?:' || pattern || ')[s5z$]{0,3}(?:$|[^a-z])' $$;
create function public.word_build() returns void
language plpgsql security definer set search_path = '' as $$
declare p text; a text; res jsonb := '{}'; whole text; part text;
begin
  foreach p in array array['names', 'messages'] loop
    foreach a in array array['block', 'review'] loop
      select string_agg(public.word_pattern(w.term, false), '|' order by w.id) filter (where not w.loose), string_agg(public.word_pattern(w.term, true), '|' order by w.id) filter (where w.loose)
        into whole, part from public.word_rules w where w.live and w.act = a and w.place in ('both', p);
      res := res || jsonb_build_object(p || '_' || a, concat_ws('|', public.word_whole(whole), part));
    end loop;
    res := res || jsonb_build_object(p || '_allow', (select string_agg(regexp_replace(regexp_replace(w.term, '([^[:alnum:] ])', '\\\1', 'g'), ' +', '[^a-z0-9]+', 'g'), '|') from public.word_rules w where w.live and w.act = 'allow' and w.place in ('both', p)));
  end loop;
  -- A term somewhere inside a name could be meant or not. The owner looks at it.
  res := res || jsonb_build_object('names_inside', (select string_agg(public.word_pattern(w.term, false), '|' order by w.id) from public.word_rules w where w.live and w.act = 'block' and not w.loose and w.place in ('both', 'names') and char_length(w.term) > 4 and w.term !~ ' '));
  update public.auto_rules r set pats = jsonb_strip_nulls(res) where r.one;
end $$;

-- The first term a text contains, or nothing. place: names or messages.
create function public.word_hit(txt text, place text, out term text, out cat text, out act text, out piece text) returns record
language plpgsql stable set search_path = '' as $$
declare pats jsonb := (select r.pats from public.auto_rules r); t text; forms text[]; a text; f text; w public.word_rules; p text;
begin
  t := public.word_plain(txt);
  if pats ->> (place || '_allow') is not null then t := regexp_replace(t, pats ->> (place || '_allow'), ' ', 'g'); end if;
  forms := array[t, public.word_join(t)];
  -- BigBadWord is three words
  if place = 'names' then forms := forms || public.word_plain(regexp_replace(txt, '([a-z0-9])([A-Z])', '\1 \2', 'g')); if pats ->> 'names_allow' is not null then forms[3] := regexp_replace(forms[3], pats ->> 'names_allow', ' ', 'g'); end if; end if;
  foreach a in array array['block', 'review'] loop
    p := pats ->> (place || '_' || a); continue when p is null;
    foreach f in array forms loop
      continue when f !~ p;
      -- Which one it was. At least two real letters: 8008 and 5*7 are numbers.
      for w in select * from public.word_rules q where q.live and q.act = a and q.place in ('both', word_hit.place) order by char_length(q.term) desc, q.id loop
        select m[1] into piece from regexp_matches(f, '(' || case when w.loose then public.word_pattern(w.term, true) else public.word_whole(public.word_pattern(w.term, false)) end || ')', 'g') m where m[1] ~ '[a-z].*[a-z]' or w.term !~ '[a-z]' limit 1;
        if piece is not null then term := w.term; cat := w.cat; act := a; return; end if;
      end loop;
    end loop;
  end loop;
  if place = 'names' and pats ? 'names_inside' then
    piece := substring(regexp_replace(t, '[^a-z0-9@$!*]+', '', 'g') from '(' || (pats ->> 'names_inside') || ')');
    if piece ~ '[a-z].*[a-z]' then term := piece; cat := 'other'; act := 'review'; else piece := null; end if;
  end if;
end $$;
create function public.word_label(cat text) returns text language sql immutable set search_path = '' as $$
  select case cat when 'slur' then 'Slurs or racist language' when 'sexual' then 'Sexual or explicit language' when 'threat' then 'Threats or violent language' when 'harass' then 'Harassment or insults' when 'hate' then 'Hate speech' when 'profanity' then 'Strong language' when 'minors' then 'Inappropriate references to minors' else 'Language that breaks the Community Guidelines' end
$$;

/* ---------- what happens then ---------- */
create function public.violation_tidy() returns void
language sql set search_path = '' as $$
  update public.violations v set body = null, answer = null where v.body is not null and v.at < now() - (select r.keep_days from public.auto_rules r) * interval '1 day';
  delete from public.violations v where v.at < now() - interval '400 days';
$$;
-- Checks a message before it is delivered. Nothing: it may go out. Otherwise the answer for the sender, who has been warned or suspended by then.
-- It returns instead of raising an error, because an error would undo the record too.
create function public.message_check(who uuid, place text, message uuid, target text, txt text) returns jsonb
language plpgsql set search_path = '' as $$
declare r public.auto_rules; v public.violations; h record; key text; n integer; pid uuid; why text; res jsonb; boss boolean := exists (select 1 from public.site_owner o where o.user_id = who); ends timestamptz;
begin
  select * into r from public.auto_rules; if not r.messages_on then return null; end if;
  select * into v from public.violations q where q.player = who and q.message = message_check.message and q.state <> 'open';
  if found then return coalesce(v.answer, '{"blocked": true}'); end if;   -- sent again after a lost answer: the same message never counts twice
  h := public.word_hit(txt, 'messages'); if h.term is null then return null; end if;
  key := left(public.word_plain(txt), 200);
  if h.act = 'review' then
    -- Delivered. Only the part around the word is kept.
    if not exists (select 1 from public.violations q where q.player = who and q.term = h.term and q.state = 'open' and q.at > now() - interval '1 day') then
      insert into public.violations (player, place, message, target, term, cat, body, same, state) values (who, place, message, target, h.term, h.cat, substr(txt, greatest(1, strpos(public.word_plain(txt), trim(h.piece)) - 40), 120), key, 'open') on conflict do nothing;
    end if;
    return null;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(who::text, 72060));
  res := jsonb_build_object('blocked', true, 'cat', h.cat, 'label', public.word_label(h.cat), 'max', r.strikes, 'hours', r.hours, 'days', r.window_days);
  -- The same text to the same place within ten minutes is one violation.
  update public.violations q set times = q.times + 1 where q.id = (select x.id from public.violations x where x.player = who and x.place = message_check.place and x.target = message_check.target and x.same = key and x.state in ('counted', 'refused') and x.at > now() - interval '10 minutes' order by x.at desc limit 1) returning * into v;
  if found then return res || jsonb_build_object('again', true, 'n', v.answer -> 'n'); end if;
  insert into public.violations (player, place, message, target, term, cat, body, same, state) values (who, place, message, target, h.term, h.cat, left(txt, 500), key, case when boss then 'refused' else 'counted' end) returning * into v;
  if not boss then
    select count(*) into n from public.violations q where q.player = who and q.state = 'counted' and q.sentence is null and q.at > now() - r.window_days * interval '1 day';
    why := public.word_label(h.cat) || ' in a ' || case place when 'chat' then 'private message' when 'match' then 'match chat message' else 'gift message' end || '. The message was not delivered.';
    if n < r.strikes then pid := public.punish(who, 'warning', null, why, null, null, 'system');
    else
      pid := public.punish(who, 'social', r.hours, why || ' It was number ' || n || ' within ' || r.window_days || case when r.window_days = 1 then ' day.' else ' days.' end, null, null, 'system');
      update public.penalties p set soft = true where p.id = pid returning p.until into ends;
      update public.violations q set sentence = pid where q.player = who and q.state = 'counted' and q.sentence is null and q.at > now() - r.window_days * interval '1 day';
    end if;
    res := res || jsonb_build_object('n', n, 'penalty', pid, 'kind', case when n < r.strikes then 'warning' else 'social' end) || case when ends is null then '{}' else jsonb_build_object('until', ends, 'reason', (select p.reason from public.penalties p where p.id = pid)) end;
    update public.inbox i set data = i.data || jsonb_build_object('auto', true, 'n', n, 'max', r.strikes, 'hours', r.hours, 'soft', n >= r.strikes) where i.player_id = who and i.kind = 'penalty' and i.data ->> 'id' = pid::text;
  end if;
  update public.violations q set answer = res, penalty = pid where q.id = v.id;
  perform public.violation_tidy();
  return res;
end $$;

-- A strike that was a mistake. If the suspension it led to would not have happened without it, that ends too, and the other strikes count as before.
create function public.violation_clear(violation uuid, actor uuid, role text) returns void
language plpgsql set search_path = '' as $$
declare v public.violations;
begin
  update public.violations q set state = 'cleared' where q.id = violation and q.state <> 'cleared' returning * into v;
  if v.sentence is null then return; end if;
  if (select count(*) from public.violations q where q.sentence = v.sentence and q.state = 'counted') < (select r.strikes from public.auto_rules r) then
    update public.violations q set sentence = null where q.sentence = v.sentence;
    if exists (select 1 from public.penalties p where p.id = v.sentence and p.ended_at is null) then perform public.lift(v.sentence, 'A message that counted for this was cleared on review.', actor, role); end if;
  end if;
end $$;
-- Also when a warning is lifted after an appeal, or by hand.
create function public.warning_over() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  for v in select q.id from public.violations q where q.penalty = new.id and q.state = 'counted' loop perform public.violation_clear(v, new.ended_by, 'system'); end loop;
  return null;
end $$;
create trigger warning_over after update of ended_at on public.penalties for each row when (new.kind = 'warning' and old.ended_at is null and new.ended_at is not null) execute function public.warning_over();

/* ---------- names and texts on a profile ---------- */
-- Refused with an error. The page then calls text_refused(), which writes it down.
create function public.text_bad(txt text, place text) returns text
language plpgsql stable set search_path = '' as $$
declare h record;
begin
  if coalesce(txt, '') = '' or not (select r.names_on from public.auto_rules r) then return null; end if;
  h := public.word_hit(txt, place); return case when h.act = 'block' then public.word_label(h.cat) end;
end $$;
create function public.text_note(who uuid, place text, txt text) returns void
language plpgsql set search_path = '' as $$
declare h record; key text := left(public.word_plain(txt), 200);
begin
  if not (select r.names_on from public.auto_rules r) then return; end if;
  h := public.word_hit(txt, case when place in ('name', 'username') then 'names' else 'messages' end);
  if h.term is null or (select count(*) from public.violations q where q.player = who and q.place not in ('chat', 'match', 'gift') and q.at > now() - interval '1 day') >= 40 then return; end if;
  update public.violations q set times = q.times + 1 where q.player = who and q.place = text_note.place and q.same = key and (q.at > now() - interval '1 day' or q.state = 'seen' or q.state = 'cleared'); if found then return; end if;
  insert into public.violations (player, place, term, cat, body, same, state) values (who, place, h.term, h.cat, left(txt, 200), key, case when h.act = 'block' then 'refused' else 'open' end);
end $$;
create function public.text_refused(place text, txt text) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_player(); label text;
begin
  if place not in ('name', 'username', 'bio', 'status') or char_length(txt) > 200 then raise exception 'odd text' using errcode = 'P0001'; end if;
  label := public.text_bad(txt, case when place in ('name', 'username') then 'names' else 'messages' end);
  if label is not null then perform public.text_note(me, place, txt); end if;
  return label;
end $$;

do $$ declare f text; x text[]; begin
  foreach x slice 1 in array array[
    -- every way to take a name ends here, also the page save that brings one along
    ['hold_name(uuid,text)', '  if exists (select 1 from public.profiles p where p.code = upper(k)', E'  if n is distinct from public.first_name(who) and public.text_bad(n, ''names'') is not null then return false; end if;\n  if exists (select 1 from public.profiles p where p.code = upper(k)'],
    ['hold_name(uuid,text)', '  insert into public.names (key, player_id) values (k, who) on conflict do nothing;', E'  insert into public.names (key, player_id) values (k, who) on conflict do nothing;\n  if found and n is distinct from public.first_name(who) then perform public.text_note(who, ''name'', n); end if;'],
    ['set_name(text)', '  if not public.hold_name(me, n)', E'  if n is distinct from public.name_of(me) and public.text_bad(n, ''names'') is not null then raise exception ''name not allowed'' using errcode = ''P0001'', detail = public.text_bad(n, ''names''); end if;\n  if not public.hold_name(me, n)'],
    ['save_profile(text,text,jsonb)', '  select coalesce(jsonb_object_agg(e.key, e.value), ''{}'') into clean', E'  if exists (select 1 from public.profiles p where p.id = me and u is distinct from p.username) and public.text_bad(u, ''names'') is not null then raise exception ''name not allowed'' using errcode = ''P0001'', detail = public.text_bad(u, ''names''); end if;\n  if exists (select 1 from public.profiles p where p.id = me and coalesce(save_profile.bio, '''') is distinct from p.bio) then\n    if public.text_bad(save_profile.bio, ''messages'') is not null then raise exception ''words not allowed'' using errcode = ''P0001'', detail = public.text_bad(save_profile.bio, ''messages''); end if;\n    perform public.text_note(me, ''bio'', save_profile.bio);\n  end if;\n  select coalesce(jsonb_object_agg(e.key, e.value), ''{}'') into clean'],
    ['flair_set(text,text,text[])', 'then perform public.need_player(''chat''); end if;', E'then\n    perform public.need_player(''chat'');\n    if public.text_bad(words, ''messages'') is not null then raise exception ''words not allowed'' using errcode = ''P0001'', detail = public.text_bad(words, ''messages''); end if;\n    perform public.text_note(me, ''status'', words);\n  end if;'],
    -- and every message
    ['message_send(uuid,uuid,text)', 'm public.messages;', 'm public.messages; stop jsonb;'],
    ['message_send(uuid,uuid,text)', '  insert into public.messages (', E'  stop := public.message_check(me, ''chat'', message_send.id, who::text, txt);\n  if stop is not null then return stop || jsonb_build_object(''id'', message_send.id, ''sender'', me, ''at'', now(), ''body'', ''This message was not sent.''); end if;\n  insert into public.messages ('],
    ['match_say(uuid,text,text)', 'd jsonb;', 'd jsonb; stop jsonb;'],
    ['match_say(uuid,text,text)', '  delete from public.match_chat q', E'  stop := public.message_check(me, ''match'', match_say.id, match_say.room, txt);\n  if stop is not null then return stop; end if;\n  delete from public.match_chat q'],
    ['gift_send(uuid,uuid,text,text,text)', 'bundle public.bundles;', 'bundle public.bundles; stop jsonb;'],
    ['gift_send(uuid,uuid,text,text,text)', '  if (select count(*) from public.gifts g where g.sender = s.uid', E'  if trim(coalesce(message, '''')) <> '''' then stop := public.message_check(s.uid, ''gift'', request, who::text, left(message, 140)); if stop is not null then return stop; end if; end if;\n  if (select count(*) from public.gifts g where g.sender = s.uid'],
    -- which parts are stopped for this player, for the notices on the page
    ['beat(text)', '''limits'', public.bar_of(me),', '''limits'', public.bar_of(me), ''bars'', public.bars_now(me),']
  ] loop
    f := pg_get_functiondef(('public.' || x[1])::regprocedure); if position(x[2] in f) = 0 then raise exception '% has changed', x[1]; end if; execute replace(f, x[2], x[3]);
  end loop;
end $$;

-- What a page writes by itself into a match, an invitation or its save, and others can read.
create function public.guard_text() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text; v jsonb; had jsonb := case when tg_op = 'UPDATE' then old.data else '{}' end; t text;
begin
  if new.path like 'saves/%' then
    foreach k in array array['title', 'fit'] loop if new.data -> k is distinct from had -> k and public.text_bad(left(new.data ->> k, 60), 'names') is not null then new.data := new.data || jsonb_build_object(k, ''); end if; end loop;
    return new;
  end if;
  -- An invitation or a ready-made greeting is a way to talk to someone too.
  if new.path like 'matches/I\_%' or new.data -> 'e' is distinct from had -> 'e' then perform public.need_player('chat'); end if;
  for k, v in select e.key, e.value from jsonb_each(new.data) e where e.key ~ '^(from|n1|n2|pausedName|[pg]_.*)$' and e.value is distinct from had -> e.key loop
    if jsonb_typeof(v) = 'string' then if public.text_bad(left(v #>> '{}', 60), 'names') is not null then new.data := new.data || jsonb_build_object(k, 'Player'); end if;
    elsif jsonb_typeof(v) = 'object' then
      if v ? 'name' and v ->> 'name' is distinct from had -> k ->> 'name' and public.text_bad(left(v ->> 'name', 60), 'names') is not null then new.data := jsonb_set(new.data, array[k, 'name'], '"Player"'); end if;
      if v ? 'text' and v ->> 'text' is distinct from had -> k ->> 'text' and public.text_bad(left(v ->> 'text', 60), 'messages') is not null then new.data := jsonb_set(new.data, array[k, 'text'], '"***"'); end if;
    end if;
  end loop;
  return new;
end $$;
create trigger guard_text before insert or update on public.docs for each row when (current_user in ('authenticated', 'anon') and (new.path like 'matches/%' or new.path like 'saves/%')) execute function public.guard_text();

create function public.bars_now(who uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'soft', p.soft, 'reason', p.reason, 'at', p.at, 'until', p.until, 'appealed', exists (select 1 from public.appeals a where a.penalty = p.id)) order by p.until desc nulls first) from public.penalties p where p.player = who and p.ended_at is null and p.kind in ('social', 'mute', 'trade', 'restrict') and (p.until is null or p.until > now())), '[]')
    || coalesce((select jsonb_agg(jsonb_build_object('kind', 'off', 'part', x.k)) from public.player_status s, lateral (values ('chat', s.can_chat), ('trade', s.can_trade), ('gift', s.can_gift)) x (k, ok) where s.player_id = who and not x.ok), '[]')
$$;

/* ---------- for the owner ---------- */
create function public.owner_auto(show text default 'blocked', page integer default 0, who uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.auto_rules; rows jsonb; total bigint;
begin
  perform public.need_owner(); perform public.violation_tidy(); select * into r from public.auto_rules;
  if show = 'suspended' then
    select count(*) into total from public.penalties p where p.by_role = 'system' and p.kind = 'social' and (who is null or p.player = who);
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'player', p.player, 'name', public.name_of(p.player), 'kind', p.kind, 'soft', p.soft, 'reason', p.reason, 'at', p.at, 'until', p.until, 'ended_at', p.ended_at, 'end_reason', p.end_reason, 'by', p.by_role) order by p.at desc), '[]') into rows
      from (select * from public.penalties q where q.by_role = 'system' and q.kind = 'social' and (who is null or q.player = who) order by q.at desc limit 25 offset greatest(0, page) * 25) p;
  else
    with x as (select v.* from public.violations v where (who is null or v.player = who) and case show when 'blocked' then v.place in ('chat', 'match', 'gift') and v.state <> 'open' and v.state <> 'seen' when 'names' then v.place not in ('chat', 'match', 'gift') when 'open' then v.state = 'open' else true end)
    select (select count(*) from x), coalesce(jsonb_agg(to_jsonb(z) - 'answer' - 'same' || jsonb_build_object('name', public.name_of(z.player), 'label', public.word_label(z.cat), 'about', case when z.place in ('chat', 'gift') and z.target ~ '^[0-9a-f-]{36}$' then public.name_of(z.target::uuid) end,
        'strikes', (select count(*) from public.violations q where q.player = z.player and q.state = 'counted' and q.sentence is null and q.at > now() - r.window_days * interval '1 day')) order by z.at desc), '[]')
      into total, rows from (select * from x order by x.at desc limit 25 offset greatest(0, page) * 25) z;
  end if;
  return jsonb_build_object('rules', to_jsonb(r) - 'pats' - 'one', 'total', total, 'rows', rows, 'counts', (select jsonb_build_object('week', count(*) filter (where v.place in ('chat', 'match', 'gift') and v.state in ('counted', 'refused') and v.at > now() - interval '7 days'), 'names', count(*) filter (where v.place not in ('chat', 'match', 'gift') and v.at > now() - interval '7 days'), 'open', count(*) filter (where v.state = 'open'), 'cleared', count(*) filter (where v.state = 'cleared'),
      'warned', count(*) filter (where v.penalty is not null and v.penalty is distinct from v.sentence and v.at > now() - interval '7 days')) from public.violations v where who is null or v.player = who)
    || jsonb_build_object('suspended', (select count(*) from public.penalties p where p.by_role = 'system' and p.kind = 'social' and p.ended_at is null and p.until > now() and (who is null or p.player = who)),
      'strikes', case when who is not null then (select count(*) from public.violations q where q.player = who and q.state = 'counted' and q.sentence is null and q.at > now() - r.window_days * interval '1 day') end));
end $$;
-- mistake: it should not have been stopped or marked. Otherwise the owner has only looked at it.
create function public.owner_violation(violation uuid, mistake boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); v public.violations;
begin
  select * into v from public.violations q where q.id = violation for update; if v.id is null or v.state = 'cleared' then raise exception 'already decided' using errcode = 'P0001'; end if;
  if not mistake then update public.violations q set state = 'seen' where q.id = v.id and q.state = 'open';
  elsif exists (select 1 from public.penalties p where p.id = v.penalty and p.kind = 'warning' and p.ended_at is null) then perform public.lift(v.penalty, 'The automatic check made a mistake.', me, 'owner');   -- warning_over() does the rest
  else perform public.violation_clear(v.id, me, 'owner'); end if;
  perform public.mod_note(me, 'owner', case when mistake then 'auto mistake' else 'auto seen' end, null, v.player, 'Word: ' || v.term); return true;
end $$;
create function public.owner_auto_save(j jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); had jsonb; r public.auto_rules;
begin
  select to_jsonb(a) - 'pats' into had from public.auto_rules a for update;
  begin
    r := jsonb_populate_record(null::public.auto_rules, had || j || '{"one": true}');
    update public.auto_rules a set messages_on = r.messages_on, names_on = r.names_on, strikes = r.strikes, window_days = r.window_days, hours = r.hours, keep_days = r.keep_days where a.one;
  exception when others then raise exception 'odd amount' using errcode = 'P0001'; end;
  perform public.mod_note(me, 'owner', 'auto rules', null, null, '', had, to_jsonb(r) - 'pats'); return true;
end $$;
create function public.owner_words(q text default '') returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.need_owner();
  return (select coalesce(jsonb_agg(to_jsonb(w) order by w.cat, w.term), '[]') from public.word_rules w where w.term like '%' || replace(replace(replace(lower(trim(coalesce(q, ''))), '\', ''), '%', ''), '_', '') || '%');
end $$;
create function public.owner_word_save(j jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); t text := trim(regexp_replace(public.word_plain(j ->> 'term'), '[[:space:]]+', ' ', 'g')); w public.word_rules; had jsonb; k bigint := (j ->> 'id')::bigint;
begin
  if char_length(t) not between 3 and 60 or (j ->> 'act' = 'allow' and char_length(t) < 4) or t !~ '[[:alpha:]].*[[:alpha:]]' then raise exception 'odd word' using errcode = 'P0001'; end if;
  select to_jsonb(q) into had from public.word_rules q where q.id = k;
  if exists (select 1 from public.word_rules q where q.term = t and q.id is distinct from k and (q.place = j ->> 'place' or 'both' in (q.place, j ->> 'place'))) then raise exception 'word is there' using errcode = 'P0001'; end if;
  begin
    if had is null then insert into public.word_rules (term, cat, place, act, loose) values (t, j ->> 'cat', j ->> 'place', j ->> 'act', coalesce((j ->> 'loose')::boolean, false)) returning * into w;
    else update public.word_rules q set term = t, cat = j ->> 'cat', place = j ->> 'place', act = j ->> 'act', loose = coalesce((j ->> 'loose')::boolean, false), live = coalesce((j ->> 'live')::boolean, true) where q.id = k returning * into w; end if;
  exception when others then raise exception 'odd word' using errcode = 'P0001'; end;
  perform public.word_build(); perform public.mod_note(me, 'owner', 'auto word', null, null, t, had, to_jsonb(w)); return w.id;
end $$;
create function public.owner_word_drop(word bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare me uuid := public.need_owner(); w public.word_rules;
begin
  delete from public.word_rules q where q.id = word returning * into w; if w.id is null then return false; end if;
  perform public.word_build(); perform public.mod_note(me, 'owner', 'auto word gone', null, null, w.term, to_jsonb(w)); return true;
end $$;
-- What would happen with this text. Nothing is written down.
create function public.owner_word_test(txt text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare a record; b record;
begin perform public.need_owner(); a := public.word_hit(left(txt, 500), 'messages'); b := public.word_hit(left(txt, 60), 'names'); return jsonb_build_object('message', to_jsonb(a), 'name', to_jsonb(b)); end $$;

/* ---------- the words this starts with ---------- */
-- This list exists to keep these words away from players. The owner changes it under Moderation, Auto moderation.
-- shortcut: English first, with a few Spanish words. Add more in the dashboard when players write other languages.
insert into public.word_rules (term, cat, place, act, loose) select trim(t), v.cat, v.place, v.act, v.loose from (values
  ('slur', 'both', 'block', true, 'nigger,nigga,faggot,sandnigger'),
  ('slur', 'both', 'block', false, 'niggah,niggaz,nigguh,fag,fagg,faggit,spic,gook,wetback,beaner,raghead,towelhead,paki,coon,jigaboo,porch monkey,trannie,shemale,maricon,zipperhead,chinky,ching chong,darkie,golliwog'),
  ('slur', 'both', 'review', false, 'kike,chink,tranny,dyke,homo,negro,gypsy,redskin,mongoloid,verga'),
  ('hate', 'both', 'block', false, 'heil hitler,sieg heil,white power,gas the jews,kill all jews,kill all blacks,kill all gays,kill all muslims,white supremacy,hitler was right,death to jews,death to gays,death to muslims'),
  ('hate', 'names', 'block', false, 'nazi,neonazi,kkk,gestapo,hitler'), ('hate', 'messages', 'review', false, 'nazi,hitler'),
  ('sexual', 'both', 'block', true, 'blowjob,pornhub,cumshot,deepthroat'),
  ('sexual', 'both', 'block', false, 'porn,porno,pornstar,penis,vagina,dildo,handjob,rimjob,cum,cumming,cums,jizz,masturbate,masturbating,masturbation,orgasm,boobs,boobies,tits,titties,titty,pussy,cock,cocks,cocksucker,suck my dick,suck my cock,suck a dick,big dick,dick pic,dickpic,send nudes,nudes,hentai,gangbang,creampie,milf,anal,anus,buttplug,fellatio,cunnilingus,horny,cumslut,sex with me,sexting,puta madre,hijo de puta'),
  ('sexual', 'names', 'block', false, 'sex,sexy,slutty,rape,rapist,nude,naked'), ('sexual', 'messages', 'review', false, 'sex,nude,naked,onlyfans,rape,threesome'), ('sexual', 'both', 'review', false, 'dick'),
  ('minors', 'both', 'block', true, 'pedophile,paedophile'),
  ('minors', 'both', 'block', false, 'pedo,paedo,child porn,kiddie porn,kid porn,cheese pizza pics,jailbait,underage sex,underage nudes,underage porn,sexy kids,sexy child,loli porn,loli hentai,preteen porn,preteen nudes,minor nudes'),
  ('minors', 'names', 'block', false, 'loli,lolicon,shotacon,sexy kid,child lover,kid toucher,kid fucker'), ('minors', 'messages', 'review', false, 'loli,lolicon,dont tell your parents,don t tell your parents,meet me irl'),
  ('threat', 'both', 'block', false, 'kill yourself,kill urself,kill ur self,kill your self,kys,go kill yourself,hang yourself,hang urself,neck yourself,slit your wrists,cut your wrists,drink bleach,rape you,rape u,rape your,rape ur,raping you,shoot up the school,shoot up a school,shoot up your school,bomb the school,bomb your school,bomb your house,kill your family,kill ur family,kill your mom,kill ur mom,find you and kill you,kill you irl,kill you in real life,stab you to death,behead you,lynch you,should be lynched'),
  ('threat', 'names', 'block', false, 'school shooter,schoolshooter,killjews,killgays,killblacks'),
  ('threat', 'messages', 'review', false, 'kill you,kill u,murder you,stab you,shoot you,hope you die,hope u die,go die,i know where you live,find where you live,school shooter,hurt yourself'),
  ('harass', 'both', 'block', false, 'retard,retarded,retards,asshole,arsehole,dickhead,shithead,shitface,cunt,bitch,bitches,biatch,btch,whore,slut,twat,wanker,motherfucker,fucktard,libtard,pendejo,puta,puto'),
  ('harass', 'messages', 'review', false, 'nobody likes you,no one likes you,everyone hates you,worthless piece,you are worthless'),
  ('profanity', 'both', 'block', true, 'fuck,motherfuck,bullshit'),
  ('profanity', 'both', 'block', false, 'fuk,fuking,fuckin,fck,fcking,fuq,phuck,phuk,fvck,f uck,fu ck,fuc k,f**k,f**king,shit,shits,shitty,shitting,shite,horseshit,batshit,eatshit,s**t,b**ch,mierda,cabron'),
  ('other', 'both', 'allow', false, 'snigger,scunthorpe,shiitake,annals,cum laude,summa cum,moby dick,dick tracy,philip k dick,chink in the armo,chink in your armo,peacock,hancock,hitchcock,cockpit,cocktail,cockatoo,cockatiel,cockroach,shuttlecock,cock a doodle,penistone,middlesex,essex,sussex,therapist,maine coon,coonhound,coon hound,thorny,pussycat,pussyfoot,retardant,homo sapiens,homo erectus,blue tits,great tits')
) v (cat, place, act, loose, list), lateral unnest(string_to_array(v.list, ',')) t;
select public.word_build();

-- Names and texts from before this. Nothing is changed and nobody is punished: the owner sees them in the list.
do $$ declare p record; begin
  for p in select q.id, q.username, q.bio, q.status, public.name_of(q.id) nick from public.profiles q loop
    perform public.text_note(p.id, 'name', p.nick), public.text_note(p.id, 'username', coalesce(p.username, '')), public.text_note(p.id, 'bio', p.bio), public.text_note(p.id, 'status', p.status);
  end loop;
  update public.violations v set state = 'open';
end $$;

revoke execute on function public.word_plain(text), public.word_join(text), public.word_pattern(text, boolean), public.word_whole(text), public.word_build(), public.word_hit(text, text), public.word_label(text), public.violation_tidy(), public.message_check(uuid, text, uuid, text, text), public.violation_clear(uuid, uuid, text), public.warning_over(), public.text_bad(text, text), public.text_note(uuid, text, text), public.text_refused(text, text), public.guard_text(), public.bars_now(uuid),
  public.owner_auto(text, integer, uuid), public.owner_violation(uuid, boolean), public.owner_auto_save(jsonb), public.owner_words(text), public.owner_word_save(jsonb), public.owner_word_drop(bigint), public.owner_word_test(text) from public, anon, authenticated;
grant execute on function public.text_refused(text, text), public.owner_auto(text, integer, uuid), public.owner_violation(uuid, boolean), public.owner_auto_save(jsonb), public.owner_words(text), public.owner_word_save(jsonb), public.owner_word_drop(bigint), public.owner_word_test(text) to authenticated;

select public.ship_update('2026-12-safer-chats', $u${"title": "Safer names and chats", "summary": "Names and messages are now checked before anyone else can see them.", "kind": "normal", "cats": ["features", "improvements"],
  "body": [{"cat": "features", "title": "New", "items": [{"t": "Checked before delivery", "d": "Private messages, match chat and gift messages with slurs, threats, sexual or hateful language are not delivered. You see why, and get a warning.", "star": true}, {"t": "Warnings first", "d": "After repeated violations, chatting, trading and gifts stop for a while. It ends by itself, and you can appeal every decision."}, {"t": "Names", "d": "The same rules count for usernames, names, statuses and profile texts."}]},
    {"cat": "improvements", "title": "Improved", "items": [{"t": "Clear notices", "d": "If something is not available for your account, the page now says why, what stops, when it ends and how to appeal."}]}]}$u$);
