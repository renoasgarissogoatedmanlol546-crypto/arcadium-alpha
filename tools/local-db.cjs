// A real Postgres in memory with the ARCADIUM rules, for tests. Nothing reaches Supabase.
// It stands in for the parts Supabase adds (roles, auth schema) and the first tables, which were made by hand before there were migrations.
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '../supabase/migrations');
const BASE = `
create role anon; create role authenticated; create role service_role bypassrls; create schema auth; create schema realtime; create publication supabase_realtime;
create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, encrypted_password text, raw_user_meta_data jsonb default '{}', is_anonymous boolean not null default true, created_at timestamptz not null default now());
create table auth.sessions (id uuid primary key, user_id uuid not null references auth.users (id) on delete cascade, created_at timestamptz not null default now(), updated_at timestamptz, refreshed_at timestamp, user_agent text, ip inet);
create function auth.uid() returns uuid language sql stable as $$ select (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid $$;
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}') $$;
grant usage on schema auth, public, realtime to anon, authenticated, service_role;
create table realtime.messages (topic text not null, extension text not null, payload jsonb, event text, private boolean default false, id uuid not null default gen_random_uuid());
create function realtime.topic() returns text language sql stable as $$ select nullif(current_setting('realtime.topic', true), '')::text $$;
alter table realtime.messages enable row level security; grant select, insert on realtime.messages to anon, authenticated;
create table public.docs (path text primary key, parent text generated always as (split_part(path, '/', 1)) stored, data jsonb not null default '{}');
create table public.admins (uid uuid not null); create table public.arcadium_admins (user_id uuid primary key references auth.users (id) on delete cascade);
create table public.profiles (id uuid primary key references auth.users (id) on delete cascade, display_name text not null default 'Guest', avatar text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create table public.wallets (player_id uuid primary key references public.profiles (id) on delete cascade, arc bigint not null default 0 check (arc >= 0), gems bigint not null default 0 check (gems >= 0), updated_at timestamptz not null default now());
create table public.transactions (id uuid primary key default gen_random_uuid(), player_id uuid not null references public.profiles (id) on delete cascade, currency text not null check (currency in ('ARC', 'GEMS')), amount bigint not null, transaction_type text not null, description text, created_at timestamptz not null default now());
alter table public.docs enable row level security; alter table public.profiles enable row level security; alter table public.wallets enable row level security; alter table public.transactions enable row level security;
alter table public.admins enable row level security; alter table public.arcadium_admins enable row level security;
grant select, insert, update, delete on public.docs to authenticated; alter publication supabase_realtime add table public.docs;
create policy "Players can update their own profile" on public.profiles for update to authenticated using (auth.uid() = id) with check (auth.uid() = id);
create policy "Players can view profiles" on public.profiles for select to authenticated using (true);
create policy "Players can view their own wallet" on public.wallets for select to authenticated using (auth.uid() = player_id);
create policy "Players can view their own transactions" on public.transactions for select to authenticated using (auth.uid() = player_id);
create function public.handle_new_player() returns trigger language plpgsql security definer set search_path = '' as $$ begin
  insert into public.profiles (id, display_name) values (new.id, 'Guest-' || substr(new.id::text, 1, 6)) on conflict do nothing; insert into public.wallets (player_id) values (new.id) on conflict do nothing; return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_player();
create function public.is_arcadium_admin() returns boolean language sql stable security definer set search_path = '' as $$ select exists (select 1 from public.arcadium_admins where user_id = (select auth.uid())) $$;
create function public.merge_doc(p text, patch jsonb) returns boolean language plpgsql set search_path = '' as $$ begin update public.docs set data = coalesce(data, '{}'::jsonb) || patch where path = p; return found; end $$;
revoke execute on function public.is_arcadium_admin(), public.merge_doc(text, jsonb) from public; grant execute on function public.is_arcadium_admin(), public.merge_doc(text, jsonb) to authenticated;
`;
// before(db): put old data in after the migrations that are already live, before the new ones.
async function make({ before, live = '20261227045845' } = {}) {
  const { PGlite } = require('@electric-sql/pglite'), db = new PGlite(); await db.exec(BASE);
  let done = false; for (const f of fs.readdirSync(dir).sort()) {
    if (!done && f.slice(0, 14) > live) { done = true; if (before) await before(db); }
    try { await db.exec('begin;' + fs.readFileSync(path.join(dir, f), 'utf8') + ';commit;'); } catch (e) { e.message = f + ': ' + e.message + (e.position ? ' near: ' + fs.readFileSync(path.join(dir, f), 'utf8').slice(Math.max(0, e.position - 80), +e.position + 80) : ''); throw e; }
  }
  // Runs one statement the way the API does: as the signed-in player, in its own transaction.
  const as = (who, sql, args = [], role = 'authenticated') => db.transaction(async t => { await t.query("select set_config('request.jwt.claims', $1, true)", [who ? JSON.stringify({ sub: who.id, session_id: who.session, role }) : '']); await t.exec('set local role ' + role); return (await t.query(sql, args)).rows; });
  const rpc = async (who, fn, args = {}, role) => { const k = Object.keys(args); return (await as(who, `select to_jsonb(public.${fn}(${k.map((n, i) => `"${n}" => $${i + 1}`).join(', ')})) r`, Object.values(args).map(v => v && typeof v == 'object' && !Array.isArray(v) ? JSON.stringify(v) : v), role))[0]?.r; };
  const join = async (o = {}) => { const id = o.id || crypto.randomUUID(), session = crypto.randomUUID(); await db.query('insert into auth.users (id, email, email_confirmed_at, is_anonymous) values ($1, $2, $3, $4)', [id, o.email || null, o.email && o.confirmed !== false ? new Date() : null, !o.email]); await db.query('insert into auth.sessions (id, user_id, user_agent, ip) values ($1, $2, $3, $4)', [session, id, o.agent || 'Mozilla/5.0 (Windows NT 10.0) Chrome/140.0', o.ip || '10.1.2.3']); return { id, session }; };
  return { db, as, rpc, join, q: async (s, a) => (await db.query(s, a)).rows };
}
module.exports = { make };
