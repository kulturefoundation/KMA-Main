import React, { useState, useEffect } from "react"
import { useParams, Link } from "react-router-dom"
import { get } from "@rails/request.js"
import { Share2, Heart, Play, Pause, BookOpen, Disc } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ShareDialog } from "@/components/ui/share-dialog"
import { Comments } from "@/components/comments/Comments"
import TrackPlayer from "./TrackPlayer"
import TrackSkeleton from "./TrackSkeleton"
import useAudioStore from "@/stores/audioStore"
import useTrackLikeAction from "@/hooks/useTrackLikeAction"

export default function TrackShow() {
  const { slug } = useParams()
  const [track, setTrack] = useState(null)
  const [appearsOnPlaylists, setAppearsOnPlaylists] = useState([])
  const [loading, setLoading] = useState(true)
  const { isPending: isLikePending, toggleLike } = useTrackLikeAction()
  const { currentTrackId, isPlaying, play, pause } = useAudioStore()

  useEffect(() => {
    let cancelled = false
    const fetchTrack = async () => {
      setLoading(true)
      try {
        const [trackResponse, appearsOnResponse] = await Promise.all([
          get(`/tracks/${encodeURIComponent(slug)}.json`, { responseKind: "json" }),
          get(`/tracks/${encodeURIComponent(slug)}.json`.replace(".json", "/appears_on.json"), {
            responseKind: "json",
          }),
        ])
        if (cancelled) return
        if (trackResponse.ok) {
          const data = await trackResponse.json
          setTrack(data.track || null)
        } else {
          setTrack(null)
        }
        if (appearsOnResponse.ok) {
          const data = await appearsOnResponse.json
          setAppearsOnPlaylists(Array.isArray(data.playlists) ? data.playlists : [])
        } else {
          setAppearsOnPlaylists([])
        }
      } catch (error) {
        console.error("Error fetching track:", error)
        if (!cancelled) {
          setTrack(null)
          setAppearsOnPlaylists([])
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    fetchTrack()
    return () => {
      cancelled = true
    }
  }, [slug])

  if (loading) return <TrackSkeleton />

  if (!track) {
    return (
      <main className="min-h-[60vh] bg-[var(--kma-canvas)] px-6 py-20 text-center text-[var(--kma-ink)]">
        <h1 className="font-serif text-3xl">Recording not found</h1>
        <p className="mt-3 text-sm text-[var(--kma-ink-muted)]">
          This recording is not currently published in the KMA catalogue.
        </p>
        <Link
          to="/tracks"
          className="mt-6 inline-block text-xs uppercase tracking-[0.16em] text-[var(--kma-brass)] hover:underline"
        >
          ← Back to published recordings
        </Link>
      </main>
    )
  }

  const isPlayable = Boolean(track.is_playable && track.audio_url)
  const isCurrentTrackPlaying = isPlaying && `${currentTrackId}` === `${track.id}`
  const isLiked = Boolean(track.like_id || track.liked_by_current_user)
  const kmaPlays = Number(track.kma_play_count ?? 0)
  const kmaLikes = Number(track.kma_like_count ?? 0)
  const hasAudiusMetrics =
    track.audius_play_count !== null && track.audius_play_count !== undefined
  const credits = Array.isArray(track.credits) ? track.credits : []
  const stories = Array.isArray(track.stories) ? track.stories : []

  const handlePlay = () => {
    if (!isPlayable) return
    if (isCurrentTrackPlaying) {
      pause()
    } else {
      play(`${track.id}`)
    }
  }

  const handleLike = async () => {
    await toggleLike({
      track,
      onPatch: (patch) => {
        setTrack((prev) => (prev ? { ...prev, ...patch } : prev))
      },
    })
  }

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)]">
      <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
        <Link
          to="/tracks"
          className="text-xs uppercase tracking-[0.2em] text-[var(--kma-brass)]"
        >
          ← Published catalogue
        </Link>

        <header className="mt-8 grid gap-8 border-b border-[var(--kma-line)] pb-10 md:grid-cols-[1fr_280px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              {[
                track.genre,
                track.release_year,
                isPlayable ? "Cleared for streaming" : "Documented only",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            <h1 className="mt-3 font-serif text-4xl leading-tight sm:text-6xl">
              {track.title}
            </h1>
            {credits.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2 text-sm text-[var(--kma-ink-secondary)]">
                {credits.map((artist, idx) => (
                  <React.Fragment key={artist.id}>
                    <Link
                      to={`/artists/${artist.slug}`}
                      className="font-medium underline-offset-4 hover:text-[var(--kma-brass)] hover:underline"
                    >
                      {artist.display_name}
                    </Link>
                    {artist.role && artist.role !== "primary" && (
                      <span className="text-xs text-[var(--kma-ink-muted)]">
                        ({artist.role.replaceAll("_", " ")})
                      </span>
                    )}
                    {idx < credits.length - 1 && <span>,</span>}
                  </React.Fragment>
                ))}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handlePlay}
                disabled={!isPlayable}
                className={`inline-flex items-center gap-2 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] transition ${
                  isPlayable
                    ? "bg-[var(--kma-brass)] text-[var(--kma-brass-ink)] hover:bg-[var(--kma-brass)]"
                    : "cursor-not-allowed border border-[var(--kma-line)] bg-[#f4efe3] text-[var(--kma-ink-muted)]"
                }`}
              >
                {isCurrentTrackPlaying ? (
                  <>
                    <Pause className="h-4 w-4" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />{" "}
                    {isPlayable ? "Play recording" : "Audio not cleared"}
                  </>
                )}
              </button>

              <Button
                variant="outline"
                size="sm"
                onClick={handleLike}
                disabled={isLikePending}
                className={`rounded-none bg-[var(--kma-surface)] text-[var(--kma-ink)] shadow-none hover:bg-[#f4efe3] hover:text-[var(--kma-ink)] ${
                  isLiked
                    ? "border-[var(--kma-brass)] bg-[#f4efe3] text-[var(--kma-brass)] hover:text-[var(--kma-brass)]"
                    : "border-[var(--kma-line)] hover:border-[var(--kma-brass)]"
                }`}
              >
                <Heart className={`mr-1.5 h-4 w-4 ${isLiked ? "fill-current" : ""}`} />
                {kmaLikes}
              </Button>

              <ShareDialog
                url={`${window.location.origin}/tracks/${track.slug}`}
                title={track.title}
                description={`${track.title} on Kulture Media Africa`}
              >
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-none border-[var(--kma-line)] bg-[var(--kma-surface)] text-[var(--kma-ink)] shadow-none hover:border-[var(--kma-brass)] hover:bg-[#f4efe3] hover:text-[var(--kma-ink)]"
                >
                  <Share2 className="mr-1.5 h-4 w-4" /> Share
                </Button>
              </ShareDialog>
            </div>

            {isPlayable ? (
              <div className="mt-6 border border-[var(--kma-line)] bg-[var(--kma-surface)] px-5 py-4">
                <TrackPlayer
                  url={track.audio_url}
                  peaks={track.peaks || []}
                  duration={track.duration}
                  height={80}
                  id={track.id}
                  urlLink={`/player?id=${track.id}`}
                  onTogglePlay={handlePlay}
                  isPlaying={isCurrentTrackPlaying}
                />
              </div>
            ) : (
              <div className="mt-6 border border-[var(--kma-line)] bg-[#f4efe3] p-4 text-sm leading-6 text-[var(--kma-ink-secondary)]">
                This recording is documented in the KMA catalogue, but audio streaming is unavailable until rights clearance is confirmed.
              </div>
            )}
          </div>

          <div>
            <img
              src={track.cover_url?.large || track.artwork_url || "/default-sq1.jpg"}
              alt={track.title}
              className="aspect-square w-full border border-[var(--kma-line)] object-cover"
            />
            {track.release && (
              <Link
                to={`/albums/${track.release.slug}`}
                className="mt-4 flex items-center gap-2 border border-[var(--kma-line)] bg-[var(--kma-surface)] p-3 text-xs hover:border-[var(--kma-brass)]"
              >
                <Disc className="h-4 w-4 text-[var(--kma-brass)]" />
                <span>
                  From release: <strong>{track.release.title}</strong>
                  {track.release.release_year ? ` (${track.release.release_year})` : ""}
                </span>
              </Link>
            )}
          </div>
        </header>

        {/* Context & Credits */}
        <section className="grid gap-10 border-b border-[var(--kma-line)] py-10 md:grid-cols-[1.4fr_0.6fr]">
          <div className="space-y-6">
            {track.story_context && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Story behind the recording
                </p>
                <p className="mt-3 whitespace-pre-line text-base leading-8 text-[var(--kma-ink-secondary)]">
                  {track.story_context}
                </p>
              </div>
            )}
            {track.description && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Catalogue notes
                </p>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[var(--kma-ink-secondary)]">
                  {track.description}
                </p>
              </div>
            )}
          </div>

          {/* Strictly separated metrics */}
          <aside className="space-y-4">
            <div className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--kma-brass)]">
                KMA listening (internal)
              </p>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[var(--kma-ink-muted)]">KMA plays</dt>
                  <dd className="font-mono font-medium">{kmaPlays.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--kma-ink-muted)]">KMA likes</dt>
                  <dd className="font-mono font-medium">{kmaLikes.toLocaleString()}</dd>
                </div>
              </dl>
            </div>

            {hasAudiusMetrics && (
              <div className="border border-[var(--kma-line)] bg-[#f4efe3] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--kma-ink-muted)]">
                  Audius-reported (external)
                </p>
                <p className="mt-1 text-[11px] leading-4 text-[var(--kma-ink-muted)]">
                  Reported directly by the upstream audio source. Kept separate from KMA listening counts.
                </p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[var(--kma-ink-muted)]">Audius plays</dt>
                    <dd className="font-mono font-medium">
                      {Number(track.audius_play_count).toLocaleString()}
                    </dd>
                  </div>
                  {track.audius_favorite_count !== null &&
                    track.audius_favorite_count !== undefined && (
                      <div className="flex justify-between">
                        <dt className="text-[var(--kma-ink-muted)]">Audius favourites</dt>
                        <dd className="font-mono font-medium">
                          {Number(track.audius_favorite_count).toLocaleString()}
                        </dd>
                      </div>
                    )}
                </dl>
              </div>
            )}

            <div className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-4 text-xs leading-5 text-[var(--kma-ink-muted)]">
              <p className="font-semibold uppercase tracking-[0.16em] text-[var(--kma-ink)]">
                Rights status
              </p>
              <p className="mt-1 capitalize">
                {(track.rights_status || "unreviewed").replaceAll("_", " ")}
              </p>
              {track.isrc_code && (
                <p className="mt-2 font-mono text-[11px]">ISRC: {track.isrc_code}</p>
              )}
            </div>
          </aside>
        </section>

        {/* Linked Stories */}
        {stories.length > 0 && (
          <section className="border-b border-[var(--kma-line)] py-10">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              <BookOpen className="h-4 w-4" />
              <span>Related stories</span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {stories.map((story) => (
                <Link
                  key={story.id}
                  to={`/stories/${story.slug}`}
                  className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-5 hover:border-[var(--kma-brass)]"
                >
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[var(--kma-brass)]">
                    {story.story_type?.replaceAll("_", " ")}
                  </p>
                  <h3 className="mt-1 font-serif text-xl">{story.title}</h3>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Appears on playlists */}
        {appearsOnPlaylists.length > 0 && (
          <section className="border-b border-[var(--kma-line)] py-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              Featured in
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {appearsOnPlaylists.map((playlist) => (
                <Link
                  key={playlist.id}
                  to={`/playlists/${playlist.slug}`}
                  className="flex items-center gap-4 border border-[var(--kma-line)] bg-[var(--kma-surface)] p-3 hover:border-[var(--kma-brass)]"
                >
                  <img
                    src={playlist.cover_url?.medium || "/default-sq1.jpg"}
                    alt={playlist.title}
                    className="h-14 w-14 object-cover"
                  />
                  <div>
                    <h3 className="font-serif text-lg">{playlist.title}</h3>
                    <p className="text-xs text-[var(--kma-ink-muted)]">
                      Curated playlist · {playlist.tracks_count} tracks
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Comments */}
        <section className="pt-10">
          <h2 className="font-serif text-2xl">Listener notes</h2>
          <div className="mt-4">
            <Comments resourceType="track" resourceId={track.slug} />
          </div>
        </section>
      </div>
    </main>
  )
}
