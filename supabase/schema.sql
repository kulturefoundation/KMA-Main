-- Kulture Media Africa (KMA) Music Platform — Supabase Schema & RLS
-- Corrected Operating Model:
--   * KMA controls all music entering, organised, reviewed, approved, and published on the platform.
--   * No public music uploads or self-service publishing.
--   * Audius provides external audio source & delivery infrastructure; raw provider metadata is stored separately.
--   * Audius-reported play counts are strictly separated from KMA-originated listening events.

create extension if not exists pgcrypto;

-- ── 1. Tenants & Role-Based Memberships ──────────────────────────────────────
create table if not exists tenants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  is_central boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists memberships (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  user_id uuid not null, -- references auth.users(id)
  role text not null check (role in ('owner', 'admin', 'editor', 'archivist', 'artist', 'member')),
  created_at timestamptz not null default now(),
  unique (tenant_id, user_id)
);

-- Helper for RLS editorial authorization
create or replace function public.is_kma_editor(target_tenant_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.role in ('owner', 'admin', 'editor', 'archivist')
      and (target_tenant_id is null or m.tenant_id = target_tenant_id)
  );
$$;

create or replace function public.is_kma_admin(target_tenant_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.user_id = auth.uid()
      and m.role in ('owner', 'admin')
      and (target_tenant_id is null or m.tenant_id = target_tenant_id)
  );
$$;

-- ── 2. Verified KMA Artist Profiles (Living & Legacy Archival Records) ───────
create table if not exists artist_profiles (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  slug text not null unique,
  display_name text not null,
  sort_name text,
  biography text,
  historical_background text,
  musical_contributions text,
  influences text,
  country text,
  region text,
  place_of_origin text,
  active_years text,
  birth_year integer,
  death_year integer,
  portrait_url text,
  portrait_credit text,
  cover_url text,
  life_status text not null default 'living' check (life_status in ('living', 'deceased', 'collective', 'unknown')),
  catalogue_tier text not null default 'emerging' check (catalogue_tier in ('heritage', 'established', 'emerging')),
  claim_status text not null default 'unclaimed' check (claim_status in ('unclaimed', 'claim_pending', 'claimed', 'disputed')),
  verification_status text not null default 'uncertain' check (verification_status in ('verified', 'attributed', 'uncertain')),
  external_provider text,
  external_artist_id text,
  estate_notes text, -- private editorial notes about representatives/estate
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Profile managers do NOT gain public upload or publishing rights.
create table if not exists artist_profile_managers (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  user_id uuid not null,
  permission_level text not null default 'profile' check (permission_level in ('profile', 'documentation')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (artist_profile_id, user_id)
);

-- ── 3. Provider Records (Immutable Raw Audius / External Source Snapshots) ───
create table if not exists provider_imports (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  provider text not null,
  external_track_id text not null,
  external_artist_id text,
  external_artist_handle text,
  external_artist_name text,
  title text not null,
  genre text,
  mood text,
  duration_seconds integer,
  artwork_url text,
  permalink text,
  track_cid text,
  isrc text,
  iswc text,
  license text,
  copyright_line text,
  is_streamable boolean not null default true,
  is_stream_gated boolean not null default false,
  is_unlisted boolean not null default false,
  provider_play_count integer not null default 0,
  provider_favorite_count integer not null default 0,
  provider_repost_count integer not null default 0,
  provider_comment_count integer not null default 0,
  raw_metadata jsonb not null default '{}'::jsonb,
  import_status text not null default 'imported' check (import_status in ('imported', 'linked', 'duplicate', 'ignored')),
  duplicate_of_track_id uuid,
  linked_track_id uuid,
  imported_by uuid,
  fetched_at timestamptz not null default now(),
  last_synced_at timestamptz not null default now(),
  unique (provider, external_track_id)
);

-- ── 4. Releases, KMA Tracks & Credits ────────────────────────────────────────
create table if not exists releases (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  primary_artist_id uuid references artist_profiles(id) on delete set null,
  title text not null,
  slug text not null unique,
  release_type text not null default 'single' check (release_type in ('single', 'ep', 'album', 'archival_reissue', 'compilation')),
  release_date date,
  release_year integer,
  label_imprint text,
  upc_code text,
  cover_url text,
  cover_credit text,
  liner_notes text,
  external_provider text,
  external_release_id text,
  editorial_status text not null default 'imported' check (editorial_status in ('imported', 'organised', 'under_review', 'approved', 'published', 'unpublished', 'restricted')),
  rights_status text not null default 'pending' check (rights_status in ('pending', 'cleared', 'restricted', 'disputed', 'documented_only')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists tracks (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  release_id uuid references releases(id) on delete set null,
  source_import_id uuid references provider_imports(id) on delete set null,
  title text not null,
  slug text not null unique,
  description text,
  story_context text,
  genre text,
  mood text,
  tags text[] not null default '{}',
  isrc_code text,
  iswc_code text,
  duration_seconds integer,
  track_number integer,
  release_year integer,
  artwork_url text,
  external_provider text,
  external_track_id text,
  external_permalink text,
  -- Strictly separate from provider_imports.provider_play_count:
  kma_play_count integer not null default 0,
  kma_like_count integer not null default 0,
  editorial_status text not null default 'imported' check (editorial_status in ('imported', 'organised', 'under_review', 'approved', 'published', 'unpublished', 'restricted')),
  rights_status text not null default 'pending' check (rights_status in ('pending', 'cleared', 'restricted', 'disputed', 'documented_only')),
  editorial_notes text,
  published_at timestamptz,
  unpublished_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Avoid accidental duplicate mapping of the same provider recording to multiple KMA tracks
create unique index if not exists idx_tracks_unique_provider_ref
  on tracks (external_provider, external_track_id)
  where external_provider is not null and external_track_id is not null;

create table if not exists track_artists (
  track_id uuid not null references tracks(id) on delete cascade,
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  role text not null default 'primary', -- primary, featured, composer, producer, lyricist, vocalist, instrumentalist, archivist
  credit_notes text,
  position integer not null default 0,
  primary key (track_id, artist_profile_id, role)
);

-- ── 5. Rights Declarations & Permissions (Private) ───────────────────────────
create table if not exists rights_declarations (
  id uuid primary key default gen_random_uuid(),
  track_id uuid references tracks(id) on delete cascade,
  release_id uuid references releases(id) on delete cascade,
  declared_by uuid,
  rights_holder text,
  permission_scope text, -- streaming_only, archive_display, documented_only, restricted
  ownership_summary text not null,
  split_sheet jsonb not null default '[]'::jsonb,
  evidence_urls jsonb not null default '[]'::jsonb, -- private storage keys / signed refs
  verified_by uuid,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  check (track_id is not null or release_id is not null)
);

-- ── 6. Artist Applications, Legacy Claims, Edits & Contributions (Private PII)
create table if not exists artist_applications (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  applicant_user_id uuid,
  artist_name text not null,
  contact_name text,
  email text not null,
  country text,
  biography text,
  music_links jsonb not null default '[]'::jsonb,
  rights_declaration_text text not null,
  rights_confirmed boolean not null default false,
  status text not null default 'submitted' check (status in ('submitted', 'in_review', 'approved', 'rejected', 'withdrawn')),
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  artist_profile_id uuid references artist_profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists legacy_artist_claims (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  claimant_user_id uuid,
  claimant_name text not null,
  email text not null,
  relationship text not null,
  authority_statement text not null,
  evidence_urls jsonb not null default '[]'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'under_verification', 'approved', 'rejected', 'disputed')),
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists artist_profile_edit_requests (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  submitted_by_user_id uuid,
  proposed_fields jsonb not null default '{}'::jsonb,
  source_notes text,
  status text not null default 'pending_review' check (status in ('pending_review', 'approved', 'rejected')),
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists legacy_contributions (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  contributor_name text not null,
  email text,
  contribution_type text not null default 'correction' check (contribution_type in ('correction', 'memory', 'source', 'photograph_lead', 'discography')),
  content text not null,
  source_reference text,
  status text not null default 'pending' check (status in ('pending', 'under_review', 'accepted', 'declined')),
  review_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

-- ── 7. Historical Archive: Timelines, Media, Stories & Citations ─────────────
create table if not exists artist_timeline_events (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  year integer,
  date_label text,
  title text not null,
  description text,
  source_citation text,
  verification_status text not null default 'verified' check (verification_status in ('verified', 'attributed', 'uncertain')),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists archival_media (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid references artist_profiles(id) on delete cascade,
  release_id uuid references releases(id) on delete set null,
  media_type text not null default 'photograph' check (media_type in ('portrait', 'photograph', 'sleeve', 'flyer', 'document', 'ephemera')),
  url text not null,
  caption text,
  year_label text,
  credit text,
  rights_status text not null default 'pending' check (rights_status in ('pending', 'cleared', 'restricted')),
  alt_text text,
  published boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists sources_citations (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('artist_profile', 'release', 'track', 'story', 'timeline_event')),
  entity_id uuid not null,
  title text not null,
  author_or_outlet text,
  url text,
  publication_date text,
  notes text,
  verification_status text not null default 'verified' check (verification_status in ('verified', 'attributed', 'uncertain')),
  created_at timestamptz not null default now()
);

create table if not exists artist_external_links (
  id uuid primary key default gen_random_uuid(),
  artist_profile_id uuid not null references artist_profiles(id) on delete cascade,
  label text not null,
  url text not null,
  link_type text not null default 'reference',
  position integer not null default 0
);

create table if not exists stories (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  slug text not null unique,
  title text not null,
  subtitle text,
  story_type text not null default 'essay' check (story_type in ('essay', 'interview', 'song_history', 'legacy_profile', 'movement', 'oral_memory')),
  body text not null,
  author_name text,
  cover_url text,
  cover_credit text,
  verification_status text not null default 'verified' check (verification_status in ('verified', 'attributed', 'uncertain')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists story_entities (
  story_id uuid not null references stories(id) on delete cascade,
  entity_type text not null check (entity_type in ('artist_profile', 'release', 'track')),
  entity_id uuid not null,
  primary key (story_id, entity_type, entity_id)
);

-- ── 8. Editorial Playlists, Likes, Reviews, Audit & KMA Listening Events ─────
create table if not exists editorial_playlists (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references tenants(id) on delete cascade,
  slug text not null unique,
  title text not null,
  description text,
  curator_name text,
  cover_url text,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists editorial_playlist_tracks (
  playlist_id uuid not null references editorial_playlists(id) on delete cascade,
  track_id uuid not null references tracks(id) on delete cascade,
  position integer not null default 0,
  primary key (playlist_id, track_id)
);

create table if not exists user_likes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  track_id uuid not null references tracks(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, track_id)
);

-- Separate KMA-originated listening telemetry (distinct from Audius play counts)
create table if not exists kma_listening_events (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references tracks(id) on delete cascade,
  user_id uuid,
  session_hash text,
  event_type text not null check (event_type in ('play_start', 'play_30s', 'play_complete')),
  created_at timestamptz not null default now()
);

create table if not exists editorial_reviews (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null check (entity_type in ('artist_profile', 'artist_application', 'legacy_claim', 'profile_edit', 'contribution', 'release', 'track', 'story')),
  entity_id uuid not null,
  reviewer_id uuid,
  decision text not null check (decision in ('comment', 'request_changes', 'approve', 'reject', 'publish', 'unpublish', 'restrict')),
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists audit_records (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid references tenants(id) on delete set null,
  actor_user_id uuid,
  actor_email text,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ── 9. Row Level Security ────────────────────────────────────────────────────
alter table tenants enable row level security;
alter table memberships enable row level security;
alter table artist_profiles enable row level security;
alter table artist_profile_managers enable row level security;
alter table provider_imports enable row level security;
alter table releases enable row level security;
alter table tracks enable row level security;
alter table track_artists enable row level security;
alter table rights_declarations enable row level security;
alter table artist_applications enable row level security;
alter table legacy_artist_claims enable row level security;
alter table artist_profile_edit_requests enable row level security;
alter table legacy_contributions enable row level security;
alter table artist_timeline_events enable row level security;
alter table archival_media enable row level security;
alter table sources_citations enable row level security;
alter table artist_external_links enable row level security;
alter table stories enable row level security;
alter table story_entities enable row level security;
alter table editorial_playlists enable row level security;
alter table editorial_playlist_tracks enable row level security;
alter table user_likes enable row level security;
alter table kma_listening_events enable row level security;
alter table editorial_reviews enable row level security;
alter table audit_records enable row level security;

-- Public read strictly for published institutional records
drop policy if exists "Public read published artist profiles" on artist_profiles;
create policy "Public read published artist profiles"
  on artist_profiles for select
  using (published_at is not null);

drop policy if exists "Public read published releases" on releases;
create policy "Public read published releases"
  on releases for select
  using (editorial_status = 'published');

drop policy if exists "Public read published tracks" on tracks;
create policy "Public read published tracks"
  on tracks for select
  using (editorial_status = 'published' and rights_status in ('cleared', 'documented_only'));

drop policy if exists "Public read track_artists for published tracks" on track_artists;
create policy "Public read track_artists for published tracks"
  on track_artists for select
  using (exists (select 1 from tracks t where t.id = track_id and t.editorial_status = 'published'));

drop policy if exists "Public read published stories" on stories;
create policy "Public read published stories"
  on stories for select
  using (published_at is not null);

drop policy if exists "Public read published story_entities" on story_entities;
create policy "Public read published story_entities"
  on story_entities for select
  using (exists (select 1 from stories s where s.id = story_id and s.published_at is not null));

drop policy if exists "Public read published editorial playlists" on editorial_playlists;
create policy "Public read published editorial playlists"
  on editorial_playlists for select
  using (published_at is not null);

drop policy if exists "Public read playlist tracks" on editorial_playlist_tracks;
create policy "Public read playlist tracks"
  on editorial_playlist_tracks for select
  using (exists (select 1 from editorial_playlists p where p.id = playlist_id and p.published_at is not null));

drop policy if exists "Public read timeline for published artists" on artist_timeline_events;
create policy "Public read timeline for published artists"
  on artist_timeline_events for select
  using (exists (select 1 from artist_profiles a where a.id = artist_profile_id and a.published_at is not null));

drop policy if exists "Public read cleared archival media" on archival_media;
create policy "Public read cleared archival media"
  on archival_media for select
  using (published = true and rights_status = 'cleared');

drop policy if exists "Public read artist external links" on artist_external_links;
create policy "Public read artist external links"
  on artist_external_links for select
  using (exists (select 1 from artist_profiles a where a.id = artist_profile_id and a.published_at is not null));

drop policy if exists "Public read sources citations" on sources_citations;
create policy "Public read sources citations"
  on sources_citations for select
  using (true);

-- Public submission policies (write-only for anonymous/authenticated forms; zero public read of PII)
drop policy if exists "Anyone can submit artist application" on artist_applications;
create policy "Anyone can submit artist application"
  on artist_applications for insert
  with check (status = 'submitted');

drop policy if exists "Anyone can submit legacy claim" on legacy_artist_claims;
create policy "Anyone can submit legacy claim"
  on legacy_artist_claims for insert
  with check (status = 'pending');

drop policy if exists "Anyone can submit legacy contribution" on legacy_contributions;
create policy "Anyone can submit legacy contribution"
  on legacy_contributions for insert
  with check (status = 'pending');

drop policy if exists "Anyone can record KMA listening event" on kma_listening_events;
create policy "Anyone can record KMA listening event"
  on kma_listening_events for insert
  with check (true);

-- Authenticated user self-access
drop policy if exists "Users read own memberships" on memberships;
create policy "Users read own memberships"
  on memberships for select
  using (user_id = auth.uid());

drop policy if exists "Users read own applications" on artist_applications;
create policy "Users read own applications"
  on artist_applications for select
  using (applicant_user_id = auth.uid() or public.is_kma_editor(tenant_id));

drop policy if exists "Users manage own likes" on user_likes;
create policy "Users manage own likes"
  on user_likes for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "Managers propose edits for assigned profiles" on artist_profile_edit_requests;
create policy "Managers propose edits for assigned profiles"
  on artist_profile_edit_requests for insert
  with check (
    submitted_by_user_id = auth.uid()
    and exists (
      select 1 from artist_profile_managers m
      where m.artist_profile_id = artist_profile_edit_requests.artist_profile_id
        and m.user_id = auth.uid()
    )
  );

-- Editorial / Admin full access policies
drop policy if exists "Editors manage provider_imports" on provider_imports;
create policy "Editors manage provider_imports"
  on provider_imports for all
  using (public.is_kma_editor(tenant_id))
  with check (public.is_kma_editor(tenant_id));

drop policy if exists "Editors manage artist_profiles" on artist_profiles;
create policy "Editors manage artist_profiles"
  on artist_profiles for all
  using (public.is_kma_editor(tenant_id))
  with check (public.is_kma_editor(tenant_id));

drop policy if exists "Editors manage releases" on releases;
create policy "Editors manage releases"
  on releases for all
  using (public.is_kma_editor(tenant_id))
  with check (public.is_kma_editor(tenant_id));

drop policy if exists "Editors manage tracks" on tracks;
create policy "Editors manage tracks"
  on tracks for all
  using (public.is_kma_editor(tenant_id))
  with check (public.is_kma_editor(tenant_id));

drop policy if exists "Editors manage track_artists" on track_artists;
create policy "Editors manage track_artists"
  on track_artists for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Editors manage rights_declarations" on rights_declarations;
create policy "Editors manage rights_declarations"
  on rights_declarations for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Editors manage legacy claims" on legacy_artist_claims;
create policy "Editors manage legacy claims"
  on legacy_artist_claims for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Editors manage profile edits" on artist_profile_edit_requests;
create policy "Editors manage profile edits"
  on artist_profile_edit_requests for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Editors manage contributions" on legacy_contributions;
create policy "Editors manage contributions"
  on legacy_contributions for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Editors manage editorial_reviews" on editorial_reviews;
create policy "Editors manage editorial_reviews"
  on editorial_reviews for all
  using (public.is_kma_editor(null))
  with check (public.is_kma_editor(null));

drop policy if exists "Admins read audit_records" on audit_records;
create policy "Admins read audit_records"
  on audit_records for select
  using (public.is_kma_admin(tenant_id));

drop policy if exists "Editors insert audit_records" on audit_records;
create policy "Editors insert audit_records"
  on audit_records for insert
  with check (public.is_kma_editor(tenant_id));
