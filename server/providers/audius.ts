import type { KmaArtist, KmaTrack, MusicProvider, ProviderStatus } from "./musicProvider.ts"

const FALLBACK_HOSTS = [
  "https://discoveryprovider.audius.co",
  "https://discoveryprovider2.audius.co",
  "https://discoveryprovider3.audius.co",
]
const APP_NAME = "kulture-media-africa"
const CACHE_TTL_MS = 3 * 60 * 1000

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

const cache = new Map<string, CacheEntry<unknown>>()
let lastHealthyHost: string | null = null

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

function getApiKey(): string | undefined {
  return process.env.AUDIUS_API_KEY || process.env.VITE_AUDIUS_API_KEY || undefined
}

function getCandidateHosts(): string[] {
  const configured = process.env.AUDIUS_DISCOVERY_HOST?.replace(/\/$/, "")
  const ordered = [configured, lastHealthyHost, ...FALLBACK_HOSTS].filter(
    (h): h is string => Boolean(h)
  )
  return Array.from(new Set(ordered))
}

function buildHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/json",
  }
  const key = getApiKey()
  if (key) {
    headers["X-API-Key"] = key
  }
  return headers
}

async function fetchJson<T>(
  endpointPath: string,
  params: Record<string, string | number | undefined> = {}
): Promise<T> {
  const hosts = getCandidateHosts()
  let lastError: Error | null = null

  for (const host of hosts) {
    const url = new URL(`${host}${endpointPath}`)
    url.searchParams.set("app_name", APP_NAME)
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== "") {
        url.searchParams.set(key, String(value))
      }
    }

    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 9000)

    try {
      const response = await fetch(url.toString(), {
        headers: buildHeaders(),
        signal: controller.signal,
      })
      if (!response.ok) {
        if (response.status >= 400 && response.status < 500 && response.status !== 429) {
          throw new Error(`Audio provider responded with status ${response.status}`)
        }
        lastError = new Error(`Audio provider (${host}) returned status ${response.status}`)
        continue
      }
      lastHealthyHost = host
      return (await response.json()) as T
    } catch (err) {
      lastError = err instanceof Error ? err : new Error("Audio provider request failed")
      if (lastError.message.includes("status 404")) {
        throw lastError
      }
    } finally {
      clearTimeout(timeout)
    }
  }

  throw lastError || new Error("All audio provider discovery hosts are unreachable.")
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
    rawMetadata: sanitizeRawMetadata(raw),
  }
}

export class AudiusMusicProvider implements MusicProvider {
  readonly id = "audius"
  readonly label = "Audius Audio Infrastructure"

  async getStatus(): Promise<ProviderStatus> {
    const hasKey = Boolean(getApiKey())
    try {
      await this.getTrendingTracks({ limit: 1 })
      return {
        configured: true,
        provider: this.id,
        mode: hasKey ? "authenticated_api" : "public_discovery",
        reachable: true,
        activeHost: lastHealthyHost || getCandidateHosts()[0],
      }
    } catch {
      return {
        configured: hasKey,
        provider: this.id,
        mode: "unavailable",
        reachable: false,
        message: "The audio infrastructure provider is temporarily unreachable.",
      }
    }
  }

  async getTrendingTracks(options?: { genre?: string; limit?: number }): Promise<KmaTrack[]> {
    const limit = Math.min(Math.max(options?.limit ?? 18, 1), 50)
    const genre = options?.genre && options.genre !== "All" ? options.genre : undefined
    const cacheKey = `trending:${genre || "all"}:${limit}`
    const hit = getCached<KmaTrack[]>(cacheKey)
    if (hit) return hit

    const payload = await fetchJson<{ data?: RawAudiusTrack[] }>("/v1/tracks/trending", {
      genre,
      limit,
      time: "week",
    })
    const tracks = (payload.data || []).map(normalizeTrack)
    setCached(cacheKey, tracks)
    return tracks
  }

  async searchTracks(query: string, limit = 20): Promise<KmaTrack[]> {
    const trimmed = query.trim()
    if (!trimmed) return this.getTrendingTracks({ limit })
    const safeLimit = Math.min(Math.max(limit, 1), 50)
    const cacheKey = `search:tracks:${trimmed.toLowerCase()}:${safeLimit}`
    const hit = getCached<KmaTrack[]>(cacheKey)
    if (hit) return hit

    const payload = await fetchJson<{ data?: RawAudiusTrack[] }>("/v1/tracks/search", {
      query: trimmed,
      limit: safeLimit,
    })
    const tracks = (payload.data || []).map(normalizeTrack)
    setCached(cacheKey, tracks)
    return tracks
  }

  async searchArtists(query: string, limit = 16): Promise<KmaArtist[]> {
    const trimmed = query.trim()
    const safeLimit = Math.min(Math.max(limit, 1), 40)
    if (!trimmed) return []

    const cacheKey = `search:artists:${trimmed.toLowerCase()}:${safeLimit}`
    const hit = getCached<KmaArtist[]>(cacheKey)
    if (hit) return hit

    const payload = await fetchJson<{ data?: RawAudiusUser[] }>("/v1/users/search", {
      query: trimmed,
      limit: safeLimit,
    })
    const artists = (payload.data || []).map(normalizeArtist)
    setCached(cacheKey, artists)
    return artists
  }

  async getArtistByHandle(handle: string): Promise<{ artist: KmaArtist; tracks: KmaTrack[] } | null> {
    return this.getArtistAllTracks(handle, 25)
  }

  async getArtistAllTracks(
    handle: string,
    maxTracks = 100
  ): Promise<{ artist: KmaArtist; tracks: KmaTrack[] } | null> {
    const clean = handle.trim().replace(/^@/, "")
    if (!clean) return null
    const safeMax = Math.min(Math.max(maxTracks, 1), 200)
    const cacheKey = `artist:${clean.toLowerCase()}:${safeMax}`
    const hit = getCached<{ artist: KmaArtist; tracks: KmaTrack[] }>(cacheKey)
    if (hit) return hit

    const userRes = await fetchJson<{ data?: RawAudiusUser }>(
      `/v1/users/handle/${encodeURIComponent(clean)}`
    )
    if (!userRes.data) return null
    const artist = normalizeArtist(userRes.data)

    const allTracks: KmaTrack[] = []
    const pageSize = Math.min(50, safeMax)
    let offset = 0

    while (allTracks.length < safeMax) {
      const tracksRes = await fetchJson<{ data?: RawAudiusTrack[] }>(
        `/v1/users/${encodeURIComponent(artist.id)}/tracks`,
        {
          limit: pageSize,
          offset,
          sort: "date",
        }
      )
      const batch = tracksRes.data || []
      if (batch.length === 0) break
      for (const raw of batch) {
        allTracks.push(normalizeTrack({ ...raw, user: raw.user || userRes.data }))
        if (allTracks.length >= safeMax) break
      }
      if (batch.length < pageSize) break
      offset += pageSize
    }

    const result = { artist, tracks: allTracks }
    setCached(cacheKey, result, 60 * 1000)
    return result
  }

  async getTrackById(id: string): Promise<KmaTrack | null> {
    const clean = id.trim()
    if (!clean) return null
    const cacheKey = `track:${clean}`
    const hit = getCached<KmaTrack>(cacheKey)
    if (hit) return hit

    const res = await fetchJson<{ data?: RawAudiusTrack }>(`/v1/tracks/${encodeURIComponent(clean)}`)
    if (!res.data) return null
    const track = normalizeTrack(res.data)
    setCached(cacheKey, track)
    return track
  }

  async resolveStreamUrl(trackId: string): Promise<string | null> {
    const clean = trackId.trim()
    if (!clean) return null
    const host = lastHealthyHost || getCandidateHosts()[0]
    const url = new URL(`${host}/v1/tracks/${encodeURIComponent(clean)}/stream`)
    url.searchParams.set("app_name", APP_NAME)
    return url.toString()
  }
}

export const musicProvider: MusicProvider = new AudiusMusicProvider()
