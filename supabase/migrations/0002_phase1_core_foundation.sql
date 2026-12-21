-- Kulture Media Africa (KMA) Heritage Sounds
-- Migration: 0002_phase1_core_foundation.sql
-- Status: CREATED IN REPOSITORY ONLY — NOT YET APPLIED TO HOSTED SUPABASE DB.
--         (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY are unset in this environment.)
--
-- Scope: Additive Phase 1 foundation migration over existing 25-table supabase/schema.sql.
--   * Zero dropped tables or columns.
--   * Zero duplicate tables for entities already represented in schema.sql.
--   * Preserves all 7 track editorial states and keeps 'disputed' as rights_status only.
--   * Hardens RLS on kma_listening_events, sources_citations, editorial_reviews, and private rights records.

-- ── 1. Normalized Genres ─────────────────────────────────────────────────────
create table if not exists genres (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text,
  created_at timestamptz not null default now()
);

-- ── 2. External Music Provider Registry & Track References ───────────────────
-- Complements existing provider_imports (immutable raw snapshots) without replacing it.
create table if not exists music_providers (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  api_base_url text,
  is_active boolean not null default true,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into music_providers (slug, name, api_base_url, is_active, notes)
values (
  'audius',
  'Audius',
  'https://discoveryprovider.audius.co',
  true,
  'Primary external audio source and delivery infrastructure. Availability on Audius does not establish KMA redistribution rights.'
)
on conflict (slug) do nothing;

create table if not exists provider_track_references (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references tracks(id) on delete cascade,
  provider_id uuid references music_providers(id) on delete set null,
  provider_slug text not null,
  external_track_id text not null,
  external_permalink text,
  provider_import_id uuid references provider_imports(id) on delete set null,
  is_primary boolean not null default true,
  last_verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (provider_slug, external_track_id)
);

-- ── 3. Artist Aliases (Former & Alternate Names) ─────────────────────────────
create table if not exists artist_aliases (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  alias_name text not null,
  alias_type text not null default 'also_known_as' check (alias_type in ('also_known_as', 'former_name', 'stage_name', 'traditional_name', 'spelling_variant')),
  period_label text,
  notes text,
  created_at timestamptz not null default now(),
  unique (artist_profile_id, alias_name)
);

-- ── 4. Release-to-Track Many-to-Many (Preserves existing tracks.release_id) ──
create table if not exists release_tracks (
  release_id uuid not null references releases(id) on delete cascade,
  track_id uuid not null references tracks(id) on delete cascade,
  disc_number integer not null default 1 check (disc_number >= 1),
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (release_id, track_id)
);

-- ── 5. Private Rights Evidence & Review History ──────────────────────────────
create table if not exists rights_evidence (
  id uuid primary key default gen_random_uuid(),
  rights_declaration_id uuid not null references rights_declarations(id) on delete cascade,
  evidence_type text not null default 'document' check (evidence_type in ('license', 'agreement', 'letter', 'email_record', 'storage_ref', 'url', 'note')),
  reference_label text not null,
  storage_key text,
  source_url text,
  notes text,
  uploaded_by uuid,
  created_at timestamptz not null default now()
);

create table if not exists rights_review_events (
  id uuid primary key default gen_random_uuid(),
  track_id uuid references tracks(id) on delete cascade,
  release_id uuid references releases(id) on delete cascade,
  rights_declaration_id uuid references rights_declarations(id) on delete set null,
  previous_rights_status text check (previous_rights_status in ('pending', 'cleared', 'restricted', 'disputed', 'documented_only')),
  next_rights_status text not null check (next_rights_status in ('pending', 'cleared', 'restricted', 'disputed', 'documented_only')),
  reviewer_id uuid,
  rationale text,
  created_at timestamptz not null default now(),
  check (track_id is not null or release_id is not null)
);

-- ── 6. Listener User Playlists (Separate from Editorial Playlists) ───────────
create table if not exists user_playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  description text,
  is_public boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists playlist_tracks (
  playlist_id uuid not null references user_playlists(id) on delete cascade,
  track_id uuid not null references tracks(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, track_id)
);

-- ── 7. Listening-Event Deduplication Index & Window Column ───────────────────
alter table kma_listening_events
  add column if not exists dedup_bucket text;

create index if not exists idx_kma_listening_events_dedup_lookup
  on kma_listening_events (track_id, session_hash, event_type, created_at desc);

create unique index if not exists idx_kma_listening_events_dedup_bucket
  on kma_listening_events (track_id, session_hash, event_type, dedup_bucket)
  where dedup_bucket is not null;

create index if not exists idx_editorial_reviews_entity
  on editorial_reviews (entity_type, entity_id, created_at desc);

create index if not exists idx_release_tracks_track
  on release_tracks (track_id);

create index if not exists idx_artist_aliases_artist
  on artist_aliases (artist_profile_id);

create index if not exists idx_provider_track_refs_track
  on provider_track_references (track_id);

-- ── 8. Row Level Security on New Tables ──────────────────────────────────────
alter table genres enable row level security;
alter table music_providers enable row level security;
alter table provider_track_references enable row level security;
alter table artist_aliases enable row level security;
alter table release_tracks enable row level security;
alter table rights_evidence enable row level security;
alter table rights_review_events enable row level security;
alter table user_playlists enable row level security;
alter table playlist_tracks enable row level security;

-- Public read strictly for safe published/reference data
drop policy if exists "Public read genres" on genres;
create policy "Public read genres"
  on genres for select
  using (true);

drop policy if exists "Editors manage genres" on genres;
create policy "Editors manage genres"
  on genres for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Editors read music_providers" on music_providers;
create policy "Editors read music_providers"
  on music_providers for select
  using (public.is_kma_editor(null));

drop policy if exists "Admins manage music_providers" on music_providers;
create policy "Admins manage music_providers"
  on music_providers for all
  using (public.is_kma_admin(null))
  with check (public.is_kma_admin(null));

drop policy if exists "Public read provider refs for published tracks" on provider_track_references;
create policy "Public read provider refs for published tracks"
  on provider_track_references for select
  using (exists (
    select 1 from tracks t
    where t.id = track_id
      and t.editorial_status = 'published'
      and t.rights_status in ('cleared', 'documented_only')
  ));

drop policy if exists "Editors manage provider_track_references" on provider_track_references;
create policy "Editors manage provider_track_references"
  on provider_track_references for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Public read aliases for published artists" on artist_aliases;
create policy "Public read aliases for published artists"
  on artist_aliases for select
  using (exists (
    select 1 from artist_profiles a
    where a.id = artist_profile_id
      and a.published_at is not null
  ));

drop policy if exists "Editors manage artist_aliases" on artist_aliases;
create policy "Editors manage artist_aliases"
  on artist_aliases for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Public read release_tracks for published releases" on release_tracks;
create policy "Public read release_tracks for published releases"
  on release_tracks for select
  using (exists (
    select 1 from releases r
    where r.id = release_id
      and r.editorial_status = 'published'
  ));

drop policy if exists "Editors manage release_tracks" on release_tracks;
create policy "Editors manage release_tracks"
  on release_tracks for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

-- Rights evidence & review events are strictly private to KMA editorial staff
drop policy if exists "Editors read rights_evidence" on rights_evidence;
create policy "Editors read rights_evidence"
  on rights_evidence for select
  using (public.is_kma_editor(null));

drop policy if exists "Editors insert rights_evidence" on rights_evidence;
create policy "Editors insert rights_evidence"
  on rights_evidence for insert
  with check (public.is_kma_editor(null));

drop policy if exists "Admins manage rights_evidence" on rights_evidence;
create policy "Admins manage rights_evidence"
  on rights_evidence for all
  using (public.is_kma_admin(null))
  with check (public.is_kma_admin(null));

drop policy if exists "Editors read rights_review_events" on rights_review_events;
create policy "Editors read rights_review_events"
  on rights_review_events for select
  using (public.is_kma_editor(null));

drop policy if exists "Editors insert rights_review_events" on rights_review_events;
create policy "Editors insert rights_review_events"
  on rights_review_events for insert
  with check (public.is_kma_editor(null));

-- Listener playlists strictly scoped to owning user (plus public read when marked public)
drop policy if exists "Users read own or public playlists" on user_playlists;
create policy "Users read own or public playlists"
  on user_playlists for select
  using (user_id = auth.uid() or is_public = true);

drop policy if exists "Users manage own playlists" on user_playlists;
create policy "Users manage own playlists"
  on user_playlists for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Users read tracks in visible playlists" on playlist_tracks;
create policy "Users read tracks in visible playlists"
  on playlist_tracks for select
  using (exists (
    select 1 from user_playlists p
    where p.id = playlist_id
      and (p.user_id = auth.uid() or p.is_public = true)
  ));

drop policy if exists "Users manage tracks in own playlists" on playlist_tracks;
create policy "Users manage tracks in own playlists"
  on playlist_tracks for all
  using (exists (
    select 1 from user_playlists p
    where p.id = playlist_id
      and p.user_id = auth.uid()
  ))
  with check (exists (
    select 1 from user_playlists p
    where p.id = playlist_id
      and p.user_id = auth.uid()
  ));

-- ── 9. Hardened RLS on Existing Sensitive Tables ─────────────────────────────
-- Prevent anonymous direct inserts into kma_listening_events; all listener plays
-- must flow through the deduplicated server route (service_role bypasses RLS).
drop policy if exists "Anyone can record KMA listening event" on kma_listening_events;
drop policy if exists "Admins read listening events" on kma_listening_events;
create policy "Admins read listening events"
  on kma_listening_events for select
  using (public.is_kma_admin(null));

-- Restrict citations so unpublished/draft entity citations are never publicly exposed.
drop policy if exists "Public read sources citations" on sources_citations;
create policy "Public read sources citations"
  on sources_citations for select
  using (
    public.is_kma_editor(null)
    or (entity_type = 'artist_profile' and exists (
      select 1 from artist_profiles a where a.id = entity_id and a.published_at is not null
    ))
    or (entity_type = 'release' and exists (
      select 1 from releases r where r.id = entity_id and r.editorial_status = 'published'
    ))
    or (entity_type = 'track' and exists (
      select 1 from tracks t where t.id = entity_id and t.editorial_status = 'published'
    ))
    or (entity_type = 'story' and exists (
      select 1 from stories s where s.id = entity_id and s.published_at is not null
    ))
    or (entity_type = 'timeline_event' and exists (
      select 1 from artist_timeline_events te
      join artist_profiles a on a.id = te.artist_profile_id
      where te.id = entity_id and a.published_at is not null
    ))
  );

drop policy if exists "Editors manage sources_citations" on sources_citations;
create policy "Editors manage sources_citations"
  on sources_citations for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

-- Make editorial_reviews append-only for editors; only admins may modify/delete.
drop policy if exists "Editors manage editorial_reviews" on editorial_reviews;
drop policy if exists "Editors read editorial_reviews" on editorial_reviews;
drop policy if exists "Editors insert editorial_reviews" on editorial_reviews;
drop policy if exists "Admins maintain editorial_reviews" on editorial_reviews;

create policy "Editors read editorial_reviews"
  on editorial_reviews for select
  using (public.is_kma_editor(null));

create policy "Editors insert editorial_reviews"
  on editorial_reviews for insert
  with check (public.is_kma_editor(null));

create policy "Admins maintain editorial_reviews"
  on editorial_reviews for delete
  using (public.is_kma_admin(null));

-- Restrict private legacy claims & contributions reads strictly to editors
drop policy if exists "Editors manage artist_applications" on artist_applications;
create policy "Editors manage artist_applications"
  on artist_applications for update
  using (public.is_kma_editor(tenant_id))
  with check (public.is_kma_editor(tenant_id));

-- Keep audit_records strictly admin-readable and append-only
drop policy if exists "Admins read audit_records" on audit_records;
create policy "Admins read audit_records"
  on audit_records for select
  using (public.is_kma_admin(tenant_id));
