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
      <main className="min-h-[60vh] bg-[#faf8f3] px-6 py-20 text-center text-[#0a0a08]">
        <h1 className="font-serif text-3xl">Recording not found</h1>
        <p className="mt-3 text-sm text-[#6a655a]">
          This recording is not currently published in the KMA catalogue.
        </p>
        <Link
          to="/tracks"
          className="mt-6 inline-block text-xs uppercase tracking-[0.16em] text-[#9a7938] hover:underline"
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
    <main className="min-h-screen bg-[#faf8f3] text-[#0a0a08]">
      <div className="mx-auto max-w-5xl px-5 py-12 sm:px-8">
        <Link
          to="/tracks"
          className="text-xs uppercase tracking-[0.2em] text-[#9a7938]"
        >
          ← Published catalogue
        </Link>

        <header className="mt-8 grid gap-8 border-b border-[#d9d3c6] pb-10 md:grid-cols-[1fr_280px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9a7938]">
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
              <div className="mt-4 flex flex-wrap gap-2 text-sm text-[#4f4b43]">
                {credits.map((artist, idx) => (
                  <React.Fragment key={artist.id}>
                    <Link
                      to={`/artists/${artist.slug}`}
                      className="font-medium underline-offset-4 hover:text-[#9a7938] hover:underline"
                    >
                      {artist.display_name}
                    </Link>
                    {artist.role && artist.role !== "primary" && (
                      <span className="text-xs text-[#777064]">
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
                    ? "bg-[#0a0a08] text-[#faf8f3] hover:bg-[#9a7938]"
                    : "cursor-not-allowed border border-[#d9d3c6] bg-[#f4efe3] text-[#777064]"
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
                className={`rounded-none bg-white text-[#0a0a08] shadow-none hover:bg-[#f4efe3] hover:text-[#0a0a08] ${
                  isLiked
                    ? "border-[#9a7938] bg-[#f4efe3] text-[#9a7938] hover:text-[#9a7938]"
                    : "border-[#d9d3c6] hover:border-[#9a7938]"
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
                  className="rounded-none border-[#d9d3c6] bg-white text-[#0a0a08] shadow-none hover:border-[#9a7938] hover:bg-[#f4efe3] hover:text-[#0a0a08]"
                >
                  <Share2 className="mr-1.5 h-4 w-4" /> Share
                </Button>
              </ShareDialog>
            </div>

            {isPlayable ? (
              <div className="mt-6 border border-[#d9d3c6] bg-white px-5 py-4">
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
              <div className="mt-6 border border-[#d9d3c6] bg-[#f4efe3] p-4 text-sm leading-6 text-[#5e5a50]">
                This recording is documented in the KMA catalogue, but audio streaming is unavailable until rights clearance is confirmed.
              </div>
            )}
          </div>

          <div>
            <img
              src={track.cover_url?.large || track.artwork_url || "/default-sq1.jpg"}
              alt={track.title}
              className="aspect-square w-full border border-[#d9d3c6] object-cover"
            />
            {track.release && (
              <Link
                to={`/albums/${track.release.slug}`}
                className="mt-4 flex items-center gap-2 border border-[#d9d3c6] bg-white p-3 text-xs hover:border-[#9a7938]"
              >
                <Disc className="h-4 w-4 text-[#9a7938]" />
                <span>
                  From release: <strong>{track.release.title}</strong>
                  {track.release.release_year ? ` (${track.release.release_year})` : ""}
                </span>
              </Link>
            )}
          </div>
        </header>

        {/* Context & Credits */}
        <section className="grid gap-10 border-b border-[#d9d3c6] py-10 md:grid-cols-[1.4fr_0.6fr]">
          <div className="space-y-6">
            {track.story_context && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9a7938]">
                  Story behind the recording
                </p>
                <p className="mt-3 whitespace-pre-line text-base leading-8 text-[#4f4b43]">
                  {track.story_context}
                </p>
              </div>
            )}
            {track.description && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9a7938]">
                  Catalogue notes
                </p>
                <p className="mt-3 whitespace-pre-line text-sm leading-7 text-[#4f4b43]">
                  {track.description}
                </p>
              </div>
            )}
          </div>

          {/* Strictly separated metrics */}
          <aside className="space-y-4">
            <div className="border border-[#d9d3c6] bg-white p-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#9a7938]">
                KMA listening (internal)
              </p>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-[#6a655a]">KMA plays</dt>
                  <dd className="font-mono font-medium">{kmaPlays.toLocaleString()}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[#6a655a]">KMA likes</dt>
                  <dd className="font-mono font-medium">{kmaLikes.toLocaleString()}</dd>
                </div>
              </dl>
            </div>

            {hasAudiusMetrics && (
              <div className="border border-[#d9d3c6] bg-[#f4efe3] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[#6a655a]">
                  Audius-reported (external)
                </p>
                <p className="mt-1 text-[11px] leading-4 text-[#777064]">
                  Reported directly by the upstream audio source. Kept separate from KMA listening counts.
                </p>
                <dl className="mt-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-[#6a655a]">Audius plays</dt>
                    <dd className="font-mono font-medium">
                      {Number(track.audius_play_count).toLocaleString()}
                    </dd>
                  </div>
                  {track.audius_favorite_count !== null &&
                    track.audius_favorite_count !== undefined && (
                      <div className="flex justify-between">
                        <dt className="text-[#6a655a]">Audius favourites</dt>
                        <dd className="font-mono font-medium">
                          {Number(track.audius_favorite_count).toLocaleString()}
                        </dd>
                      </div>
                    )}
                </dl>
              </div>
            )}

            <div className="border border-[#d9d3c6] bg-white p-4 text-xs leading-5 text-[#6a655a]">
              <p className="font-semibold uppercase tracking-[0.16em] text-[#0a0a08]">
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
          <section className="border-b border-[#d9d3c6] py-10">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#9a7938]">
              <BookOpen className="h-4 w-4" />
              <span>Related stories</span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {stories.map((story) => (
                <Link
                  key={story.id}
                  to={`/stories/${story.slug}`}
                  className="border border-[#d9d3c6] bg-white p-5 hover:border-[#9a7938]"
                >
                  <p className="text-[10px] uppercase tracking-[0.16em] text-[#9a7938]">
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
          <section className="border-b border-[#d9d3c6] py-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#9a7938]">
              Featured in
            </p>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {appearsOnPlaylists.map((playlist) => (
                <Link
                  key={playlist.id}
                  to={`/playlists/${playlist.slug}`}
                  className="flex items-center gap-4 border border-[#d9d3c6] bg-white p-3 hover:border-[#9a7938]"
                >
                  <img
                    src={playlist.cover_url?.medium || "/default-sq1.jpg"}
                    alt={playlist.title}
                    className="h-14 w-14 object-cover"
                  />
                  <div>
                    <h3 className="font-serif text-lg">{playlist.title}</h3>
                    <p className="text-xs text-[#777064]">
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
