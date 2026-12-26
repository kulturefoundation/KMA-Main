-- Kulture Media Africa (KMA) Heritage Sounds
-- Migration: 0003_phase2_import_reconciliation.sql
-- Status: CREATED IN REPOSITORY ONLY — NOT YET APPLIED TO HOSTED SUPABASE DB.
--         (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are unset in this environment.)
--
-- Scope: Additive Phase 2 migration extending existing provider_imports table
--   with availability, reconciliation, and retry/failure tracking columns.
--   * Zero dropped tables or columns.
--   * Zero duplicate tables (reuses provider_imports, music_providers, provider_track_references, artist_aliases, release_tracks).

alter table provider_imports
  add column if not exists provider_availability text not null default 'available'
    check (provider_availability in ('available', 'unavailable', 'deleted', 'sync_failed')),
  add column if not exists last_sync_status text not null default 'ok'
    check (last_sync_status in ('ok', 'failed', 'unavailable')),
  add column if not exists last_error_code text,
  add column if not exists last_error_message text,
  add column if not exists failed_attempts integer not null default 0,
  add column if not exists last_reconciled_at timestamptz;

create index if not exists idx_provider_imports_availability
  on provider_imports (provider, provider_availability, last_reconciled_at desc);

create index if not exists idx_provider_imports_failed
  on provider_imports (provider, last_sync_status)
  where last_sync_status <> 'ok';
