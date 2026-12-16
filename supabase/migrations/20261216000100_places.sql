-- =============================================================================
-- Trip Card — Phase 4: places table, RLS, and public trip payload update.
--
-- Every place stores its original coordinates alongside `coord_system`
-- ('wgs84' or 'gcj02'), `region` ('cn' or 'intl'), and `provider` so map
-- adapters can convert coordinates cleanly without mixing coordinate systems.
-- =============================================================================

create type public.coord_system as enum ('wgs84', 'gcj02');
create type public.map_region as enum ('cn', 'intl');

create table public.places (
  id                uuid primary key default gen_random_uuid(),
  trip_id           uuid not null references public.trips (id) on delete cascade,
  name              text not null,
  address           text,
  lng               double precision not null,
  lat               double precision not null,
  coord_system      public.coord_system not null,
  region            public.map_region not null default 'cn',
  provider          text not null,
  provider_place_id text,
  category          text,
  note              text,
  sort_order        integer not null default 0,
  created_by        uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint places_name_len
    check (char_length(name) between 1 and 120),
  constraint places_address_len
    check (address is null or char_length(address) <= 300),
  constraint places_lng_range
    check (lng between -180 and 180),
  constraint places_lat_range
    check (lat between -90 and 90),
  constraint places_provider_len
    check (char_length(provider) between 1 and 40),
  constraint places_provider_place_id_len
    check (provider_place_id is null or char_length(provider_place_id) <= 120),
  constraint places_category_len
    check (category is null or char_length(category) <= 80),
  constraint places_note_len
    check (note is null or char_length(note) <= 1000),
  constraint places_sort_order_range
    check (sort_order between -10000 and 100000)
);

create index places_trip_order_idx on public.places (trip_id, sort_order, created_at);

create trigger places_touch before update on public.places
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.places enable row level security;

create policy places_select on public.places for select to authenticated
  using (app_private.can_view_trip(trip_id));
create policy places_insert on public.places for insert to authenticated
  with check (app_private.can_edit_trip(trip_id));
create policy places_update on public.places for update to authenticated
  using (app_private.can_edit_trip(trip_id))
  with check (app_private.can_edit_trip(trip_id));
create policy places_delete on public.places for delete to authenticated
  using (app_private.can_edit_trip(trip_id));

-- -----------------------------------------------------------------------------
-- Column-level privileges (anon gets none; trip_id and created_by are immutable)
-- -----------------------------------------------------------------------------
revoke all on public.places from anon, authenticated;
grant all on public.places to service_role;

grant select, delete on public.places to authenticated;
grant insert (
  trip_id, name, address, lng, lat, coord_system, region,
  provider, provider_place_id, category, note, sort_order
) on public.places to authenticated;
grant update (
  name, address, lng, lat, coord_system, region,
  provider, provider_place_id, category, note, sort_order
) on public.places to authenticated;

-- -----------------------------------------------------------------------------
-- Update public trip JSON payload to include sanitized places (no created_by).
-- -----------------------------------------------------------------------------
create or replace function app_private.trip_public_json(p_trip_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id',          t.id,
    'title',       t.title,
    'destination', t.destination,
    'start_date',  t.start_date,
    'end_date',    t.end_date,
    'summary',     t.summary,
    'cover_path',  t.cover_path,
    'visibility',  t.visibility,
    'status',      t.status,
    'author', jsonb_build_object(
      'display_name', p.display_name,
      'username',     p.username,
      'avatar_path',  p.avatar_path
    ),
    'places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',                pl.id,
        'name',              pl.name,
        'address',           pl.address,
        'lng',               pl.lng,
        'lat',               pl.lat,
        'coord_system',      pl.coord_system,
        'region',            pl.region,
        'provider',          pl.provider,
        'provider_place_id', pl.provider_place_id,
        'category',          pl.category,
        'note',              pl.note,
        'sort_order',        pl.sort_order
      ) order by pl.sort_order asc, pl.created_at asc)
      from public.places pl
      where pl.trip_id = t.id
    ), '[]'::jsonb)
  )
  from public.trips t
  join public.profiles p on p.id = t.owner_id
  where t.id = p_trip_id;
$$;

-- -----------------------------------------------------------------------------
-- Update GDPR data export to include places on owned trips.
-- -----------------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_uid();
begin
  return jsonb_build_object(
    'exported_at', now(),
    'profile', (select to_jsonb(p) from public.profiles p where p.id = v_uid),
    'owned_trips', coalesce((
      select jsonb_agg(to_jsonb(t) - 'share_token_hash' order by t.created_at)
      from public.trips t where t.owner_id = v_uid), '[]'::jsonb),
    'places', coalesce((
      select jsonb_agg(to_jsonb(pl) - 'created_by' order by pl.trip_id, pl.sort_order, pl.created_at)
      from public.places pl
      join public.trips t on t.id = pl.trip_id
      where t.owner_id = v_uid), '[]'::jsonb),
    'memberships', coalesce((
      select jsonb_agg(jsonb_build_object('trip_id', m.trip_id, 'role', m.role,
                                          'created_at', m.created_at))
      from public.trip_members m where m.user_id = v_uid), '[]'::jsonb),
    'cards', coalesce((
      select jsonb_agg(to_jsonb(c) - 'public_token_hash' order by c.created_at)
      from public.cards c where c.owner_id = v_uid), '[]'::jsonb)
  );
end;
$$;
