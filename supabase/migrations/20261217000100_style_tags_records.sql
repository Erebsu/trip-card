-- =============================================================================
-- Trip Card — postcard style, trip tags, eat/stay records, author privacy.
--
--   trips.postcard_style   owner-chosen postcard colour theme (null = automatic)
--   trips.tags             short travel tags shown on the postcard
--   places.kind            'sight' | 'eat' | 'stay'  ("吃过 / 住过")
--   places.rating          1–5 stars, eat/stay only (enforced in the app)
--   places.price           free text such as "人均 ¥80" or "¥680 / 晚"
--   profiles.show_on_postcard
--                          false = postcards show no name, avatar or profile link
--
-- Safe to run once in the Supabase SQL Editor. Re-running fails on
-- "column already exists", which is harmless.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Columns
-- -----------------------------------------------------------------------------
alter table public.trips
  add column postcard_style text,
  add column tags text[] not null default '{}',
  add constraint trips_postcard_style_valid
    check (postcard_style is null
           or postcard_style in ('imperial', 'emerald', 'coastal', 'nordic', 'midnight')),
  add constraint trips_tags_valid
    check (cardinality(tags) <= 8
           and array_position(tags, null::text) is null
           and not ('' = any (tags))
           and char_length(array_to_string(tags, '')) <= 8 * 12);

alter table public.places
  add column kind text not null default 'sight',
  add column rating smallint,
  add column price text,
  add constraint places_kind_valid check (kind in ('sight', 'eat', 'stay')),
  add constraint places_rating_range check (rating is null or rating between 1 and 5),
  add constraint places_price_len check (price is null or char_length(price) <= 40);

alter table public.profiles
  add column show_on_postcard boolean not null default true;

-- Existing restaurants / hotels become eat / stay records (same keywords as
-- inferLandmarkKind in src/lib/maps/landmarks.ts).
update public.places
   set kind = 'stay'
 where category ~* '民宿酒店|住宿|酒店|宾馆|民宿|客栈|青旅|度假村|旅馆|公寓|hotel|hostel|resort';
update public.places
   set kind = 'eat'
 where kind = 'sight'
   and category ~* '美食咖啡|餐饮|餐厅|饭店|咖啡|茶馆|茶室|奶茶|火锅|烧烤|小吃|面馆|夜市|酒馆|酒吧|烘焙|甜品|食堂|菜馆|烤鸭|cafe|coffee|restaurant';

-- -----------------------------------------------------------------------------
-- Column privileges for the new columns
-- -----------------------------------------------------------------------------
grant insert (postcard_style, tags) on public.trips to authenticated;
grant update (postcard_style, tags) on public.trips to authenticated;
grant insert (kind, rating, price) on public.places to authenticated;
grant update (kind, rating, price) on public.places to authenticated;
grant update (show_on_postcard) on public.profiles to authenticated;

-- -----------------------------------------------------------------------------
-- Public trip payload: style, tags, eat/stay fields; author hidden on request.
-- -----------------------------------------------------------------------------
create or replace function app_private.trip_public_json(p_trip_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id',             t.id,
    'title',          t.title,
    'destination',    t.destination,
    'start_date',     t.start_date,
    'end_date',       t.end_date,
    'summary',        t.summary,
    'cover_path',     t.cover_path,
    'visibility',     t.visibility,
    'status',         t.status,
    'postcard_style', t.postcard_style,
    'tags',           to_jsonb(t.tags),
    'author', case when p.show_on_postcard then jsonb_build_object(
      'display_name', p.display_name,
      'username',     p.username,
      'avatar_path',  p.avatar_path
    ) else jsonb_build_object(
      'display_name', null,
      'username',     null,
      'avatar_path',  null
    ) end,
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
        'sort_order',        pl.sort_order,
        'kind',              pl.kind,
        'rating',            pl.rating,
        'price',             pl.price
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
    ), '[]'::jsonb),
    'photos', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',           ph.id,
        'day_id',       ph.day_id,
        'place_id',     ph.place_id,
        'storage_path', ph.storage_path,
        'caption',      ph.caption,
        'taken_at',     ph.taken_at,
        'sort_order',   ph.sort_order
      ) order by ph.sort_order asc, ph.created_at asc)
      from public.photos ph
      where ph.trip_id = t.id
    ), '[]'::jsonb),
    'journal_entries', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id',         je.id,
        'day_id',     je.day_id,
        'place_id',   je.place_id,
        'title',      je.title,
        'body',       je.body,
        'created_at', je.created_at
      ) order by je.created_at asc)
      from public.journal_entries je
      where je.trip_id = t.id
    ), '[]'::jsonb)
  )
  from public.trips t
  join public.profiles p on p.id = t.owner_id
  where t.id = p_trip_id;
$$;

-- Public homepage trip list also carries the chosen postcard style.
create or replace function public.get_public_profile(p_username text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'username',     p.username,
    'display_name', p.display_name,
    'bio',          p.bio,
    'avatar_path',  p.avatar_path,
    'trips', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'title', t.title, 'destination', t.destination,
               'start_date', t.start_date, 'end_date', t.end_date,
               'cover_path', t.cover_path, 'postcard_style', t.postcard_style)
             order by t.start_date desc nulls last, t.created_at desc)
      from public.trips t
      where t.owner_id = p.id and t.visibility = 'public' and t.status <> 'trashed'
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.username = lower(p_username);
$$;
