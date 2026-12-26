import {
  ProviderError,
  type KmaArtist,
  type KmaTrack,
  type MusicProvider,
  type ProviderErrorKind,
  type ProviderQueryOptions,
  type ProviderStatus,
} from "./musicProvider.ts"

const FALLBACK_HOSTS = [
  "https://discoveryprovider.audius.co",
  "https://discoveryprovider2.audius.co",
  "https://discoveryprovider3.audius.co",
]
const APP_NAME = "kulture-media-africa"
const CACHE_TTL_MS = 3 * 60 * 1000
const DEFAULT_TIMEOUT_MS = 9000
const DEFAULT_MAX_RETRIES = 2

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

const cache = new Map<string, CacheEntry<unknown>>()
let lastHealthyHost: string | null = null

export interface AudiusClientOptions {
  hosts?: string[]
  fetchImpl?: typeof fetch
  timeoutMs?: number
  maxRetries?: number
  retryBaseDelayMs?: number
  sleepImpl?: (ms: number, signal?: AbortSignal) => Promise<void>
  apiKey?: string
}

function getCached<T>(key: string): T | null {
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    cache.delete(key)
    return null
  }
  return entry.value as T
}

function setCached<T>(key: string, value: T, ttlMs = CACHE_TTL_MS): void {
  cache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

function getApiKey(override?: string): string | undefined {
  // Server-side secret only — never read VITE_-prefixed credentials here.
  const key = override !== undefined ? override : process.env.AUDIUS_API_KEY
  return key && key.trim() ? key.trim() : undefined
}

function sanitizeHostUrl(raw: string | undefined): string | null {
  if (!raw) return null
  try {
    const parsed = new URL(raw.trim())
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null
    const host = parsed.hostname.toLowerCase()
    if (host === "localhost" || host === "127.0.0.1" || host === "169.254.169.254" || host === "0.0.0.0") {
      return null
    }
    return parsed.origin
  } catch {
    return null
  }
}

function getCandidateHosts(override?: string[]): string[] {
  if (override && override.length > 0) {
    return Array.from(new Set(override.map((h) => h.replace(/\/$/, ""))))
  }
  const configured = sanitizeHostUrl(process.env.AUDIUS_DISCOVERY_HOST)
  const ordered = [configured, lastHealthyHost, ...FALLBACK_HOSTS].filter(
    (h): h is string => Boolean(h)
  )
  return Array.from(new Set(ordered))
}

function buildHeaders(apiKeyOverride?: string): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
    "User-Agent": "KultureMediaAfrica/1.0",
  }
  const key = getApiKey(apiKeyOverride)
  if (key) {
    headers["X-API-Key"] = key
  }
  return headers
}

export function classifyHttpError(status: number, host: string, retryAfterHeader?: string | null): ProviderError {
  let retryAfterMs: number | undefined
  if (retryAfterHeader) {
    const seconds = Number(retryAfterHeader)
    if (Number.isFinite(seconds) && seconds >= 0) {
      retryAfterMs = Math.min(seconds * 1000, 15_000)
    } else {
      const dateMs = Date.parse(retryAfterHeader)
      if (Number.isFinite(dateMs)) {
        retryAfterMs = Math.min(Math.max(0, dateMs - Date.now()), 15_000)
      }
    }
  }

  let kind: ProviderErrorKind = "network_error"
  let message = `Audius provider (${host}) returned status ${status}.`
  if (status === 429) {
    kind = "rate_limited"
    message = `Audius rate limit reached (HTTP 429) on ${host}.`
  } else if (status === 404) {
    kind = "not_found"
    message = `Resource not found on Audius (HTTP 404).`
  } else if (status === 401 || status === 403) {
    kind = "unauthorized"
    message = `Audius authentication or access denied (HTTP ${status}).`
  } else if (status >= 500) {
    kind = "upstream_5xx"
    message = `Audius upstream error (HTTP ${status}) on ${host}.`
  } else if (status >= 400) {
    kind = "bad_request"
    message = `Audius rejected request (HTTP ${status}).`
  }

  return new ProviderError({
    message,
    kind,
    status,
    host,
    retryAfterMs,
    retryable: kind === "rate_limited" || kind === "upstream_5xx",
  })
}

async function defaultSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ProviderError({ message: "Audius request cancelled.", kind: "cancelled", retryable: false }))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new ProviderError({ message: "Audius request cancelled.", kind: "cancelled", retryable: false }))
    }
    signal?.addEventListener("abort", onAbort, { once: true })
  })
}

export async function fetchAudiusJson<T>(
  endpointPath: string,
  params: Record<string, string | number | undefined> = {},
  options: AudiusClientOptions & { signal?: AbortSignal } = {}
): Promise<{ data: T; host: string; attempts: number }> {
  const hosts = getCandidateHosts(options.hosts)
  const fetchFn = options.fetchImpl || fetch
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRetries = Math.max(0, options.maxRetries ?? DEFAULT_MAX_RETRIES)
  const retryBaseDelayMs = options.retryBaseDelayMs ?? 350
  const sleep = options.sleepImpl || defaultSleep

  let lastError: ProviderError | null = null
  let attempts = 0

  for (const host of hosts) {
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      if (options.signal?.aborted) {
        throw new ProviderError({
          message: "Audius request was cancelled by caller.",
          kind: "cancelled",
          host,
          retryable: false,
        })
      }

      attempts += 1
      const url = new URL(`${host}${endpointPath}`)
      url.searchParams.set("app_name", APP_NAME)
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== "") {
          url.searchParams.set(key, String(value))
        }
      }

      const controller = new AbortController()
      let timedOut = false
      const timeout = setTimeout(() => {
        timedOut = true
        controller.abort()
      }, timeoutMs)

      const forwardAbort = () => controller.abort()
      options.signal?.addEventListener("abort", forwardAbort, { once: true })

      try {
        const response = await fetchFn(url.toString(), {
          headers: buildHeaders(options.apiKey),
          signal: controller.signal,
        })

        if (!response.ok) {
          const classified = classifyHttpError(
            response.status,
            host,
            response.headers.get("retry-after")
          )
          lastError = classified
          // Non-retryable client errors (400/401/403/404) fail immediately — do not waste discovery nodes.
          if (!classified.retryable) {
            throw classified
          }
          // Rate-limit / 5xx: retry same host up to maxRetries, then failover to next host.
          if (attempt < maxRetries) {
            const delay = classified.retryAfterMs ?? retryBaseDelayMs * Math.pow(2, attempt)
            await sleep(delay, options.signal)
            continue
          }
          break
        }

        let parsed: T
        try {
          parsed = (await response.json()) as T
        } catch (parseErr) {
          lastError = new ProviderError({
            message: `Invalid JSON response from Audius host ${host}.`,
            kind: "invalid_response",
            host,
            retryable: true,
            cause: parseErr,
          })
          break
        }

        if (!options.hosts) {
          lastHealthyHost = host
        }
        return { data: parsed, host, attempts }
      } catch (err) {
        if (err instanceof ProviderError) {
          if (!err.retryable) throw err
          lastError = err
        } else if (options.signal?.aborted) {
          throw new ProviderError({
            message: "Audius request was cancelled by caller.",
            kind: "cancelled",
            host,
            retryable: false,
            cause: err,
          })
        } else if (timedOut) {
          lastError = new ProviderError({
            message: `Audius request timed out after ${timeoutMs}ms on ${host}.`,
            kind: "timeout",
            host,
            retryable: true,
            cause: err,
          })
        } else {
          lastError = new ProviderError({
            message: err instanceof Error ? err.message : `Network error reaching ${host}.`,
            kind: "network_error",
            host,
            retryable: true,
            cause: err,
          })
        }

        if (attempt < maxRetries && lastError.retryable) {
          await sleep(retryBaseDelayMs * Math.pow(2, attempt), options.signal)
          continue
        }
        break
      } finally {
        clearTimeout(timeout)
        options.signal?.removeEventListener("abort", forwardAbort)
      }
    }
  }

  throw (
    lastError ||
    new ProviderError({
      message: "All Audius discovery hosts are unreachable.",
      kind: "network_error",
      retryable: true,
    })
  )
}

async function fetchJson<T>(
  endpointPath: string,
  params: Record<string, string | number | undefined> = {},
  options: AudiusClientOptions & { signal?: AbortSignal } = {}
): Promise<T> {
  const result = await fetchAudiusJson<T>(endpointPath, params, options)
  return result.data
}

interface RawAudiusUser {
  id: string
  handle: string
  name: string
  bio?: string | null
  location?: string | null
  profile_picture?: Record<string, string> | null
  cover_photo?: Record<string, string> | null
  follower_count?: number
  track_count?: number
  album_count?: number
  playlist_count?: number
  is_verified?: boolean
  website?: string | null
}

interface RawAudiusTrack {
  id: string
  title: string
  genre?: string
  mood?: string | null
  tags?: string | null
  duration?: number
  artwork?: Record<string, string> | null
  description?: string | null
  release_date?: string | null
  play_count?: number
  favorite_count?: number
  repost_count?: number
  comment_count?: number
  permalink?: string
  track_cid?: string | null
  isrc?: string | null
  iswc?: string | null
  license?: string | null
  copyright_line?: string | { text?: string; year?: number } | null
  bpm?: number | null
  musical_key?: string | null
  is_streamable?: boolean
  is_stream_gated?: boolean
  is_downloadable?: boolean
  is_unlisted?: boolean
  user?: RawAudiusUser
  [key: string]: unknown
}

function pickArtwork(art?: Record<string, string> | null, prefer: "large" | "small" = "large"): string | null {
  if (!art) return null
  if (prefer === "small") {
    return art["150x150"] || art["480x480"] || art["1000x1000"] || null
  }
  return art["480x480"] || art["1000x1000"] || art["150x150"] || null
}

function pickBanner(banner?: Record<string, string> | null): string | null {
  if (!banner) return null
  return banner["2000x"] || banner["640x"] || null
}

function formatCopyright(value: RawAudiusTrack["copyright_line"]): string | null {
  if (!value) return null
  if (typeof value === "string") return value
  const parts = [value.year, value.text].filter(Boolean)
  return parts.length ? parts.join(" ") : null
}

function parseTags(rawTags?: string | null): string[] {
  if (!rawTags) return []
  return rawTags
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean)
    .slice(0, 20)
}

function normalizeArtist(raw: RawAudiusUser): KmaArtist {
  return {
    id: String(raw.id),
    provider: "audius",
    handle: raw.handle,
    name: raw.name || raw.handle,
    bio: raw.bio || null,
    location: raw.location || null,
    profilePictureUrl: pickArtwork(raw.profile_picture, "large"),
    coverPhotoUrl: pickBanner(raw.cover_photo),
    followerCount: typeof raw.follower_count === "number" ? raw.follower_count : 0,
    trackCount: typeof raw.track_count === "number" ? raw.track_count : 0,
    albumCount: typeof raw.album_count === "number" ? raw.album_count : 0,
    playlistCount: typeof raw.playlist_count === "number" ? raw.playlist_count : 0,
    verified: Boolean(raw.is_verified),
    website: raw.website || null,
    sourceLabel: "Audius external metadata",
  }
}

function sanitizeRawMetadata(raw: RawAudiusTrack): Record<string, unknown> {
  // Keep useful catalogue/rights/attribution fields; omit user wallet/balance fields
  const {
    id,
    track_id,
    track_cid,
    slug,
    title,
    description,
    genre,
    mood,
    tags,
    duration,
    release_date,
    created_at,
    updated_at,
    permalink,
    isrc,
    iswc,
    license,
    copyright_line,
    producer_copyright_line,
    rights_controller,
    credits_splits,
    resource_contributors,
    indirect_resource_contributors,
    ddex_release_ids,
    bpm,
    musical_key,
    collaborators,
    remix_of,
    stem_of,
    is_streamable,
    is_stream_gated,
    is_downloadable,
    is_unlisted,
    is_available,
    is_delete,
    play_count,
    favorite_count,
    repost_count,
    comment_count,
    album_backlink,
    artwork,
  } = raw

  return {
    id,
    track_id,
    track_cid,
    slug,
    title,
    description,
    genre,
    mood,
    tags,
    duration,
    release_date,
    created_at,
    updated_at,
    permalink,
    isrc,
    iswc,
    license,
    copyright_line,
    producer_copyright_line,
    rights_controller,
    credits_splits,
    resource_contributors,
    indirect_resource_contributors,
    ddex_release_ids,
    bpm,
    musical_key,
    collaborators,
    remix_of,
    stem_of,
    is_streamable,
    is_stream_gated,
    is_downloadable,
    is_unlisted,
    is_available,
    is_delete,
    play_count,
    favorite_count,
    repost_count,
    comment_count,
    album_backlink,
    artwork,
    user: raw.user
      ? {
          id: raw.user.id,
          handle: raw.user.handle,
          name: raw.user.name,
          location: raw.user.location,
          is_verified: raw.user.is_verified,
          website: raw.user.website,
        }
      : null,
  }
}

function normalizeTrack(raw: RawAudiusTrack): KmaTrack {
  const user = raw.user
  return {
    id: String(raw.id),
    provider: "audius",
    title: raw.title,
    artistName: user?.name || user?.handle || "Unknown Artist",
    artistHandle: user?.handle || "",
    artistId: user?.id ? String(user.id) : "",
    artistVerified: Boolean(user?.is_verified),
    genre: raw.genre || "Uncategorized",
    mood: raw.mood || null,
    tags: parseTags(raw.tags),
    durationSeconds: typeof raw.duration === "number" ? raw.duration : 0,
    artworkUrl: pickArtwork(raw.artwork, "large"),
    artworkSmallUrl: pickArtwork(raw.artwork, "small"),
    description: raw.description || null,
    releaseDate: raw.release_date || null,
    playCount: typeof raw.play_count === "number" ? raw.play_count : 0,
    favoriteCount: typeof raw.favorite_count === "number" ? raw.favorite_count : 0,
    repostCount: typeof raw.repost_count === "number" ? raw.repost_count : 0,
    commentCount: typeof raw.comment_count === "number" ? raw.comment_count : 0,
    permalink: raw.permalink || "",
    streamPath: `/api/music/tracks/${encodeURIComponent(String(raw.id))}/stream`,
    trackCid: raw.track_cid || null,
    isrc: raw.isrc || null,
    iswc: raw.iswc || null,
    license: raw.license || null,
    copyrightLine: formatCopyright(raw.copyright_line),
    bpm: typeof raw.bpm === "number" ? raw.bpm : null,
    musicalKey: raw.musical_key || null,
    isStreamable: raw.is_streamable !== false,
    isStreamGated: Boolean(raw.is_stream_gated),
    isDownloadable: Boolean(raw.is_downloadable),
    isUnlisted: Boolean(raw.is_unlisted),
    isAvailable: raw.is_available !== false && !Boolean(raw.is_delete),
    isDeleted: Boolean(raw.is_delete),
    rawMetadata: sanitizeRawMetadata(raw),
  }
}

export class AudiusMusicProvider implements MusicProvider {
  readonly id = "audius"
  readonly label = "Audius Audio Infrastructure"
  private readonly clientOptions: AudiusClientOptions

  constructor(options: AudiusClientOptions = {}) {
    this.clientOptions = options
  }

  async getStatus(): Promise<ProviderStatus> {
    const hasKey = Boolean(getApiKey(this.clientOptions.apiKey))
    try {
      await this.getTrendingTracks({ limit: 1 })
      return {
        configured: true,
        provider: this.id,
        mode: hasKey ? "authenticated_api" : "public_discovery",
        reachable: true,
        activeHost: lastHealthyHost || getCandidateHosts(this.clientOptions.hosts)[0],
      }
    } catch (err) {
      return {
        configured: hasKey,
        provider: this.id,
        mode: "unavailable",
        reachable: false,
        message:
          err instanceof ProviderError
            ? err.message
            : "The audio infrastructure provider is temporarily unreachable.",
      }
    }
  }

  async getTrendingTracks(options?: ProviderQueryOptions): Promise<KmaTrack[]> {
    const limit = Math.min(Math.max(options?.limit ?? 18, 1), 50)
    const offset = Math.max(0, Math.floor(options?.offset ?? 0))
    const genre = options?.genre && options.genre !== "All" ? options.genre : undefined
    const cacheKey = `trending:${genre || "all"}:${limit}:${offset}`
    if (!options?.bypassCache) {
      const hit = getCached<KmaTrack[]>(cacheKey)
      if (hit) return hit
    }

    const payload = await fetchJson<{ data?: RawAudiusTrack[] }>(
      "/v1/tracks/trending",
      { genre, limit, offset: offset || undefined, time: "week" },
      { ...this.clientOptions, signal: options?.signal }
    )
    const tracks = (payload.data || []).map(normalizeTrack)
    if (!options?.bypassCache) setCached(cacheKey, tracks)
    return tracks
  }

  async searchTracks(
    query: string,
    limit = 20,
    options?: Omit<ProviderQueryOptions, "genre" | "limit">
  ): Promise<KmaTrack[]> {
    const trimmed = query.trim()
    if (!trimmed) return this.getTrendingTracks({ limit, ...options })
    const safeLimit = Math.min(Math.max(limit, 1), 50)
    const offset = Math.max(0, Math.floor(options?.offset ?? 0))
    const cacheKey = `search:tracks:${trimmed.toLowerCase()}:${safeLimit}:${offset}`
    if (!options?.bypassCache) {
      const hit = getCached<KmaTrack[]>(cacheKey)
      if (hit) return hit
    }

    const payload = await fetchJson<{ data?: RawAudiusTrack[] }>(
      "/v1/tracks/search",
      { query: trimmed, limit: safeLimit, offset: offset || undefined },
      { ...this.clientOptions, signal: options?.signal }
    )
    const tracks = (payload.data || []).map(normalizeTrack)
    if (!options?.bypassCache) setCached(cacheKey, tracks)
    return tracks
  }

  async searchArtists(
    query: string,
    limit = 16,
    options?: Omit<ProviderQueryOptions, "genre" | "limit">
  ): Promise<KmaArtist[]> {
    const trimmed = query.trim()
    const safeLimit = Math.min(Math.max(limit, 1), 40)
    const offset = Math.max(0, Math.floor(options?.offset ?? 0))
    if (!trimmed) return []

    const cacheKey = `search:artists:${trimmed.toLowerCase()}:${safeLimit}:${offset}`
    if (!options?.bypassCache) {
      const hit = getCached<KmaArtist[]>(cacheKey)
      if (hit) return hit
    }

    const payload = await fetchJson<{ data?: RawAudiusUser[] }>(
      "/v1/users/search",
      { query: trimmed, limit: safeLimit, offset: offset || undefined },
      { ...this.clientOptions, signal: options?.signal }
    )
    const artists = (payload.data || []).map(normalizeArtist)
    if (!options?.bypassCache) setCached(cacheKey, artists)
    return artists
  }

  async getArtistByHandle(handle: string): Promise<{ artist: KmaArtist; tracks: KmaTrack[] } | null> {
    const res = await this.getArtistAllTracks(handle, 25)
    return res ? { artist: res.artist, tracks: res.tracks } : null
  }

  async getArtistAllTracks(
    handle: string,
    maxTracks = 100,
    options?: { offset?: number; signal?: AbortSignal; bypassCache?: boolean }
  ): Promise<{ artist: KmaArtist; tracks: KmaTrack[]; totalReturned: number; hasMore: boolean } | null> {
    const clean = handle.trim().replace(/^@/, "")
    if (!clean) return null
    const safeMax = Math.min(Math.max(maxTracks, 1), 200)
    const startOffset = Math.max(0, Math.floor(options?.offset ?? 0))
    const cacheKey = `artist:${clean.toLowerCase()}:${safeMax}:${startOffset}`
    if (!options?.bypassCache) {
      const hit = getCached<{ artist: KmaArtist; tracks: KmaTrack[]; totalReturned: number; hasMore: boolean }>(cacheKey)
      if (hit) return hit
    }

    let userRes: { data?: RawAudiusUser }
    try {
      userRes = await fetchJson<{ data?: RawAudiusUser }>(
        `/v1/users/handle/${encodeURIComponent(clean)}`,
        {},
        { ...this.clientOptions, signal: options?.signal }
      )
    } catch (err) {
      if (err instanceof ProviderError && err.kind === "not_found") {
        return null
      }
      throw err
    }
    if (!userRes.data) return null
    const artist = normalizeArtist(userRes.data)

    const allTracks: KmaTrack[] = []
    const pageSize = Math.min(50, safeMax)
    let offset = startOffset
    let hasMore = false

    while (allTracks.length < safeMax) {
      const tracksRes = await fetchJson<{ data?: RawAudiusTrack[] }>(
        `/v1/users/${encodeURIComponent(artist.id)}/tracks`,
        {
          limit: pageSize,
          offset,
          sort: "date",
        },
        { ...this.clientOptions, signal: options?.signal }
      )
      const batch = tracksRes.data || []
      if (batch.length === 0) break
      for (const raw of batch) {
        allTracks.push(normalizeTrack({ ...raw, user: raw.user || userRes.data }))
        if (allTracks.length >= safeMax) break
      }
      if (batch.length < pageSize) {
        hasMore = false
        break
      }
      offset += pageSize
      if (allTracks.length >= safeMax) {
        hasMore = artist.trackCount > offset || batch.length === pageSize
      }
    }

    const result = {
      artist,
      tracks: allTracks,
      totalReturned: allTracks.length,
      hasMore,
    }
    if (!options?.bypassCache) setCached(cacheKey, result, 60 * 1000)
    return result
  }

  async getTrackById(
    id: string,
    options?: { signal?: AbortSignal; bypassCache?: boolean }
  ): Promise<KmaTrack | null> {
    const clean = id.trim()
    if (!clean) return null
    const cacheKey = `track:${clean}`
    if (!options?.bypassCache) {
      const hit = getCached<KmaTrack>(cacheKey)
      if (hit) return hit
    }

    let res: { data?: RawAudiusTrack }
    try {
      res = await fetchJson<{ data?: RawAudiusTrack }>(
        `/v1/tracks/${encodeURIComponent(clean)}`,
        {},
        { ...this.clientOptions, signal: options?.signal }
      )
    } catch (err) {
      if (err instanceof ProviderError && err.kind === "not_found") {
        return null
      }
      throw err
    }
    if (!res.data) return null
    const track = normalizeTrack(res.data)
    if (!options?.bypassCache) setCached(cacheKey, track)
    return track
  }

  async resolveStreamUrl(trackId: string): Promise<string | null> {
    const clean = trackId.trim()
    if (!clean) return null
    const host = lastHealthyHost || getCandidateHosts(this.clientOptions.hosts)[0]
    const url = new URL(`${host}/v1/tracks/${encodeURIComponent(clean)}/stream`)
    url.searchParams.set("app_name", APP_NAME)
    return url.toString()
  }
}

export const musicProvider: MusicProvider = new AudiusMusicProvider()
