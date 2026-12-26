import React, { useCallback, useEffect, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { get } from "@rails/request.js"
import {
  Clock3,
  Grid2x2,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  Pause,
  Play,
  Shuffle,
} from "lucide-react"

import useAuthStore from "@/stores/authStore"
import useAudioStore from "@/stores/audioStore"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { getUserDisplayName } from "@/utils/userDisplayName"
import { KmaEqualizer } from "@/components/kma/KmaMotion"

const VIEW_MODES = [
  { id: "list", label: "List", icon: List },
  { id: "grid", label: "Grid", icon: Grid2x2 },
  { id: "compact-grid", label: "Mosaic", icon: LayoutGrid },
]

function formatDuration(seconds) {
  if (!seconds) return "--:--"
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)
  return `${minutes}:${remainingSeconds.toString().padStart(2, "0")}`
}

function formatLikedDate(value) {
  if (!value) return "--"
  return new Date(value).toLocaleDateString()
}

function trackArtistsLabel(track) {
  if (track.artists?.length) {
    return track.artists.map((artist) => getUserDisplayName(artist)).join(", ")
  }
  return getUserDisplayName(track.user)
}

function getViewModeLabel(viewMode) {
  return VIEW_MODES.find((mode) => mode.id === viewMode)?.label || "List"
}

function LikedTrackViewToggle({ viewMode, onChange }) {
  return (
    <div className="inline-flex items-center gap-1 border border-[var(--kma-line)] bg-[var(--kma-surface)] p-1">
      {VIEW_MODES.map((mode) => {
        const Icon = mode.icon
        const active = viewMode === mode.id

        return (
          <button
            key={mode.id}
            type="button"
            onClick={() => onChange(mode.id)}
            aria-label={mode.label}
            title={mode.label}
            className={cn(
              "inline-flex h-9 w-9 items-center justify-center transition-colors",
              active
                ? "bg-[var(--kma-brass)] text-[var(--kma-brass-ink)]"
                : "text-[var(--kma-ink-muted)] hover:bg-[var(--kma-surface-raised)] hover:text-[var(--kma-ink)]"
            )}
          >
            <Icon className="h-4 w-4" />
          </button>
        )
      })}
    </div>
  )
}

function LikedTrackGridCard({ track, isCurrent, isPlaying, compact, onPlay }) {
  return (
    <article
      className={cn(
        "group border border-[var(--kma-line)] bg-[var(--kma-surface)] transition-colors hover:border-[var(--kma-brass)]/70",
        compact ? "p-2" : "p-3"
      )}
    >
      <div className="relative overflow-hidden bg-[var(--kma-surface-raised)]">
        <img
          src={track.cover_url?.large || track.cover_url?.medium || track.cover_url?.small}
          alt={track.title}
          className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
        />

        <button
          type="button"
          onClick={() => onPlay(track.id)}
          aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
          className={cn(
            "absolute bottom-2.5 right-2.5 inline-flex items-center justify-center rounded-full bg-[var(--kma-brass)] text-[var(--kma-brass-ink)] shadow-md transition-transform hover:scale-105 hover:bg-[var(--kma-brass-strong)]",
            compact ? "h-9 w-9" : "h-10 w-10"
          )}
        >
          {isCurrent && isPlaying ? (
            <Pause className="h-4 w-4 fill-current" />
          ) : (
            <Play className="ml-0.5 h-4 w-4 fill-current" />
          )}
        </button>
      </div>

      <div className={cn("min-w-0", compact ? "mt-2 space-y-1" : "mt-3 space-y-1.5")}>
        <Link
          to={track.url}
          className={cn(
            "block font-serif transition-colors hover:text-[var(--kma-brass)]",
            compact ? "line-clamp-2 text-base" : "truncate text-xl",
            isCurrent ? "text-[var(--kma-brass)]" : "text-[var(--kma-ink)]"
          )}
        >
          {track.title}
        </Link>

        <p className={cn("text-[var(--kma-ink-secondary)]", compact ? "line-clamp-1 text-xs" : "truncate text-xs")}>
          {trackArtistsLabel(track)}
        </p>

        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--kma-ink-muted)]">
          <span className="truncate">{compact ? formatDuration(track.duration) : track.album_title || "Single"}</span>
          {!compact && <span className="font-mono tabular-nums">{formatDuration(track.duration)}</span>}
        </div>
      </div>
    </article>
  )
}

export default function LikedTracks() {
  const { toast } = useToast()
  const { currentUser } = useAuthStore()
  const { currentTrackId, isPlaying, play, pause } = useAudioStore()

  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState(null)
  const [viewMode, setViewMode] = useState(() => {
    if (typeof window === "undefined") return "list"

    const persistedViewMode = window.localStorage.getItem("liked-tracks-view-mode")
    return VIEW_MODES.some((mode) => mode.id === persistedViewMode) ? persistedViewMode : "list"
  })
  const loadMoreRef = useRef(null)

  const syncLikedQueue = useCallback((trackIds) => {
    if (!trackIds.length) return
    useAudioStore.setState({ playlist: trackIds })
  }, [])

  useEffect(() => {
    if (typeof window === "undefined") return
    window.localStorage.setItem("liked-tracks-view-mode", viewMode)
  }, [viewMode])

  useEffect(() => {
    let cancelled = false
    const initialPage = page === 1

    const fetchLikedTracks = async () => {
      if (initialPage) {
        setLoading(true)
        setError(null)
      } else {
        setLoadingMore(true)
      }

      try {
        const response = await get(`/api/v1/me/liked_tracks?page=${page}`, {
          responseKind: "json",
        })

        if (!response.ok) {
          throw new Error("Could not load your liked tracks.")
        }

        const nextData = await response.json
        if (!cancelled) {
          setData((previousData) => {
            if (initialPage || !previousData) return nextData

            const previousIds = new Set(previousData.collection.map((track) => track.id))
            const appendedTracks = nextData.collection.filter((track) => !previousIds.has(track.id))

            return {
              ...nextData,
              collection: [...previousData.collection, ...appendedTracks],
            }
          })
        }
      } catch (fetchError) {
        if (!cancelled) {
          if (initialPage) {
            setError(fetchError.message)
          } else {
            setPage((currentPage) => Math.max(1, currentPage - 1))
          }

          toast({
            title: "Error",
            description: initialPage ? fetchError.message : "Could not load more tracks.",
            variant: "destructive",
          })
        }
      } finally {
        if (!cancelled) {
          if (initialPage) setLoading(false)
          else setLoadingMore(false)
        }
      }
    }

    fetchLikedTracks()
    return () => {
      cancelled = true
    }
  }, [page, toast])

  const metadata = data?.metadata || {}

  useEffect(() => {
    const sentinel = loadMoreRef.current
    const hasMore = Boolean(metadata.next_page)

    if (!sentinel || loading || loadingMore || error || !hasMore) return undefined

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return
        setPage((currentPage) => {
          const nextPage = metadata.next_page
          if (!nextPage || currentPage >= nextPage) return currentPage
          return nextPage
        })
      },
      { root: null, rootMargin: "0px 0px 320px 0px", threshold: 0.1 }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [error, loading, loadingMore, metadata.next_page])

  const tracks = data?.collection || []
  const queueTrackIds =
    data?.liked_playlist?.track_ids?.map((trackId) => `${trackId}`) ||
    tracks.map((track) => `${track.id}`)
  const isLikedPlaylistActive = queueTrackIds.includes(`${currentTrackId}`)

  const playAll = () => {
    if (!tracks.length) return
    if (isPlaying && isLikedPlaylistActive) {
      pause()
      return
    }
    syncLikedQueue(queueTrackIds)
    play(queueTrackIds[0] || tracks[0].id)
  }

  const playShuffle = () => {
    if (!queueTrackIds.length) return
    const shuffledTrackIds = [...queueTrackIds].sort(() => Math.random() - 0.5)
    syncLikedQueue(shuffledTrackIds)
    play(shuffledTrackIds[0])
  }

  const handleTrackPlay = (trackId) => {
    const active = `${currentTrackId}` === `${trackId}`
    syncLikedQueue(queueTrackIds)
    if (active && isPlaying) {
      pause()
      return
    }
    pause()
    play(trackId)
  }

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      <div className="border-b border-[var(--kma-line)] bg-[#090908] text-[#f5efe3]">
        <div className="mx-auto flex max-w-6xl flex-col gap-7 px-4 py-12 sm:px-6 md:flex-row md:items-end lg:px-8 lg:py-16">
          <div className="flex h-32 w-32 shrink-0 items-center justify-center border border-[#d2b066]/40 bg-[radial-gradient(circle_at_30%_25%,rgba(210,176,102,0.28),#11100e_75%)] md:h-40 md:w-40">
            <Heart className="h-14 w-14 fill-current text-[#d2b066]" />
          </div>

          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[#d2b066]">
              Personal Library · KMA Heritage Sounds
            </p>
            <h1 className="mt-2 font-serif text-5xl font-normal leading-[1.03] sm:text-6xl">
              Liked Tracks
            </h1>
            <p className="mt-3 text-sm text-[#cac2b2]">
              {getUserDisplayName(currentUser)} ·{" "}
              <span className="font-mono tabular-nums">{data?.liked_playlist?.tracks_count || 0}</span>{" "}
              saved recording{(data?.liked_playlist?.tracks_count || 0) === 1 ? "" : "s"}
            </p>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-8 flex flex-col gap-4 border-b border-[var(--kma-line)] pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={playAll}
              disabled={!tracks.length}
              aria-label={isPlaying && isLikedPlaylistActive ? "Pause liked tracks" : "Play liked tracks"}
              className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-[var(--kma-brass)] text-[var(--kma-brass-ink)] transition-colors hover:bg-[var(--kma-brass-strong)] disabled:opacity-40"
            >
              {isPlaying && isLikedPlaylistActive ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              )}
            </button>

            <button
              type="button"
              onClick={playShuffle}
              disabled={!tracks.length}
              aria-label="Shuffle liked tracks"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--kma-line-strong)] text-[var(--kma-ink-secondary)] transition-colors hover:border-[var(--kma-brass)] hover:text-[var(--kma-brass)] disabled:opacity-40"
            >
              <Shuffle className="h-4 w-4" />
            </button>
          </div>

          <LikedTrackViewToggle viewMode={viewMode} onChange={setViewMode} />
        </div>

        {loading && (
          <div className="flex min-h-60 items-center justify-center text-sm text-[var(--kma-ink-muted)]">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--kma-brass)]" />
            Loading your liked tracks…
          </div>
        )}

        {!loading && error && (
          <div className="border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-400">
            {error}
          </div>
        )}

        {!loading && !error && !tracks.length && (
          <div className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-10 text-center">
            <p className="font-serif text-3xl font-normal text-[var(--kma-ink)]">
              No liked tracks yet
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--kma-ink-secondary)]">
              Press the heart icon while listening to save recordings to your personal library.
            </p>
            <Link
              to="/tracks"
              className="mt-6 inline-block bg-[var(--kma-brass)] px-6 py-2.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--kma-brass-ink)]"
            >
              Explore Music
            </Link>
          </div>
        )}

        {!loading && !error && tracks.length > 0 && (
          <>
            {viewMode === "list" ? (
              <div className="overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)]">
                <Table>
                  <TableHeader>
                    <TableRow className="border-[var(--kma-line)] hover:bg-transparent">
                      <TableHead className="w-12 px-4 text-center text-[var(--kma-ink-muted)]">#</TableHead>
                      <TableHead className="text-[var(--kma-ink-muted)]">Title</TableHead>
                      <TableHead className="hidden text-[var(--kma-ink-muted)] md:table-cell">Release</TableHead>
                      <TableHead className="hidden text-[var(--kma-ink-muted)] lg:table-cell">Added</TableHead>
                      <TableHead className="w-20 text-right text-[var(--kma-ink-muted)]">
                        <Clock3 className="ml-auto h-4 w-4" />
                      </TableHead>
                    </TableRow>
                  </TableHeader>

                  <TableBody>
                    {tracks.map((track, index) => {
                      const isCurrent = `${currentTrackId}` === `${track.id}`

                      return (
                        <TableRow
                          key={track.id}
                          className={cn(
                            "group border-[var(--kma-line)] hover:bg-[var(--kma-surface-raised)]/60",
                            isCurrent && "bg-[var(--kma-brass-soft)]"
                          )}
                        >
                          <TableCell className="px-4 text-center">
                            <button
                              type="button"
                              onClick={() => handleTrackPlay(track.id)}
                              aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--kma-ink-muted)] transition-colors hover:text-[var(--kma-brass)]"
                            >
                              {isCurrent && isPlaying ? (
                                <KmaEqualizer active bars={3} />
                              ) : (
                                <>
                                  <span className="font-mono text-xs tabular-nums group-hover:hidden">{index + 1}</span>
                                  <Play className="hidden h-3.5 w-3.5 fill-current group-hover:block" />
                                </>
                              )}
                            </button>
                          </TableCell>

                          <TableCell>
                            <div className="flex items-center gap-3">
                              <img
                                src={track.cover_url?.small || track.cover_url?.medium}
                                alt={track.title}
                                className="h-11 w-11 border border-[var(--kma-line)] object-cover"
                              />
                              <div className="min-w-0">
                                <Link
                                  to={track.url}
                                  className={cn(
                                    "block truncate font-serif text-lg transition-colors hover:text-[var(--kma-brass)]",
                                    isCurrent ? "text-[var(--kma-brass)]" : "text-[var(--kma-ink)]"
                                  )}
                                >
                                  {track.title}
                                </Link>
                                <p className="truncate text-xs text-[var(--kma-ink-muted)]">
                                  {trackArtistsLabel(track)}
                                </p>
                              </div>
                            </div>
                          </TableCell>

                          <TableCell className="hidden text-xs text-[var(--kma-ink-secondary)] md:table-cell">
                            {track.album_title || "Single"}
                          </TableCell>

                          <TableCell className="hidden font-mono text-xs text-[var(--kma-ink-muted)] lg:table-cell">
                            {formatLikedDate(track.liked_at)}
                          </TableCell>

                          <TableCell className="text-right font-mono text-xs tabular-nums text-[var(--kma-ink-muted)]">
                            {formatDuration(track.duration)}
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            ) : (
              <div
                className={cn(
                  "grid",
                  viewMode === "grid"
                    ? "grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4"
                    : "grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6"
                )}
              >
                {tracks.map((track) => {
                  const isCurrent = `${currentTrackId}` === `${track.id}`

                  return (
                    <LikedTrackGridCard
                      key={track.id}
                      track={track}
                      isCurrent={isCurrent}
                      isPlaying={isCurrent && isPlaying}
                      compact={viewMode === "compact-grid"}
                      onPlay={handleTrackPlay}
                    />
                  )
                })}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-4 text-xs text-[var(--kma-ink-muted)]">
              <p>
                <span className="font-mono tabular-nums">{metadata.total_count || 0}</span> saved track
                {(metadata.total_count || 0) === 1 ? "" : "s"}
              </p>
              <p>
                {metadata.total_pages > 1
                  ? `Page ${metadata.current_page || 1} of ${metadata.total_pages}`
                  : getViewModeLabel(viewMode)}
              </p>
            </div>

            {loadingMore && (
              <div className="mt-4 flex items-center justify-center text-sm text-[var(--kma-ink-muted)]">
                <Loader2 className="mr-2 h-4 w-4 animate-spin text-[var(--kma-brass)]" />
                Loading more tracks…
              </div>
            )}

            {metadata.next_page && <div ref={loadMoreRef} aria-hidden="true" className="h-4" />}
          </>
        )}
      </div>
    </main>
  )
}
