-- Minimal stand-in for the parts of Supabase the migrations rely on, so the
-- real migration files can run inside PGlite (PostgreSQL in WASM).
--   * roles anon / authenticated / service_role
--   * auth.users + auth.uid() reading the JWT "sub" claim the same way
--     Supabase/PostgREST sets it (request.jwt.claims JSON or legacy setting)
-- This file is for tests only; it is never applied to a real database.

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
grant usage on schema auth to anon, authenticated, service_role;

create table auth.users (
  id                 uuid primary key default gen_random_uuid(),
  email              text unique,
  raw_user_meta_data jsonb not null default '{}'::jsonb,
  created_at         timestamptz not null default now()
);

create function auth.uid()
returns uuid
language sql
stable
as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid;
$$;

grant execute on function auth.uid() to anon, authenticated, service_role;
