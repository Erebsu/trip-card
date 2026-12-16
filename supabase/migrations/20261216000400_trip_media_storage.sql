-- =============================================================================
-- Trip Card — Supabase Storage: trip-media bucket (Phase 6).
-- Object path convention: "<trip_id>/<uuid>.<ext>" (never embeds user UUIDs so
-- public card/share payloads never leak owner or collaborator user IDs).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('trip-media', 'trip-media', true, 6291456,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy trip_media_select on storage.objects for select to authenticated
  using (
    bucket_id = 'trip-media'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and app_private.can_view_trip(((storage.foldername(name))[1])::uuid)
  );

create policy trip_media_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'trip-media'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and app_private.can_edit_trip(((storage.foldername(name))[1])::uuid)
  );

create policy trip_media_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'trip-media'
    and (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
    and app_private.can_edit_trip(((storage.foldername(name))[1])::uuid)
  );
