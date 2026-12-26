export type TrackEditorialStatus =
  | "imported"
  | "organised"
  | "under_review"
  | "approved"
  | "published"
  | "unpublished"
  | "restricted"

export type TrackRightsStatus =
  | "pending"
  | "cleared"
  | "restricted"
  | "disputed"
  | "documented_only"

export type VerificationStatus = "verified" | "attributed" | "uncertain"

export type UserRole = "owner" | "admin" | "editor" | "archivist" | "artist" | "member"

export interface ProviderImportCandidate {
  id: string
  provider: string
  external_track_id: string
  external_artist_id: string | null
  external_artist_handle: string | null
  external_artist_name: string | null
  title: string
  track_cid: string | null
  isrc: string | null
}

export interface DuplicateMatch {
  matchType: "provider_track_id" | "track_cid" | "isrc" | "title_and_artist"
  existingImportId?: string
  existingTrackId?: string
  reason: string
}

export interface PublishGateInput {
  editorial_status: TrackEditorialStatus
  rights_status: TrackRightsStatus
  has_rights_declaration: boolean
  title: string
  primary_artist_count: number
}

export interface PublishGateResult {
  eligible: boolean
  reasons: string[]
}

export interface ExistingTrackSummary {
  id: string
  title: string
  external_provider: string | null
  external_track_id: string | null
  isrc_code: string | null
  artist_names: string[]
}

export function slugify(input: string, fallback = "record"): string {
  const clean = input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72)
  return clean || fallback
}

export function normalizeComparableText(value: string | null | undefined): string {
  return (value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
}

export function isEditorialRole(role: string | null | undefined): boolean {
  return role === "owner" || role === "admin" || role === "editor" || role === "archivist"
}

export function isAdminRole(role: string | null | undefined): boolean {
  return role === "owner" || role === "admin"
}

const ALLOWED_TRANSITIONS: Record<TrackEditorialStatus, TrackEditorialStatus[]> = {
  imported: ["organised", "under_review", "restricted"],
  organised: ["under_review", "imported", "restricted"],
  under_review: ["approved", "organised", "restricted"],
  approved: ["published", "under_review", "restricted"],
  published: ["unpublished", "restricted"],
  unpublished: ["under_review", "approved", "published", "restricted"],
  restricted: ["under_review", "unpublished"],
}

export function canTransitionTrackStatus(
  from: TrackEditorialStatus,
  to: TrackEditorialStatus
): boolean {
  if (from === to) return true
  return (ALLOWED_TRANSITIONS[from] || []).includes(to)
}

export function evaluatePublishEligibility(input: PublishGateInput): PublishGateResult {
  const reasons: string[] = []
  if (!input.title.trim()) {
    reasons.push("Track title is required before publishing.")
  }
  if (input.primary_artist_count < 1) {
    reasons.push("Link at least one verified KMA artist profile before publishing.")
  }
  if (input.rights_status !== "cleared" && input.rights_status !== "documented_only") {
    reasons.push(
      `Rights status must be 'cleared' (playable) or 'documented_only' (non-playable catalogue record); currently '${input.rights_status}'.`
    )
  }
  if (input.rights_status === "cleared" && !input.has_rights_declaration) {
    reasons.push("Record a rights declaration and permission scope before publishing playable audio.")
  }
  if (input.editorial_status === "restricted") {
    reasons.push("Restricted tracks cannot be published directly; move to under_review first.")
  }
  return {
    eligible: reasons.length === 0,
    reasons,
  }
}

export function detectDuplicates(
  candidate: Omit<ProviderImportCandidate, "id">,
  existingImports: ProviderImportCandidate[],
  existingTracks: ExistingTrackSummary[]
): DuplicateMatch[] {
  const matches: DuplicateMatch[] = []
  const normalizedTitle = normalizeComparableText(candidate.title)
  const normalizedArtist = normalizeComparableText(candidate.external_artist_name || candidate.external_artist_handle)
  const normalizedIsrc = (candidate.isrc || "").trim().toUpperCase()
  const normalizedCid = (candidate.track_cid || "").trim()

  for (const imp of existingImports) {
    if (imp.provider === candidate.provider && imp.external_track_id === candidate.external_track_id) {
      matches.push({
        matchType: "provider_track_id",
        existingImportId: imp.id,
        reason: `Exact match on ${candidate.provider} track ID (${candidate.external_track_id}).`,
      })
      continue
    }
    if (normalizedCid && imp.track_cid && imp.track_cid === normalizedCid) {
      matches.push({
        matchType: "track_cid",
        existingImportId: imp.id,
        reason: `Same audio content identifier (CID) as existing import "${imp.title}".`,
      })
      continue
    }
    if (normalizedIsrc && imp.isrc && imp.isrc.trim().toUpperCase() === normalizedIsrc) {
      matches.push({
        matchType: "isrc",
        existingImportId: imp.id,
        reason: `Matching ISRC (${normalizedIsrc}) with existing import "${imp.title}".`,
      })
      continue
    }
    const impTitle = normalizeComparableText(imp.title)
    const impArtist = normalizeComparableText(imp.external_artist_name || imp.external_artist_handle)
    if (normalizedTitle && impTitle === normalizedTitle && normalizedArtist && impArtist === normalizedArtist) {
      matches.push({
        matchType: "title_and_artist",
        existingImportId: imp.id,
        reason: `Possible duplicate by title and artist with import "${imp.title}".`,
      })
    }
  }

  for (const track of existingTracks) {
    if (
      track.external_provider === candidate.provider &&
      track.external_track_id === candidate.external_track_id
    ) {
      matches.push({
        matchType: "provider_track_id",
        existingTrackId: track.id,
        reason: `Already linked to KMA track "${track.title}".`,
      })
      continue
    }
    if (normalizedIsrc && track.isrc_code && track.isrc_code.trim().toUpperCase() === normalizedIsrc) {
      matches.push({
        matchType: "isrc",
        existingTrackId: track.id,
        reason: `Matching ISRC (${normalizedIsrc}) with KMA track "${track.title}".`,
      })
      continue
    }
    const trackTitle = normalizeComparableText(track.title)
    const artistMatch = track.artist_names.some(
      (name) => normalizeComparableText(name) === normalizedArtist && normalizedArtist.length > 0
    )
    if (normalizedTitle && trackTitle === normalizedTitle && artistMatch) {
      matches.push({
        matchType: "title_and_artist",
        existingTrackId: track.id,
        reason: `Possible duplicate by title and artist with KMA track "${track.title}".`,
      })
    }
  }

  return matches
}

export interface SeparatedMetrics {
  audius_play_count: number | null
  audius_favorite_count: number | null
  audius_repost_count: number | null
  audius_comment_count: number | null
  audius_metrics_synced_at: string | null
  kma_play_count: number
  kma_like_count: number
}

/**
 * Strictly separates external provider metrics from KMA-originated analytics.
 * Never sums Audius play counts into KMA plays.
 */
export function buildSeparatedMetrics(params: {
  providerPlayCount?: number | null
  providerFavoriteCount?: number | null
  providerRepostCount?: number | null
  providerCommentCount?: number | null
  providerSyncedAt?: string | null
  kmaPlayCount: number
  kmaLikeCount: number
}): SeparatedMetrics {
  return {
    audius_play_count:
      typeof params.providerPlayCount === "number" ? params.providerPlayCount : null,
    audius_favorite_count:
      typeof params.providerFavoriteCount === "number" ? params.providerFavoriteCount : null,
    audius_repost_count:
      typeof params.providerRepostCount === "number" ? params.providerRepostCount : null,
    audius_comment_count:
      typeof params.providerCommentCount === "number" ? params.providerCommentCount : null,
    audius_metrics_synced_at: params.providerSyncedAt || null,
    kma_play_count: Math.max(0, params.kmaPlayCount),
    kma_like_count: Math.max(0, params.kmaLikeCount),
  }
}

export function canStreamPublicly(track: {
  editorial_status: TrackEditorialStatus
  rights_status: TrackRightsStatus
  external_track_id?: string | null
}): boolean {
  return (
    track.editorial_status === "published" &&
    track.rights_status === "cleared" &&
    Boolean(track.external_track_id)
  )
}

export type EditorialReviewEntityType =
  | "artist_profile"
  | "artist_application"
  | "legacy_claim"
  | "profile_edit"
  | "contribution"
  | "release"
  | "track"
  | "story"

export type EditorialReviewDecision =
  | "comment"
  | "request_changes"
  | "approve"
  | "reject"
  | "publish"
  | "unpublish"
  | "restrict"

export function mapStatusToReviewDecision(status: string): EditorialReviewDecision {
  switch (status) {
    case "approved":
    case "accepted":
    case "cleared":
      return "approve"
    case "published":
      return "publish"
    case "unpublished":
      return "unpublish"
    case "restricted":
    case "disputed":
      return "restrict"
    case "rejected":
    case "declined":
      return "reject"
    case "organised":
    case "imported":
    case "request_changes":
      return "request_changes"
    default:
      return "comment"
  }
}

export type ListeningEventType = "play_start" | "play_30s" | "play_complete"

export const DEFAULT_LISTENING_DEDUP_WINDOW_MS = 30 * 60 * 1000

export interface ListeningEventSummary {
  track_id: string
  session_hash: string
  event_type: ListeningEventType
  created_at: string
}

export interface ListeningDedupResult {
  accepted: boolean
  incrementPlayCount: boolean
  dedupBucket: string
  reason: "accepted" | "duplicate_within_window"
}

export function computeDedupBucket(nowMs: number, windowMs = DEFAULT_LISTENING_DEDUP_WINDOW_MS): string {
  const safeWindow = Math.max(1000, windowMs)
  return String(Math.floor(nowMs / safeWindow))
}

/**
 * Deduplicates KMA listening events across both POST /api/listening-events and
 * legacy GET /tracks/:id/events by (track_id, session_hash, event_type, window).
 * Never alters or combines Audius-reported counts.
 */
export function evaluateListeningEventDeduplication(params: {
  existingEvents: ListeningEventSummary[]
  trackId: string
  sessionHash: string
  eventType: ListeningEventType
  nowMs?: number
  windowMs?: number
}): ListeningDedupResult {
  const nowMs = typeof params.nowMs === "number" ? params.nowMs : Date.now()
  const windowMs = typeof params.windowMs === "number" ? params.windowMs : DEFAULT_LISTENING_DEDUP_WINDOW_MS
  const cutoffMs = nowMs - windowMs
  const dedupBucket = computeDedupBucket(nowMs, windowMs)

  const duplicate = params.existingEvents.some((ev) => {
    if (ev.track_id !== params.trackId) return false
    if (ev.session_hash !== params.sessionHash) return false
    if (ev.event_type !== params.eventType) return false
    const ts = Date.parse(ev.created_at)
    return Number.isFinite(ts) && ts >= cutoffMs && ts <= nowMs + 60_000
  })

  if (duplicate) {
    return {
      accepted: false,
      incrementPlayCount: false,
      dedupBucket,
      reason: "duplicate_within_window",
    }
  }

  return {
    accepted: true,
    incrementPlayCount: params.eventType === "play_start",
    dedupBucket,
    reason: "accepted",
  }
}

export type ProviderAvailabilityStatus = "available" | "unavailable" | "deleted" | "sync_failed"

export interface ArtistMatchCandidate {
  id: string
  display_name: string
  aliases?: string[]
  external_provider: string | null
  external_artist_id: string | null
}

/**
 * Matches an imported provider artist against existing KMA artist profiles
 * by external provider ID first, then exact normalized name, then aliases.
 */
export function findMatchingArtistProfile(
  providerArtist: { provider: string; externalArtistId?: string | null; name?: string | null; handle?: string | null },
  profiles: ArtistMatchCandidate[]
): { profileId: string; matchReason: "external_artist_id" | "display_name" | "alias" } | null {
  if (providerArtist.externalArtistId) {
    const byId = profiles.find(
      (p) =>
        p.external_provider === providerArtist.provider &&
        p.external_artist_id === providerArtist.externalArtistId
    )
    if (byId) return { profileId: byId.id, matchReason: "external_artist_id" }
  }

  const targetName = normalizeComparableText(providerArtist.name)
  const targetHandle = normalizeComparableText(providerArtist.handle)

  if (targetName || targetHandle) {
    for (const p of profiles) {
      const pName = normalizeComparableText(p.display_name)
      if (pName && (pName === targetName || (targetHandle && pName === targetHandle))) {
        return { profileId: p.id, matchReason: "display_name" }
      }
    }
    for (const p of profiles) {
      const aliases = Array.isArray(p.aliases) ? p.aliases : []
      for (const alias of aliases) {
        const normAlias = normalizeComparableText(alias)
        if (normAlias && (normAlias === targetName || (targetHandle && normAlias === targetHandle))) {
          return { profileId: p.id, matchReason: "alias" }
        }
      }
    }
  }

  return null
}

export interface ReconciliationSnapshotInput {
  title: string
  genre: string | null
  artwork_url: string | null
  license: string | null
  is_streamable: boolean
  is_stream_gated: boolean
  is_unlisted: boolean
  provider_play_count: number
  provider_favorite_count: number
  provider_repost_count: number
  provider_comment_count: number
  provider_availability?: ProviderAvailabilityStatus
}

export interface ReconciliationUpstreamInput {
  title: string
  genre: string | null
  artworkUrl: string | null
  license: string | null
  isStreamable: boolean
  isStreamGated: boolean
  isUnlisted: boolean
  playCount: number
  favoriteCount: number
  repostCount: number
  commentCount: number
  isAvailable?: boolean
  isDeleted?: boolean
}

export interface ReconciliationResult {
  outcome: "unchanged" | "updated" | "unavailable" | "deleted" | "reappeared"
  nextAvailability: ProviderAvailabilityStatus
  changedFields: string[]
  editorialDivergences: string[]
  requiresEditorialReview: boolean
  summary: string
}

/**
 * Computes controlled reconciliation between a stored provider snapshot, its optional
 * KMA editorial track, and fresh upstream Audius data.
 * Never overwrites KMA editorial fields and never recommends deleting KMA records.
 */
export function reconcileProviderTrackSnapshot(params: {
  previous: ReconciliationSnapshotInput
  upstream: ReconciliationUpstreamInput | null
  kmaTrack?: {
    title: string
    genre: string
    editorial_status: TrackEditorialStatus
  } | null
}): ReconciliationResult {
  const prevAvail: ProviderAvailabilityStatus = params.previous.provider_availability || "available"

  if (!params.upstream) {
    const isPublished = params.kmaTrack?.editorial_status === "published"
    return {
      outcome: "unavailable",
      nextAvailability: "unavailable",
      changedFields: prevAvail !== "unavailable" ? ["provider_availability"] : [],
      editorialDivergences: [],
      requiresEditorialReview: isPublished || prevAvail === "available",
      summary: "Upstream recording was not found on Audius. KMA record preserved.",
    }
  }

  if (params.upstream.isDeleted === true) {
    const isPublished = params.kmaTrack?.editorial_status === "published"
    return {
      outcome: "deleted",
      nextAvailability: "deleted",
      changedFields: prevAvail !== "deleted" ? ["provider_availability"] : [],
      editorialDivergences: [],
      requiresEditorialReview: isPublished || prevAvail !== "deleted",
      summary: "Upstream recording is marked deleted on Audius. KMA record preserved.",
    }
  }

  if (params.upstream.isAvailable === false) {
    const isPublished = params.kmaTrack?.editorial_status === "published"
    return {
      outcome: "unavailable",
      nextAvailability: "unavailable",
      changedFields: prevAvail !== "unavailable" ? ["provider_availability"] : [],
      editorialDivergences: [],
      requiresEditorialReview: isPublished || prevAvail === "available",
      summary: "Upstream recording is marked unavailable on Audius. KMA record preserved.",
    }
  }

  const changedFields: string[] = []
  if (params.previous.title !== params.upstream.title) changedFields.push("title")
  if ((params.previous.genre || null) !== (params.upstream.genre || null)) changedFields.push("genre")
  if ((params.previous.artwork_url || null) !== (params.upstream.artworkUrl || null)) changedFields.push("artwork_url")
  if ((params.previous.license || null) !== (params.upstream.license || null)) changedFields.push("license")
  if (params.previous.is_streamable !== params.upstream.isStreamable) changedFields.push("is_streamable")
  if (params.previous.is_stream_gated !== params.upstream.isStreamGated) changedFields.push("is_stream_gated")
  if (params.previous.is_unlisted !== params.upstream.isUnlisted) changedFields.push("is_unlisted")
  if (params.previous.provider_play_count !== params.upstream.playCount) changedFields.push("provider_play_count")
  if (params.previous.provider_favorite_count !== params.upstream.favoriteCount) changedFields.push("provider_favorite_count")
  if (params.previous.provider_repost_count !== params.upstream.repostCount) changedFields.push("provider_repost_count")
  if (params.previous.provider_comment_count !== params.upstream.commentCount) changedFields.push("provider_comment_count")

  const editorialDivergences: string[] = []
  if (params.kmaTrack) {
    if (normalizeComparableText(params.kmaTrack.title) !== normalizeComparableText(params.upstream.title)) {
      editorialDivergences.push("title")
    }
    if (
      params.upstream.genre &&
      normalizeComparableText(params.kmaTrack.genre) !== normalizeComparableText(params.upstream.genre)
    ) {
      editorialDivergences.push("genre")
    }
  }

  const reappeared = prevAvail === "unavailable" || prevAvail === "deleted" || prevAvail === "sync_failed"
  const streamabilityLost = params.previous.is_streamable && !params.upstream.isStreamable
  const becameGated = !params.previous.is_stream_gated && params.upstream.isStreamGated
  const requiresEditorialReview = reappeared || streamabilityLost || becameGated

  if (reappeared) {
    return {
      outcome: "reappeared",
      nextAvailability: "available",
      changedFields: Array.from(new Set(["provider_availability", ...changedFields])),
      editorialDivergences,
      requiresEditorialReview,
      summary: "Upstream recording is reachable again on Audius. Provider snapshot refreshed without overwriting KMA metadata.",
    }
  }

  if (changedFields.length === 0) {
    return {
      outcome: "unchanged",
      nextAvailability: "available",
      changedFields: [],
      editorialDivergences,
      requiresEditorialReview: false,
      summary: "Provider snapshot matches upstream Audius data.",
    }
  }

  return {
    outcome: "updated",
    nextAvailability: "available",
    changedFields,
    editorialDivergences,
    requiresEditorialReview,
    summary: `Refreshed provider snapshot (${changedFields.join(", ")}). KMA editorial metadata preserved.`,
  }
}

