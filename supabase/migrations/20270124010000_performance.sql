-- Same access rules, but the player is looked up once per query and not once per row.
-- Undo: alter each policy again with auth.uid() in place of (select auth.uid()). No data is touched.
do $$
declare p record; fix text := '(select auth.uid())';
begin
  for p in select * from pg_policies where schemaname = 'public' and tablename <> 'docs' -- docs already looks it up once
    and coalesce(qual, '') || coalesce(with_check, '') like '%auth.uid()%' and lower(coalesce(qual, '') || coalesce(with_check, '')) not like '%select auth.uid()%'
  loop
    execute format('alter policy %I on public.%I', p.policyname, p.tablename)
      || coalesce(' using (' || replace(p.qual, 'auth.uid()', fix) || ')', '') || coalesce(' with check (' || replace(p.with_check, 'auth.uid()', fix) || ')', '');
  end loop;
end $$;

select public.ship_update('2027-01-smoother', $u${"title": "A faster, smoother ARCADIUM", "summary": "Pages open sooner and scroll smoother, above all on phones.", "kind": "normal", "cats": ["performance", "improvements"],
  "body": [
    {"cat": "performance", "title": "Faster", "items": [{"t": "Opens sooner", "d": "Each game is now fetched when you go to play it, so the menu is ready earlier.", "star": true}, {"t": "Smoother pages", "d": "Characters, cards and backgrounds move with less work for your phone or computer. They look the same as before."}, {"t": "Long visits stay quick", "d": "ARCADIUM now cleans up after pages you have left."}]},
    {"cat": "improvements", "title": "Better", "items": [{"t": "When the connection drops", "d": "If a game cannot be loaded, you see a message and a Try again button."}]}
  ]}$u$);
