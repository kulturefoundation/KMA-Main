import fs from "fs"
import path from "path"
import crypto from "crypto"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"
import type {
  DuplicateMatch,
  EditorialReviewDecision,
  EditorialReviewEntityType,
  ProviderAvailabilityStatus,
  TrackEditorialStatus,
  TrackRightsStatus,
  UserRole,
  VerificationStatus,
} from "./domain/catalogue.ts"
import { generateOpaqueToken, hashOpaqueToken, hashPassword } from "./auth.ts"
import {
  resolvePersistenceConfig,
  SupabasePersistenceRepository,
  type PersistenceConfig,
  type PersistenceMode,
} from "./persistence/adapter.ts"

export interface DbUser {
  id: string
  email: string
  username: string
  passwordHash: string
  role: UserRole
  createdAt: string
}

export interface DbSession {
  tokenHash: string
  csrfToken: string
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
  provider_availability?: ProviderAvailabilityStatus
  last_sync_status?: "ok" | "failed" | "unavailable"
  last_error_code?: string | null
  last_error_message?: string | null
  failed_attempts?: number
  last_reconciled_at?: string | null
}

export interface DbProviderTrackReference {
  id: string
  track_id: string
  provider_slug: string
  external_track_id: string
  external_permalink: string | null
  provider_import_id: string | null
  is_primary: boolean
  last_verified_at: string | null
  created_at: string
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
  aliases?: string[]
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
  dedup_bucket?: string
  created_at: string
}

export interface DbEditorialReview {
  id: string
  entity_type: EditorialReviewEntityType
  entity_id: string
  reviewer_id: string | null
  decision: EditorialReviewDecision
  notes: string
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
  provider_track_references: DbProviderTrackReference[]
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
  editorial_reviews: DbEditorialReview[]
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
    provider_track_references: [],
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
    editorial_reviews: [],
    audit_records: [],
  }
}

export function createId(): string {
  return crypto.randomUUID()
}

export function createSupabaseAdminClient(config?: PersistenceConfig): SupabaseClient | null {
  const url = config ? config.supabaseUrl : process.env.SUPABASE_URL || null
  const serviceKey = config ? config.supabaseServiceRoleKey : process.env.SUPABASE_SERVICE_ROLE_KEY || null
  if (!url || !serviceKey) return null
  return createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000

export class KmaStore {
  data: KmaStoreData
  readonly config: PersistenceConfig
  readonly supabase: SupabaseClient | null
  readonly repository: SupabasePersistenceRepository | null
  readonly persistenceMode: PersistenceMode
  private initialized = false

  constructor(env: Record<string, string | undefined> = process.env) {
    this.config = resolvePersistenceConfig(env)
    this.supabase = createSupabaseAdminClient(this.config)
    this.repository = this.supabase ? new SupabasePersistenceRepository(this.supabase) : null
    this.persistenceMode = this.config.mode

    if (this.config.allowLocalFallback) {
      this.data = this.loadFromDisk()
      this.ensureConfiguredAdmin()
      if (this.persistenceMode === "local_file") {
        console.warn(
          "[KMA] Running in development-only local_file mode (.kma-data/store.json). " +
            "Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to connect PostgreSQL."
        )
      }
    } else {
      this.data = emptyStore()
    }
  }

  async init(): Promise<void> {
    if (this.initialized) return
    if (this.repository) {
      await this.repository.hydrateStore(this.data)
    }
    this.pruneExpiredSessions()
    this.initialized = true
  }

  private normalizeLoadedSessions(rawSessions: unknown): DbSession[] {
    if (!Array.isArray(rawSessions)) return []
    const now = Date.now()
    const normalized: DbSession[] = []
    for (const s of rawSessions as Array<Record<string, unknown>>) {
      const expiresAt = typeof s.expiresAt === "string" ? s.expiresAt : ""
      if (!expiresAt || Date.parse(expiresAt) <= now) continue
      const userId = typeof s.userId === "string" ? s.userId : ""
      if (!userId) continue
      const tokenHash =
        typeof s.tokenHash === "string" && s.tokenHash
          ? s.tokenHash
          : typeof s.token === "string" && s.token
            ? hashOpaqueToken(s.token)
            : ""
      if (!tokenHash) continue
      normalized.push({
        tokenHash,
        csrfToken: typeof s.csrfToken === "string" && s.csrfToken ? s.csrfToken : generateOpaqueToken(),
        userId,
        createdAt: typeof s.createdAt === "string" ? s.createdAt : new Date().toISOString(),
        expiresAt,
      })
    }
    return normalized
  }

  private loadFromDisk(): KmaStoreData {
    try {
      if (fs.existsSync(STORE_FILE)) {
        const raw = fs.readFileSync(STORE_FILE, "utf8")
        const parsed = JSON.parse(raw) as Partial<KmaStoreData>
        const merged: KmaStoreData = {
          ...emptyStore(),
          ...parsed,
          provider_imports: Array.isArray(parsed.provider_imports)
            ? parsed.provider_imports.map((imp) => ({
                ...imp,
                provider_availability: imp.provider_availability || "available",
                last_sync_status: imp.last_sync_status || "ok",
                last_error_code: imp.last_error_code ?? null,
                last_error_message: imp.last_error_message ?? null,
                failed_attempts: typeof imp.failed_attempts === "number" ? imp.failed_attempts : 0,
                last_reconciled_at: imp.last_reconciled_at ?? null,
              }))
            : [],
          provider_track_references: Array.isArray(parsed.provider_track_references)
            ? parsed.provider_track_references
            : [],
          artist_profiles: Array.isArray(parsed.artist_profiles)
            ? parsed.artist_profiles.map((a) => ({
                ...a,
                aliases: Array.isArray(a.aliases) ? a.aliases : [],
              }))
            : [],
          sessions: this.normalizeLoadedSessions(parsed.sessions),
          editorial_reviews: Array.isArray(parsed.editorial_reviews) ? parsed.editorial_reviews : [],
        }
        return merged
      }
    } catch (err) {
      console.error("Failed to read .kma-data/store.json, starting empty:", err)
    }
    return emptyStore()
  }

  private ensureConfiguredAdmin(): void {
    if (!this.config.allowLocalFallback) return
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

  pruneExpiredSessions(): boolean {
    const now = Date.now()
    const before = this.data.sessions.length
    this.data.sessions = this.data.sessions.filter((s) => Date.parse(s.expiresAt) > now)
    return this.data.sessions.length !== before
  }

  createSession(userId: string): { token: string; csrfToken: string; session: DbSession } {
    this.pruneExpiredSessions()
    const token = generateOpaqueToken()
    const csrfToken = generateOpaqueToken()
    const session: DbSession = {
      tokenHash: hashOpaqueToken(token),
      csrfToken,
      userId,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString(),
    }
    this.data.sessions.push(session)
    this.save({ skipRemoteSync: true })
    return { token, csrfToken, session }
  }

  findSessionByToken(rawToken: string): DbSession | null {
    const tokenHash = hashOpaqueToken(rawToken)
    const session = this.data.sessions.find((s) => s.tokenHash === tokenHash)
    if (!session) return null
    if (Date.parse(session.expiresAt) <= Date.now()) {
      this.revokeSessionByToken(rawToken)
      return null
    }
    return session
  }

  revokeSessionByToken(rawToken: string): void {
    const tokenHash = hashOpaqueToken(rawToken)
    const before = this.data.sessions.length
    this.data.sessions = this.data.sessions.filter((s) => s.tokenHash !== tokenHash)
    if (this.data.sessions.length !== before) {
      this.save({ skipRemoteSync: true })
    }
  }

  save(options?: { skipRemoteSync?: boolean }): void {
    if (this.config.allowLocalFallback) {
      try {
        if (!fs.existsSync(DATA_DIR)) {
          fs.mkdirSync(DATA_DIR, { recursive: true })
        }
        // Never persist plaintext session tokens; sessions contain SHA-256 tokenHash only.
        const payload = this.config.isProduction
          ? { ...this.data, sessions: [] }
          : this.data
        fs.writeFileSync(STORE_FILE, JSON.stringify(payload, null, 2), "utf8")
      } catch (err) {
        console.error("Failed to persist KMA store:", err)
      }
    }

    if (this.repository && !options?.skipRemoteSync) {
      void this.repository.syncCatalogueSnapshot(this.data).catch((err) => {
        console.error("Supabase background catalogue sync failed:", err)
      })
    }
  }

  recordEditorialReview(params: {
    entityType: EditorialReviewEntityType
    entityId: string
    reviewerId: string | null
    decision: EditorialReviewDecision
    notes?: string
  }): DbEditorialReview {
    const review: DbEditorialReview = {
      id: createId(),
      entity_type: params.entityType,
      entity_id: params.entityId,
      reviewer_id: params.reviewerId,
      decision: params.decision,
      notes: (params.notes || "").trim(),
      created_at: new Date().toISOString(),
    }
    this.data.editorial_reviews.unshift(review)
    if (this.data.editorial_reviews.length > 2000) {
      this.data.editorial_reviews.length = 2000
    }
    this.save({ skipRemoteSync: true })
    if (this.repository) {
      void this.repository.insertEditorialReview(review)
    }
    return review
  }

  recordListeningEvent(params: {
    event: DbListeningEvent
    trackPlayCount: number
    incrementPlayCount: boolean
  }): void {
    this.data.kma_listening_events.push(params.event)
    if (this.data.kma_listening_events.length > 10000) {
      this.data.kma_listening_events.splice(0, this.data.kma_listening_events.length - 10000)
    }
    this.save({ skipRemoteSync: true })
    if (this.repository) {
      void this.repository.insertListeningEventAndCount(
        params.event,
        params.trackPlayCount,
        params.incrementPlayCount
      )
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
    this.save({ skipRemoteSync: true })
    if (this.repository) {
      void this.repository.insertAuditRecord(record)
    }
    return record
  }

  upsertProviderTrackReference(params: {
    trackId: string
    providerSlug: string
    externalTrackId: string
    externalPermalink: string | null
    providerImportId: string | null
    isPrimary?: boolean
    verifiedAt?: string | null
  }): { reference: DbProviderTrackReference; created: boolean } {
    const now = new Date().toISOString()
    const existing = this.data.provider_track_references.find(
      (ref) =>
        ref.provider_slug === params.providerSlug &&
        ref.external_track_id === params.externalTrackId
    )
    if (existing) {
      existing.track_id = params.trackId
      existing.external_permalink = params.externalPermalink ?? existing.external_permalink
      existing.provider_import_id = params.providerImportId ?? existing.provider_import_id
      existing.is_primary = params.isPrimary ?? existing.is_primary
      existing.last_verified_at = params.verifiedAt === undefined ? now : params.verifiedAt
      return { reference: existing, created: false }
    }
    const created: DbProviderTrackReference = {
      id: createId(),
      track_id: params.trackId,
      provider_slug: params.providerSlug,
      external_track_id: params.externalTrackId,
      external_permalink: params.externalPermalink,
      provider_import_id: params.providerImportId,
      is_primary: params.isPrimary ?? true,
      last_verified_at: params.verifiedAt === undefined ? now : params.verifiedAt,
      created_at: now,
    }
    this.data.provider_track_references.unshift(created)
    return { reference: created, created: true }
  }
}

export const kmaStore = new KmaStore()

