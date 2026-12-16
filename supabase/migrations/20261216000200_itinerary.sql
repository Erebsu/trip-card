-- =============================================================================
-- Trip Card — Phase 5: trip_days, itinerary_items, and trip_routes.
--
-- Design & security invariants
--   * Every table enforces trip-level RLS via can_view_trip / can_edit_trip.
--   * Column privileges keep trip_id immutable on UPDATE and give anon NO access.
--   * Cross-trip foreign key integrity triggers guarantee day_id / place_id /
--     from_place_id / to_place_id always belong to the same trip_id.
--   * trip_routes only stores real distances/durations returned by a routing
--     provider (strictly positive values + provider name), never estimates.
-- =============================================================================

create type public.route_mode as enum ('driving', 'walking', 'cycling', 'transit');

-- -----------------------------------------------------------------------------
-- trip_days
-- -----------------------------------------------------------------------------
create table public.trip_days (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  day_index  integer not null,
  trip_date  date,
  title      text,
  summary    text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint trip_days_unique_index unique (trip_id, day_index),
  constraint trip_days_index_range check (day_index between 1 and 365),
  constraint trip_days_title_len check (title is null or char_length(title) <= 120),
  constraint trip_days_summary_len check (summary is null or char_length(summary) <= 1000)
);

create index trip_days_trip_idx on public.trip_days (trip_id, day_index);

create trigger trip_days_touch before update on public.trip_days
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- itinerary_items
-- -----------------------------------------------------------------------------
create table public.itinerary_items (
  id               uuid primary key default gen_random_uuid(),
  trip_id          uuid not null references public.trips (id) on delete cascade,
  day_id           uuid not null references public.trip_days (id) on delete cascade,
  place_id         uuid references public.places (id) on delete set null,
  title            text not null,
  start_time       text,
  duration_minutes integer,
  note             text,
  sort_order       integer not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint itinerary_items_title_len check (char_length(title) between 1 and 120),
  constraint itinerary_items_start_time_fmt
    check (start_time is null or start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  constraint itinerary_items_duration_range
    check (duration_minutes is null or duration_minutes between 1 and 1440),
  constraint itinerary_items_note_len check (note is null or char_length(note) <= 1000),
  constraint itinerary_items_sort_range check (sort_order between -10000 and 100000)
);

create index itinerary_items_day_order_idx
  on public.itinerary_items (day_id, sort_order, created_at);
create index itinerary_items_trip_idx on public.itinerary_items (trip_id);

-- Enforce that day_id and optional place_id belong to the same trip_id.
create function app_private.itinerary_items_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.trip_days d
    where d.id = new.day_id and d.trip_id = new.trip_id
  ) then
    raise exception 'day does not belong to trip' using errcode = '23503';
  end if;

  if new.place_id is not null and not exists (
    select 1 from public.places p
    where p.id = new.place_id and p.trip_id = new.trip_id
  ) then
    raise exception 'place does not belong to trip' using errcode = '23503';
  end if;

  return new;
end;
$$;

create trigger itinerary_items_guard before insert or update on public.itinerary_items
  for each row execute function app_private.itinerary_items_guard();
create trigger itinerary_items_touch before update on public.itinerary_items
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- trip_routes (saved real route segments from routing providers)
-- -----------------------------------------------------------------------------
create table public.trip_routes (
  id               uuid primary key default gen_random_uuid(),
  trip_id          uuid not null references public.trips (id) on delete cascade,
  day_id           uuid references public.trip_days (id) on delete cascade,
  from_place_id    uuid not null references public.places (id) on delete cascade,
  to_place_id      uuid not null references public.places (id) on delete cascade,
  mode             public.route_mode not null,
  provider         text not null,
  distance_meters  integer not null,
  duration_seconds integer not null,
  polyline         jsonb not null default '[]'::jsonb,
  coord_system     public.coord_system not null,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint trip_routes_distinct_places check (from_place_id <> to_place_id),
  constraint trip_routes_provider_len check (char_length(provider) between 1 and 40),
  constraint trip_routes_positive_distance check (distance_meters > 0),
  constraint trip_routes_positive_duration check (duration_seconds > 0),
  constraint trip_routes_polyline_array check (jsonb_typeof(polyline) = 'array'),
  constraint trip_routes_unique_segment unique (trip_id, from_place_id, to_place_id, mode)
);

create index trip_routes_trip_idx on public.trip_routes (trip_id, day_id);

-- Enforce that from_place_id, to_place_id, and optional day_id belong to trip_id.
create function app_private.trip_routes_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.day_id is not null and not exists (
    select 1 from public.trip_days d
    where d.id = new.day_id and d.trip_id = new.trip_id
  ) then
    raise exception 'day does not belong to trip' using errcode = '23503';
  end if;

  if not exists (
    select 1 from public.places p
    where p.id = new.from_place_id and p.trip_id = new.trip_id
  ) or not exists (
    select 1 from public.places p
    where p.id = new.to_place_id and p.trip_id = new.trip_id
  ) then
    raise exception 'route endpoints must belong to trip' using errcode = '23503';
  end if;

  return new;
end;
$$;

create trigger trip_routes_guard before insert or update on public.trip_routes
  for each row execute function app_private.trip_routes_guard();
create trigger trip_routes_touch before update on public.trip_routes
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.trip_days       enable row level security;
alter table public.itinerary_items enable row level security;
alter table public.trip_routes     enable row level security;

-- trip_days
create policy trip_days_select on public.trip_days for select to authenticated
  using (app_private.can_view_trip(trip_id));
create policy trip_days_insert on public.trip_days for insert to authenticated
  with check (app_private.can_edit_trip(trip_id));
create policy trip_days_update on public.trip_days for update to authenticated
  using (app_private.can_edit_trip(trip_id))
  with check (app_private.can_edit_trip(trip_id));
create policy trip_days_delete on public.trip_days for delete to authenticated
  using (app_private.can_edit_trip(trip_id));

-- itinerary_items
create policy itinerary_items_select on public.itinerary_items for select to authenticated
  using (app_private.can_view_trip(trip_id));
create policy itinerary_items_insert on public.itinerary_items for insert to authenticated
  with check (app_private.can_edit_trip(trip_id));
create policy itinerary_items_update on public.itinerary_items for update to authenticated
  using (app_private.can_edit_trip(trip_id))
  with check (app_private.can_edit_trip(trip_id));
create policy itinerary_items_delete on public.itinerary_items for delete to authenticated
  using (app_private.can_edit_trip(trip_id));

-- trip_routes
create policy trip_routes_select on public.trip_routes for select to authenticated
  using (app_private.can_view_trip(trip_id));
create policy trip_routes_insert on public.trip_routes for insert to authenticated
  with check (app_private.can_edit_trip(trip_id));
create policy trip_routes_update on public.trip_routes for update to authenticated
  using (app_private.can_edit_trip(trip_id))
  with check (app_private.can_edit_trip(trip_id));
create policy trip_routes_delete on public.trip_routes for delete to authenticated
  using (app_private.can_edit_trip(trip_id));

-- -----------------------------------------------------------------------------
-- Column-level privileges (anon gets none; trip_id is immutable on UPDATE)
-- -----------------------------------------------------------------------------
revoke all on public.trip_days, public.itinerary_items, public.trip_routes
  from anon, authenticated;
grant all on public.trip_days, public.itinerary_items, public.trip_routes
  to service_role;

grant select, delete on public.trip_days to authenticated;
grant insert (trip_id, day_index, trip_date, title, summary)
  on public.trip_days to authenticated;
grant update (day_index, trip_date, title, summary)
  on public.trip_days to authenticated;

grant select, delete on public.itinerary_items to authenticated;
grant insert (trip_id, day_id, place_id, title, start_time, duration_minutes, note, sort_order)
  on public.itinerary_items to authenticated;
grant update (day_id, place_id, title, start_time, duration_minutes, note, sort_order)
  on public.itinerary_items to authenticated;

grant select, delete on public.trip_routes to authenticated;
grant insert (
  trip_id, day_id, from_place_id, to_place_id, mode, provider,
  distance_meters, duration_seconds, polyline, coord_system
) on public.trip_routes to authenticated;
grant update (
  day_id, provider, distance_meters, duration_seconds, polyline, coord_system
) on public.trip_routes to authenticated;

-- -----------------------------------------------------------------------------
-- Update public trip JSON payload with days, items, and saved routes.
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
    ), '[]'::jsonb),
    'days', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',        d.id,
        'day_index', d.day_index,
        'trip_date', d.trip_date,
        'title',     d.title,
        'summary',   d.summary,
        'items', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id',               it.id,
            'day_id',           it.day_id,
            'place_id',         it.place_id,
            'title',            it.title,
            'start_time',       it.start_time,
            'duration_minutes', it.duration_minutes,
            'note',             it.note,
            'sort_order',       it.sort_order
          ) order by it.sort_order asc, it.created_at asc)
          from public.itinerary_items it
          where it.day_id = d.id
        ), '[]'::jsonb)
      ) order by d.day_index asc)
      from public.trip_days d
      where d.trip_id = t.id
    ), '[]'::jsonb),
    'routes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',               r.id,
        'day_id',           r.day_id,
        'from_place_id',    r.from_place_id,
        'to_place_id',      r.to_place_id,
        'mode',             r.mode,
        'provider',         r.provider,
        'distance_meters',  r.distance_meters,
        'duration_seconds', r.duration_seconds,
        'polyline',         r.polyline,
        'coord_system',     r.coord_system
      ) order by r.created_at asc)
      from public.trip_routes r
      where r.trip_id = t.id
    ), '[]'::jsonb)
  )
  from public.trips t
  join public.profiles p on p.id = t.owner_id
  where t.id = p_trip_id;
$$;

-- -----------------------------------------------------------------------------
-- Update GDPR data export to include days, itinerary items, and routes.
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
    'trip_days', coalesce((
      select jsonb_agg(to_jsonb(d) order by d.trip_id, d.day_index)
      from public.trip_days d
      join public.trips t on t.id = d.trip_id
      where t.owner_id = v_uid), '[]'::jsonb),
    'itinerary_items', coalesce((
      select jsonb_agg(to_jsonb(it) order by it.trip_id, it.day_id, it.sort_order, it.created_at)
      from public.itinerary_items it
      join public.trips t on t.id = it.trip_id
      where t.owner_id = v_uid), '[]'::jsonb),
    'trip_routes', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.trip_id, r.created_at)
      from public.trip_routes r
      join public.trips t on t.id = r.trip_id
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
