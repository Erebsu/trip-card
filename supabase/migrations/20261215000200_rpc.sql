-- =============================================================================
-- Trip Card — RPC functions.
--
-- Owner actions on cards/sharing that touch token hashes or status go through
-- these functions; clients have no column privilege on those fields.
-- Public read functions return a fixed JSON shape (no owner_id, no email,
-- no token hashes).
-- =============================================================================

-- Shared sanitized trip payload for every public surface.
create function app_private.trip_public_json(p_trip_id uuid)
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
    )
  )
  from public.trips t
  join public.profiles p on p.id = t.owner_id
  where t.id = p_trip_id;
$$;

create function app_private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  return v_uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- Cards (owner actions)
-- -----------------------------------------------------------------------------

-- Creates a card owned by the caller. The clear-text token is returned ONCE;
-- it goes into the NFC NDEF URL and cannot be recovered later (rotate instead).
create function public.create_card(p_card_name text default null)
returns table (card_id uuid, token text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := app_private.require_uid();
  v_token text := app_private.new_token();
  v_id    uuid;
begin
  if (select count(*) from public.cards c where c.owner_id = v_uid) >= 50 then
    raise exception 'card limit reached' using errcode = 'P0001';
  end if;

  insert into public.cards (owner_id, public_token_hash, card_name, status)
  values (v_uid, app_private.hash_token(v_token), nullif(trim(p_card_name), ''), 'active')
  returning id into v_id;

  return query select v_id, v_token;
end;
$$;

-- Revokes the current URL and issues a new one (the NFC tag must be rewritten).
create function public.rotate_card_token(p_card_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := app_private.require_uid();
  v_token text := app_private.new_token();
begin
  update public.cards
     set public_token_hash = app_private.hash_token(v_token),
         status = 'active'
   where id = p_card_id and owner_id = v_uid;
  if not found then
    raise exception 'card not found' using errcode = 'P0002';
  end if;
  return v_token;
end;
$$;

-- active <-> lost <-> revoked. Lost/revoked cards show no trip content.
create function public.set_card_status(p_card_id uuid, p_status public.card_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_uid();
begin
  if p_status not in ('active', 'lost', 'revoked') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  update public.cards set status = p_status
   where id = p_card_id and owner_id = v_uid;
  if not found then
    raise exception 'card not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Unbinds a card from its owner so another person can claim it with the same
-- physical tag. Name, trip binding and visibility are reset.
create function public.release_card(p_card_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_uid();
begin
  update public.cards
     set owner_id = null, status = 'unclaimed', card_name = null,
         active_trip_id = null, visibility = 'public'
   where id = p_card_id and owner_id = v_uid;
  if not found then
    raise exception 'card not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Claims an unclaimed card by its URL token (possession of the tag).
create function public.claim_card(p_token text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_uid();
  v_id  uuid;
begin
  if (select count(*) from public.cards c where c.owner_id = v_uid) >= 50 then
    raise exception 'card limit reached' using errcode = 'P0001';
  end if;
  update public.cards
     set owner_id = v_uid, status = 'active'
   where public_token_hash = app_private.hash_token(p_token)
     and status = 'unclaimed'
  returning id into v_id;
  if v_id is null then
    raise exception 'card not claimable' using errcode = 'P0002';
  end if;
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Card public page
-- -----------------------------------------------------------------------------
-- state: not_found | unclaimed | lost | revoked | private | no_trip |
--        trip_private | ok
create function public.get_card_page(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_card     public.cards;
  v_trip     public.trips;
  v_is_owner boolean;
  v_base     jsonb;
begin
  if p_token is null or char_length(p_token) > 128 then
    return jsonb_build_object('state', 'not_found');
  end if;

  select * into v_card from public.cards
   where public_token_hash = app_private.hash_token(p_token);
  if not found then
    return jsonb_build_object('state', 'not_found');
  end if;

  if v_card.status = 'unclaimed' then
    return jsonb_build_object('state', 'unclaimed');
  end if;

  v_is_owner := v_uid is not null and v_card.owner_id = v_uid;
  v_base := jsonb_build_object(
    'is_owner',  v_is_owner,
    'card_id',   case when v_is_owner then v_card.id end,
    'card_name', case when v_is_owner then v_card.card_name end
  );

  if v_card.status in ('lost', 'revoked') then
    return v_base || jsonb_build_object('state', v_card.status::text);
  end if;
  if v_card.visibility = 'private' and not v_is_owner then
    return v_base || jsonb_build_object('state', 'private');
  end if;

  select * into v_trip from public.trips
   where id = v_card.active_trip_id and status <> 'trashed';
  -- The card owner must still own or edit the bound trip.
  if not found or not (
       v_trip.owner_id = v_card.owner_id
       or exists (select 1 from public.trip_members m
                   where m.trip_id = v_trip.id
                     and m.user_id = v_card.owner_id
                     and m.role = 'editor')) then
    return v_base || jsonb_build_object('state', 'no_trip');
  end if;

  if v_trip.visibility = 'private' and not app_private.can_view_trip(v_trip.id) then
    return v_base || jsonb_build_object('state', 'trip_private');
  end if;

  return v_base || jsonb_build_object(
    'state', 'ok',
    'trip',  app_private.trip_public_json(v_trip.id)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Share links (UNLISTED) and public trips (PUBLIC)
-- -----------------------------------------------------------------------------
create function public.create_share_link(p_trip_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := app_private.require_uid();
  v_token text := app_private.new_token();
begin
  update public.trips set share_token_hash = app_private.hash_token(v_token)
   where id = p_trip_id and owner_id = v_uid;
  if not found then
    raise exception 'trip not found' using errcode = 'P0002';
  end if;
  return v_token;
end;
$$;

create function public.revoke_share_link(p_trip_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app_private.require_uid();
begin
  update public.trips set share_token_hash = null
   where id = p_trip_id and owner_id = v_uid;
  if not found then
    raise exception 'trip not found' using errcode = 'P0002';
  end if;
end;
$$;

-- Share links only work while the trip is UNLISTED or PUBLIC.
create function public.get_shared_trip(p_token text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.trip_public_json(t.id)
  from public.trips t
  where p_token is not null
    and char_length(p_token) <= 128
    and t.share_token_hash = app_private.hash_token(p_token)
    and t.visibility in ('unlisted', 'public')
    and t.status <> 'trashed';
$$;

create function public.get_public_trip(p_trip_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.trip_public_json(t.id)
  from public.trips t
  where t.id = p_trip_id
    and t.visibility = 'public'
    and t.status <> 'trashed';
$$;

-- Public travel homepage of a user: public profile fields + PUBLIC trips.
create function public.get_public_profile(p_username text)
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
               'cover_path', t.cover_path)
             order by t.start_date desc nulls last, t.created_at desc)
      from public.trips t
      where t.owner_id = p.id and t.visibility = 'public' and t.status <> 'trashed'
    ), '[]'::jsonb)
  )
  from public.profiles p
  where p.username = lower(p_username);
$$;

-- -----------------------------------------------------------------------------
-- Data export (GDPR-style). SECURITY INVOKER: RLS decides what is returned.
-- -----------------------------------------------------------------------------
create function public.export_my_data()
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

-- -----------------------------------------------------------------------------
-- Function privileges
-- -----------------------------------------------------------------------------
revoke all on all functions in schema app_private from public;
grant execute on function
  app_private.can_view_trip(uuid),
  app_private.can_edit_trip(uuid),
  app_private.is_trip_owner(uuid),
  app_private.shares_trip_with(uuid),
  app_private.require_uid()
  to anon, authenticated, service_role;

revoke execute on function
  public.create_card(text),
  public.rotate_card_token(uuid),
  public.set_card_status(uuid, public.card_status),
  public.release_card(uuid),
  public.claim_card(text),
  public.create_share_link(uuid),
  public.revoke_share_link(uuid),
  public.export_my_data(),
  public.get_card_page(text),
  public.get_shared_trip(text),
  public.get_public_trip(uuid),
  public.get_public_profile(text)
  from public, anon;

grant execute on function
  public.create_card(text),
  public.rotate_card_token(uuid),
  public.set_card_status(uuid, public.card_status),
  public.release_card(uuid),
  public.claim_card(text),
  public.create_share_link(uuid),
  public.revoke_share_link(uuid),
  public.export_my_data()
  to authenticated;

grant execute on function
  public.get_card_page(text),
  public.get_shared_trip(text),
  public.get_public_trip(uuid),
  public.get_public_profile(text)
  to anon, authenticated;
