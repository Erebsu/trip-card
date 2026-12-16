-- =============================================================================
-- Trip Card — Phase 6: photos, journal_entries, trip_invitations, and RPCs.
--
-- Security invariants
--   * Every table has RLS enabled and column-level privileges; anon gets NO
--     direct table access.
--   * Cross-trip guard triggers enforce that place_id and day_id belong to the
--     same trip_id, and photo storage_path stays under "<uid>/<trip_id>/...".
--   * Collaboration invitation tokens are 244-bit random strings; only their
--     SHA-256 digest is stored, and accepting consumes the invitation.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- photos
-- -----------------------------------------------------------------------------
create table public.photos (
  id           uuid primary key default gen_random_uuid(),
  trip_id      uuid not null references public.trips (id) on delete cascade,
  day_id       uuid references public.trip_days (id) on delete set null,
  place_id     uuid references public.places (id) on delete set null,
  storage_path text not null unique,
  caption      text,
  taken_at     date,
  sort_order   integer not null default 0,
  uploaded_by  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at   timestamptz not null default now(),
  constraint photos_path_len check (char_length(storage_path) between 5 and 260),
  constraint photos_caption_len check (caption is null or char_length(caption) <= 500),
  constraint photos_sort_range check (sort_order between -10000 and 100000)
);

create index photos_trip_order_idx on public.photos (trip_id, sort_order, created_at);

create function app_private.photos_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if not starts_with(new.storage_path, new.trip_id::text || '/') or position('..' in new.storage_path) > 0 then
      raise exception 'photo path must live under <trip_id>/' using errcode = '23514';
    end if;
  end if;

  if new.day_id is not null and not exists (
    select 1 from public.trip_days d where d.id = new.day_id and d.trip_id = new.trip_id
  ) then
    raise exception 'day does not belong to trip' using errcode = '23503';
  end if;

  if new.place_id is not null and not exists (
    select 1 from public.places p where p.id = new.place_id and p.trip_id = new.trip_id
  ) then
    raise exception 'place does not belong to trip' using errcode = '23503';
  end if;

  return new;
end;
$$;

create trigger photos_guard before insert or update on public.photos
  for each row execute function app_private.photos_guard();

-- -----------------------------------------------------------------------------
-- journal_entries
-- -----------------------------------------------------------------------------
create table public.journal_entries (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  day_id     uuid references public.trip_days (id) on delete set null,
  place_id   uuid references public.places (id) on delete set null,
  title      text,
  body       text not null,
  author_id  uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint journal_title_len check (title is null or char_length(title) <= 120),
  constraint journal_body_len check (char_length(body) between 1 and 8000)
);

create index journal_entries_trip_idx on public.journal_entries (trip_id, created_at);

create function app_private.journal_entries_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.day_id is not null and not exists (
    select 1 from public.trip_days d where d.id = new.day_id and d.trip_id = new.trip_id
  ) then
    raise exception 'day does not belong to trip' using errcode = '23503';
  end if;

  if new.place_id is not null and not exists (
    select 1 from public.places p where p.id = new.place_id and p.trip_id = new.trip_id
  ) then
    raise exception 'place does not belong to trip' using errcode = '23503';
  end if;

  return new;
end;
$$;

create trigger journal_entries_guard before insert or update on public.journal_entries
  for each row execute function app_private.journal_entries_guard();
create trigger journal_entries_touch before update on public.journal_entries
  for each row execute function app_private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- trip_invitations (one-time bearer invitation tokens, SHA-256 stored only)
-- -----------------------------------------------------------------------------
create table public.trip_invitations (
  id         uuid primary key default gen_random_uuid(),
  trip_id    uuid not null references public.trips (id) on delete cascade,
  role       public.member_role not null default 'viewer',
  token_hash text not null unique,
  note       text,
  expires_at timestamptz not null default (now() + interval '7 days'),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint trip_invitations_note_len check (note is null or char_length(note) <= 120)
);

create index trip_invitations_trip_idx on public.trip_invitations (trip_id, created_at);

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------
alter table public.photos           enable row level security;
alter table public.journal_entries  enable row level security;
alter table public.trip_invitations enable row level security;

-- photos
create policy photos_select on public.photos for select to authenticated
  using (app_private.can_view_trip(trip_id));
create policy photos_insert on public.photos for insert to authenticated
  with check (app_private.can_edit_trip(trip_id));
create policy photos_update on public.photos for update to authenticated
  using (app_private.can_edit_trip(trip_id))
  with check (app_private.can_edit_trip(trip_id));
create policy photos_delete on public.photos for delete to authenticated
  using (app_private.can_edit_trip(trip_id));

-- journal_entries
create policy journal_select on public.journal_entries for select to authenticated
  using (app_private.can_view_trip(trip_id));
create policy journal_insert on public.journal_entries for insert to authenticated
  with check (app_private.can_edit_trip(trip_id));
create policy journal_update on public.journal_entries for update to authenticated
  using (app_private.can_edit_trip(trip_id))
  with check (app_private.can_edit_trip(trip_id));
create policy journal_delete on public.journal_entries for delete to authenticated
  using (app_private.can_edit_trip(trip_id));

-- trip_invitations: owner-only inspection & revocation; creation goes via RPC
create policy invitations_select on public.trip_invitations for select to authenticated
  using (app_private.is_trip_owner(trip_id));
create policy invitations_delete on public.trip_invitations for delete to authenticated
  using (app_private.is_trip_owner(trip_id));

-- -----------------------------------------------------------------------------
-- Column-level privileges
-- -----------------------------------------------------------------------------
revoke all on public.photos, public.journal_entries, public.trip_invitations
  from anon, authenticated;
grant all on public.photos, public.journal_entries, public.trip_invitations
  to service_role;

grant select, delete on public.photos to authenticated;
grant insert (trip_id, day_id, place_id, storage_path, caption, taken_at, sort_order)
  on public.photos to authenticated;
grant update (day_id, place_id, caption, taken_at, sort_order)
  on public.photos to authenticated;

grant select, delete on public.journal_entries to authenticated;
grant insert (trip_id, day_id, place_id, title, body)
  on public.journal_entries to authenticated;
grant update (day_id, place_id, title, body)
  on public.journal_entries to authenticated;

grant select (id, trip_id, role, note, expires_at, created_at), delete
  on public.trip_invitations to authenticated;

-- -----------------------------------------------------------------------------
-- Collaboration Invitation RPCs
-- -----------------------------------------------------------------------------
create function public.create_trip_invitation(
  p_trip_id uuid,
  p_role public.member_role default 'editor',
  p_note text default null
)
returns table (invitation_id uuid, token text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := app_private.require_uid();
  v_token text := app_private.new_token();
  v_id    uuid;
  v_exp   timestamptz;
begin
  if not exists (
    select 1 from public.trips t
    where t.id = p_trip_id and t.owner_id = v_uid and t.status <> 'trashed'
  ) then
    raise exception 'trip not found or not owner' using errcode = 'P0002';
  end if;

  if (select count(*) from public.trip_invitations i where i.trip_id = p_trip_id) >= 30 then
    raise exception 'invitation limit reached' using errcode = 'P0001';
  end if;

  insert into public.trip_invitations (trip_id, role, token_hash, note, created_by)
  values (
    p_trip_id,
    p_role,
    app_private.hash_token(v_token),
    nullif(left(trim(coalesce(p_note, '')), 120), ''),
    v_uid
  )
  returning id, trip_invitations.expires_at into v_id, v_exp;

  return query select v_id, v_token, v_exp;
end;
$$;

create function public.get_trip_invitation(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_inv  public.trip_invitations;
  v_trip public.trips;
  v_host public.profiles;
begin
  if p_token is null or char_length(p_token) > 128 then
    return jsonb_build_object('state', 'not_found');
  end if;

  select * into v_inv from public.trip_invitations
   where token_hash = app_private.hash_token(p_token);
  if not found then
    return jsonb_build_object('state', 'not_found');
  end if;

  select * into v_trip from public.trips
   where id = v_inv.trip_id and status <> 'trashed';
  if not found then
    return jsonb_build_object('state', 'not_found');
  end if;

  if v_inv.expires_at <= now() then
    return jsonb_build_object('state', 'expired', 'trip_title', v_trip.title);
  end if;

  select * into v_host from public.profiles where id = v_trip.owner_id;

  return jsonb_build_object(
    'state',        'valid',
    'trip_title',   v_trip.title,
    'destination',  v_trip.destination,
    'role',         v_inv.role,
    'expires_at',   v_inv.expires_at,
    'inviter_name', coalesce(v_host.display_name, v_host.username)
  );
end;
$$;

create function public.accept_trip_invitation(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := app_private.require_uid();
  v_inv  public.trip_invitations;
  v_trip public.trips;
begin
  if p_token is null or char_length(p_token) > 128 then
    raise exception 'invitation not found' using errcode = 'P0002';
  end if;

  select * into v_inv from public.trip_invitations
   where token_hash = app_private.hash_token(p_token)
   for update;
  if not found then
    raise exception 'invitation not found' using errcode = 'P0002';
  end if;

  if v_inv.expires_at <= now() then
    delete from public.trip_invitations where id = v_inv.id;
    raise exception 'invitation expired' using errcode = 'P0001';
  end if;

  select * into v_trip from public.trips
   where id = v_inv.trip_id and status <> 'trashed';
  if not found then
    raise exception 'trip not available' using errcode = 'P0002';
  end if;

  -- If the owner clicks their own invite link, do not add owner to trip_members.
  if v_trip.owner_id = v_uid then
    return v_trip.id;
  end if;

  insert into public.trip_members (trip_id, user_id, role, invited_by)
  values (v_trip.id, v_uid, v_inv.role, v_inv.created_by)
  on conflict (trip_id, user_id) do update
    set role = case
      when public.trip_members.role = 'editor' or excluded.role = 'editor' then 'editor'::public.member_role
      else 'viewer'::public.member_role
    end;

  -- One-time invitation token: consume after successful acceptance.
  delete from public.trip_invitations where id = v_inv.id;
  return v_trip.id;
end;
$$;

revoke execute on function
  public.create_trip_invitation(uuid, public.member_role, text),
  public.get_trip_invitation(text),
  public.accept_trip_invitation(text)
  from public, anon;

grant execute on function
  public.create_trip_invitation(uuid, public.member_role, text),
  public.accept_trip_invitation(text)
  to authenticated;

grant execute on function
  public.get_trip_invitation(text)
  to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Update public trip JSON payload with sanitized photos and journal_entries.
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

-- -----------------------------------------------------------------------------
-- Update GDPR data export to include photos and journal_entries.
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
    'photos', coalesce((
      select jsonb_agg(to_jsonb(ph) - 'uploaded_by' order by ph.trip_id, ph.sort_order, ph.created_at)
      from public.photos ph
      join public.trips t on t.id = ph.trip_id
      where t.owner_id = v_uid), '[]'::jsonb),
    'journal_entries', coalesce((
      select jsonb_agg(to_jsonb(je) - 'author_id' order by je.trip_id, je.created_at)
      from public.journal_entries je
      join public.trips t on t.id = je.trip_id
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
