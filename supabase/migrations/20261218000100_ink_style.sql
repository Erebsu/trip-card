-- =============================================================================
-- Trip Card — "ink" postcard style (matches the black physical card).
-- Run once in the Supabase SQL Editor.
-- =============================================================================
alter table public.trips
  drop constraint trips_postcard_style_valid,
  add constraint trips_postcard_style_valid
    check (postcard_style is null
           or postcard_style in ('imperial', 'emerald', 'coastal', 'nordic', 'midnight', 'ink'));
