export interface KmaTrack {
  id: string
  provider: string
  title: string
  artistName: string
  artistHandle: string
  artistId: string
  artistVerified: boolean
  genre: string
  mood: string | null
  tags: string[]
  durationSeconds: number
  artworkUrl: string | null
  artworkSmallUrl: string | null
  description: string | null
  releaseDate: string | null
  playCount: number
  favoriteCount: number
  repostCount: number
  commentCount: number
  permalink: string
  streamPath: string
  trackCid: string | null
  isrc: string | null
  iswc: string | null
  license: string | null
  copyrightLine: string | null
  bpm: number | null
  musicalKey: string | null
  isStreamable: boolean
  isStreamGated: boolean
  isDownloadable: boolean
  isUnlisted: boolean
  isAvailable?: boolean
  isDeleted?: boolean
  rawMetadata: Record<string, unknown>
}

export interface KmaArtist {
  id: string
  provider: string
  handle: string
  name: string
  bio: string | null
  location: string | null
  profilePictureUrl: string | null
  coverPhotoUrl: string | null
  followerCount: number
  trackCount: number
  albumCount: number
  playlistCount: number
  verified: boolean
  website: string | null
  sourceLabel: string
}

export interface ProviderStatus {
  configured: boolean
  provider: string
  mode: "public_discovery" | "authenticated_api" | "unavailable"
  reachable: boolean
  activeHost?: string
  message?: string
}

export type ProviderErrorKind =
  | "rate_limited"
  | "timeout"
  | "cancelled"
  | "not_found"
  | "unauthorized"
  | "upstream_5xx"
  | "network_error"
  | "invalid_response"
  | "bad_request"

export class ProviderError extends Error {
  readonly kind: ProviderErrorKind
  readonly status?: number
  readonly host?: string
  readonly retryable: boolean
  readonly retryAfterMs?: number

  constructor(params: {
    message: string
    kind: ProviderErrorKind
    status?: number
    host?: string
    retryable?: boolean
    retryAfterMs?: number
    cause?: unknown
  }) {
    super(params.message)
    this.name = "ProviderError"
    this.kind = params.kind
    this.status = params.status
    this.host = params.host
    this.retryable =
      params.retryable ??
      (params.kind === "rate_limited" ||
        params.kind === "timeout" ||
        params.kind === "upstream_5xx" ||
        params.kind === "network_error")
    this.retryAfterMs = params.retryAfterMs
    if (params.cause !== undefined) {
      ;(this as Error & { cause?: unknown }).cause = params.cause
    }
  }
}

export interface ProviderQueryOptions {
  genre?: string
  limit?: number
  offset?: number
  signal?: AbortSignal
  bypassCache?: boolean
}

export interface MusicProvider {
  readonly id: string
  readonly label: string
  getStatus(): Promise<ProviderStatus>
  getTrendingTracks(options?: ProviderQueryOptions): Promise<KmaTrack[]>
  searchTracks(query: string, limit?: number, options?: Omit<ProviderQueryOptions, "genre" | "limit">): Promise<KmaTrack[]>
  searchArtists(query: string, limit?: number, options?: Omit<ProviderQueryOptions, "genre" | "limit">): Promise<KmaArtist[]>
  getArtistByHandle(handle: string): Promise<{ artist: KmaArtist; tracks: KmaTrack[] } | null>
  getArtistAllTracks(
    handle: string,
    maxTracks?: number,
    options?: { offset?: number; signal?: AbortSignal; bypassCache?: boolean }
  ): Promise<{ artist: KmaArtist; tracks: KmaTrack[]; totalReturned: number; hasMore: boolean } | null>
  getTrackById(id: string, options?: { signal?: AbortSignal; bypassCache?: boolean }): Promise<KmaTrack | null>
  resolveStreamUrl(trackId: string): Promise<string | null>
}
