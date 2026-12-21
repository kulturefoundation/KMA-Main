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

export interface MusicProvider {
  readonly id: string
  readonly label: string
  getStatus(): Promise<ProviderStatus>
  getTrendingTracks(options?: { genre?: string; limit?: number }): Promise<KmaTrack[]>
  searchTracks(query: string, limit?: number): Promise<KmaTrack[]>
  searchArtists(query: string, limit?: number): Promise<KmaArtist[]>
  getArtistByHandle(handle: string): Promise<{ artist: KmaArtist; tracks: KmaTrack[] } | null>
  getArtistAllTracks(handle: string, maxTracks?: number): Promise<{ artist: KmaArtist; tracks: KmaTrack[] } | null>
  getTrackById(id: string): Promise<KmaTrack | null>
  resolveStreamUrl(trackId: string): Promise<string | null>
}
