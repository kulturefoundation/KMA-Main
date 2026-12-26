import React from "react"
import { Link } from "react-router-dom"
import { ArrowUpRight, Lock, Pause, Play } from "lucide-react"

import { cn } from "@/lib/utils"
import useAudioStore from "@/stores/audioStore"
import { getUserDisplayName } from "@/utils/userDisplayName"
import PlaylistPreviewBadge from "./PlaylistPreviewBadge"
import { KMA_ASSETS, KmaArtwork, KmaSkeletonBlock } from "@/components/kma/KmaMotion"

function showcaseText(key, options = {}) {
  return I18n.t(`users.artist_page.discography.${key}`, options)
}

export function playlistTypeLabel(type) {
  const playlistType = type || "playlist"

  return I18n.t(`tracks.show.playlist_types.${playlistType}`, {
    defaultValue: playlistType.charAt(0).toUpperCase() + playlistType.slice(1),
  })
}

function coverFor(playlist) {
  return (
    playlist.cover_url?.cropped_image ||
    playlist.cover_url?.large ||
    playlist.cover_url?.medium ||
    playlist.cover_url?.small
  )
}

function displayYear(playlist) {
  const rawDate = playlist.release_date || playlist.created_at
  if (!rawDate) return null

  const date = new Date(rawDate)
  return Number.isNaN(date.getTime()) ? null : date.getFullYear()
}

function trackCount(playlist) {
  return playlist.tracks_count || playlist.tracks?.length || 0
}

export function PlaylistShowcaseCard({ playlist, className }) {
  const { currentTrackId, isPlaying, play, pause, setPlaylist } = useAudioStore()
  const tracks = playlist.tracks || []
  const trackIds = tracks.map((track) => `${track.id}`)
  const isPlaylistActive = trackIds.includes(`${currentTrackId}`)
  const playlistPath = `/playlists/${playlist.slug}`

  const handlePlayPlaylist = (event) => {
    event.preventDefault()
    event.stopPropagation()

    if (!tracks.length) return

    if (isPlaying && isPlaylistActive) {
      pause()
      return
    }

    setPlaylist(tracks)
    useAudioStore.setState({ playlist: trackIds })
    play(tracks[0].id)
  }

  const metaParts = [
    playlistTypeLabel(playlist.playlist_type),
    displayYear(playlist),
    `${trackCount(playlist)} track${trackCount(playlist) === 1 ? "" : "s"}`,
  ].filter(Boolean)

  return (
    <article
      className={cn(
        "group flex h-full flex-col overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)]",
        "transition-colors duration-300 hover:border-[var(--kma-brass)]/75",
        className
      )}
    >
      <div className="relative overflow-hidden">
        <Link to={playlistPath} className="block">
          <KmaArtwork
            src={coverFor(playlist)}
            alt={playlist.title}
            aspect="aspect-[4/3]"
            fallbackSrc={KMA_ASSETS.acousticStrings}
          >
            <div className="absolute inset-0 bg-gradient-to-t from-[#090908]/85 via-[#090908]/20 to-transparent" />
          </KmaArtwork>
        </Link>

        {tracks.length > 0 && (
          <button
            type="button"
            onClick={handlePlayPlaylist}
            className="absolute bottom-3.5 right-3.5 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-[var(--kma-brass)] text-[var(--kma-brass-ink)] shadow-md transition-transform duration-200 hover:scale-105 hover:bg-[var(--kma-brass-strong)]"
            aria-label={
              isPlaying && isPlaylistActive
                ? showcaseText("pause_playlist", { defaultValue: "Pause playlist" })
                : showcaseText("play_playlist", { defaultValue: "Play playlist" })
            }
          >
            {isPlaying && isPlaylistActive ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-[1px] fill-current" />
            )}
          </button>
        )}

        <div className="pointer-events-none absolute left-3.5 right-16 top-3.5 flex items-center gap-2">
          {playlist.private && (
            <span className="inline-flex items-center gap-1 bg-[#090908]/75 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#f5efe3] backdrop-blur-sm">
              <Lock className="h-3 w-3" />
              {I18n.t("tracks.private_label", { defaultValue: "Private" })}
            </span>
          )}
          <PlaylistPreviewBadge
            playlist={playlist}
            className="border-[#f5efe3]/20 bg-[#090908]/70 text-[#f5efe3] backdrop-blur-sm"
          />
        </div>
      </div>

      <div className="flex flex-1 flex-col justify-between p-5">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kma-brass)]">
            {metaParts.join(" · ")}
          </p>
          <h3 className="mt-2 line-clamp-2 font-serif text-2xl font-normal leading-snug text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
            <Link to={playlistPath}>{playlist.title}</Link>
          </h3>
          {playlist.description && (
            <p className="mt-2 line-clamp-2 text-sm leading-6 text-[var(--kma-ink-secondary)]">
              {playlist.description}
            </p>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-[var(--kma-line)] pt-4">
          <p className="truncate text-xs text-[var(--kma-ink-muted)]">
            {getUserDisplayName(playlist.user)}
          </p>

          <Link
            to={playlistPath}
            className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-brass)] transition-colors hover:text-[var(--kma-brass-strong)]"
            aria-label={showcaseText("open_release", {
              title: playlist.title,
              defaultValue: `Open ${playlist.title}`,
            })}
          >
            <span>Open</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </article>
  )
}

export function PlaylistShowcaseSkeleton() {
  return (
    <div className="overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)]">
      <KmaSkeletonBlock className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-3 p-5">
        <KmaSkeletonBlock className="h-3 w-28" />
        <KmaSkeletonBlock className="h-6 w-3/4" />
        <KmaSkeletonBlock className="h-10 w-full" />
      </div>
    </div>
  )
}
