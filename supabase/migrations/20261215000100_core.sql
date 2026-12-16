-- =============================================================================
-- Trip Card — core schema: profiles, trips, trip_members, cards.
--
-- Security model
--   * Every table has RLS enabled. Table privileges are revoked first and then
--     granted per column, so a client can never write owner_id, token hashes
--     or status fields it is not meant to control, even if a policy allowed
--     the row.
--   * Anonymous visitors get NO table access. Public pages (NFC card page,
--     share link, public trip, public profile) are served through SECURITY
--     DEFINER functions that return a fixed, sanitized JSON shape.
--   * Card URLs carry a random 256-bit token. Only its SHA-256 hash is stored.
--     NFC UIDs are never used as credentials.
--
-- Targets PostgreSQL 15+ with the Supabase `auth` schema (auth.users, auth.uid()).
-- =============================================================================

create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
create type public.trip_visibility as enum ('private', 'unlisted', 'public');
create type public.trip_status as enum ('active', 'archived', 'trashed');
create type public.member_role as enum ('editor', 'viewer');
create type public.card_status as enum ('unclaimed', 'active', 'lost', 'revoked');
create type public.card_visibility as enum ('public', 'private');

-- -----------------------------------------------------------------------------
-- Utilities
-- -----------------------------------------------------------------------------
create function app_private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- SHA-256 hex digest of a URL token. Tokens are never stored in clear text.
create function app_private.hash_token(p_token text)
returns text
language sql
immutable
strict
set search_path = ''
as $$
  select encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
$$;

-- 43-char base64url token built from two v4 UUIDs (244 random bits from the
-- server's strong RNG). Avoids depending on pgcrypto being installed.
create function app_private.new_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select rtrim(
    translate(
      encode(
        decode(
          replace(gen_random_uuid()::text, '-', '') ||
          replace(gen_random_uuid()::text, '-', ''),
          'hex'),
        'base64'),
      '+/', '-_'),
    '=');
$$;

-- -----------------------------------------------------------------------------
-- profiles (1:1 with auth.users). Email stays in auth.users only.
-- -----------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  username     text unique,
  display_name text,
  bio          text,
  avatar_path  text,
  locale       text not null default 'zh-CN',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint profiles_username_format
    check (username is null or username ~ '^[a-z0-9_]{3,30}$'),
  constraint profiles_display_name_len
    check (display_name is null or char_length(display_name) between 1 and 60),
  constraint profiles_bio_len
    check (bio is null or char_length(bio) <= 500),
  -- Avatars must live under the user's own storage folder: "<uid>/..."
  constraint profiles_avatar_path_owned
    check (avatar_path is null or starts_with(avatar_path, id::text || '/')),
  constraint profiles_locale_len
    check (char_length(locale) between 2 and 16)
);

create trigger profiles_touch before update on public.profiles
  for each row execute function app_private.touch_updated_at();

-- New auth user -> profile row. Display name only from explicit sign-up
-- metadata; never derived from the email address.
create function app_private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (
    new.id,
    nullif(left(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 60), '')
  );
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function app_private.handle_new_user();

-- -----------------------------------------------------------------------------
-- trips
-- -----------------------------------------------------------------------------
create table public.trips (
  id               uuid primary key default gen_random_uuid(),
  owner_id         uuid not null default auth.uid()
                     references public.profiles (id) on delete cascade,
  title            text not null,
  destination      text,
  start_date       date,
  end_date         date,
  summary          text,
  cover_path       text,
  visibility       public.trip_visibility not null default 'private',
  status           public.trip_status not null default 'active',
  share_token_hash text unique,
  trashed_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint trips_title_len check (char_length(title) between 1 and 120),
  constraint trips_destination_len check (destination is null or char_length(destination) <= 200),
  constraint trips_summary_len check (summary is null or char_length(summary) <= 4000),
  constraint trips_dates_order check (start_date is null or end_date is null or end_date >= start_date)
);

create index trips_owner_idx on public.trips (owner_id);

create table public.trip_members (
  trip_id    uuid not null references public.trips (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  role       public.member_role not null default 'viewer',
  invited_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create index trip_members_user_idx on public.trip_members (user_id);

-- Access helpers. SECURITY DEFINER so policies on trips/trip_members can
-- consult each other without recursive RLS evaluation.
create function app_private.trip_role(p_trip_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when t.owner_id = auth.uid() then 'owner'
    when t.status = 'trashed' then null           -- trash is owner-only
    else (
      select m.role::text
      from public.trip_members m
      where m.trip_id = t.id and m.user_id = auth.uid()
    )
  end
  from public.trips t
  where t.id = p_trip_id;
$$;

create function app_private.can_view_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.trip_role(p_trip_id) is not null;
$$;

create function app_private.can_edit_trip(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app_private.trip_role(p_trip_id) in ('owner', 'editor'), false);
$$;

create function app_private.is_trip_owner(p_trip_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(app_private.trip_role(p_trip_id) = 'owner', false);
$$;

-- True when the current user and p_other are both on at least one
-- (non-trashed) trip, as owner or member. Used to show collaborator names.
create function app_private.shares_trip_with(p_other uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select t.id from public.trips t
    where t.owner_id = auth.uid() and t.status <> 'trashed'
    union
    select m.trip_id from public.trip_members m
    join public.trips t on t.id = m.trip_id
    where m.user_id = auth.uid() and t.status <> 'trashed'
  )
  select exists (
    select 1 from mine
    join public.trips t on t.id = mine.id
    where t.owner_id = p_other
       or exists (select 1 from public.trip_members m
                  where m.trip_id = mine.id and m.user_id = p_other)
  );
$$;

-- Non-owners (editors) may edit content but not visibility/status/ownership.
create function app_private.trips_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if new.owner_id is distinct from old.owner_id then
    raise exception 'owner_id is immutable' using errcode = '42501';
  end if;

  -- v_uid is null for service-role/maintenance sessions.
  if v_uid is not null and old.owner_id <> v_uid then
    if new.visibility is distinct from old.visibility
       or new.status is distinct from old.status
       or new.share_token_hash is distinct from old.share_token_hash then
      raise exception 'only the trip owner can change visibility, status or sharing'
        using errcode = '42501';
    end if;
  end if;

  if new.status = 'trashed' and old.status <> 'trashed' then
    new.trashed_at := now();
  elsif new.status <> 'trashed' then
    new.trashed_at := null;
  end if;

  return new;
end;
$$;

create trigger trips_guard before update on public.trips
  for each row execute function app_private.trips_guard();
create trigger trips_touch before update on public.trips
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- cards (physical NFC cards). Card URL: /c/{token}; only the hash is stored.
-- -----------------------------------------------------------------------------
create table public.cards (
  id                uuid primary key default gen_random_uuid(),
  owner_id          uuid references public.profiles (id) on delete cascade,
  public_token_hash text not null unique,
  card_name         text,
  active_trip_id    uuid references public.trips (id) on delete set null,
  visibility        public.card_visibility not null default 'public',
  status            public.card_status not null default 'active',
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint cards_owner_matches_status check ((status = 'unclaimed') = (owner_id is null)),
  constraint cards_name_len check (card_name is null or char_length(card_name) between 1 and 60)
);

create index cards_owner_idx on public.cards (owner_id);
create index cards_trip_idx on public.cards (active_trip_id);

create trigger cards_touch before update on public.cards
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles     enable row level security;
alter table public.trips        enable row level security;
alter table public.trip_members enable row level security;
alter table public.cards        enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or app_private.shares_trip_with(id));
create policy profiles_update on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- trips. The direct owner_id comparison comes first so INSERT ... RETURNING
-- works (the helper cannot see the row being inserted yet).
create policy trips_select on public.trips for select to authenticated
  using (owner_id = (select auth.uid()) or app_private.can_view_trip(id));
create policy trips_insert on public.trips for insert to authenticated
  with check (owner_id = (select auth.uid()));
create policy trips_update on public.trips for update to authenticated
  using (owner_id = (select auth.uid()) or app_private.can_edit_trip(id))
  with check (owner_id = (select auth.uid()) or app_private.can_edit_trip(id));
create policy trips_delete on public.trips for delete to authenticated
  using (owner_id = (select auth.uid()));

-- trip_members
create policy trip_members_select on public.trip_members for select to authenticated
  using (user_id = (select auth.uid()) or app_private.can_view_trip(trip_id));
create policy trip_members_insert on public.trip_members for insert to authenticated
  with check (app_private.is_trip_owner(trip_id) and user_id <> (select auth.uid()));
create policy trip_members_update on public.trip_members for update to authenticated
  using (app_private.is_trip_owner(trip_id))
  with check (app_private.is_trip_owner(trip_id));
create policy trip_members_delete on public.trip_members for delete to authenticated
  using (app_private.is_trip_owner(trip_id) or user_id = (select auth.uid()));

-- cards. A card can only point at a trip its owner can edit.
create policy cards_select on public.cards for select to authenticated
  using (owner_id = (select auth.uid()));
create policy cards_update on public.cards for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (
    owner_id = (select auth.uid())
    and (active_trip_id is null or app_private.can_edit_trip(active_trip_id))
  );
create policy cards_delete on public.cards for delete to authenticated
  using (owner_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Privileges (column level). Supabase grants ALL to anon/authenticated by
-- default; reset that and grant only what the app needs.
-- -----------------------------------------------------------------------------
revoke all on public.profiles, public.trips, public.trip_members, public.cards
  from anon, authenticated;
grant all on public.profiles, public.trips, public.trip_members, public.cards
  to service_role;

grant select on public.profiles to authenticated;
grant update (username, display_name, bio, avatar_path, locale)
  on public.profiles to authenticated;

grant select, delete on public.trips to authenticated;
grant insert (title, destination, start_date, end_date, summary, cover_path, visibility)
  on public.trips to authenticated;
grant update (title, destination, start_date, end_date, summary, cover_path, visibility, status)
  on public.trips to authenticated;

grant select, delete on public.trip_members to authenticated;
grant insert (trip_id, user_id, role) on public.trip_members to authenticated;
grant update (role) on public.trip_members to authenticated;

grant select, delete on public.cards to authenticated;
grant update (card_name, active_trip_id, visibility) on public.cards to authenticated;

revoke all on all functions in schema app_private from public;
grant execute on function
  app_private.can_view_trip(uuid),
  app_private.can_edit_trip(uuid),
  app_private.is_trip_owner(uuid),
  app_private.shares_trip_with(uuid)
  to anon, authenticated, service_role;
