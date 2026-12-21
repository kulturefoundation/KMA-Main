import fs from "fs"
import path from "path"
import crypto from "crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type {
  DuplicateMatch,
  TrackEditorialStatus,
  TrackRightsStatus,
  UserRole,
  VerificationStatus,
} from "./domain/catalogue.ts"
import { hashPassword } from "./auth.ts"

export interface DbUser {
  id: string
  email: string
  username: string
  passwordHash: string
  role: UserRole
  createdAt: string
}

export interface DbSession {
  token: string
  userId: string
  createdAt: string
  expiresAt: string
}

export interface DbProviderImport {
  id: string
  provider: string
  external_track_id: string
  external_artist_id: string | null
  external_artist_handle: string | null
  external_artist_name: string | null
  title: string
  genre: string | null
  mood: string | null
  tags: string[]
  duration_seconds: number
  artwork_url: string | null
  permalink: string | null
  track_cid: string | null
  isrc: string | null
  iswc: string | null
  license: string | null
  copyright_line: string | null
  bpm: number | null
  musical_key: string | null
  is_streamable: boolean
  is_stream_gated: boolean
  is_downloadable: boolean
  is_unlisted: boolean
  provider_play_count: number
  provider_favorite_count: number
  provider_repost_count: number
  provider_comment_count: number
  raw_metadata: Record<string, unknown>
  import_status: "imported" | "linked" | "duplicate" | "ignored"
  duplicate_of_track_id: string | null
  duplicate_matches: DuplicateMatch[]
  linked_track_id: string | null
  imported_by: string | null
  fetched_at: string
  last_synced_at: string
}

export interface DbTimelineEvent {
  id: string
  year: number | null
  date_label: string
  title: string
  description: string
  source_citation: string
  verification_status: VerificationStatus
}

export interface DbArchivalMedia {
  id: string
  media_type: "portrait" | "photograph" | "sleeve" | "flyer" | "document" | "ephemera"
  url: string
  caption: string
  year_label: string
  credit: string
  rights_status: "pending" | "cleared" | "restricted"
  alt_text: string
  published: boolean
}

export interface DbCitation {
  id: string
  title: string
  author_or_outlet: string
  url: string
  publication_date: string
  notes: string
  verification_status: VerificationStatus
}

export interface DbExternalLink {
  id: string
  label: string
  url: string
  link_type: string
}

export interface DbArtistProfile {
  id: string
  slug: string
  display_name: string
  sort_name: string
  biography: string
  historical_background: string
  musical_contributions: string
  influences: string
  country: string
  region: string
  place_of_origin: string
  active_years: string
  birth_year: number | null
  death_year: number | null
  portrait_url: string | null
  portrait_credit: string
  cover_url: string | null
  life_status: "living" | "deceased" | "collective" | "unknown"
  catalogue_tier: "heritage" | "established" | "emerging"
  claim_status: "unclaimed" | "claim_pending" | "claimed" | "disputed"
  verification_status: VerificationStatus
  external_provider: string | null
  external_artist_id: string | null
  estate_notes: string
  timeline: DbTimelineEvent[]
  archival_media: DbArchivalMedia[]
  citations: DbCitation[]
  external_links: DbExternalLink[]
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface DbTrackArtistCredit {
  artist_profile_id: string
  role: string
  credit_notes: string
  position: number
}

export interface DbRightsDeclaration {
  id: string
  track_id: string | null
  release_id: string | null
  rights_holder: string
  permission_scope: "streaming_only" | "archive_display" | "documented_only" | "restricted"
  ownership_summary: string
  evidence_refs: string[]
  declared_by: string | null
  verified_by: string | null
  verified_at: string | null
  created_at: string
}

export interface DbRelease {
  id: string
  slug: string
  title: string
  primary_artist_id: string | null
  release_type: "single" | "ep" | "album" | "archival_reissue" | "compilation"
  release_date: string | null
  release_year: number | null
  label_imprint: string
  upc_code: string | null
  cover_url: string | null
  cover_credit: string
  liner_notes: string
  editorial_status: TrackEditorialStatus
  rights_status: TrackRightsStatus
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface DbTrack {
  id: string
  slug: string
  title: string
  description: string
  story_context: string
  release_id: string | null
  source_import_id: string | null
  genre: string
  mood: string | null
  tags: string[]
  isrc_code: string | null
  iswc_code: string | null
  duration_seconds: number
  track_number: number | null
  release_year: number | null
  artwork_url: string | null
  external_provider: string | null
  external_track_id: string | null
  external_permalink: string | null
  artist_credits: DbTrackArtistCredit[]
  kma_play_count: number
  kma_like_count: number
  editorial_status: TrackEditorialStatus
  rights_status: TrackRightsStatus
  editorial_notes: string
  published_at: string | null
  unpublished_at: string | null
  created_at: string
  updated_at: string
}

export interface DbPlaylist {
  id: string
  slug: string
  title: string
  description: string
  curator_name: string
  cover_url: string | null
  track_ids: string[]
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface DbStory {
  id: string
  slug: string
  title: string
  subtitle: string
  story_type: "essay" | "interview" | "song_history" | "legacy_profile" | "movement" | "oral_memory"
  body: string
  author_name: string
  cover_url: string | null
  cover_credit: string
  verification_status: VerificationStatus
  linked_artist_ids: string[]
  linked_track_ids: string[]
  linked_release_ids: string[]
  citations: DbCitation[]
  published_at: string | null
  created_at: string
  updated_at: string
}

export interface DbApplication {
  id: string
  applicant_user_id: string | null
  artist_name: string
  contact_name: string
  email: string
  country: string
  biography: string
  music_links: string[]
  rights_declaration_text: string
  rights_confirmed: boolean
  status: "submitted" | "in_review" | "approved" | "rejected" | "withdrawn"
  review_notes: string
  reviewed_by: string | null
  reviewed_at: string | null
  artist_profile_id: string | null
  submitted_at: string
}

export interface DbLegacyClaim {
  id: string
  artist_profile_id: string | null
  artist_slug: string
  claimant_user_id: string | null
  claimant_name: string
  email: string
  relationship: string
  authority_statement: string
  evidence_refs: string[]
  status: "pending" | "under_verification" | "approved" | "rejected" | "disputed"
  review_notes: string
  reviewed_by: string | null
  reviewed_at: string | null
  submitted_at: string
}

export interface DbProfileEdit {
  id: string
  artist_slug: string
  artist_profile_id: string | null
  user_id: string
  proposed_fields: Record<string, unknown>
  source_notes: string
  status: "pending_review" | "approved" | "rejected"
  review_notes: string
  reviewed_by: string | null
  reviewed_at: string | null
  submitted_at: string
}

export interface DbLegacyContribution {
  id: string
  artist_profile_id: string | null
  artist_slug: string
  contributor_name: string
  email: string
  contribution_type: "correction" | "memory" | "source" | "photograph_lead" | "discography"
  content: string
  source_reference: string
  status: "pending" | "under_review" | "accepted" | "declined"
  review_notes: string
  reviewed_by: string | null
  reviewed_at: string | null
  submitted_at: string
}

export interface DbProfileManager {
  id: string
  artist_profile_id: string
  user_id: string
  permission_level: "profile" | "documentation"
  verified_at: string | null
  created_at: string
}

export interface DbLike {
  user_id: string
  track_id: string
  created_at: string
}

export interface DbListeningEvent {
  id: string
  track_id: string
  user_id: string | null
  session_hash: string
  event_type: "play_start" | "play_30s" | "play_complete"
  created_at: string
}

export interface DbAuditRecord {
  id: string
  actor_user_id: string | null
  actor_email: string | null
  action: string
  entity_type: string
  entity_id: string
  metadata: Record<string, unknown>
  created_at: string
}

export interface KmaStoreData {
  users: DbUser[]
  sessions: DbSession[]
  provider_imports: DbProviderImport[]
  artist_profiles: DbArtistProfile[]
  artist_profile_managers: DbProfileManager[]
  releases: DbRelease[]
  tracks: DbTrack[]
  rights_declarations: DbRightsDeclaration[]
  editorial_playlists: DbPlaylist[]
  stories: DbStory[]
  artist_applications: DbApplication[]
  legacy_artist_claims: DbLegacyClaim[]
  artist_profile_edit_requests: DbProfileEdit[]
  legacy_contributions: DbLegacyContribution[]
  user_likes: DbLike[]
  kma_listening_events: DbListeningEvent[]
  audit_records: DbAuditRecord[]
}

const DATA_DIR = path.resolve(process.cwd(), ".kma-data")
const STORE_FILE = path.join(DATA_DIR, "store.json")

// Intentionally empty initial institutional catalogue: ZERO fabricated artists, tracks, or releases.
function emptyStore(): KmaStoreData {
  return {
    users: [],
    sessions: [],
    provider_imports: [],
    artist_profiles: [],
    artist_profile_managers: [],
    releases: [],
    tracks: [],
    rights_declarations: [],
    editorial_playlists: [],
    stories: [],
    artist_applications: [],
    legacy_artist_claims: [],
    artist_profile_edit_requests: [],
    legacy_contributions: [],
    user_likes: [],
    kma_listening_events: [],
    audit_records: [],
  }
}

export function createId(): string {
  return crypto.randomUUID()
}

export function createSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) return null
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

export class KmaStore {
  data: KmaStoreData
  readonly supabase: SupabaseClient | null
  readonly persistenceMode: "supabase_and_local_cache" | "local_file"

  constructor() {
    this.supabase = createSupabaseAdminClient()
    this.persistenceMode = this.supabase ? "supabase_and_local_cache" : "local_file"
    this.data = this.loadFromDisk()
    this.ensureConfiguredAdmin()
  }

  private loadFromDisk(): KmaStoreData {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, "utf8")
        const parsed = JSON.parse(raw) as Partial<KmaStoreData>
        return { ...emptyStore(), ...parsed }
      }
    } catch (err) {
      console.error("Failed to read .kma-data/store.json, starting empty:", err)
    }
    return emptyStore()
  }

  private ensureConfiguredAdmin(): void {
    const email = (process.env.KMA_ADMIN_EMAIL || "").trim().toLowerCase()
    const password = process.env.KMA_ADMIN_PASSWORD || ""
    if (!email || password.length < 8) return

    const existing = this.data.users.find((u) => u.email.toLowerCase() === email)
    if (existing) {
      if (existing.role !== "admin" && existing.role !== "owner") {
        existing.role = "admin"
        this.save()
      }
      return
    }

    const username = email.split("@")[0].replace(/[^a-zA-Z0-9_-]/g, "") || "kma-admin"
    this.data.users.push({
      id: createId(),
      email,
      username,
      passwordHash: hashPassword(password),
      role: "admin",
      createdAt: new Date().toISOString(),
    })
    this.save()
  }

  save(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true })
      }
      fs.writeFileSync(STORE_FILE, JSON.stringify(this.data, null, 2), "utf8")
    } catch (err) {
      console.error("Failed to persist KMA store:", err)
    }
  }

  logAudit(params: {
    actorUserId: string | null
    actorEmail: string | null
    action: string
    entityType: string
    entityId: string
    metadata?: Record<string, unknown>
  }): DbAuditRecord {
    const record: DbAuditRecord = {
      id: createId(),
      actor_user_id: params.actorUserId,
      actor_email: params.actorEmail,
      action: params.action,
      entity_type: params.entityType,
      entity_id: params.entityId,
      metadata: params.metadata || {},
      created_at: new Date().toISOString(),
    }
    this.data.audit_records.unshift(record)
    if (this.data.audit_records.length > 500) {
      this.data.audit_records.length = 500
    }
    this.save()
    return record
  }
}

export const kmaStore = new KmaStore()
