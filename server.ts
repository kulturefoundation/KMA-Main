import express from "express"
import type { Request, Response } from "express"
import path from "path"
import fs from "fs"
import { fileURLToPath } from "url"
import { musicProvider } from "./server/providers/audius.ts"
import { ProviderError, type KmaTrack } from "./server/providers/musicProvider.ts"
import {
  buildUserPayload,
  clearSessionCookie,
  createAuthMiddleware,
  generateOpaqueToken,
  getRequestUser,
  hashPassword,
  hashSessionKey,
  looksLikeJwt,
  readAuthSource,
  readSessionToken,
  setSessionCookie,
  verifyCookieMutationCsrf,
  verifyPassword,
  type SessionUser,
} from "./server/auth.ts"
import {
  buildSeparatedMetrics,
  canStreamPublicly,
  canTransitionTrackStatus,
  detectDuplicates,
  evaluateListeningEventDeduplication,
  evaluatePublishEligibility,
  findMatchingArtistProfile,
  isAdminRole,
  isEditorialRole,
  mapStatusToReviewDecision,
  normalizeComparableText,
  reconcileProviderTrackSnapshot,
  slugify,
  type ListeningEventType,
  type ReconciliationResult,
  type TrackEditorialStatus,
  type TrackRightsStatus,
  type VerificationStatus,
} from "./server/domain/catalogue.ts"
import {
  createId,
  kmaStore,
  type DbArtistProfile,
  type DbPlaylist,
  type DbProviderImport,
  type DbRelease,
  type DbStory,
  type DbTrack,
} from "./server/db.ts"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT || 3000)
const IS_PROD = process.env.NODE_ENV === "production"
const APP_NAME = "Kulture Media Africa"

function defaultTenant() {
  return {
    id: 1,
    name: APP_NAME,
    central: true,
    logo_url: "/logo.png",
    settings: {
      template: "editorial",
    },
  }
}

function defaultAvatar(url?: string | null) {
  const resolved = url || "/default-sq2.jpg"
  return { small: resolved, medium: resolved, large: resolved, default: resolved }
}

function defaultCover(url?: string | null) {
  const main = url || "/default-sq1.jpg"
  return { small: main, medium: main, large: main, original: main, cropped_image: main }
}

function emptyPaginatedResponse() {
  return {
    collection: [],
    metadata: {
      current_page: 1,
      next_page: null,
      prev_page: null,
      total_pages: 1,
      total_count: 0,
    },
  }
}

function uniqueSlug(base: string, taken: Set<string>): string {
  const root = slugify(base, "item")
  if (!taken.has(root)) return root
  let i = 2
  while (taken.has(`${root}-${i}`)) i += 1
  return `${root}-${i}`
}

type AuthedRequest = Request & {
  kmaUser?: SessionUser
  kmaSessionCsrf?: string
  kmaAuthVia?: "bearer" | "cookie" | "none"
}

function computeListenerSessionHash(req: Request, user: SessionUser | null): string {
  return hashSessionKey(
    `${req.ip || "anon"}:${req.headers["user-agent"] || "ua"}:${user?.id || "guest"}`
  )
}

async function resolveSessionFromRequest(
  req: Request
): Promise<{ user: SessionUser; csrfToken: string; via: "bearer" | "cookie" } | null> {
  const source = readAuthSource(req)
  if (!source.token || source.via === "none") return null

  // 1. Authoritative Supabase Auth JWT verification when configured
  if (kmaStore.supabase && kmaStore.repository && looksLikeJwt(source.token)) {
    const { data, error } = await kmaStore.supabase.auth.getUser(source.token)
    if (error || !data?.user) return null
    const authUser = data.user
    const role = await kmaStore.repository.getUserRole(authUser.id)
    const email = (authUser.email || "").toLowerCase()
    const username =
      (typeof authUser.user_metadata?.username === "string" && authUser.user_metadata.username.trim()) ||
      email.split("@")[0] ||
      "listener"
    return {
      user: buildUserPayload({ id: authUser.id, email, username, role }),
      csrfToken: hashSessionKey(`sb:${authUser.id}`),
      via: source.via,
    }
  }

  // 2. Development-only hashed local session lookup
  if (kmaStore.config.allowLocalFallback) {
    const session = kmaStore.findSessionByToken(source.token)
    if (!session) return null
    const user = kmaStore.data.users.find((u) => u.id === session.userId)
    if (!user) return null
    return {
      user: buildUserPayload({
        id: user.id,
        email: user.email,
        username: user.username,
        role: user.role,
      }),
      csrfToken: session.csrfToken,
      via: source.via,
    }
  }

  return null
}

function getSessionUser(req: Request): SessionUser | null {
  return getRequestUser(req)
}

const { requireAuth, requireEditorial, requireAdmin } = createAuthMiddleware(getSessionUser)

function findImportForTrack(track: DbTrack): DbProviderImport | null {
  if (track.source_import_id) {
    const byId = kmaStore.data.provider_imports.find((imp) => imp.id === track.source_import_id)
    if (byId) return byId
  }
  if (track.external_provider && track.external_track_id) {
    return (
      kmaStore.data.provider_imports.find(
        (imp) =>
          imp.provider === track.external_provider &&
          imp.external_track_id === track.external_track_id
      ) || null
    )
  }
  return null
}

function getTrackArtists(track: DbTrack) {
  return track.artist_credits
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((credit) => {
      const profile = kmaStore.data.artist_profiles.find((a) => a.id === credit.artist_profile_id)
      if (!profile) return null
      return {
        id: profile.id,
        slug: profile.slug,
        display_name: profile.display_name,
        life_status: profile.life_status,
        catalogue_tier: profile.catalogue_tier,
        role: credit.role,
        credit_notes: credit.credit_notes,
        portrait_url: profile.portrait_url,
      }
    })
    .filter((a): a is NonNullable<typeof a> => a !== null)
}

function serializePublicTrack(track: DbTrack, currentUser: SessionUser | null) {
  const imp = findImportForTrack(track)
  const artists = getTrackArtists(track)
  const primary = artists[0]
  const release = track.release_id
    ? kmaStore.data.releases.find((r) => r.id === track.release_id && r.editorial_status === "published") || null
    : null
  const isLiked = currentUser
    ? kmaStore.data.user_likes.some((l) => l.user_id === currentUser.id && l.track_id === track.id)
    : false
  const kmaLikeCount = kmaStore.data.user_likes.filter((l) => l.track_id === track.id).length
  const streamable = canStreamPublicly(track)
  const streamPath = streamable ? `/api/music/tracks/${encodeURIComponent(track.id)}/stream` : null

  const metrics = buildSeparatedMetrics({
    providerPlayCount: imp?.provider_play_count ?? null,
    providerFavoriteCount: imp?.provider_favorite_count ?? null,
    providerRepostCount: imp?.provider_repost_count ?? null,
    providerCommentCount: imp?.provider_comment_count ?? null,
    providerSyncedAt: imp?.last_synced_at ?? null,
    kmaPlayCount: track.kma_play_count,
    kmaLikeCount,
  })

  return {
    id: track.id,
    slug: track.slug,
    title: track.title,
    description: track.description || "",
    story_context: track.story_context || "",
    genre: track.genre || "Uncategorized",
    mood: track.mood ? [track.mood] : [],
    subgenres: [],
    tags: track.tags || [],
    language: null,
    bpm: null,
    duration: track.duration_seconds,
    release_year: track.release_year,
    created_at: track.published_at || track.created_at,
    release_date: release?.release_date || (track.release_year ? `${track.release_year}-01-01` : null),
    processed: streamable,
    processing_step: streamable ? "completed" : "documented_only",
    processing_progress: streamable ? 100 : 0,
    preview_enabled: false,
    can_edit: false,
    is_playable: streamable,
    editorial_status: track.editorial_status,
    rights_status: track.rights_status,
    isrc_code: track.isrc_code,
    source_provider: track.external_provider,
    external_permalink: track.external_permalink,
    // Strictly separated analytics (Audius snapshot vs KMA events)
    ...metrics,
    // Legacy UI compatibility mapped strictly to KMA-originated counts (never summed with Audius)
    plays_count: metrics.kma_play_count,
    likes_count: metrics.kma_like_count,
    like_id: isLiked ? `like-${track.id}` : null,
    liked_by_current_user: isLiked,
    cover_url: defaultCover(track.artwork_url || release?.cover_url || primary?.portrait_url),
    artwork_url: track.artwork_url || release?.cover_url || primary?.portrait_url || "/default-sq1.jpg",
    audio_url: streamPath,
    playback_url: streamPath,
    mp3_url: streamPath,
    mp3_audio_url: streamPath,
    audio_proxy_url: streamPath,
    peaks: [],
    release: release
      ? {
          id: release.id,
          slug: release.slug,
          title: release.title,
          release_type: release.release_type,
          release_year: release.release_year,
        }
      : null,
    user: {
      id: primary?.id || "kma",
      username: primary?.slug || "artists",
      name: primary?.display_name || APP_NAME,
      display_name: primary?.display_name || APP_NAME,
      avatar_url: defaultAvatar(primary?.portrait_url),
      verified: true,
    },
    artists,
    credits: artists,
  }
}

function serializePublicArtist(profile: DbArtistProfile) {
  return {
    id: profile.id,
    slug: profile.slug,
    username: profile.slug,
    display_name: profile.display_name,
    name: profile.display_name,
    biography: profile.biography,
    bio: profile.biography,
    historical_background: profile.historical_background,
    musical_contributions: profile.musical_contributions,
    influences: profile.influences,
    country: profile.country,
    region: profile.region,
    city: profile.place_of_origin || profile.region,
    place_of_origin: profile.place_of_origin,
    active_years: profile.active_years,
    birth_year: profile.birth_year,
    death_year: profile.death_year,
    portrait_url: profile.portrait_url,
    portrait_credit: profile.portrait_credit,
    cover_url: profile.cover_url,
    avatar_url: defaultAvatar(profile.portrait_url),
    profile_header_url: defaultCover(profile.cover_url || profile.portrait_url),
    life_status: profile.life_status,
    catalogue_tier: profile.catalogue_tier,
    claim_status: profile.claim_status,
    verification_status: profile.verification_status,
    claimable: profile.life_status === "deceased" || profile.claim_status !== "claimed",
    timeline: profile.timeline,
    archival_media: profile.archival_media.filter((m) => m.published && m.rights_status === "cleared"),
    citations: profile.citations,
    external_links: profile.external_links,
    published_at: profile.published_at,
  }
}

function serializePublicPlaylist(pl: DbPlaylist, currentUser: SessionUser | null) {
  const tracks = pl.track_ids
    .map((id) => kmaStore.data.tracks.find((t) => t.id === id && t.editorial_status === "published"))
    .filter((t): t is DbTrack => Boolean(t))
    .map((t) => serializePublicTrack(t, currentUser))
  const cover = pl.cover_url || tracks[0]?.artwork_url || null
  return {
    id: pl.id,
    slug: pl.slug,
    title: pl.title,
    description: pl.description,
    playlist_type: "playlist",
    private: false,
    curator_name: pl.curator_name || APP_NAME,
    release_date: pl.published_at,
    created_at: pl.published_at || pl.created_at,
    tracks_count: tracks.length,
    likes_count: 0,
    like_id: null,
    cover_url: defaultCover(cover),
    user: {
      id: "kma-editorial",
      username: "artists",
      name: pl.curator_name || APP_NAME,
      display_name: pl.curator_name || APP_NAME,
      avatar_url: defaultAvatar("/logo.png"),
    },
    tracks,
  }
}

function serializePublicRelease(rel: DbRelease, currentUser: SessionUser | null) {
  const artist = rel.primary_artist_id
    ? kmaStore.data.artist_profiles.find((a) => a.id === rel.primary_artist_id && a.published_at) || null
    : null
  const tracks = kmaStore.data.tracks
    .filter((t) => t.release_id === rel.id && t.editorial_status === "published")
    .sort((a, b) => (a.track_number ?? 999) - (b.track_number ?? 999))
    .map((t) => serializePublicTrack(t, currentUser))
  return {
    id: rel.id,
    slug: rel.slug,
    title: rel.title,
    release_type: rel.release_type,
    release_date: rel.release_date,
    release_year: rel.release_year,
    label_imprint: rel.label_imprint,
    upc_code: rel.upc_code,
    cover_url: defaultCover(rel.cover_url || tracks[0]?.artwork_url),
    cover_credit: rel.cover_credit,
    liner_notes: rel.liner_notes,
    rights_status: rel.rights_status,
    tracks_count: tracks.length,
    artist: artist ? { id: artist.id, slug: artist.slug, display_name: artist.display_name } : null,
    user: {
      id: artist?.id || "kma",
      username: artist?.slug || "artists",
      name: artist?.display_name || APP_NAME,
      display_name: artist?.display_name || APP_NAME,
      avatar_url: defaultAvatar(artist?.portrait_url || "/logo.png"),
    },
    tracks,
  }
}

function serializePublicStory(story: DbStory) {
  const artists = story.linked_artist_ids
    .map((id) => kmaStore.data.artist_profiles.find((a) => a.id === id && a.published_at))
    .filter((a): a is DbArtistProfile => Boolean(a))
    .map((a) => ({ id: a.id, slug: a.slug, display_name: a.display_name, portrait_url: a.portrait_url }))
  const tracks = story.linked_track_ids
    .map((id) => kmaStore.data.tracks.find((t) => t.id === id && t.editorial_status === "published"))
    .filter((t): t is DbTrack => Boolean(t))
    .map((t) => ({ id: t.id, slug: t.slug, title: t.title, is_playable: canStreamPublicly(t) }))
  return {
    id: story.id,
    slug: story.slug,
    title: story.title,
    subtitle: story.subtitle,
    story_type: story.story_type,
    body: story.body,
    author_name: story.author_name || "KMA Editorial",
    cover_url: story.cover_url,
    cover_credit: story.cover_credit,
    verification_status: story.verification_status,
    citations: story.citations,
    artists,
    tracks,
    published_at: story.published_at,
  }
}

function buildFacets(tracks: DbTrack[]) {
  const genreCounts = new Map<string, number>()
  const moodCounts = new Map<string, number>()
  for (const track of tracks) {
    if (track.genre && track.genre !== "Uncategorized") {
      genreCounts.set(track.genre, (genreCounts.get(track.genre) || 0) + 1)
    }
    if (track.mood) {
      moodCounts.set(track.mood, (moodCounts.get(track.mood) || 0) + 1)
    }
  }
  return {
    genres: Array.from(genreCounts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
    moods: Array.from(moodCounts.entries())
      .map(([value, count]) => ({ value, count }))
      .sort((a, b) => b.count - a.count),
    subgenres: [],
    languages: [],
    tags: [],
    tempo_bands: [],
    stats: { analyzed_count: 0, bpm_min: null, bpm_max: null },
  }
}

const STREAM_PROXY_TIMEOUT_MS = 10_000
const MAX_BATCH_SIZE = 50

function providerErrorHttpStatus(err: unknown): number {
  if (err instanceof ProviderError) {
    switch (err.kind) {
      case "rate_limited":
        return 429
      case "not_found":
        return 404
      case "bad_request":
        return 400
      case "timeout":
      case "cancelled":
        return 504
      case "unauthorized":
      case "upstream_5xx":
      case "network_error":
      case "invalid_response":
      default:
        return 502
    }
  }
  return 502
}

function normalizeAliases(input: unknown): string[] {
  if (Array.isArray(input)) {
    return Array.from(
      new Set(input.map((v) => String(v || "").trim()).filter(Boolean))
    ).slice(0, 25)
  }
  if (typeof input === "string") {
    return Array.from(
      new Set(
        input
          .split(",")
          .map((v) => v.trim())
          .filter(Boolean)
      )
    ).slice(0, 25)
  }
  return []
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = STREAM_PROXY_TIMEOUT_MS
): Promise<globalThis.Response> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    return await fetch(url, { ...init, signal: controller.signal })
  } finally {
    clearTimeout(timer)
  }
}

async function proxyStream(req: Request, res: Response, providerTrackId: string) {
  try {
    const upstreamUrl = await musicProvider.resolveStreamUrl(providerTrackId)
    if (!upstreamUrl) {
      res.status(404).json({ error: "Track stream not found." })
      return
    }
    const headers: Record<string, string> = {
      Accept: "audio/mpeg, audio/*;q=0.9, */*;q=0.5",
      "User-Agent": "KultureMediaAfrica/1.0",
    }
    if (typeof req.headers.range === "string") {
      headers.Range = req.headers.range
    }
    const candidates = Array.from(
      new Set([
        upstreamUrl,
        `https://api.audius.co/v1/tracks/${encodeURIComponent(providerTrackId)}/stream?app_name=kulture-media-africa`,
        `https://discoveryprovider2.audius.co/v1/tracks/${encodeURIComponent(providerTrackId)}/stream?app_name=kulture-media-africa`,
      ])
    )
    let upstream: globalThis.Response | null = null
    let lastDebug = ""
    for (const candidate of candidates) {
      try {
        let currentUrl = candidate
        let resp = await fetchWithTimeout(currentUrl, { headers, redirect: "manual" })
        let hops = 0
        while (resp.status >= 300 && resp.status < 400 && hops < 5) {
          const location = resp.headers.get("location")
          if (!location) break
          currentUrl = new URL(location, currentUrl).toString()
          resp = await fetchWithTimeout(currentUrl, { headers, redirect: "manual" })
          hops += 1
        }
        const ctype = resp.headers.get("content-type") || ""
        if ((resp.ok || resp.status === 206) && !ctype.includes("text/html")) {
          upstream = resp
          break
        }
        lastDebug = `${new URL(candidate).host} -> ${resp.status} ${ctype} (${new URL(currentUrl).host})`
      } catch (hopErr) {
        lastDebug = `${new URL(candidate).host} -> ${hopErr instanceof Error ? hopErr.message : "timeout"}`
      }
    }
    if (!upstream) {
      console.warn("[KMA stream proxy] non-audio upstream:", lastDebug)
      res.status(502).json({
        error: "Audio provider did not return an audio stream.",
        detail: lastDebug,
      })
      return
    }
    res.status(upstream.status)
    for (const headerName of ["content-type", "content-length", "content-range", "accept-ranges"]) {
      const value = upstream.headers.get(headerName)
      if (value) res.setHeader(headerName, value)
    }
    if (!upstream.headers.get("accept-ranges")) {
      res.setHeader("accept-ranges", "bytes")
    }
    res.setHeader("access-control-allow-origin", "*")
    if (!upstream.body) {
      res.end()
      return
    }
    const reader = upstream.body.getReader()
    req.on("close", () => {
      reader.cancel().catch(() => {})
    })
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      res.write(Buffer.from(value))
    }
    res.end()
  } catch {
    if (!res.headersSent) {
      res.status(502).json({ error: "Audio stream proxy error." })
    } else {
      res.end()
    }
  }
}

function getDuplicateCandidatesForTrack(fetched: KmaTrack) {
  const candidate = {
    provider: fetched.provider,
    external_track_id: fetched.id,
    external_artist_id: fetched.artistId || null,
    external_artist_handle: fetched.artistHandle || null,
    external_artist_name: fetched.artistName || null,
    title: fetched.title,
    track_cid: fetched.trackCid,
    isrc: fetched.isrc,
  }
  const existingTrackSummaries = kmaStore.data.tracks.map((t) => ({
    id: t.id,
    title: t.title,
    external_provider: t.external_provider,
    external_track_id: t.external_track_id,
    isrc_code: t.isrc_code,
    artist_names: getTrackArtists(t).map((a) => a.display_name),
  }))
  return detectDuplicates(candidate, kmaStore.data.provider_imports, existingTrackSummaries)
}

function storeProviderTrackSnapshot(
  fetched: KmaTrack,
  actorUserId: string
): {
  importRecord: DbProviderImport
  created: boolean
  duplicates: ReturnType<typeof detectDuplicates>
  reconciliation: ReconciliationResult | null
} {
  const existing = kmaStore.data.provider_imports.find(
    (imp) => imp.provider === fetched.provider && imp.external_track_id === fetched.id
  )
  const now = new Date().toISOString()

  if (existing) {
    const linkedTrack = existing.linked_track_id
      ? kmaStore.data.tracks.find((t) => t.id === existing.linked_track_id) || null
      : null
    const reconciliation = reconcileProviderTrackSnapshot({
      previous: {
        title: existing.title,
        genre: existing.genre,
        artwork_url: existing.artwork_url,
        license: existing.license,
        is_streamable: existing.is_streamable,
        is_stream_gated: existing.is_stream_gated,
        is_unlisted: existing.is_unlisted,
        provider_play_count: existing.provider_play_count,
        provider_favorite_count: existing.provider_favorite_count,
        provider_repost_count: existing.provider_repost_count,
        provider_comment_count: existing.provider_comment_count,
        provider_availability: existing.provider_availability || "available",
      },
      upstream: {
        title: fetched.title,
        genre: fetched.genre || null,
        artworkUrl: fetched.artworkUrl,
        license: fetched.license,
        isStreamable: fetched.isStreamable,
        isStreamGated: fetched.isStreamGated,
        isUnlisted: fetched.isUnlisted,
        playCount: fetched.playCount,
        favoriteCount: fetched.favoriteCount,
        repostCount: fetched.repostCount,
        commentCount: fetched.commentCount,
        isAvailable: fetched.isAvailable,
        isDeleted: fetched.isDeleted,
      },
      kmaTrack: linkedTrack
        ? {
            title: linkedTrack.title,
            genre: linkedTrack.genre,
            editorial_status: linkedTrack.editorial_status,
          }
        : null,
    })

    // Refresh provider snapshot only — NEVER overwrite KMA editorial tracks or auto-publish.
    existing.title = fetched.title || existing.title
    existing.genre = fetched.genre || existing.genre
    existing.mood = fetched.mood ?? existing.mood
    existing.tags = fetched.tags?.length ? fetched.tags : existing.tags
    existing.duration_seconds = fetched.durationSeconds || existing.duration_seconds
    existing.artwork_url = fetched.artworkUrl || existing.artwork_url
    existing.permalink = fetched.permalink || existing.permalink
    existing.license = fetched.license ?? existing.license
    existing.copyright_line = fetched.copyrightLine ?? existing.copyright_line
    existing.provider_play_count = fetched.playCount
    existing.provider_favorite_count = fetched.favoriteCount
    existing.provider_repost_count = fetched.repostCount
    existing.provider_comment_count = fetched.commentCount
    existing.is_streamable = fetched.isStreamable
    existing.is_stream_gated = fetched.isStreamGated
    existing.is_downloadable = fetched.isDownloadable
    existing.is_unlisted = fetched.isUnlisted
    existing.raw_metadata = fetched.rawMetadata
    existing.provider_availability = reconciliation.nextAvailability
    existing.last_sync_status =
      reconciliation.nextAvailability === "available" ? "ok" : "unavailable"
    existing.last_error_code = null
    existing.last_error_message = null
    existing.last_synced_at = now
    existing.last_reconciled_at = now

    if (linkedTrack) {
      kmaStore.upsertProviderTrackReference({
        trackId: linkedTrack.id,
        providerSlug: existing.provider,
        externalTrackId: existing.external_track_id,
        externalPermalink: existing.permalink,
        providerImportId: existing.id,
        isPrimary: true,
        verifiedAt: reconciliation.nextAvailability === "available" ? now : null,
      })
    }

    kmaStore.save()
    return {
      importRecord: existing,
      created: false,
      duplicates: existing.duplicate_matches,
      reconciliation,
    }
  }

  const duplicates = getDuplicateCandidatesForTrack(fetched)
  const linkedDuplicateTrackId = duplicates.find((d) => d.existingTrackId)?.existingTrackId || null
  const initialAvailability = fetched.isDeleted
    ? "deleted"
    : fetched.isAvailable === false
      ? "unavailable"
      : "available"

  const record: DbProviderImport = {
    id: createId(),
    provider: fetched.provider,
    external_track_id: fetched.id,
    external_artist_id: fetched.artistId || null,
    external_artist_handle: fetched.artistHandle || null,
    external_artist_name: fetched.artistName || null,
    title: fetched.title,
    genre: fetched.genre || null,
    mood: fetched.mood,
    tags: fetched.tags,
    duration_seconds: fetched.durationSeconds,
    artwork_url: fetched.artworkUrl,
    permalink: fetched.permalink || null,
    track_cid: fetched.trackCid,
    isrc: fetched.isrc,
    iswc: fetched.iswc,
    license: fetched.license,
    copyright_line: fetched.copyrightLine,
    bpm: fetched.bpm,
    musical_key: fetched.musicalKey,
    is_streamable: fetched.isStreamable,
    is_stream_gated: fetched.isStreamGated,
    is_downloadable: fetched.isDownloadable,
    is_unlisted: fetched.isUnlisted,
    provider_play_count: fetched.playCount,
    provider_favorite_count: fetched.favoriteCount,
    provider_repost_count: fetched.repostCount,
    provider_comment_count: fetched.commentCount,
    raw_metadata: fetched.rawMetadata,
    import_status: duplicates.length > 0 ? "duplicate" : "imported",
    duplicate_of_track_id: linkedDuplicateTrackId,
    duplicate_matches: duplicates,
    linked_track_id: null,
    imported_by: actorUserId,
    fetched_at: now,
    last_synced_at: now,
    provider_availability: initialAvailability,
    last_sync_status: initialAvailability === "available" ? "ok" : "unavailable",
    last_error_code: null,
    last_error_message: null,
    failed_attempts: 0,
    last_reconciled_at: now,
  }

  kmaStore.data.provider_imports.unshift(record)
  kmaStore.save()
  return { importRecord: record, created: true, duplicates, reconciliation: null }
}

function annotateDiscoveryTrack(track: KmaTrack) {
  const existingImport = kmaStore.data.provider_imports.find(
    (imp) => imp.provider === track.provider && imp.external_track_id === track.id
  )
  const duplicates = existingImport ? existingImport.duplicate_matches : getDuplicateCandidatesForTrack(track)
  const matchedArtist = findMatchingArtistProfile(
    {
      provider: track.provider,
      externalArtistId: track.artistId,
      name: track.artistName,
      handle: track.artistHandle,
    },
    kmaStore.data.artist_profiles
  )
  const matchedProfile = matchedArtist
    ? kmaStore.data.artist_profiles.find((a) => a.id === matchedArtist.profileId) || null
    : null

  return {
    id: track.id,
    provider: track.provider,
    title: track.title,
    artist_name: track.artistName,
    artist_handle: track.artistHandle,
    artist_id: track.artistId,
    genre: track.genre,
    mood: track.mood,
    tags: track.tags,
    duration_seconds: track.durationSeconds,
    artwork_url: track.artworkUrl,
    permalink: track.permalink,
    license: track.license,
    copyright_line: track.copyrightLine,
    isrc: track.isrc,
    is_streamable: track.isStreamable,
    is_stream_gated: track.isStreamGated,
    is_unlisted: track.isUnlisted,
    is_available: track.isAvailable !== false,
    is_deleted: Boolean(track.isDeleted),
    provider_play_count: track.playCount,
    provider_favorite_count: track.favoriteCount,
    provider_repost_count: track.repostCount,
    provider_comment_count: track.commentCount,
    already_imported: Boolean(existingImport),
    existing_import_id: existingImport?.id || null,
    linked_track_id: existingImport?.linked_track_id || null,
    duplicate_matches: duplicates,
    suggested_artist: matchedProfile
      ? {
          id: matchedProfile.id,
          display_name: matchedProfile.display_name,
          match_reason: matchedArtist!.matchReason,
        }
      : null,
  }
}

async function reconcileSingleImport(
  imp: DbProviderImport,
  actor: SessionUser,
  signal?: AbortSignal
): Promise<{
  import_id: string
  external_track_id: string
  title: string
  outcome: "unchanged" | "updated" | "unavailable" | "deleted" | "reappeared" | "failed"
  provider_availability: string
  changed_fields: string[]
  editorial_divergences: string[]
  requires_editorial_review: boolean
  error_code?: string
  error_message?: string
  summary: string
}> {
  const now = new Date().toISOString()
  const linkedTrack = imp.linked_track_id
    ? kmaStore.data.tracks.find((t) => t.id === imp.linked_track_id) || null
    : null

  try {
    const upstream = await musicProvider.getTrackById(imp.external_track_id, {
      bypassCache: true,
      signal,
    })

    if (!upstream) {
      const rec = reconcileProviderTrackSnapshot({
        previous: {
          title: imp.title,
          genre: imp.genre,
          artwork_url: imp.artwork_url,
          license: imp.license,
          is_streamable: imp.is_streamable,
          is_stream_gated: imp.is_stream_gated,
          is_unlisted: imp.is_unlisted,
          provider_play_count: imp.provider_play_count,
          provider_favorite_count: imp.provider_favorite_count,
          provider_repost_count: imp.provider_repost_count,
          provider_comment_count: imp.provider_comment_count,
          provider_availability: imp.provider_availability || "available",
        },
        upstream: null,
        kmaTrack: linkedTrack
          ? {
              title: linkedTrack.title,
              genre: linkedTrack.genre,
              editorial_status: linkedTrack.editorial_status,
            }
          : null,
      })

      imp.provider_availability = rec.nextAvailability
      imp.last_sync_status = "unavailable"
      imp.last_error_code = "not_found"
      imp.last_error_message = rec.summary
      imp.last_reconciled_at = now
      kmaStore.save()

      if (rec.requiresEditorialReview && linkedTrack) {
        kmaStore.recordEditorialReview({
          entityType: "track",
          entityId: linkedTrack.id,
          reviewerId: actor.id,
          decision: "request_changes",
          notes: `Reconciliation alert: ${rec.summary}`,
        })
      }

      return {
        import_id: imp.id,
        external_track_id: imp.external_track_id,
        title: imp.title,
        outcome: rec.outcome,
        provider_availability: rec.nextAvailability,
        changed_fields: rec.changedFields,
        editorial_divergences: rec.editorialDivergences,
        requires_editorial_review: rec.requiresEditorialReview,
        summary: rec.summary,
      }
    }

    const stored = storeProviderTrackSnapshot(upstream, actor.id)
    const rec = stored.reconciliation!
    if (rec.requiresEditorialReview && linkedTrack) {
      kmaStore.recordEditorialReview({
        entityType: "track",
        entityId: linkedTrack.id,
        reviewerId: actor.id,
        decision: "request_changes",
        notes: `Reconciliation alert: ${rec.summary}`,
      })
    }

    return {
      import_id: imp.id,
      external_track_id: imp.external_track_id,
      title: imp.title,
      outcome: rec.outcome,
      provider_availability: rec.nextAvailability,
      changed_fields: rec.changedFields,
      editorial_divergences: rec.editorialDivergences,
      requires_editorial_review: rec.requiresEditorialReview,
      summary: rec.summary,
    }
  } catch (err) {
    const code = err instanceof ProviderError ? err.kind : "network_error"
    const message = err instanceof Error ? err.message : "Failed to reconcile track with Audius."
    imp.last_sync_status = "failed"
    if (imp.provider_availability !== "deleted" && imp.provider_availability !== "unavailable") {
      imp.provider_availability = "sync_failed"
    }
    imp.last_error_code = code
    imp.last_error_message = message
    imp.failed_attempts = (imp.failed_attempts || 0) + 1
    imp.last_reconciled_at = now
    kmaStore.save()

    return {
      import_id: imp.id,
      external_track_id: imp.external_track_id,
      title: imp.title,
      outcome: "failed",
      provider_availability: imp.provider_availability || "sync_failed",
      changed_fields: [],
      editorial_divergences: [],
      requires_editorial_review: false,
      error_code: code,
      error_message: message,
      summary: message,
    }
  }
}

function listEnrichedProviderReferences() {
  const byTrack = new Map<string, number>()
  const byExternal = new Map<string, number>()
  for (const ref of kmaStore.data.provider_track_references) {
    byTrack.set(ref.track_id, (byTrack.get(ref.track_id) || 0) + 1)
    const extKey = `${ref.provider_slug}:${ref.external_track_id}`
    byExternal.set(extKey, (byExternal.get(extKey) || 0) + 1)
  }

  return kmaStore.data.provider_track_references.map((ref) => {
    const track = kmaStore.data.tracks.find((t) => t.id === ref.track_id) || null
    const imp = ref.provider_import_id
      ? kmaStore.data.provider_imports.find((i) => i.id === ref.provider_import_id) || null
      : kmaStore.data.provider_imports.find(
          (i) => i.provider === ref.provider_slug && i.external_track_id === ref.external_track_id
        ) || null
    const extKey = `${ref.provider_slug}:${ref.external_track_id}`
    return {
      ...ref,
      track_title: track?.title || null,
      track_editorial_status: track?.editorial_status || null,
      track_rights_status: track?.rights_status || null,
      provider_availability: imp?.provider_availability || "available",
      last_sync_status: imp?.last_sync_status || "ok",
      duplicate_external_ref: (byExternal.get(extKey) || 0) > 1,
      multiple_refs_on_track: (byTrack.get(ref.track_id) || 0) > 1,
    }
  })
}

async function createServer() {
  // Hydrate persistent store from Supabase PostgreSQL before accepting requests.
  // In production, missing Supabase config already aborted inside KmaStore constructor.
  await kmaStore.init()

  const app = express()
  app.use(express.json({ limit: "2mb" }))
  app.use(express.urlencoded({ extended: true }))

  // Resolve authenticated identity once per request (Supabase JWT or dev-only hashed session)
  app.use(async (req, _res, next) => {
    try {
      const resolved = await resolveSessionFromRequest(req)
      const authedReq = req as AuthedRequest
      if (resolved) {
        authedReq.kmaUser = resolved.user
        authedReq.kmaSessionCsrf = resolved.csrfToken
        authedReq.kmaAuthVia = resolved.via
      } else {
        authedReq.kmaAuthVia = readAuthSource(req).via
      }
      next()
    } catch (err) {
      next(err)
    }
  })

  // Enforce CSRF / same-origin protection on cookie-authenticated mutations.
  // Bearer-authenticated requests are immune to ambient cookie CSRF.
  app.use((req, res, next) => {
    const authedReq = req as AuthedRequest
    const check = verifyCookieMutationCsrf({
      method: req.method,
      authVia: authedReq.kmaAuthVia || "none",
      csrfHeader: typeof req.headers["x-csrf-token"] === "string" ? req.headers["x-csrf-token"] : null,
      expectedCsrfToken: authedReq.kmaSessionCsrf || null,
      originHeader: typeof req.headers.origin === "string" ? req.headers.origin : null,
      hostHeader: typeof req.headers.host === "string" ? req.headers.host : null,
      forwardedHostHeader:
        typeof req.headers["x-forwarded-host"] === "string" ? req.headers["x-forwarded-host"] : null,
      requestedWithHeader:
        typeof req.headers["x-requested-with"] === "string" ? req.headers["x-requested-with"] : null,
    })
    if (!check.allowed) {
      res.status(403).json({ error: check.reason || "CSRF validation failed." })
      return
    }
    next()
  })

  const imagesDir = path.resolve(__dirname, "app/assets/images")
  if (fs.existsSync(imagesDir)) {
    app.use("/", express.static(imagesDir, { fallthrough: true }))
    app.use("/images", express.static(imagesDir, { fallthrough: true }))
  }

  // ── Health & Provider Status ───────────────────────────────────────────────
  app.get("/api/health", async (_req, res) => {
    const provider = await musicProvider.getStatus()
    res.json({
      ok: true,
      app: APP_NAME,
      musicProvider: provider,
      persistence: kmaStore.persistenceMode,
      model: "curated_admin_publishing",
    })
  })

  app.get("/api/music/status", async (_req, res) => {
    res.json(await musicProvider.getStatus())
  })

  // Public audio stream strictly for KMA-published + rights-cleared tracks
  app.get("/api/music/tracks/:id/stream", async (req, res) => {
    const id = String(req.params.id || "").trim()
    const track = kmaStore.data.tracks.find((t) => t.id === id || t.slug === id)
    if (!track || !canStreamPublicly(track) || !track.external_track_id) {
      res.status(403).json({
        error: "This recording is not publicly cleared for streaming on Kulture Media Africa.",
      })
      return
    }
    await proxyStream(req, res, track.external_track_id)
  })

  // ── Authentication & Session Endpoints ─────────────────────────────────────
  app.get("/api/v1/me.json", (req, res) => {
    const user = getSessionUser(req)
    const csrfToken = (req as AuthedRequest).kmaSessionCsrf
    if (csrfToken) {
      res.setHeader("X-CSRF-Token", csrfToken)
    }
    res.json({
      current_user: user,
      label_user: null,
      cart_item_count: 0,
      i18n: { locale: "en" },
      tenant: defaultTenant(),
      env: {
        APP_NAME,
        DISPLAY_HERO: "false",
        TENANT_ID: 1,
        TENANT_CENTRAL: true,
        TENANT_TEMPLATE: "editorial",
      },
    })
  })

  app.get("/change_locale", (_req, res) => {
    res.json({ ok: true })
  })

  app.get("/users/sign_up", (req, res, next) => {
    if (!req.headers.accept?.includes("application/json")) {
      next()
      return
    }
    res.json({
      invisible_captcha: { field_name: "subtitle_field", spinner: "kma-local" },
      user: null,
    })
  })

  app.post("/users", async (req, res) => {
    const payload = (req.body?.user || req.body || {}) as Record<string, string>
    const email = String(payload.email || "").trim().toLowerCase()
    const username = String(payload.username || "").trim().replace(/[^a-zA-Z0-9_-]/g, "")
    const password = String(payload.password || "")

    if (!email || !email.includes("@") || !username || password.length < 8) {
      res.status(422).json({
        errors: ["Valid email, username, and a password of at least 8 characters are required."],
      })
      return
    }

    // Supabase Auth authoritative registration when configured
    if (kmaStore.supabase && kmaStore.repository) {
      const { data: created, error: createErr } = await kmaStore.supabase.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { username },
      })
      if (createErr || !created?.user) {
        res.status(422).json({
          errors: [createErr?.message || "Unable to create account."],
        })
        return
      }
      // Regular signups are strictly listeners ('member') — never creators, uploaders, or admins.
      await kmaStore.repository.ensureMembership(created.user.id, "member")
      const { data: signInData } = await kmaStore.supabase.auth.signInWithPassword({ email, password })
      const accessToken = signInData?.session?.access_token || ""
      const csrfToken = hashSessionKey(`sb:${created.user.id}`)
      const sessionUser = buildUserPayload({
        id: created.user.id,
        email,
        username,
        role: "member",
      })
      const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https"
      if (accessToken) {
        setSessionCookie(res, accessToken, isHttps)
      }
      res.setHeader("X-CSRF-Token", csrfToken)
      res.status(201).json({
        user: sessionUser,
        session_token: accessToken,
        redirect_to: "/artist-workspace",
      })
      return
    }

    if (!kmaStore.config.allowLocalFallback) {
      res.status(503).json({ errors: ["Authentication backend is not configured."] })
      return
    }

    if (kmaStore.data.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(422).json({ errors: ["An account with that email already exists."] })
      return
    }

    const userId = createId()
    // Regular signups are strictly listeners ('member') — never creators, uploaders, or admins.
    kmaStore.data.users.push({
      id: userId,
      email,
      username,
      passwordHash: hashPassword(password),
      role: "member",
      createdAt: new Date().toISOString(),
    })

    const { token, csrfToken } = kmaStore.createSession(userId)
    const sessionUser = buildUserPayload({ id: userId, email, username, role: "member" })
    const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https"
    setSessionCookie(res, token, isHttps)
    res.setHeader("X-CSRF-Token", csrfToken)
    res.status(201).json({
      user: sessionUser,
      session_token: token,
      redirect_to: "/artist-workspace",
    })
  })

  app.post("/users/sign_in", async (req, res) => {
    const payload = (req.body?.user || req.body || {}) as Record<string, string>
    const email = String(payload.email || "").trim().toLowerCase()
    const password = String(payload.password || "")

    // Supabase Auth authoritative sign-in when configured
    if (kmaStore.supabase && kmaStore.repository) {
      const { data, error } = await kmaStore.supabase.auth.signInWithPassword({ email, password })
      if (error || !data?.user || !data?.session?.access_token) {
        res.status(401).json({ error: "Invalid email or password." })
        return
      }
      const role = await kmaStore.repository.getUserRole(data.user.id)
      const username =
        (typeof data.user.user_metadata?.username === "string" && data.user.user_metadata.username.trim()) ||
        email.split("@")[0] ||
        "listener"
      const sessionUser = buildUserPayload({
        id: data.user.id,
        email: data.user.email || email,
        username,
        role,
      })
      const csrfToken = hashSessionKey(`sb:${data.user.id}`)
      const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https"
      setSessionCookie(res, data.session.access_token, isHttps)
      res.setHeader("X-CSRF-Token", csrfToken)
      res.json({
        user: sessionUser,
        session_token: data.session.access_token,
        redirect_to:
          req.body?.return_to || (isEditorialRole(role) ? "/admin" : "/artist-workspace"),
      })
      return
    }

    if (!kmaStore.config.allowLocalFallback) {
      res.status(503).json({ error: "Authentication backend is not configured." })
      return
    }

    const record = kmaStore.data.users.find((u) => u.email.toLowerCase() === email)
    if (!record || !verifyPassword(password, record.passwordHash)) {
      res.status(401).json({ error: "Invalid email or password." })
      return
    }

    const { token, csrfToken } = kmaStore.createSession(record.id)
    const sessionUser = buildUserPayload({
      id: record.id,
      email: record.email,
      username: record.username,
      role: record.role,
    })
    const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https"
    setSessionCookie(res, token, isHttps)
    res.setHeader("X-CSRF-Token", csrfToken)
    res.json({
      user: sessionUser,
      session_token: token,
      redirect_to:
        req.body?.return_to || (isEditorialRole(record.role) ? "/admin" : "/artist-workspace"),
    })
  })

  app.delete("/users/sign_out.json", (req, res) => {
    const token = readSessionToken(req)
    if (token && kmaStore.config.allowLocalFallback) {
      kmaStore.revokeSessionByToken(token)
    }
    const isHttps = req.secure || req.headers["x-forwarded-proto"] === "https"
    clearSessionCookie(res, isHttps)
    res.setHeader("X-CSRF-Token", generateOpaqueToken())
    res.json({ ok: true })
  })

  // ── Block Public Music Uploads / Self-Service Track Publishing ─────────────
  const uploadDisabledResponse = (_req: Request, res: Response) => {
    res.status(403).json({
      error:
        "Public music uploads and self-service publishing are disabled on Kulture Media Africa. All recordings enter the catalogue through KMA editorial review.",
    })
  }
  app.post("/tracks", uploadDisabledResponse)
  app.post("/tracks.json", uploadDisabledResponse)
  app.post("/releases", uploadDisabledResponse)
  app.post("/releases.json", uploadDisabledResponse)
  app.get("/tracks/new.json", uploadDisabledResponse)

  // ── KMA-Originated Listening Events (Strictly Separate & Deduplicated) ─────
  function recordDeduplicatedListeningEvent(params: {
    req: Request
    user: SessionUser | null
    track: DbTrack
    eventType: ListeningEventType
  }): { deduplicated: boolean; kma_play_count: number } {
    const sessionHash = computeListenerSessionHash(params.req, params.user)
    const nowMs = Date.now()
    const check = evaluateListeningEventDeduplication({
      existingEvents: kmaStore.data.kma_listening_events,
      trackId: params.track.id,
      sessionHash,
      eventType: params.eventType,
      nowMs,
    })
    if (!check.accepted) {
      return { deduplicated: true, kma_play_count: params.track.kma_play_count }
    }
    if (check.incrementPlayCount) {
      params.track.kma_play_count += 1
    }
    kmaStore.recordListeningEvent({
      event: {
        id: createId(),
        track_id: params.track.id,
        user_id: params.user?.id || null,
        session_hash: sessionHash,
        event_type: params.eventType,
        dedup_bucket: check.dedupBucket,
        created_at: new Date(nowMs).toISOString(),
      },
      trackPlayCount: params.track.kma_play_count,
      incrementPlayCount: check.incrementPlayCount,
    })
    return { deduplicated: false, kma_play_count: params.track.kma_play_count }
  }

  app.post("/api/listening-events", (req, res) => {
    const user = getSessionUser(req)
    const trackId = String(req.body?.track_id || "").trim()
    const eventType = String(req.body?.event_type || "play_start")
    if (!["play_start", "play_30s", "play_complete"].includes(eventType)) {
      res.status(400).json({ error: "Invalid listening event type." })
      return
    }
    const track = kmaStore.data.tracks.find(
      (t) => (t.id === trackId || t.slug === trackId) && t.editorial_status === "published"
    )
    if (!track) {
      res.status(404).json({ error: "Published track not found." })
      return
    }

    const result = recordDeduplicatedListeningEvent({
      req,
      user,
      track,
      eventType: eventType as ListeningEventType,
    })
    res.status(result.deduplicated ? 200 : 201).json({
      ok: true,
      deduplicated: result.deduplicated,
      kma_play_count: result.kma_play_count,
    })
  })

  // Legacy GET play-event hook used by audio_player.jsx — shares exact dedup logic
  app.get("/tracks/:id/events", (req, res) => {
    const id = String(req.params.id || "").trim()
    const track = kmaStore.data.tracks.find(
      (t) => (t.id === id || t.slug === id) && t.editorial_status === "published"
    )
    if (!track) {
      res.json({ ok: false, kma_play_count: 0 })
      return
    }
    const user = getSessionUser(req)
    const result = recordDeduplicatedListeningEvent({
      req,
      user,
      track,
      eventType: "play_start",
    })
    res.json({
      ok: true,
      deduplicated: result.deduplicated,
      kma_play_count: result.kma_play_count,
    })
  })

  // ── Listener Music Library & Likes ─────────────────────────────────────────
  app.get("/api/v1/me/music_library", requireAuth, (req, res) => {
    const user = getRequestUser(req)!
    const likedTrackIds = kmaStore.data.user_likes
      .filter((l) => l.user_id === user.id)
      .map((l) => l.track_id)
      .filter((id) =>
        kmaStore.data.tracks.some((t) => t.id === id && t.editorial_status === "published")
      )

    res.json({
      collection: likedTrackIds.length
        ? [
            {
              id: "likes",
              entity_type: "likes",
              title: "Liked tracks",
              track_count: likedTrackIds.length,
              track_ids: likedTrackIds,
              primary_track_id: likedTrackIds[0],
              playable: true,
              href: "/library/likes",
            },
          ]
        : [],
      counts: {
        all: likedTrackIds.length ? 1 : 0,
        playlists: 0,
        albums: 0,
        artists: 0,
        likes: likedTrackIds.length,
      },
      metadata: { current_page: 1, next_page: null, total_count: likedTrackIds.length ? 1 : 0 },
    })
  })

  app.post("/tracks/:slug/likes", requireAuth, (req, res) => {
    const user = getRequestUser(req)!
    const slug = String(req.params.slug || "")
    const track = kmaStore.data.tracks.find(
      (t) => (t.id === slug || t.slug === slug) && t.editorial_status === "published"
    )
    if (!track) {
      res.status(404).json({ error: "Published track not found." })
      return
    }
    const existingIdx = kmaStore.data.user_likes.findIndex(
      (l) => l.user_id === user.id && l.track_id === track.id
    )
    let liked = false
    if (existingIdx >= 0) {
      kmaStore.data.user_likes.splice(existingIdx, 1)
    } else {
      kmaStore.data.user_likes.push({
        user_id: user.id,
        track_id: track.id,
        created_at: new Date().toISOString(),
      })
      liked = true
    }
    const totalKmaLikes = kmaStore.data.user_likes.filter((l) => l.track_id === track.id).length
    track.kma_like_count = totalKmaLikes
    kmaStore.save()
    res.json({ liked, resource: { likes_count: totalKmaLikes, kma_like_count: totalKmaLikes } })
  })

  // ── Public Home Endpoints (STRICTLY Published KMA Records Only) ────────────
  app.get("/home.json", (_req, res) => {
    res.json({ appName: APP_NAME, displayHero: "false", tenant: defaultTenant() })
  })

  app.get("/home/latest_releases.json", (req, res) => {
    const user = getSessionUser(req)
    const tracks = kmaStore.data.tracks
      .filter((t) => t.editorial_status === "published")
      .sort((a, b) => (b.published_at || b.created_at).localeCompare(a.published_at || a.created_at))
      .slice(0, 12)
      .map((t) => serializePublicTrack(t, user))
    res.json({ tracks, collection: tracks, metadata: emptyPaginatedResponse().metadata })
  })

  app.get("/home/artists.json", (_req, res) => {
    const artists = kmaStore.data.artist_profiles
      .filter((a) => a.published_at !== null)
      .slice(0, 12)
      .map(serializePublicArtist)
    res.json({ collection: artists, metadata: emptyPaginatedResponse().metadata })
  })

  app.get("/home/playlists.json", (req, res) => {
    const user = getSessionUser(req)
    const playlists = kmaStore.data.editorial_playlists
      .filter((p) => p.published_at !== null)
      .slice(0, 8)
      .map((p) => serializePublicPlaylist(p, user))
    res.json({ collection: playlists, metadata: emptyPaginatedResponse().metadata })
  })

  app.get("/home/albums.json", (req, res) => {
    const user = getSessionUser(req)
    const releases = kmaStore.data.releases
      .filter((r) => r.editorial_status === "published")
      .slice(0, 8)
      .map((r) => serializePublicRelease(r, user))
    res.json({ collection: releases, metadata: emptyPaginatedResponse().metadata })
  })

  app.get("/home/releases.json", (req, res) => {
    const user = getSessionUser(req)
    const releases = kmaStore.data.releases
      .filter((r) => r.editorial_status === "published")
      .slice(0, 8)
      .map((r) => serializePublicRelease(r, user))
    res.json({ collection: releases, metadata: emptyPaginatedResponse().metadata })
  })

  app.get("/home/stories.json", (_req, res) => {
    const stories = kmaStore.data.stories
      .filter((s) => s.published_at !== null)
      .sort((a, b) => (b.published_at || "").localeCompare(a.published_at || ""))
      .slice(0, 6)
      .map(serializePublicStory)
    res.json({ collection: stories, metadata: emptyPaginatedResponse().metadata })
  })

  app.get("/home/podcasts.json", (_req, res) => res.json({ tracks: [], ...emptyPaginatedResponse() }))
  app.get("/home/posts.json", (_req, res) => res.json(emptyPaginatedResponse()))
  app.get("/home/events.json", (_req, res) => res.json(emptyPaginatedResponse()))

  // ── Player & Empty Cart Compatibility ──────────────────────────────────────
  app.get("/player.json", (req, res) => {
    const id = typeof req.query.id === "string" ? req.query.id.trim() : ""
    if (!id) {
      res.status(400).json({ error: "Missing track id." })
      return
    }
    const user = getSessionUser(req)
    const track = kmaStore.data.tracks.find(
      (t) => (t.id === id || t.slug === id) && canStreamPublicly(t)
    )
    if (!track) {
      res.status(404).json({ error: "Cleared published track not found." })
      return
    }
    const serialized = serializePublicTrack(track, user)
    res.json({
      track: {
        id: serialized.id,
        title: serialized.title,
        artist_name: serialized.user.display_name,
        album_title: serialized.release?.title || serialized.genre,
        artwork_url: serialized.artwork_url,
        artwork_urls: serialized.cover_url,
        audio_url: serialized.audio_url,
        audio_proxy_url: serialized.audio_proxy_url,
        url: `/tracks/${encodeURIComponent(serialized.slug)}`,
        user_url: `/artists/${encodeURIComponent(serialized.user.username)}`,
        user_username: serialized.user.display_name,
        like_id: serialized.like_id,
        liked_by_current_user: serialized.liked_by_current_user,
      },
    })
  })

  app.get("/player/tracklist.json", (req, res) => {
    const rawIds = req.query["ids[]"] ?? req.query.ids
    const ids = (Array.isArray(rawIds) ? rawIds : rawIds ? [rawIds] : [])
      .map((id) => String(id).trim())
      .filter(Boolean)
      .slice(0, 30)
    const user = getSessionUser(req)
    const tracks = ids
      .map((id) =>
        kmaStore.data.tracks.find((t) => (t.id === id || t.slug === id) && t.editorial_status === "published")
      )
      .filter((t): t is DbTrack => Boolean(t))
      .map((t) => serializePublicTrack(t, user))
    res.json({ tracks })
  })

  app.get("/product_cart.json", (_req, res) => {
    res.json({
      cart: {
        items: [],
        total_price: "$0.00",
        shipping_options: [],
        shipping_country_required: false,
        pickup_available: false,
        requires_pickup: false,
      },
    })
  })

  // ── Public Tracks, Releases, Playlists, Stories & Search ───────────────────
  app.get("/tracks.json", (req, res) => {
    const user = getSessionUser(req)
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : ""
    const genre = typeof req.query.genre === "string" ? req.query.genre.trim().toLowerCase() : ""
    const mood = typeof req.query.mood === "string" ? req.query.mood.trim().toLowerCase() : ""

    const published = kmaStore.data.tracks.filter((t) => t.editorial_status === "published")
    let filtered = published
    if (q) {
      filtered = filtered.filter((t) => {
        const artistNames = getTrackArtists(t)
          .map((a) => a.display_name)
          .join(" ")
        return `${t.title} ${t.description} ${t.genre} ${artistNames}`.toLowerCase().includes(q)
      })
    }
    if (genre) filtered = filtered.filter((t) => (t.genre || "").toLowerCase() === genre)
    if (mood) filtered = filtered.filter((t) => (t.mood || "").toLowerCase() === mood)

    const playlists = kmaStore.data.editorial_playlists
      .filter((p) => p.published_at !== null)
      .map((p) => serializePublicPlaylist(p, user))

    const artists = kmaStore.data.artist_profiles
      .filter((a) => a.published_at !== null)
      .slice(0, 8)
      .map(serializePublicArtist)

    res.json({
      tracks: filtered.map((t) => serializePublicTrack(t, user)),
      highlighted_playlist: playlists[0] || null,
      artists,
      featured_albums: kmaStore.data.releases
        .filter((r) => r.editorial_status === "published")
        .slice(0, 6)
        .map((r) => serializePublicRelease(r, user)),
      curated_playlists: playlists,
      labels: [],
      facets: buildFacets(published),
      discovery_sections: { genres: { title: "", items: [] }, moods: { title: "", items: [] } },
      active_filters: { ...(q ? { q } : {}), ...(genre ? { genre } : {}), ...(mood ? { mood } : {}) },
      meta: { total_count: filtered.length, current_page: 1, total_pages: 1 },
    })
  })

  app.get("/dj-sets.json", (_req, res) => {
    res.json({
      tracks: [],
      highlighted_playlist: null,
      artists: [],
      featured_albums: [],
      curated_playlists: [],
      labels: [],
      facets: buildFacets([]),
      discovery_sections: { genres: { title: "", items: [] }, moods: { title: "", items: [] } },
      active_filters: {},
      meta: { total_count: 0, current_page: 1, total_pages: 1 },
    })
  })

  app.get("/tracks/:slug.json", (req, res) => {
    const user = getSessionUser(req)
    const slug = String(req.params.slug || "")
    const track = kmaStore.data.tracks.find(
      (t) => (t.slug === slug || t.id === slug) && t.editorial_status === "published"
    )
    if (!track) {
      res.status(404).json({ error: "Published track not found." })
      return
    }
    const stories = kmaStore.data.stories
      .filter((s) => s.published_at && s.linked_track_ids.includes(track.id))
      .map(serializePublicStory)
    res.json({
      track: {
        ...serializePublicTrack(track, user),
        stories,
      },
    })
  })

  app.get("/tracks/:slug/appears_on.json", (req, res) => {
    const user = getSessionUser(req)
    const slug = String(req.params.slug || "")
    const track = kmaStore.data.tracks.find(
      (t) => (t.slug === slug || t.id === slug) && t.editorial_status === "published"
    )
    if (!track) {
      res.json({ playlists: [] })
      return
    }
    const playlists = kmaStore.data.editorial_playlists
      .filter((p) => p.published_at && p.track_ids.includes(track.id))
      .map((p) => serializePublicPlaylist(p, user))
    res.json({ playlists })
  })

  app.get("/playlists.json", (req, res) => {
    const user = getSessionUser(req)
    const playlists = kmaStore.data.editorial_playlists
      .filter((p) => p.published_at !== null)
      .map((p) => serializePublicPlaylist(p, user))
    res.json({
      collection: playlists,
      metadata: {
        current_page: 1,
        next_page: null,
        total_pages: 1,
        total_count: playlists.length,
      },
    })
  })

  app.get("/playlists/:slug.json", (req, res) => {
    const user = getSessionUser(req)
    const slug = String(req.params.slug || "")
    const pl = kmaStore.data.editorial_playlists.find(
      (p) => (p.slug === slug || p.id === slug) && p.published_at !== null
    )
    if (!pl) {
      res.status(404).json({ error: "Playlist not found." })
      return
    }
    res.json({ playlist: serializePublicPlaylist(pl, user) })
  })

  app.get("/albums.json", (req, res) => {
    const user = getSessionUser(req)
    const releases = kmaStore.data.releases
      .filter((r) => r.editorial_status === "published")
      .map((r) => serializePublicRelease(r, user))
    res.json({
      collection: releases,
      metadata: {
        current_page: 1,
        next_page: null,
        prev_page: null,
        total_pages: 1,
        total_count: releases.length,
      },
      seo: {
        title: `Releases — ${APP_NAME}`,
        description: "Published releases and archival reissues curated on Kulture Media Africa.",
      },
    })
  })

  app.get("/albums/:slug.json", (req, res) => {
    const user = getSessionUser(req)
    const slug = String(req.params.slug || "")
    const rel = kmaStore.data.releases.find(
      (r) => (r.slug === slug || r.id === slug) && r.editorial_status === "published"
    )
    if (!rel) {
      res.status(404).json({ error: "Published release not found." })
      return
    }
    res.json({ album: serializePublicRelease(rel, user), release: serializePublicRelease(rel, user) })
  })

  app.get("/stories.json", (req, res) => {
    const artistSlug = typeof req.query.artist === "string" ? req.query.artist.trim() : ""
    const storyType = typeof req.query.type === "string" ? req.query.type.trim() : ""
    let list = kmaStore.data.stories.filter((s) => s.published_at !== null)
    if (storyType) list = list.filter((s) => s.story_type === storyType)
    if (artistSlug) {
      const artist = kmaStore.data.artist_profiles.find((a) => a.slug === artistSlug)
      list = artist ? list.filter((s) => s.linked_artist_ids.includes(artist.id)) : []
    }
    list.sort((a, b) => (b.published_at || "").localeCompare(a.published_at || ""))
    res.json({ stories: list.map(serializePublicStory) })
  })

  app.get("/stories/:slug.json", (req, res) => {
    const slug = String(req.params.slug || "")
    const story = kmaStore.data.stories.find(
      (s) => (s.slug === slug || s.id === slug) && s.published_at !== null
    )
    if (!story) {
      res.status(404).json({ error: "Story not found." })
      return
    }
    res.json({ story: serializePublicStory(story) })
  })

  function handlePublicSearch(req: Request, res: Response) {
    const user = getSessionUser(req)
    const query = String(req.body?.q || req.query?.q || "").trim().toLowerCase()
    if (!query) {
      res.json({ users: [], playlists: [], tracks: [], stories: [] })
      return
    }
    const tracks = kmaStore.data.tracks
      .filter((t) => t.editorial_status === "published")
      .filter((t) => {
        const names = getTrackArtists(t)
          .map((a) => a.display_name)
          .join(" ")
        return `${t.title} ${t.description} ${t.genre} ${names}`.toLowerCase().includes(query)
      })
      .map((t) => serializePublicTrack(t, user))

    const users = kmaStore.data.artist_profiles
      .filter((a) => a.published_at !== null)
      .filter((a) =>
        `${a.display_name} ${a.biography} ${a.country} ${a.region} ${a.place_of_origin}`
          .toLowerCase()
          .includes(query)
      )
      .map(serializePublicArtist)

    const playlists = kmaStore.data.editorial_playlists
      .filter((p) => p.published_at !== null)
      .filter((p) => `${p.title} ${p.description}`.toLowerCase().includes(query))
      .map((p) => serializePublicPlaylist(p, user))

    const stories = kmaStore.data.stories
      .filter((s) => s.published_at !== null)
      .filter((s) => `${s.title} ${s.subtitle} ${s.body}`.toLowerCase().includes(query))
      .map(serializePublicStory)

    res.json({ tracks, users, playlists, stories })
  }

  app.post("/search", handlePublicSearch)
  app.get("/search.json", handlePublicSearch)

  // ── Public KMA Artist Catalogue (Verified Published Records Only) ──────────
  app.get("/catalogue/artists.json", (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : ""
    const tier = typeof req.query.tier === "string" ? req.query.tier.trim().toLowerCase() : ""
    const lifeStatus = typeof req.query.life_status === "string" ? req.query.life_status.trim().toLowerCase() : ""
    const country = typeof req.query.country === "string" ? req.query.country.trim().toLowerCase() : ""

    let list = kmaStore.data.artist_profiles.filter((a) => a.published_at !== null)
    if (tier) list = list.filter((a) => a.catalogue_tier.toLowerCase() === tier)
    if (lifeStatus) list = list.filter((a) => a.life_status.toLowerCase() === lifeStatus)
    if (country) list = list.filter((a) => a.country.toLowerCase() === country)
    if (q) {
      list = list.filter((a) =>
        `${a.display_name} ${a.biography} ${a.country} ${a.region} ${a.place_of_origin}`
          .toLowerCase()
          .includes(q)
      )
    }

    res.json({
      artists: list.map(serializePublicArtist),
      persistence: kmaStore.persistenceMode,
    })
  })

  app.get("/artists.json", (_req, res) => {
    const list = kmaStore.data.artist_profiles
      .filter((a) => a.published_at !== null)
      .map(serializePublicArtist)
    res.json({
      collection: list,
      metadata: {
        current_page: 1,
        next_page: null,
        total_pages: 1,
        total_count: list.length,
      },
    })
  })

  app.get("/artists/:slug.json", (req, res) => {
    const slug = String(req.params.slug || "").trim()
    const profile = kmaStore.data.artist_profiles.find(
      (a) => (a.slug === slug || a.id === slug) && a.published_at !== null
    )
    if (!profile) {
      res.status(404).json({ error: "This artist profile could not be found." })
      return
    }

    const user = getSessionUser(req)
    const linkedTracks = kmaStore.data.tracks
      .filter(
        (t) =>
          t.editorial_status === "published" &&
          t.artist_credits.some((c) => c.artist_profile_id === profile.id)
      )
      .map((t) => {
        const credit = t.artist_credits.find((c) => c.artist_profile_id === profile.id)
        const serialized = serializePublicTrack(t, user)
        return {
          ...serialized,
          role: credit?.role || "primary",
        }
      })

    const releases = kmaStore.data.releases
      .filter((r) => r.editorial_status === "published" && r.primary_artist_id === profile.id)
      .map((r) => serializePublicRelease(r, user))

    const stories = kmaStore.data.stories
      .filter((s) => s.published_at !== null && s.linked_artist_ids.includes(profile.id))
      .map(serializePublicStory)

    const collaboratorIds = new Set<string>()
    for (const t of kmaStore.data.tracks.filter(
      (tr) =>
        tr.editorial_status === "published" &&
        tr.artist_credits.some((c) => c.artist_profile_id === profile.id)
    )) {
      for (const c of t.artist_credits) {
        if (c.artist_profile_id !== profile.id) collaboratorIds.add(c.artist_profile_id)
      }
    }
    const collaborators = Array.from(collaboratorIds)
      .map((id) => kmaStore.data.artist_profiles.find((a) => a.id === id && a.published_at))
      .filter((a): a is DbArtistProfile => Boolean(a))
      .map((a) => ({ id: a.id, slug: a.slug, display_name: a.display_name, portrait_url: a.portrait_url }))

    res.json({
      artist: serializePublicArtist(profile),
      tracks: linkedTracks,
      releases,
      stories,
      collaborators,
    })
  })

  // ── Public Archival Submissions (Write-only PII; Zero Upload/Publish Rights) ─
  app.post("/artist-applications", (req, res) => {
    const user = getSessionUser(req)
    const body = (req.body?.artist_application || req.body || {}) as Record<string, unknown>
    const artist_name = String(body.artist_name || "").trim()
    const contact_name = String(body.contact_name || "").trim()
    const email = String(body.email || "").trim()
    const country = String(body.country || "").trim()
    const biography = String(body.biography || "").trim()
    const rights_declaration_text = String(
      body.rights_declaration || body.rights_declaration_text || ""
    ).trim()
    const music_links = Array.isArray(body.music_links)
      ? body.music_links.map((item) => String(item).trim()).filter(Boolean)
      : []

    const errors: Record<string, string[]> = {}
    if (!artist_name) errors.artist_name = ["Artist or project name is required."]
    if (!contact_name) errors.contact_name = ["Contact name is required."]
    if (!email || !email.includes("@")) errors.email = ["A valid email address is required."]
    if (!country) errors.country = ["Country is required."]
    if (!biography) errors.biography = ["Artist biography is required."]
    if (!rights_declaration_text) errors.rights_declaration = ["Rights declaration is required."]
    if (music_links.length === 0) errors.music_links = ["Provide at least one music link."]
    if (Object.keys(errors).length > 0) {
      res.status(422).json({ errors })
      return
    }

    const record = {
      id: createId(),
      applicant_user_id: user?.id ?? null,
      artist_name,
      contact_name,
      email,
      country,
      biography,
      music_links,
      rights_declaration_text,
      rights_confirmed: Boolean(rights_declaration_text),
      status: "submitted" as const,
      review_notes: "",
      reviewed_by: null,
      reviewed_at: null,
      artist_profile_id: null,
      submitted_at: new Date().toISOString(),
    }
    kmaStore.data.artist_applications.unshift(record)
    kmaStore.logAudit({
      actorUserId: user?.id ?? null,
      actorEmail: email,
      action: "artist_application.submitted",
      entityType: "artist_application",
      entityId: record.id,
      metadata: { artist_name, country },
    })
    res.status(201).json({
      application: { id: record.id, artist_name: record.artist_name, status: record.status, submitted_at: record.submitted_at },
      message:
        "Your application has been recorded for KMA editorial review. Submitting an application does not grant music upload or publishing privileges.",
    })
  })

  app.post("/legacy-artist-claims", (req, res) => {
    const user = getSessionUser(req)
    const artist_slug = String(req.body?.artist_slug || "").trim()
    const claim = (req.body?.claim || {}) as Record<string, unknown>
    const claimant_name = String(claim.claimant_name || "").trim()
    const email = String(claim.email || "").trim()
    const relationship = String(claim.relationship || "").trim()
    const authority_statement = String(claim.authority_statement || "").trim()

    const errors: Record<string, string[]> = {}
    if (!artist_slug) errors.artist_slug = ["Artist profile is required."]
    if (!claimant_name) errors.claimant_name = ["Your full name is required."]
    if (!email || !email.includes("@")) errors.email = ["A valid email address is required."]
    if (!relationship) errors.relationship = ["Relationship to the artist is required."]
    if (!authority_statement) errors.authority_statement = ["Authority statement is required."]
    if (Object.keys(errors).length > 0) {
      res.status(422).json({ errors })
      return
    }

    const profile = kmaStore.data.artist_profiles.find((a) => a.slug === artist_slug) || null
    const record = {
      id: createId(),
      artist_profile_id: profile?.id || null,
      artist_slug,
      claimant_user_id: user?.id ?? null,
      claimant_name,
      email,
      relationship,
      authority_statement,
      evidence_refs: [],
      status: "pending" as const,
      review_notes: "",
      reviewed_by: null,
      reviewed_at: null,
      submitted_at: new Date().toISOString(),
    }
    kmaStore.data.legacy_artist_claims.unshift(record)
    kmaStore.logAudit({
      actorUserId: user?.id ?? null,
      actorEmail: email,
      action: "legacy_claim.submitted",
      entityType: "legacy_claim",
      entityId: record.id,
      metadata: { artist_slug, relationship },
    })
    res.status(201).json({
      claim: { id: record.id, status: record.status, submitted_at: record.submitted_at },
      message:
        "Your profile claim has been recorded for KMA verification. Claims do not automatically transfer rights or grant publishing access.",
    })
  })

  app.post("/legacy-contributions", (req, res) => {
    const artist_slug = String(req.body?.artist_slug || "").trim()
    const contrib = (req.body?.contribution || req.body || {}) as Record<string, unknown>
    const contributor_name = String(contrib.contributor_name || "").trim()
    const email = String(contrib.email || "").trim()
    const contribution_type = String(contrib.contribution_type || "correction") as
      | "correction"
      | "memory"
      | "source"
      | "photograph_lead"
      | "discography"
    const content = String(contrib.content || "").trim()
    const source_reference = String(contrib.source_reference || "").trim()

    if (!artist_slug || !contributor_name || !content) {
      res.status(422).json({ error: "Artist, your name, and contribution details are required." })
      return
    }
    const profile = kmaStore.data.artist_profiles.find((a) => a.slug === artist_slug) || null
    const record = {
      id: createId(),
      artist_profile_id: profile?.id || null,
      artist_slug,
      contributor_name,
      email,
      contribution_type,
      content,
      source_reference,
      status: "pending" as const,
      review_notes: "",
      reviewed_by: null,
      reviewed_at: null,
      submitted_at: new Date().toISOString(),
    }
    kmaStore.data.legacy_contributions.unshift(record)
    kmaStore.save()
    res.status(201).json({
      contribution: { id: record.id, status: record.status },
      message: "Thank you. Your contribution has been queued for editorial review before publication.",
    })
  })

  // ── Artist Workspace (Documentation & Review Status Only — No Uploads) ─────
  app.get("/artist-workspace.json", requireAuth, (req, res) => {
    const user = getRequestUser(req)!
    const managerLinks = kmaStore.data.artist_profile_managers.filter((m) => m.user_id === user.id)
    const profiles = managerLinks
      .map((link) => {
        const profile = kmaStore.data.artist_profiles.find((a) => a.id === link.artist_profile_id)
        if (!profile) return null
        const tracks = kmaStore.data.tracks
          .filter((t) => t.artist_credits.some((c) => c.artist_profile_id === profile.id))
          .map((t) => ({
            id: t.id,
            title: t.title,
            editorial_status: t.editorial_status,
            rights_status: t.rights_status,
            publicly_available: t.editorial_status === "published" && t.rights_status === "cleared",
          }))
        const edits = kmaStore.data.artist_profile_edit_requests
          .filter((e) => e.artist_profile_id === profile.id || e.artist_slug === profile.slug)
          .map((e) => ({ id: e.id.slice(0, 8), status: e.status, review_notes: e.review_notes }))
        return {
          id: profile.id,
          slug: profile.slug,
          display_name: profile.display_name,
          biography: profile.biography,
          country: profile.country,
          region: profile.region,
          catalogue_tier: profile.catalogue_tier,
          life_status: profile.life_status,
          permission_level: link.permission_level,
          verified: Boolean(link.verified_at),
          can_manage_catalogue: false,
          public_url: `/artists/${profile.slug}`,
          tracks,
          edit_requests: edits,
        }
      })
      .filter((p): p is NonNullable<typeof p> => p !== null)

    const userApps = kmaStore.data.artist_applications
      .filter(
        (a) =>
          a.applicant_user_id === user.id || a.email.toLowerCase() === user.email.toLowerCase()
      )
      .map((a) => ({
        id: a.id,
        artist_name: a.artist_name,
        status: a.status,
        submitted_at: a.submitted_at,
        review_notes: a.review_notes,
        profile: a.artist_profile_id
          ? (() => {
              const p = kmaStore.data.artist_profiles.find((x) => x.id === a.artist_profile_id)
              return p ? { slug: p.slug, display_name: p.display_name } : null
            })()
          : null,
      }))

    res.json({ profiles, applications: userApps })
  })

  app.post("/artist-profiles/:slug/edits", requireAuth, (req, res) => {
    const user = getRequestUser(req)!
    const slug = String(req.params.slug || "")
    const profile = kmaStore.data.artist_profiles.find((a) => a.slug === slug) || null
    const isManager =
      profile &&
      kmaStore.data.artist_profile_managers.some(
        (m) => m.artist_profile_id === profile.id && m.user_id === user.id
      )
    if (!isManager && !isEditorialRole(user.role)) {
      res.status(403).json({ error: "You are not authorised to propose edits for this artist profile." })
      return
    }
    const payload = (req.body?.artist_profile_edit || {}) as Record<string, unknown>
    const edit = {
      id: createId(),
      artist_slug: slug,
      artist_profile_id: profile?.id || null,
      user_id: user.id,
      proposed_fields: payload,
      source_notes: String(req.body?.source_notes || "").trim(),
      status: "pending_review" as const,
      review_notes: "",
      reviewed_by: null,
      reviewed_at: null,
      submitted_at: new Date().toISOString(),
    }
    kmaStore.data.artist_profile_edit_requests.unshift(edit)
    kmaStore.logAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      action: "profile_edit.submitted",
      entityType: "profile_edit",
      entityId: edit.id,
      metadata: { artist_slug: slug },
    })
    res.status(201).json({
      edit_request: edit,
      message: "Proposed profile changes have been submitted for KMA editorial review.",
    })
  })

  // ── PRIVATE EDITORIAL ADMIN API (Strictly Gated by requireEditorial) ───────
  app.get("/api/admin/overview", requireEditorial, async (req, res) => {
    const actor = getRequestUser(req)!
    const d = kmaStore.data
    const providerStatus = await musicProvider.getStatus()
    const statusCounts: Record<TrackEditorialStatus, number> = {
      imported: 0,
      organised: 0,
      under_review: 0,
      approved: 0,
      published: 0,
      unpublished: 0,
      restricted: 0,
    }
    for (const t of d.tracks) {
      statusCounts[t.editorial_status] = (statusCounts[t.editorial_status] || 0) + 1
    }

    res.json({
      persistence: kmaStore.persistenceMode,
      music_provider: providerStatus,
      default_audius_handle: process.env.KMA_AUDIUS_HANDLE || "",
      counts: {
        provider_imports: d.provider_imports.length,
        duplicates: d.provider_imports.filter((i) => i.import_status === "duplicate").length,
        failed_imports: d.provider_imports.filter((i) => i.last_sync_status === "failed").length,
        unavailable_imports: d.provider_imports.filter(
          (i) => i.provider_availability === "unavailable" || i.provider_availability === "deleted"
        ).length,
        provider_references: d.provider_track_references.length,
        tracks_total: d.tracks.length,
        tracks_by_status: statusCounts,
        artists_total: d.artist_profiles.length,
        artists_published: d.artist_profiles.filter((a) => a.published_at).length,
        legacy_artists: d.artist_profiles.filter((a) => a.life_status === "deceased").length,
        releases_total: d.releases.length,
        playlists_total: d.editorial_playlists.length,
        stories_total: d.stories.length,
        pending_applications: d.artist_applications.filter((a) => a.status === "submitted" || a.status === "in_review").length,
        pending_claims: d.legacy_artist_claims.filter((c) => c.status === "pending" || c.status === "under_verification").length,
        pending_edits: d.artist_profile_edit_requests.filter((e) => e.status === "pending_review").length,
        pending_contributions: d.legacy_contributions.filter((c) => c.status === "pending" || c.status === "under_review").length,
        editorial_reviews_total: d.editorial_reviews.length,
      },
      analytics: {
        kma_play_starts: d.kma_listening_events.filter((e) => e.event_type === "play_start").length,
        kma_play_30s: d.kma_listening_events.filter((e) => e.event_type === "play_30s").length,
        kma_play_completes: d.kma_listening_events.filter((e) => e.event_type === "play_complete").length,
        kma_total_likes: d.user_likes.length,
        audius_reported_play_snapshot_total: d.provider_imports.reduce(
          (sum, imp) => sum + (imp.provider_play_count || 0),
          0
        ),
        note: "Audius-reported play counts are external snapshots and are never combined with KMA-originated listening events.",
      },
      recent_audit: isAdminRole(actor.role) ? d.audit_records.slice(0, 15) : [],
    })
  })

  // Audius Discover (Preview only — does NOT write to database or publish)
  app.post("/api/admin/audius/discover", requireEditorial, async (req, res) => {
    const mode = String(req.body?.mode || "search")
    const query = String(req.body?.query || process.env.KMA_AUDIUS_HANDLE || "").trim()
    const limit = Math.min(Math.max(Number(req.body?.limit || 20), 1), MAX_BATCH_SIZE)
    const offset = Math.max(0, Math.floor(Number(req.body?.offset || 0)))
    const genre = typeof req.body?.genre === "string" ? req.body.genre.trim() : undefined

    if (mode !== "trending" && !query) {
      res.status(400).json({ error: "Enter an Audius handle, search term, or track ID." })
      return
    }

    try {
      let fetchedTracks: KmaTrack[] = []
      let sourceLabel = query || "Audius Trending"
      let hasMore = false

      if (mode === "trending") {
        fetchedTracks = await musicProvider.getTrendingTracks({ genre, limit, offset, bypassCache: Boolean(req.body?.bypass_cache) })
        sourceLabel = genre ? `Audius Trending (${genre})` : "Audius Trending"
        hasMore = fetchedTracks.length === limit
      } else if (mode === "track_id") {
        const track = await musicProvider.getTrackById(query, { bypassCache: true })
        if (track) fetchedTracks = [track]
      } else if (mode === "search") {
        fetchedTracks = await musicProvider.searchTracks(query, limit, { offset, bypassCache: Boolean(req.body?.bypass_cache) })
        hasMore = fetchedTracks.length === limit
      } else {
        const result = await musicProvider.getArtistAllTracks(query, limit, { offset, bypassCache: Boolean(req.body?.bypass_cache) })
        if (!result) {
          res.status(404).json({ error: `Audius handle "${query}" was not found.` })
          return
        }
        fetchedTracks = result.tracks
        sourceLabel = `@${result.artist.handle}`
        hasMore = result.hasMore
      }

      const items = fetchedTracks.map(annotateDiscoveryTrack)
      res.json({
        source: sourceLabel,
        mode,
        limit,
        offset,
        has_more: hasMore,
        next_offset: hasMore ? offset + items.length : null,
        items,
      })
    } catch (err) {
      res.status(providerErrorHttpStatus(err)).json({
        error: err instanceof Error ? err.message : "Failed to discover tracks from Audius.",
        error_kind: err instanceof ProviderError ? err.kind : "network_error",
        retryable: err instanceof ProviderError ? err.retryable : true,
      })
    }
  })

  // Audius Import (Fetch → Store raw snapshot + duplicate detection; NEVER auto-publishes)
  app.post("/api/admin/audius/fetch", requireEditorial, async (req, res) => {
    const actor = getRequestUser(req)!
    const mode = String(req.body?.mode || "handle")
    const query = String(req.body?.query || process.env.KMA_AUDIUS_HANDLE || "").trim()
    const limit = Math.min(Math.max(Number(req.body?.limit || 30), 1), 150)
    const offset = Math.max(0, Math.floor(Number(req.body?.offset || 0)))
    const bypassCache = Boolean(req.body?.bypass_cache)

    if (mode !== "trending" && !query) {
      res.status(400).json({ error: "Enter an Audius handle, search term, or track ID." })
      return
    }

    try {
      let fetchedTracks: KmaTrack[] = []
      let sourceLabel = query || "Audius Trending"
      let hasMore = false

      if (mode === "trending") {
        fetchedTracks = await musicProvider.getTrendingTracks({
          limit: Math.min(limit, MAX_BATCH_SIZE),
          offset,
          bypassCache,
        })
        sourceLabel = "Audius Trending"
        hasMore = fetchedTracks.length === Math.min(limit, MAX_BATCH_SIZE)
      } else if (mode === "track_id") {
        const track = await musicProvider.getTrackById(query, { bypassCache: true })
        if (track) fetchedTracks = [track]
      } else if (mode === "search") {
        fetchedTracks = await musicProvider.searchTracks(query, Math.min(limit, MAX_BATCH_SIZE), {
          offset,
          bypassCache,
        })
        hasMore = fetchedTracks.length === Math.min(limit, MAX_BATCH_SIZE)
      } else {
        const result = await musicProvider.getArtistAllTracks(query, limit, { offset, bypassCache })
        if (!result) {
          res.status(404).json({ error: `Audius handle "${query}" was not found.` })
          return
        }
        fetchedTracks = result.tracks
        sourceLabel = `@${result.artist.handle}`
        hasMore = result.hasMore
      }

      const summary = { fetched: fetchedTracks.length, created: 0, updated: 0, duplicates: 0, has_more: hasMore }
      const items: DbProviderImport[] = []
      for (const track of fetchedTracks) {
        const outcome = storeProviderTrackSnapshot(track, actor.id)
        if (outcome.created) summary.created += 1
        else summary.updated += 1
        if (outcome.duplicates.length > 0) summary.duplicates += 1
        items.push(outcome.importRecord)
      }

      kmaStore.logAudit({
        actorUserId: actor.id,
        actorEmail: actor.email,
        action: "audius.import_fetched",
        entityType: "provider_import",
        entityId: sourceLabel,
        metadata: { mode, query, offset, ...summary },
      })

      res.json({
        source: sourceLabel,
        summary,
        imports: items,
      })
    } catch (err) {
      kmaStore.logAudit({
        actorUserId: actor.id,
        actorEmail: actor.email,
        action: "audius.import_failed",
        entityType: "provider_import",
        entityId: query || mode,
        metadata: {
          mode,
          query,
          error_kind: err instanceof ProviderError ? err.kind : "network_error",
          error: err instanceof Error ? err.message : "Failed to fetch tracks from Audius.",
        },
      })
      res.status(providerErrorHttpStatus(err)).json({
        error: err instanceof Error ? err.message : "Failed to fetch tracks from Audius.",
        error_kind: err instanceof ProviderError ? err.kind : "network_error",
        retryable: err instanceof ProviderError ? err.retryable : true,
      })
    }
  })

  // Audius Batch Import (bounded, re-fetches authoritative snapshots from Audius, idempotent, NEVER auto-publishes)
  app.post("/api/admin/audius/import-batch", requireEditorial, async (req, res) => {
    const actor = getRequestUser(req)!
    const rawIds: unknown[] = Array.isArray(req.body?.track_ids) ? req.body.track_ids : []
    const trackIds = Array.from(
      new Set(rawIds.map((id) => String(id || "").trim()).filter(Boolean))
    ).slice(0, MAX_BATCH_SIZE)

    if (trackIds.length === 0) {
      res.status(400).json({ error: "Select at least one Audius track ID to import." })
      return
    }

    const summary = { requested: trackIds.length, created: 0, updated: 0, duplicates: 0, failed: 0 }
    const results: Array<{
      external_track_id: string
      status: "created" | "updated" | "duplicate" | "failed"
      import_record?: DbProviderImport
      error_code?: string
      error_message?: string
    }> = []

    for (const trackId of trackIds) {
      try {
        const fetched = await musicProvider.getTrackById(trackId, { bypassCache: true })
        if (!fetched) {
          summary.failed += 1
          results.push({
            external_track_id: trackId,
            status: "failed",
            error_code: "not_found",
            error_message: `Track ID "${trackId}" was not found on Audius.`,
          })
          continue
        }
        const stored = storeProviderTrackSnapshot(fetched, actor.id)
        if (stored.created) {
          summary.created += 1
          if (stored.duplicates.length > 0) summary.duplicates += 1
          results.push({
            external_track_id: trackId,
            status: stored.duplicates.length > 0 ? "duplicate" : "created",
            import_record: stored.importRecord,
          })
        } else {
          summary.updated += 1
          results.push({
            external_track_id: trackId,
            status: "updated",
            import_record: stored.importRecord,
          })
        }
      } catch (err) {
        summary.failed += 1
        results.push({
          external_track_id: trackId,
          status: "failed",
          error_code: err instanceof ProviderError ? err.kind : "network_error",
          error_message: err instanceof Error ? err.message : "Failed to import track from Audius.",
        })
      }
    }

    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "audius.batch_imported",
      entityType: "provider_import",
      entityId: `batch:${trackIds.length}`,
      metadata: { ...summary, track_ids: trackIds },
    })

    res.json({ summary, results })
  })

  // Controlled Reconciliation (never overwrites KMA editorial fields, never deletes KMA records)
  app.post("/api/admin/audius/reconcile", requireEditorial, async (req, res) => {
    const actor = getRequestUser(req)!
    const requestedIds: string[] = Array.isArray(req.body?.import_ids)
      ? Array.from(new Set(req.body.import_ids.map((id: unknown) => String(id || "").trim()).filter(Boolean)))
      : []
    const targets = (
      requestedIds.length > 0
        ? kmaStore.data.provider_imports.filter((imp) => requestedIds.includes(imp.id))
        : kmaStore.data.provider_imports
    ).slice(0, MAX_BATCH_SIZE)

    if (targets.length === 0) {
      res.json({
        summary: { checked: 0, unchanged: 0, updated: 0, unavailable: 0, deleted: 0, reappeared: 0, failed: 0, review_flagged: 0 },
        results: [],
      })
      return
    }

    const summary = {
      checked: targets.length,
      unchanged: 0,
      updated: 0,
      unavailable: 0,
      deleted: 0,
      reappeared: 0,
      failed: 0,
      review_flagged: 0,
    }
    const results = []
    for (const imp of targets) {
      const outcome = await reconcileSingleImport(imp, actor)
      summary[outcome.outcome] += 1
      if (outcome.requires_editorial_review) summary.review_flagged += 1
      results.push(outcome)
    }

    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "reconciliation.run_completed",
      entityType: "provider_import",
      entityId: `reconcile:${targets.length}`,
      metadata: summary,
    })

    res.json({ summary, results })
  })

  app.get("/api/admin/imports", requireEditorial, (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : ""
    const availability = typeof req.query.availability === "string" ? req.query.availability : ""
    const syncStatus = typeof req.query.sync_status === "string" ? req.query.sync_status : ""
    let list = kmaStore.data.provider_imports
    if (status) list = list.filter((imp) => imp.import_status === status)
    if (availability) list = list.filter((imp) => (imp.provider_availability || "available") === availability)
    if (syncStatus) list = list.filter((imp) => (imp.last_sync_status || "ok") === syncStatus)
    res.json({ imports: list })
  })

  app.post("/api/admin/imports/:id/retry", requireEditorial, async (req, res) => {
    const actor = getRequestUser(req)!
    const imp = kmaStore.data.provider_imports.find((i) => i.id === req.params.id)
    if (!imp) {
      res.status(404).json({ error: "Import record not found." })
      return
    }
    const result = await reconcileSingleImport(imp, actor)
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "provider_import.retried",
      entityType: "provider_import",
      entityId: imp.id,
      metadata: {
        external_track_id: imp.external_track_id,
        outcome: result.outcome,
        error_code: result.error_code || null,
      },
    })
    res.json({ result, import_record: imp })
  })

  app.get("/api/admin/import-history", requireEditorial, (_req, res) => {
    const runs = kmaStore.data.audit_records
      .filter(
        (r) =>
          r.action.startsWith("audius.") ||
          r.action.startsWith("provider_import.") ||
          r.action.startsWith("reconciliation.")
      )
      .slice(0, 60)
    const failures = kmaStore.data.provider_imports.filter(
      (i) =>
        i.last_sync_status === "failed" ||
        i.provider_availability === "unavailable" ||
        i.provider_availability === "deleted" ||
        i.provider_availability === "sync_failed"
    )
    const references = listEnrichedProviderReferences()
    res.json({ runs, failures, references })
  })

  app.get("/api/admin/provider-references", requireEditorial, (_req, res) => {
    res.json({ references: listEnrichedProviderReferences() })
  })

  // Admin-only preview stream for imported tracks before publication
  app.get("/api/admin/imports/:id/stream", requireEditorial, async (req, res) => {
    const imp = kmaStore.data.provider_imports.find((i) => i.id === req.params.id)
    if (!imp) {
      res.status(404).json({ error: "Import record not found." })
      return
    }
    await proxyStream(req, res, imp.external_track_id)
  })

  app.post("/api/admin/imports/:id/ignore", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const imp = kmaStore.data.provider_imports.find((i) => i.id === req.params.id)
    if (!imp) {
      res.status(404).json({ error: "Import record not found." })
      return
    }
    imp.import_status = "ignored"
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "provider_import.ignored",
      entityType: "provider_import",
      entityId: imp.id,
      metadata: { title: imp.title },
    })
    res.json({ import_record: imp })
  })

  app.post("/api/admin/imports/:id/organise", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const imp = kmaStore.data.provider_imports.find((i) => i.id === req.params.id)
    if (!imp) {
      res.status(404).json({ error: "Import record not found." })
      return
    }
    if (imp.linked_track_id) {
      const existing = kmaStore.data.tracks.find((t) => t.id === imp.linked_track_id)
      if (existing) {
        res.json({ track: existing, already_linked: true })
        return
      }
    }

    const title = String(req.body?.title || imp.title).trim()
    let artistCredits: DbTrack["artist_credits"] = []
    if (Array.isArray(req.body?.artist_credits)) {
      artistCredits = req.body.artist_credits
        .filter((c: any) => c && c.artist_profile_id)
        .map((c: any, idx: number) => ({
          artist_profile_id: String(c.artist_profile_id),
          role: String(c.role || "primary"),
          credit_notes: String(c.credit_notes || ""),
          position: typeof c.position === "number" ? c.position : idx,
        }))
    } else if (req.body?.artist_profile_id) {
      artistCredits = [
        { artist_profile_id: String(req.body.artist_profile_id), role: "primary", credit_notes: "", position: 0 },
      ]
    }

    let matchedArtistReason: string | null = null
    if (artistCredits.length === 0 && req.body?.auto_match_artist !== false) {
      const autoMatch = findMatchingArtistProfile(
        {
          provider: imp.provider,
          externalArtistId: imp.external_artist_id,
          name: imp.external_artist_name,
          handle: imp.external_artist_handle,
        },
        kmaStore.data.artist_profiles
      )
      if (autoMatch) {
        matchedArtistReason = autoMatch.matchReason
        artistCredits = [
          { artist_profile_id: autoMatch.profileId, role: "primary", credit_notes: "", position: 0 },
        ]
      }
    }

    const takenSlugs = new Set(kmaStore.data.tracks.map((t) => t.slug))
    const now = new Date().toISOString()

    // Importing/organising NEVER auto-approves or auto-publishes; rights_status starts strictly as 'pending'.
    const track: DbTrack = {
      id: createId(),
      slug: uniqueSlug(title, takenSlugs),
      title,
      description: String(req.body?.description || "").trim(),
      story_context: String(req.body?.story_context || "").trim(),
      release_id: req.body?.release_id ? String(req.body.release_id) : null,
      source_import_id: imp.id,
      genre: String(req.body?.genre || imp.genre || "Uncategorized"),
      mood: imp.mood,
      tags: imp.tags || [],
      isrc_code: imp.isrc,
      iswc_code: imp.iswc,
      duration_seconds: imp.duration_seconds,
      track_number: req.body?.track_number ? Number(req.body.track_number) : null,
      release_year: req.body?.release_year ? Number(req.body.release_year) : null,
      artwork_url: imp.artwork_url,
      external_provider: imp.provider,
      external_track_id: imp.external_track_id,
      external_permalink: imp.permalink,
      artist_credits: artistCredits,
      kma_play_count: 0,
      kma_like_count: 0,
      editorial_status: artistCredits.length > 0 ? "organised" : "imported",
      rights_status: "pending",
      editorial_notes: "",
      published_at: null,
      unpublished_at: null,
      created_at: now,
      updated_at: now,
    }

    kmaStore.data.tracks.unshift(track)
    imp.import_status = "linked"
    imp.linked_track_id = track.id
    const refOutcome = kmaStore.upsertProviderTrackReference({
      trackId: track.id,
      providerSlug: imp.provider,
      externalTrackId: imp.external_track_id,
      externalPermalink: imp.permalink,
      providerImportId: imp.id,
      isPrimary: true,
      verifiedAt: imp.provider_availability === "available" ? now : null,
    })
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "track.created_from_import",
      entityType: "track",
      entityId: track.id,
      metadata: {
        import_id: imp.id,
        external_track_id: imp.external_track_id,
        title: track.title,
        artist_credit_count: artistCredits.length,
        matched_artist_reason: matchedArtistReason,
      },
    })

    res.status(201).json({
      track,
      import_record: imp,
      provider_reference: refOutcome.reference,
      matched_artist_reason: matchedArtistReason,
    })
  })

  // Tracks Management + Rights Declarations + Publish Gate
  app.get("/api/admin/tracks", requireEditorial, (req, res) => {
    const status = typeof req.query.status === "string" ? req.query.status : ""
    let list = kmaStore.data.tracks
    if (status) list = list.filter((t) => t.editorial_status === status)
    const enriched = list.map((t) => {
      const imp = findImportForTrack(t)
      const rights = kmaStore.data.rights_declarations.filter((r) => r.track_id === t.id)
      const artists = getTrackArtists(t)
      const editorialDivergences: string[] = []
      if (imp) {
        if (normalizeComparableText(t.title) !== normalizeComparableText(imp.title)) {
          editorialDivergences.push("title")
        }
        if (imp.genre && normalizeComparableText(t.genre) !== normalizeComparableText(imp.genre)) {
          editorialDivergences.push("genre")
        }
      }
      return {
        ...t,
        artists,
        rights_declarations: rights,
        provider_snapshot: imp
          ? {
              id: imp.id,
              provider: imp.provider,
              external_track_id: imp.external_track_id,
              original_title: imp.title,
              external_genre: imp.genre,
              external_artist_name: imp.external_artist_name,
              external_artist_handle: imp.external_artist_handle,
              license: imp.license,
              copyright_line: imp.copyright_line,
              is_streamable: imp.is_streamable,
              is_stream_gated: imp.is_stream_gated,
              audius_play_count: imp.provider_play_count,
              audius_favorite_count: imp.provider_favorite_count,
              audius_repost_count: imp.provider_repost_count,
              provider_availability: imp.provider_availability || "available",
              last_sync_status: imp.last_sync_status || "ok",
              last_error_code: imp.last_error_code ?? null,
              last_error_message: imp.last_error_message ?? null,
              failed_attempts: imp.failed_attempts ?? 0,
              last_reconciled_at: imp.last_reconciled_at ?? null,
              editorial_divergences: editorialDivergences,
              last_synced_at: imp.last_synced_at,
            }
          : null,
      }
    })
    res.json({ tracks: enriched })
  })

  app.post("/api/admin/tracks", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const title = String(req.body?.title || "").trim()
    if (!title) {
      res.status(400).json({ error: "Track title is required." })
      return
    }
    const takenSlugs = new Set(kmaStore.data.tracks.map((t) => t.slug))
    const now = new Date().toISOString()
    const track: DbTrack = {
      id: createId(),
      slug: uniqueSlug(title, takenSlugs),
      title,
      description: String(req.body?.description || "").trim(),
      story_context: String(req.body?.story_context || "").trim(),
      release_id: req.body?.release_id || null,
      source_import_id: null,
      genre: String(req.body?.genre || "Uncategorized"),
      mood: req.body?.mood || null,
      tags: Array.isArray(req.body?.tags) ? req.body.tags : [],
      isrc_code: req.body?.isrc_code || null,
      iswc_code: req.body?.iswc_code || null,
      duration_seconds: Number(req.body?.duration_seconds || 0),
      track_number: req.body?.track_number ? Number(req.body.track_number) : null,
      release_year: req.body?.release_year ? Number(req.body.release_year) : null,
      artwork_url: req.body?.artwork_url || null,
      external_provider: null,
      external_track_id: null,
      external_permalink: null,
      artist_credits: Array.isArray(req.body?.artist_credits) ? req.body.artist_credits : [],
      kma_play_count: 0,
      kma_like_count: 0,
      editorial_status: "organised",
      rights_status: req.body?.rights_status === "documented_only" ? "documented_only" : "pending",
      editorial_notes: String(req.body?.editorial_notes || "").trim(),
      published_at: null,
      unpublished_at: null,
      created_at: now,
      updated_at: now,
    }
    kmaStore.data.tracks.unshift(track)
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "track.created_manual",
      entityType: "track",
      entityId: track.id,
      metadata: { title: track.title, rights_status: track.rights_status },
    })
    res.status(201).json({ track })
  })

  app.patch("/api/admin/tracks/:id", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const track = kmaStore.data.tracks.find((t) => t.id === req.params.id)
    if (!track) {
      res.status(404).json({ error: "Track not found." })
      return
    }
    const b = req.body || {}
    if (typeof b.title === "string" && b.title.trim()) track.title = b.title.trim()
    if (typeof b.description === "string") track.description = b.description
    if (typeof b.story_context === "string") track.story_context = b.story_context
    if (typeof b.genre === "string") track.genre = b.genre
    if (b.mood !== undefined) track.mood = b.mood ? String(b.mood) : null
    if (Array.isArray(b.tags)) track.tags = b.tags.map((x: unknown) => String(x).trim()).filter(Boolean)
    if (b.release_id !== undefined) track.release_id = b.release_id ? String(b.release_id) : null
    if (b.release_year !== undefined) track.release_year = b.release_year ? Number(b.release_year) : null
    if (b.track_number !== undefined) track.track_number = b.track_number ? Number(b.track_number) : null
    if (typeof b.artwork_url === "string") track.artwork_url = b.artwork_url.trim() || null
    if (typeof b.isrc_code === "string") track.isrc_code = b.isrc_code.trim() || null
    if (typeof b.editorial_notes === "string") track.editorial_notes = b.editorial_notes
    if (Array.isArray(b.artist_credits)) {
      track.artist_credits = b.artist_credits
        .filter((c: any) => c && c.artist_profile_id)
        .map((c: any, idx: number) => ({
          artist_profile_id: String(c.artist_profile_id),
          role: String(c.role || "primary"),
          credit_notes: String(c.credit_notes || ""),
          position: typeof c.position === "number" ? c.position : idx,
        }))
    }
    if (
      b.rights_status &&
      ["pending", "cleared", "restricted", "disputed", "documented_only"].includes(b.rights_status)
    ) {
      track.rights_status = b.rights_status as TrackRightsStatus
    }
    track.updated_at = new Date().toISOString()
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "track.updated",
      entityType: "track",
      entityId: track.id,
      metadata: { title: track.title, fields: Object.keys(b) },
    })
    res.json({ track })
  })

  app.post("/api/admin/tracks/:id/rights", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const track = kmaStore.data.tracks.find((t) => t.id === req.params.id)
    if (!track) {
      res.status(404).json({ error: "Track not found." })
      return
    }
    const rights_holder = String(req.body?.rights_holder || "").trim()
    const permission_scope = String(req.body?.permission_scope || "streaming_only") as
      | "streaming_only"
      | "archive_display"
      | "documented_only"
      | "restricted"
    const ownership_summary = String(req.body?.ownership_summary || "").trim()
    if (!ownership_summary) {
      res.status(422).json({ error: "Ownership/permission summary is required." })
      return
    }
    const now = new Date().toISOString()
    const declaration = {
      id: createId(),
      track_id: track.id,
      release_id: track.release_id,
      rights_holder,
      permission_scope,
      ownership_summary,
      evidence_refs: Array.isArray(req.body?.evidence_refs)
        ? req.body.evidence_refs.map((x: unknown) => String(x).trim()).filter(Boolean)
        : [],
      declared_by: actor.id,
      verified_by: actor.id,
      verified_at: now,
      created_at: now,
    }
    kmaStore.data.rights_declarations.unshift(declaration)
    if (permission_scope === "streaming_only" || permission_scope === "archive_display") {
      track.rights_status = "cleared"
    } else if (permission_scope === "documented_only") {
      track.rights_status = "documented_only"
    } else if (permission_scope === "restricted") {
      track.rights_status = "restricted"
    }
    track.updated_at = now
    const review = kmaStore.recordEditorialReview({
      entityType: "track",
      entityId: track.id,
      reviewerId: actor.id,
      decision: mapStatusToReviewDecision(track.rights_status),
      notes: `Rights declaration (${permission_scope}): ${ownership_summary}`,
    })
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "rights_declaration.recorded",
      entityType: "track",
      entityId: track.id,
      metadata: { permission_scope, rights_status: track.rights_status, rights_holder },
    })
    res.status(201).json({ declaration, track, review })
  })

  app.post("/api/admin/tracks/:id/status", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const track = kmaStore.data.tracks.find((t) => t.id === req.params.id)
    if (!track) {
      res.status(404).json({ error: "Track not found." })
      return
    }
    const nextStatus = String(req.body?.status || "") as TrackEditorialStatus
    const validStatuses: TrackEditorialStatus[] = [
      "imported",
      "organised",
      "under_review",
      "approved",
      "published",
      "unpublished",
      "restricted",
    ]
    if (!validStatuses.includes(nextStatus)) {
      res.status(400).json({ error: "Invalid track editorial status." })
      return
    }
    if (!canTransitionTrackStatus(track.editorial_status, nextStatus)) {
      res.status(422).json({
        error: `Cannot transition track from '${track.editorial_status}' directly to '${nextStatus}'.`,
      })
      return
    }
    if (nextStatus === "published") {
      const hasDeclaration = kmaStore.data.rights_declarations.some((r) => r.track_id === track.id)
      const check = evaluatePublishEligibility({
        editorial_status: track.editorial_status,
        rights_status: track.rights_status,
        has_rights_declaration: hasDeclaration,
        title: track.title,
        primary_artist_count: track.artist_credits.length,
      })
      if (!check.eligible) {
        res.status(422).json({ error: check.reasons.join(" "), reasons: check.reasons })
        return
      }
    }

    const previous = track.editorial_status
    track.editorial_status = nextStatus
    const now = new Date().toISOString()
    if (nextStatus === "published") track.published_at = now
    if (nextStatus === "unpublished" || nextStatus === "restricted") track.unpublished_at = now
    track.updated_at = now
    const review = kmaStore.recordEditorialReview({
      entityType: "track",
      entityId: track.id,
      reviewerId: actor.id,
      decision: mapStatusToReviewDecision(nextStatus),
      notes: String(req.body?.notes || `Track moved from ${previous} to ${nextStatus}.`),
    })
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: `track.status_${nextStatus}`,
      entityType: "track",
      entityId: track.id,
      metadata: { from: previous, to: nextStatus, notes: req.body?.notes || "" },
    })
    res.json({ track, review })
  })

  // Artists & Legacy Archive CRUD
  app.get("/api/admin/artists", requireEditorial, (_req, res) => {
    res.json({ artists: kmaStore.data.artist_profiles })
  })

  app.post("/api/admin/artists", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const b = req.body || {}
    const display_name = String(b.display_name || "").trim()
    if (!display_name) {
      res.status(422).json({ error: "Artist display name is required." })
      return
    }
    const takenSlugs = new Set(kmaStore.data.artist_profiles.map((a) => a.slug))
    const now = new Date().toISOString()
    const artist: DbArtistProfile = {
      id: createId(),
      slug: uniqueSlug(b.slug || display_name, takenSlugs),
      display_name,
      sort_name: String(b.sort_name || display_name),
      aliases: normalizeAliases(b.aliases),
      biography: String(b.biography || ""),
      historical_background: String(b.historical_background || ""),
      musical_contributions: String(b.musical_contributions || ""),
      influences: String(b.influences || ""),
      country: String(b.country || ""),
      region: String(b.region || ""),
      place_of_origin: String(b.place_of_origin || ""),
      active_years: String(b.active_years || ""),
      birth_year: b.birth_year ? Number(b.birth_year) : null,
      death_year: b.death_year ? Number(b.death_year) : null,
      portrait_url: b.portrait_url ? String(b.portrait_url).trim() : null,
      portrait_credit: String(b.portrait_credit || ""),
      cover_url: b.cover_url ? String(b.cover_url).trim() : null,
      life_status: ["living", "deceased", "collective", "unknown"].includes(b.life_status)
        ? b.life_status
        : "living",
      catalogue_tier: ["heritage", "established", "emerging"].includes(b.catalogue_tier)
        ? b.catalogue_tier
        : "emerging",
      claim_status: "unclaimed",
      verification_status: (["verified", "attributed", "uncertain"].includes(b.verification_status)
        ? b.verification_status
        : "uncertain") as VerificationStatus,
      external_provider: b.external_provider || null,
      external_artist_id: b.external_artist_id || null,
      estate_notes: String(b.estate_notes || ""),
      timeline: Array.isArray(b.timeline) ? b.timeline : [],
      archival_media: Array.isArray(b.archival_media) ? b.archival_media : [],
      citations: Array.isArray(b.citations) ? b.citations : [],
      external_links: Array.isArray(b.external_links) ? b.external_links : [],
      published_at: b.publish === true ? now : null,
      created_at: now,
      updated_at: now,
    }
    kmaStore.data.artist_profiles.unshift(artist)
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "artist.created",
      entityType: "artist_profile",
      entityId: artist.id,
      metadata: { display_name: artist.display_name, life_status: artist.life_status, published: Boolean(artist.published_at) },
    })
    res.status(201).json({ artist })
  })

  app.patch("/api/admin/artists/:id", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const artist = kmaStore.data.artist_profiles.find((a) => a.id === req.params.id)
    if (!artist) {
      res.status(404).json({ error: "Artist profile not found." })
      return
    }
    const b = req.body || {}
    const strFields = [
      "display_name",
      "sort_name",
      "biography",
      "historical_background",
      "musical_contributions",
      "influences",
      "country",
      "region",
      "place_of_origin",
      "active_years",
      "portrait_credit",
      "estate_notes",
    ] as const
    for (const f of strFields) {
      if (typeof b[f] === "string") artist[f] = b[f]
    }
    if (b.aliases !== undefined) artist.aliases = normalizeAliases(b.aliases)
    if (b.portrait_url !== undefined) artist.portrait_url = b.portrait_url ? String(b.portrait_url).trim() : null
    if (b.cover_url !== undefined) artist.cover_url = b.cover_url ? String(b.cover_url).trim() : null
    if (b.birth_year !== undefined) artist.birth_year = b.birth_year ? Number(b.birth_year) : null
    if (b.death_year !== undefined) artist.death_year = b.death_year ? Number(b.death_year) : null
    if (["living", "deceased", "collective", "unknown"].includes(b.life_status)) artist.life_status = b.life_status
    if (["heritage", "established", "emerging"].includes(b.catalogue_tier)) artist.catalogue_tier = b.catalogue_tier
    if (["unclaimed", "claim_pending", "claimed", "disputed"].includes(b.claim_status)) artist.claim_status = b.claim_status
    if (["verified", "attributed", "uncertain"].includes(b.verification_status)) artist.verification_status = b.verification_status
    if (Array.isArray(b.timeline)) artist.timeline = b.timeline
    if (Array.isArray(b.archival_media)) artist.archival_media = b.archival_media
    if (Array.isArray(b.citations)) artist.citations = b.citations
    if (Array.isArray(b.external_links)) artist.external_links = b.external_links
    if (b.publish === true && !artist.published_at) artist.published_at = new Date().toISOString()
    if (b.publish === false) artist.published_at = null
    artist.updated_at = new Date().toISOString()
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "artist.updated",
      entityType: "artist_profile",
      entityId: artist.id,
      metadata: { display_name: artist.display_name, published: Boolean(artist.published_at) },
    })
    res.json({ artist })
  })

  // Releases, Playlists & Stories CRUD
  app.get("/api/admin/releases", requireEditorial, (_req, res) => {
    res.json({ releases: kmaStore.data.releases })
  })

  app.post("/api/admin/releases", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const b = req.body || {}
    const title = String(b.title || "").trim()
    if (!title) {
      res.status(422).json({ error: "Release title is required." })
      return
    }
    const takenSlugs = new Set(kmaStore.data.releases.map((r) => r.slug))
    const now = new Date().toISOString()
    const release: DbRelease = {
      id: createId(),
      slug: uniqueSlug(title, takenSlugs),
      title,
      primary_artist_id: b.primary_artist_id || null,
      release_type: ["single", "ep", "album", "archival_reissue", "compilation"].includes(b.release_type)
        ? b.release_type
        : "single",
      release_date: b.release_date || null,
      release_year: b.release_year ? Number(b.release_year) : null,
      label_imprint: String(b.label_imprint || ""),
      upc_code: b.upc_code || null,
      cover_url: b.cover_url || null,
      cover_credit: String(b.cover_credit || ""),
      liner_notes: String(b.liner_notes || ""),
      editorial_status: b.publish === true ? "published" : "organised",
      rights_status: b.rights_status || "pending",
      published_at: b.publish === true ? now : null,
      created_at: now,
      updated_at: now,
    }
    kmaStore.data.releases.unshift(release)
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "release.created",
      entityType: "release",
      entityId: release.id,
      metadata: { title: release.title },
    })
    res.status(201).json({ release })
  })

  app.patch("/api/admin/releases/:id", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const release = kmaStore.data.releases.find((r) => r.id === req.params.id)
    if (!release) {
      res.status(404).json({ error: "Release not found." })
      return
    }
    const b = req.body || {}
    if (typeof b.title === "string" && b.title.trim()) release.title = b.title.trim()
    if (b.primary_artist_id !== undefined) release.primary_artist_id = b.primary_artist_id || null
    if (typeof b.liner_notes === "string") release.liner_notes = b.liner_notes
    if (typeof b.label_imprint === "string") release.label_imprint = b.label_imprint
    if (b.release_year !== undefined) release.release_year = b.release_year ? Number(b.release_year) : null
    if (b.cover_url !== undefined) release.cover_url = b.cover_url || null
    if (typeof b.publish === "boolean") {
      release.editorial_status = b.publish ? "published" : "unpublished"
      release.published_at = b.publish ? new Date().toISOString() : null
    }
    release.updated_at = new Date().toISOString()
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "release.updated",
      entityType: "release",
      entityId: release.id,
      metadata: { title: release.title, status: release.editorial_status },
    })
    res.json({ release })
  })

  app.get("/api/admin/playlists", requireEditorial, (_req, res) => {
    res.json({ playlists: kmaStore.data.editorial_playlists })
  })

  app.post("/api/admin/playlists", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const b = req.body || {}
    const title = String(b.title || "").trim()
    if (!title) {
      res.status(422).json({ error: "Playlist title is required." })
      return
    }
    const takenSlugs = new Set(kmaStore.data.editorial_playlists.map((p) => p.slug))
    const now = new Date().toISOString()
    const playlist: DbPlaylist = {
      id: createId(),
      slug: uniqueSlug(title, takenSlugs),
      title,
      description: String(b.description || ""),
      curator_name: String(b.curator_name || APP_NAME),
      cover_url: b.cover_url || null,
      track_ids: Array.isArray(b.track_ids) ? b.track_ids.map(String) : [],
      published_at: b.publish === true ? now : null,
      created_at: now,
      updated_at: now,
    }
    kmaStore.data.editorial_playlists.unshift(playlist)
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "playlist.created",
      entityType: "editorial_playlist",
      entityId: playlist.id,
      metadata: { title: playlist.title },
    })
    res.status(201).json({ playlist })
  })

  app.patch("/api/admin/playlists/:id", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const pl = kmaStore.data.editorial_playlists.find((p) => p.id === req.params.id)
    if (!pl) {
      res.status(404).json({ error: "Playlist not found." })
      return
    }
    const b = req.body || {}
    if (typeof b.title === "string" && b.title.trim()) pl.title = b.title.trim()
    if (typeof b.description === "string") pl.description = b.description
    if (Array.isArray(b.track_ids)) pl.track_ids = b.track_ids.map(String)
    if (typeof b.publish === "boolean") pl.published_at = b.publish ? new Date().toISOString() : null
    pl.updated_at = new Date().toISOString()
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "playlist.updated",
      entityType: "editorial_playlist",
      entityId: pl.id,
      metadata: { title: pl.title, published: Boolean(pl.published_at) },
    })
    res.json({ playlist: pl })
  })

  app.get("/api/admin/stories", requireEditorial, (_req, res) => {
    res.json({ stories: kmaStore.data.stories })
  })

  app.post("/api/admin/stories", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const b = req.body || {}
    const title = String(b.title || "").trim()
    const body = String(b.body || "").trim()
    if (!title || !body) {
      res.status(422).json({ error: "Story title and body are required." })
      return
    }
    const takenSlugs = new Set(kmaStore.data.stories.map((s) => s.slug))
    const now = new Date().toISOString()
    const story: DbStory = {
      id: createId(),
      slug: uniqueSlug(title, takenSlugs),
      title,
      subtitle: String(b.subtitle || ""),
      story_type: ["essay", "interview", "song_history", "legacy_profile", "movement", "oral_memory"].includes(
        b.story_type
      )
        ? b.story_type
        : "essay",
      body,
      author_name: String(b.author_name || actor.username),
      cover_url: b.cover_url || null,
      cover_credit: String(b.cover_credit || ""),
      verification_status: ["verified", "attributed", "uncertain"].includes(b.verification_status)
        ? b.verification_status
        : "verified",
      linked_artist_ids: Array.isArray(b.linked_artist_ids) ? b.linked_artist_ids.map(String) : [],
      linked_track_ids: Array.isArray(b.linked_track_ids) ? b.linked_track_ids.map(String) : [],
      linked_release_ids: Array.isArray(b.linked_release_ids) ? b.linked_release_ids.map(String) : [],
      citations: Array.isArray(b.citations) ? b.citations : [],
      published_at: b.publish === true ? now : null,
      created_at: now,
      updated_at: now,
    }
    kmaStore.data.stories.unshift(story)
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "story.created",
      entityType: "story",
      entityId: story.id,
      metadata: { title: story.title, published: Boolean(story.published_at) },
    })
    res.status(201).json({ story })
  })

  app.patch("/api/admin/stories/:id", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const story = kmaStore.data.stories.find((s) => s.id === req.params.id)
    if (!story) {
      res.status(404).json({ error: "Story not found." })
      return
    }
    const b = req.body || {}
    if (typeof b.title === "string" && b.title.trim()) story.title = b.title.trim()
    if (typeof b.subtitle === "string") story.subtitle = b.subtitle
    if (typeof b.body === "string") story.body = b.body
    if (Array.isArray(b.linked_artist_ids)) story.linked_artist_ids = b.linked_artist_ids.map(String)
    if (Array.isArray(b.linked_track_ids)) story.linked_track_ids = b.linked_track_ids.map(String)
    if (typeof b.publish === "boolean") story.published_at = b.publish ? new Date().toISOString() : null
    story.updated_at = new Date().toISOString()
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: "story.updated",
      entityType: "story",
      entityId: story.id,
      metadata: { title: story.title, published: Boolean(story.published_at) },
    })
    res.json({ story })
  })

  // Review Queues: Applications, Legacy Claims, Profile Edits & Contributions
  app.get("/api/admin/applications", requireEditorial, (_req, res) => {
    res.json({ applications: kmaStore.data.artist_applications })
  })

  app.post("/api/admin/applications/:id/review", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const application = kmaStore.data.artist_applications.find((a) => a.id === req.params.id)
    if (!application) {
      res.status(404).json({ error: "Application not found." })
      return
    }
    const status = String(req.body?.status || "")
    if (!["in_review", "approved", "rejected"].includes(status)) {
      res.status(400).json({ error: "Invalid review decision." })
      return
    }
    application.status = status as "in_review" | "approved" | "rejected"
    application.review_notes = String(req.body?.review_notes || "")
    application.reviewed_by = actor.id
    application.reviewed_at = new Date().toISOString()

    // Approving creates a draft KMA artist record — never grants music upload or publishing privileges
    if (status === "approved" && !application.artist_profile_id) {
      const taken = new Set(kmaStore.data.artist_profiles.map((a) => a.slug))
      const now = new Date().toISOString()
      const profile: DbArtistProfile = {
        id: createId(),
        slug: uniqueSlug(application.artist_name, taken),
        display_name: application.artist_name,
        sort_name: application.artist_name,
        biography: application.biography,
        historical_background: "",
        musical_contributions: "",
        influences: "",
        country: application.country,
        region: "",
        place_of_origin: "",
        active_years: "",
        birth_year: null,
        death_year: null,
        portrait_url: null,
        portrait_credit: "",
        cover_url: null,
        life_status: "living",
        catalogue_tier: "emerging",
        claim_status: "claimed",
        verification_status: "attributed",
        external_provider: null,
        external_artist_id: null,
        estate_notes: "",
        timeline: [],
        archival_media: [],
        citations: [],
        external_links: application.music_links.map((url) => ({
          id: createId(),
          label: "Submitted link",
          url,
          link_type: "external",
        })),
        published_at: null,
        created_at: now,
        updated_at: now,
      }
      kmaStore.data.artist_profiles.unshift(profile)
      application.artist_profile_id = profile.id
      if (application.applicant_user_id) {
        kmaStore.data.artist_profile_managers.push({
          id: createId(),
          artist_profile_id: profile.id,
          user_id: application.applicant_user_id,
          permission_level: "profile",
          verified_at: now,
          created_at: now,
        })
      }
    }

    const review = kmaStore.recordEditorialReview({
      entityType: "artist_application",
      entityId: application.id,
      reviewerId: actor.id,
      decision: mapStatusToReviewDecision(status),
      notes: application.review_notes || `Artist application marked ${status}.`,
    })
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: `artist_application.${status}`,
      entityType: "artist_application",
      entityId: application.id,
      metadata: { artist_name: application.artist_name },
    })
    res.json({ application, review })
  })

  app.get("/api/admin/legacy-claims", requireEditorial, (_req, res) => {
    res.json({ claims: kmaStore.data.legacy_artist_claims })
  })

  app.post("/api/admin/legacy-claims/:id/review", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const claim = kmaStore.data.legacy_artist_claims.find((c) => c.id === req.params.id)
    if (!claim) {
      res.status(404).json({ error: "Legacy claim not found." })
      return
    }
    const status = String(req.body?.status || "")
    if (!["under_verification", "approved", "rejected", "disputed"].includes(status)) {
      res.status(400).json({ error: "Invalid claim status." })
      return
    }
    claim.status = status as any
    claim.review_notes = String(req.body?.review_notes || "")
    claim.reviewed_by = actor.id
    claim.reviewed_at = new Date().toISOString()

    if (claim.artist_profile_id) {
      const profile = kmaStore.data.artist_profiles.find((a) => a.id === claim.artist_profile_id)
      if (profile) {
        if (status === "approved") profile.claim_status = "claimed"
        else if (status === "disputed") profile.claim_status = "disputed"
        else if (status === "under_verification") profile.claim_status = "claim_pending"
      }
      if (status === "approved" && claim.claimant_user_id) {
        const exists = kmaStore.data.artist_profile_managers.some(
          (m) => m.artist_profile_id === claim.artist_profile_id && m.user_id === claim.claimant_user_id
        )
        if (!exists) {
          kmaStore.data.artist_profile_managers.push({
            id: createId(),
            artist_profile_id: claim.artist_profile_id,
            user_id: claim.claimant_user_id,
            permission_level: "documentation",
            verified_at: new Date().toISOString(),
            created_at: new Date().toISOString(),
          })
        }
      }
    }

    const review = kmaStore.recordEditorialReview({
      entityType: "legacy_claim",
      entityId: claim.id,
      reviewerId: actor.id,
      decision: mapStatusToReviewDecision(status),
      notes: claim.review_notes || `Legacy claim marked ${status}.`,
    })
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: `legacy_claim.${status}`,
      entityType: "legacy_claim",
      entityId: claim.id,
      metadata: { artist_slug: claim.artist_slug },
    })
    res.json({ claim, review })
  })

  app.get("/api/admin/profile-edits", requireEditorial, (_req, res) => {
    res.json({ edits: kmaStore.data.artist_profile_edit_requests })
  })

  app.post("/api/admin/profile-edits/:id/review", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const edit = kmaStore.data.artist_profile_edit_requests.find((e) => e.id === req.params.id)
    if (!edit) {
      res.status(404).json({ error: "Profile edit request not found." })
      return
    }
    const status = String(req.body?.status || "")
    if (!["approved", "rejected"].includes(status)) {
      res.status(400).json({ error: "Invalid edit review status." })
      return
    }
    edit.status = status as "approved" | "rejected"
    edit.review_notes = String(req.body?.review_notes || "")
    edit.reviewed_by = actor.id
    edit.reviewed_at = new Date().toISOString()

    if (status === "approved" && edit.artist_profile_id) {
      const profile = kmaStore.data.artist_profiles.find((a) => a.id === edit.artist_profile_id)
      if (profile) {
        const f = edit.proposed_fields
        if (typeof f.display_name === "string" && f.display_name.trim()) profile.display_name = f.display_name.trim()
        if (typeof f.biography === "string") profile.biography = f.biography
        if (typeof f.country === "string") profile.country = f.country
        if (typeof f.region === "string") profile.region = f.region
        profile.updated_at = new Date().toISOString()
      }
    }

    const review = kmaStore.recordEditorialReview({
      entityType: "profile_edit",
      entityId: edit.id,
      reviewerId: actor.id,
      decision: mapStatusToReviewDecision(status),
      notes: edit.review_notes || `Profile edit request ${status}.`,
    })
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: `profile_edit.${status}`,
      entityType: "profile_edit",
      entityId: edit.id,
      metadata: { artist_slug: edit.artist_slug },
    })
    res.json({ edit, review })
  })

  app.get("/api/admin/contributions", requireEditorial, (_req, res) => {
    res.json({ contributions: kmaStore.data.legacy_contributions })
  })

  app.post("/api/admin/contributions/:id/review", requireEditorial, (req, res) => {
    const actor = getRequestUser(req)!
    const contrib = kmaStore.data.legacy_contributions.find((c) => c.id === req.params.id)
    if (!contrib) {
      res.status(404).json({ error: "Contribution not found." })
      return
    }
    const status = String(req.body?.status || "")
    if (!["under_review", "accepted", "declined"].includes(status)) {
      res.status(400).json({ error: "Invalid contribution status." })
      return
    }
    contrib.status = status as any
    contrib.review_notes = String(req.body?.review_notes || "")
    contrib.reviewed_by = actor.id
    contrib.reviewed_at = new Date().toISOString()
    const review = kmaStore.recordEditorialReview({
      entityType: "contribution",
      entityId: contrib.id,
      reviewerId: actor.id,
      decision: mapStatusToReviewDecision(status),
      notes: contrib.review_notes || `Contribution marked ${status}.`,
    })
    kmaStore.logAudit({
      actorUserId: actor.id,
      actorEmail: actor.email,
      action: `legacy_contribution.${status}`,
      entityType: "contribution",
      entityId: contrib.id,
      metadata: { artist_slug: contrib.artist_slug, type: contrib.contribution_type },
    })
    res.json({ contribution: contrib, review })
  })

  app.get("/api/admin/editorial-reviews", requireEditorial, (req, res) => {
    const entityType = typeof req.query.entity_type === "string" ? req.query.entity_type.trim() : ""
    const entityId = typeof req.query.entity_id === "string" ? req.query.entity_id.trim() : ""
    let reviews = kmaStore.data.editorial_reviews
    if (entityType) reviews = reviews.filter((r) => r.entity_type === entityType)
    if (entityId) reviews = reviews.filter((r) => r.entity_id === entityId)
    res.json({ editorial_reviews: reviews })
  })

  app.get("/api/admin/audit", requireAdmin, (_req, res) => {
    res.json({ audit_records: kmaStore.data.audit_records })
  })

  app.get("/api/admin/analytics", requireEditorial, (_req, res) => {
    const trackMetrics = kmaStore.data.tracks.map((t) => {
      const imp = findImportForTrack(t)
      const events = kmaStore.data.kma_listening_events.filter((e) => e.track_id === t.id)
      return {
        id: t.id,
        slug: t.slug,
        title: t.title,
        editorial_status: t.editorial_status,
        rights_status: t.rights_status,
        kma_play_starts: events.filter((e) => e.event_type === "play_start").length,
        kma_play_30s: events.filter((e) => e.event_type === "play_30s").length,
        kma_play_completes: events.filter((e) => e.event_type === "play_complete").length,
        kma_likes: kmaStore.data.user_likes.filter((l) => l.track_id === t.id).length,
        audius_play_count: imp?.provider_play_count ?? null,
        audius_favorite_count: imp?.provider_favorite_count ?? null,
        audius_repost_count: imp?.provider_repost_count ?? null,
        audius_metrics_synced_at: imp?.last_synced_at ?? null,
      }
    })
    res.json({
      tracks: trackMetrics,
      note: "KMA-originated events and Audius-reported snapshot counts are reported separately and never summed.",
    })
  })

  // ── Comments JSON shape expected by Comments.jsx ───────────────────────────
  app.get("/:resourceType/:resourceId/comments.json", (req, res, next) => {
    const resourceType = String(req.params.resourceType || "")
    if (!["playlists", "tracks", "articles", "albums", "releases"].includes(resourceType)) {
      next()
      return
    }
    res.json({
      comments: [],
      meta: { current_page: 1, next_page: null, prev_page: null, total_pages: 1, total_count: 0 },
    })
  })

  // ── Published KMA profile alias for /:username.json ────────────────────────
  const reservedJsonPrefixes = new Set([
    "api",
    "home",
    "tracks",
    "playlists",
    "albums",
    "articles",
    "events",
    "releases",
    "artists",
    "catalogue",
    "stories",
    "legacy",
    "about",
    "users",
    "search",
    "player",
    "artist-workspace",
    "artist-applications",
    "legacy-artist-claims",
    "legacy-contributions",
    "artist-profiles",
    "dj-sets",
    "product_cart",
    "product_checkout",
    "src",
    "app",
    "node_modules",
  ])

  app.get("/:username.json", (req, res, next) => {
    const username = String(req.params.username || "").trim()
    if (!username || reservedJsonPrefixes.has(username)) {
      next()
      return
    }
    const profile = kmaStore.data.artist_profiles.find(
      (a) => a.slug === username && a.published_at !== null
    )
    if (!profile) {
      res.status(404).json({ error: "Artist profile not found." })
      return
    }
    res.json({
      user: {
        ...serializePublicArtist(profile),
        menu_items: [
          { name: "Home", to: `/artists/${profile.slug}`, hidden: false },
          { name: "Tracks", to: `/artists/${profile.slug}`, hidden: false },
        ],
      },
    })
  })

  app.get("/:username/:tab.json", (req, res, next) => {
    const username = String(req.params.username || "").trim()
    if (!username || reservedJsonPrefixes.has(username)) {
      next()
      return
    }
    res.json(emptyPaginatedResponse())
  })

  // ── Vite module guard + honest empty JSON fallbacks ────────────────────────
  app.use((req, res, next) => {
    const reqPath = req.path
    const isViteSourceOrModule =
      reqPath.startsWith("/app/") ||
      reqPath.startsWith("/src/") ||
      reqPath.startsWith("/node_modules/") ||
      reqPath.startsWith("/@") ||
      "import" in req.query ||
      "raw" in req.query ||
      "url" in req.query ||
      "inline" in req.query ||
      "worker" in req.query

    if (isViteSourceOrModule) {
      next()
      return
    }
    if (req.method === "GET" && (reqPath.endsWith(".json") || reqPath.startsWith("/api/"))) {
      res.json(emptyPaginatedResponse())
      return
    }
    if (req.method !== "GET" && req.method !== "HEAD" && (reqPath.startsWith("/api/") || reqPath.endsWith(".json"))) {
      res.status(501).json({ error: "This action is not enabled in the curated KMA platform." })
      return
    }
    next()
  })

  // ── Vite dev middleware / Production static files ────────────────────────────
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite")
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    })
    app.use(vite.middlewares)
  } else {
    const distDir = path.resolve(__dirname, "dist")
    app.use(express.static(distDir))
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, "index.html"))
    })
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`${APP_NAME} running on http://localhost:${PORT} (persistence: ${kmaStore.persistenceMode})`)
  })
}

createServer().catch((err) => {
  console.error("Failed to start server:", err)
  process.exit(1)
})
