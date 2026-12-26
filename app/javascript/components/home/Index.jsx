import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { get } from "@rails/request.js"
import { motion } from "framer-motion"
import {
  Play,
  Pause,
  Disc3,
  BookOpen,
  ListMusic,
  ArrowRight,
  ArrowUpRight,
} from "lucide-react"
import useAudioStore from "@/stores/audioStore"
import useAuthStore from "@/stores/authStore"
import {
  KMA_ASSETS,
  KMA_EASE,
  KmaArtwork,
  KmaEqualizer,
  KmaReveal,
  KmaSectionHeader,
  KmaSkeletonBlock,
} from "@/components/kma/KmaMotion"

function formatDuration(seconds) {
  const value = Number(seconds)
  if (!Number.isFinite(value) || value <= 0) return null
  const total = Math.floor(value)
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${mins}:${secs.toString().padStart(2, "0")}`
}

function dedupeLocation(parts) {
  const seen = new Set()
  return parts
    .filter(Boolean)
    .flatMap((value) => String(value).split(","))
    .map((part) => part.trim())
    .filter((part) => {
      const key = part.toLowerCase()
      if (!part || seen.has(key)) return false
      seen.add(key)
      return true
    })
    .join(", ")
}

function resolveArt(item) {
  if (!item) return null
  if (
    typeof item.artwork_url === "string" &&
    item.artwork_url &&
    !item.artwork_url.includes("default-sq1")
  ) {
    return item.artwork_url
  }
  const cover = item.cover_url
  if (typeof cover === "string" && cover && !cover.includes("default-sq1")) {
    return cover
  }
  if (cover && typeof cover === "object") {
    const candidate = cover.large || cover.medium || cover.small
    if (typeof candidate === "string" && candidate && !candidate.includes("default-sq1")) {
      return candidate
    }
  }
  return null
}

export default function Home() {
  const { currentUser } = useAuthStore()
  const isEditorial = Boolean(
    currentUser?.is_admin ||
      ["owner", "admin", "editor", "archivist"].includes(currentUser?.role)
  )
  const { currentTrackId, isPlaying, play, pause } = useAudioStore()
  const [loading, setLoading] = useState(true)
  const [catalogue, setCatalogue] = useState({
    artists: [],
    legacyArtists: [],
    tracks: [],
    releases: [],
    playlists: [],
    stories: [],
  })

  useEffect(() => {
    let cancelled = false
    const loadHome = async () => {
      try {
        const [artistsRes, tracksRes, releasesRes, playlistsRes, storiesRes] =
          await Promise.all([
            get("/catalogue/artists.json", { responseKind: "json" }),
            get("/home/latest_releases.json", { responseKind: "json" }),
            get("/home/releases.json", { responseKind: "json" }),
            get("/home/playlists.json", { responseKind: "json" }),
            get("/home/stories.json", { responseKind: "json" }),
          ])

        const readJsonSafe = async (res, fallback) => {
          const contentType = res?.headers?.get?.("content-type") || ""
          if (!res?.ok || !contentType.includes("application/json")) return fallback
          return await res.json
        }

        const artistsJson = await readJsonSafe(artistsRes, { artists: [] })
        const tracksJson = await readJsonSafe(tracksRes, { tracks: [] })
        const releasesJson = await readJsonSafe(releasesRes, { collection: [] })
        const playlistsJson = await readJsonSafe(playlistsRes, { collection: [] })
        const storiesJson = await readJsonSafe(storiesRes, { collection: [] })

        if (cancelled) return
        const allArtists = Array.isArray(artistsJson.artists) ? artistsJson.artists : []
        setCatalogue({
          artists: allArtists.slice(0, 6),
          legacyArtists: allArtists
            .filter((a) => a.life_status === "deceased" || a.catalogue_tier === "heritage")
            .slice(0, 4),
          tracks: Array.isArray(tracksJson.tracks) ? tracksJson.tracks : [],
          releases: Array.isArray(releasesJson.collection)
            ? releasesJson.collection.slice(0, 6)
            : [],
          playlists: Array.isArray(playlistsJson.collection)
            ? playlistsJson.collection.slice(0, 6)
            : [],
          stories: Array.isArray(storiesJson.collection)
            ? storiesJson.collection.slice(0, 4)
            : [],
        })
      } catch (err) {
        console.error("Error loading KMA Heritage Sounds home catalogue:", err)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    loadHome()
    return () => {
      cancelled = true
    }
  }, [])

  const togglePlay = (track) => {
    if (!track || !track.is_playable) return
    const id = `${track.id}`
    if (isPlaying && `${currentTrackId}` === id) {
      pause()
    } else {
      play(id)
    }
  }

  const playableTracks = catalogue.tracks.filter((t) => t.is_playable)
  const documentedTracks = catalogue.tracks.filter((t) => !t.is_playable)
  const featuredTrack = playableTracks[0] || catalogue.tracks[0] || null
  const featuredArt = resolveArt(featuredTrack) || resolveArt(catalogue.releases[0])
  const featuredPlaying =
    Boolean(featuredTrack) && isPlaying && `${currentTrackId}` === `${featuredTrack.id}`
  const featuredStory =
    (featuredTrack &&
      catalogue.stories.find(
        (story) =>
          Array.isArray(story.tracks) &&
          story.tracks.some((st) => `${st.id}` === `${featuredTrack.id}`)
      )) ||
    catalogue.stories[0] ||
    null

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      {/* Full-Bleed Atmospheric Streaming Hero */}
      <section className="relative overflow-hidden border-b border-[var(--kma-line)] bg-[#090908] text-[#f5efe3]">
        {/* Living ambient background */}
        <div className="pointer-events-none absolute inset-0">
          <img
            src={KMA_ASSETS.heroStudio}
            alt=""
            aria-hidden="true"
            className="kma-animate-ken-burns h-full w-full object-cover opacity-[0.34]"
          />
          <div className="kma-animate-ambient kma-stage-glow absolute inset-0" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090908] via-[#090908]/68 to-[#090908]/45" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#090908]/95 via-[#090908]/72 to-[#090908]/45" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 lg:py-24">
          <div className="grid items-center gap-12 lg:grid-cols-[1.18fr_0.82fr] lg:gap-16">
            {/* Hero Copy */}
            <div>
              <motion.p
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.55, ease: KMA_EASE }}
                className="text-[11px] font-medium uppercase tracking-[0.13em] text-[#d2b066] sm:tracking-[0.22em]"
              >
                KMA Heritage Sounds · Kulture Media Africa
              </motion.p>

              <motion.h1
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.72, delay: 0.08, ease: KMA_EASE }}
                className="mt-5 max-w-2xl font-serif text-[2.95rem] font-normal leading-[1.01] tracking-[-0.02em] text-[#f5efe3] sm:text-6xl lg:text-[4.65rem]"
              >
                Every Play Shapes History.
              </motion.h1>

              <motion.p
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, delay: 0.16, ease: KMA_EASE }}
                className="mt-6 max-w-xl text-base leading-7 text-[#cac2b2] sm:text-[17px]"
              >
                Stream East African music first — then step closer to the artists, traditions, and cultural stories carried inside every recording.
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6, delay: 0.24, ease: KMA_EASE }}
                className="mt-9 flex flex-wrap items-center gap-4"
              >
                {featuredTrack && featuredTrack.is_playable ? (
                  <button
                    type="button"
                    onClick={() => togglePlay(featuredTrack)}
                    className="group inline-flex min-h-[48px] items-center gap-3 bg-[#d2b066] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#090908] transition-colors hover:bg-[#e4c785]"
                  >
                    {featuredPlaying ? (
                      <>
                        <Pause className="h-4 w-4 fill-current" />
                        <span>Pause Featured</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 translate-x-[1px] fill-current transition-transform group-hover:scale-110" />
                        <span>Start Listening</span>
                      </>
                    )}
                  </button>
                ) : (
                  <Link
                    to="/tracks"
                    className="group inline-flex min-h-[48px] items-center gap-3 bg-[#d2b066] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#090908] transition-colors hover:bg-[#e4c785]"
                  >
                    <Play className="h-4 w-4 translate-x-[1px] fill-current transition-transform group-hover:scale-110" />
                    <span>Explore Music</span>
                  </Link>
                )}

                <Link
                  to="/stories"
                  className="inline-flex min-h-[48px] items-center gap-2 border border-[#3c362c] bg-[#090908]/45 px-5 py-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[#f5efe3] backdrop-blur-sm transition-colors hover:border-[#d2b066] hover:text-[#e4c785]"
                >
                  <span>Read Stories</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </motion.div>
            </div>

            {/* Spotlight Listening Card — edge-to-edge photo when no track is loaded */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.72, delay: 0.2, ease: KMA_EASE }}
              className={`border border-[#2e2920] bg-[#11100e]/88 backdrop-blur-md ${
                loading || featuredTrack ? "p-5 sm:p-6" : "overflow-hidden p-0"
              }`}
            >
              {loading ? (
                <div className="space-y-4">
                  <KmaSkeletonBlock className="aspect-[16/10] w-full rounded-none bg-[#1b1813]" />
                  <KmaSkeletonBlock className="h-3 w-28 bg-[#1b1813]" />
                  <KmaSkeletonBlock className="h-7 w-3/4 bg-[#1b1813]" />
                  <KmaSkeletonBlock className="h-4 w-1/2 bg-[#1b1813]" />
                </div>
              ) : featuredTrack ? (
                <div>
                  <div className="flex items-center justify-between gap-3 border-b border-[#26231d] pb-3.5">
                    <span className="inline-flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.2em] text-[#d2b066]">
                      {featuredPlaying && <KmaEqualizer active bars={3} className="h-3" />}
                      <span>
                        {[
                          featuredTrack.is_playable ? "On the stage" : "Featured record",
                          featuredTrack.release_year,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </span>
                    {formatDuration(featuredTrack.duration) && (
                      <span className="font-mono text-[11px] tabular-nums text-[#938b7c]">
                        {formatDuration(featuredTrack.duration)}
                      </span>
                    )}
                  </div>

                  <div className="mt-5 grid gap-5 sm:grid-cols-[152px_1fr] sm:items-center">
                    <Link
                      to={`/tracks/${featuredTrack.slug}`}
                      className="group relative block overflow-hidden border border-[#26231d]"
                    >
                      <KmaArtwork
                        src={featuredArt}
                        alt={featuredTrack.title}
                        aspect="aspect-square"
                        fallbackSrc={KMA_ASSETS.acousticStrings}
                      />
                    </Link>

                    <div className="min-w-0">
                      <h2 className="font-serif text-2xl font-normal leading-tight text-[#f5efe3] sm:text-[1.85rem]">
                        <Link
                          to={`/tracks/${featuredTrack.slug}`}
                          className="transition-colors hover:text-[#e4c785]"
                        >
                          {featuredTrack.title}
                        </Link>
                      </h2>
                      <p className="mt-1.5 text-sm text-[#cac2b2]">
                        {featuredTrack.user?.username ? (
                          <Link
                            to={`/artists/${featuredTrack.user.username}`}
                            className="hover:text-[#f5efe3] hover:underline"
                          >
                            {featuredTrack.user.display_name}
                          </Link>
                        ) : (
                          featuredTrack.user?.display_name || "KMA Heritage Sounds"
                        )}
                      </p>
                      {featuredTrack.genre && (
                        <p className="mt-1 text-xs text-[#938b7c]">{featuredTrack.genre}</p>
                      )}

                      {featuredTrack.is_playable && (
                        <button
                          type="button"
                          onClick={() => togglePlay(featuredTrack)}
                          className="mt-4 inline-flex min-h-[38px] items-center gap-2 border border-[#d2b066]/70 px-4 py-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[#e4c785] transition-colors hover:bg-[#d2b066] hover:text-[#090908]"
                        >
                          {featuredPlaying ? (
                            <>
                              <Pause className="h-3.5 w-3.5 fill-current" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
                              <span>Listen now</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {featuredStory && (
                    <div className="mt-5 border-t border-[#26231d] pt-4">
                      <p className="text-[10px] uppercase tracking-[0.2em] text-[#938b7c]">
                        Story behind the sound
                      </p>
                      <Link
                        to={`/stories/${featuredStory.slug}`}
                        className="group mt-1.5 flex items-start justify-between gap-3 text-sm leading-snug text-[#efe8da] transition-colors hover:text-[#e4c785]"
                      >
                        <span className="line-clamp-2">{featuredStory.title}</span>
                        <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#d2b066] transition-transform group-hover:translate-x-1" />
                      </Link>
                    </div>
                  )}
                </div>
              ) : (
                /* Edge-to-edge listening-room image with clean padding on text below */
                <div>
                  <div className="aspect-[16/10] w-full overflow-hidden">
                    <img
                      src={KMA_ASSETS.listeningArchive}
                      alt="KMA Heritage Sounds listening room"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="p-5 sm:p-6">
                    <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-[#d2b066]">
                      Curated Catalogue
                    </p>
                    <p className="mt-2 font-serif text-2xl font-normal leading-snug text-[#f5efe3]">
                      New East African streams are being prepared for listening.
                    </p>
                    <div className="mt-5 flex flex-wrap gap-3">
                      <Link
                        to="/artists"
                        className="inline-flex items-center gap-2 border border-[#d2b066]/70 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[#e4c785] transition-colors hover:bg-[#d2b066] hover:text-[#090908]"
                      >
                        <span>Explore Artists</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                      {isEditorial && (
                        <Link
                          to="/admin"
                          className="inline-flex items-center gap-1.5 px-3 py-2 text-[11px] uppercase tracking-[0.14em] text-[#cac2b2] transition-colors hover:text-[#f5efe3]"
                        >
                          <span>Catalogue Desk</span>
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Band 1: Listen Now (Music-First Tracklist) */}
        <section className="py-16 lg:py-20">
          <KmaReveal>
            <KmaSectionHeader
              eyebrow="Stream Now"
              title="Listen to the catalogue"
              description="Curated tracks from across East Africa, cleared for listening and paired with cultural notes."
              action={
                <Link
                  to="/tracks"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)] transition-colors hover:text-[var(--kma-brass-strong)]"
                >
                  <span>All music</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          </KmaReveal>

          {loading ? (
            <div className="mt-8 space-y-3">
              {[0, 1, 2, 3].map((idx) => (
                <div key={idx} className="flex items-center gap-4 border-b border-[var(--kma-line)] py-3.5">
                  <KmaSkeletonBlock className="h-10 w-10 rounded-full" />
                  <KmaSkeletonBlock className="h-12 w-12 rounded-sm" />
                  <div className="flex-1 space-y-2">
                    <KmaSkeletonBlock className="h-4 w-48" />
                    <KmaSkeletonBlock className="h-3 w-32" />
                  </div>
                </div>
              ))}
            </div>
          ) : playableTracks.length === 0 && documentedTracks.length === 0 ? (
            <KmaReveal className="mt-8">
              <div className="grid overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)] md:grid-cols-[0.42fr_0.58fr]">
                <div className="aspect-[16/10] md:aspect-auto">
                  <img
                    src={KMA_ASSETS.percussion}
                    alt="Traditional East African percussion instruments"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-col justify-center p-7 sm:p-10">
                  <p className="text-[11px] font-medium uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                    Listening Room Quiet
                  </p>
                  <h3 className="mt-2 font-serif text-3xl font-normal text-[var(--kma-ink)]">
                    First streams are queued for clearance
                  </h3>
                  <p className="mt-3 max-w-lg text-sm leading-7 text-[var(--kma-ink-secondary)]">
                    Tracks appear here once reviewed, connected to an artist profile, and approved for public streaming through the KMA Heritage Sounds Catalogue Desk.
                  </p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link
                      to="/artists"
                      className="inline-flex items-center gap-2 border border-[var(--kma-line-strong)] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] transition-colors hover:border-[var(--kma-brass)] hover:text-[var(--kma-brass)]"
                    >
                      <span>Browse Artists</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                    {isEditorial && (
                      <Link
                        to="/admin"
                        className="inline-flex items-center gap-2 bg-[var(--kma-brass)] px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kma-brass-ink)] transition-colors hover:bg-[var(--kma-brass-strong)]"
                      >
                        <span>Open Catalogue Desk</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            </KmaReveal>
          ) : (
            <div className="mt-8 space-y-12">
              {playableTracks.length > 0 && (
                <div className="divide-y divide-[var(--kma-line)] border-b border-[var(--kma-line)]">
                  {playableTracks.map((track, idx) => {
                    const isActive = isPlaying && `${currentTrackId}` === `${track.id}`
                    const isCurrent = `${currentTrackId}` === `${track.id}`
                    const art = resolveArt(track)
                    const duration = formatDuration(track.duration)
                    return (
                      <motion.div
                        key={track.id}
                        initial={{ opacity: 0, y: 12 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={{ once: true, amount: "some" }}
                        transition={{ duration: 0.45, delay: Math.min(idx * 0.04, 0.24), ease: KMA_EASE }}
                        className={`group flex items-center gap-3.5 py-3.5 transition-colors hover:bg-[var(--kma-surface)]/70 sm:gap-5 sm:px-3 ${
                          isCurrent ? "bg-[var(--kma-surface)]/80" : ""
                        }`}
                      >
                        <div className="hidden w-6 shrink-0 justify-end sm:flex">
                          {isActive ? (
                            <KmaEqualizer active bars={3} />
                          ) : (
                            <span className="font-mono text-xs tabular-nums text-[var(--kma-ink-muted)]">
                              {String(idx + 1).padStart(2, "0")}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => togglePlay(track)}
                          aria-label={isActive ? `Pause ${track.title}` : `Play ${track.title}`}
                          className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition-colors ${
                            isActive
                              ? "bg-[var(--kma-brass)] text-[var(--kma-brass-ink)]"
                              : "border border-[var(--kma-line-strong)] bg-[var(--kma-surface)] text-[var(--kma-ink)] group-hover:border-[var(--kma-brass)] group-hover:bg-[var(--kma-brass)] group-hover:text-[var(--kma-brass-ink)]"
                          }`}
                        >
                          {isActive ? (
                            <Pause className="h-3.5 w-3.5 fill-current" />
                          ) : (
                            <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
                          )}
                        </button>

                        <Link
                          to={`/tracks/${track.slug}`}
                          className="h-12 w-12 shrink-0 overflow-hidden border border-[var(--kma-line)]"
                        >
                          <KmaArtwork src={art} alt={track.title} aspect="aspect-square" />
                        </Link>

                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/tracks/${track.slug}`}
                            className={`block truncate font-serif text-xl font-normal leading-snug transition-colors ${
                              isCurrent
                                ? "text-[var(--kma-brass)]"
                                : "text-[var(--kma-ink)] group-hover:text-[var(--kma-brass)]"
                            }`}
                          >
                            {track.title}
                          </Link>
                          <p className="truncate text-xs text-[var(--kma-ink-muted)]">
                            {[track.user?.display_name, track.genre, track.release_year]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>

                        {duration && (
                          <span className="hidden shrink-0 font-mono text-xs tabular-nums text-[var(--kma-ink-muted)] sm:inline">
                            {duration}
                          </span>
                        )}

                        <Link
                          to={`/tracks/${track.slug}`}
                          className="hidden shrink-0 items-center gap-1 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--kma-ink-secondary)] transition-colors hover:text-[var(--kma-brass)] md:inline-flex"
                        >
                          <span>Notes</span>
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </motion.div>
                    )
                  })}
                </div>
              )}

              {documentedTracks.length > 0 && (
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                    <h3 className="text-[11px] font-medium uppercase tracking-[0.2em] text-[var(--kma-ink-muted)]">
                      Documented recordings · audio pending clearance
                    </h3>
                    <span className="font-mono text-xs tabular-nums text-[var(--kma-ink-muted)]">
                      {documentedTracks.length} entr{documentedTracks.length === 1 ? "y" : "ies"}
                    </span>
                  </div>
                  <div className="grid gap-x-10 divide-y divide-[var(--kma-line)] border-t border-[var(--kma-line)] md:grid-cols-2">
                    {documentedTracks.slice(0, 6).map((track) => (
                      <Link
                        key={track.id}
                        to={`/tracks/${track.slug}`}
                        className="group flex items-center justify-between gap-4 py-3.5 transition-colors"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-serif text-lg text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-[var(--kma-ink-muted)]">
                            {[track.user?.display_name, track.genre, "Documented record"]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[var(--kma-ink-muted)] transition-all group-hover:translate-x-1 group-hover:text-[var(--kma-brass)]" />
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Band 2: Releases & Curated Playlists */}
        <section className="grid gap-12 border-t border-[var(--kma-line)] py-16 lg:grid-cols-12 lg:gap-12 lg:py-20">
          <div className="lg:col-span-7">
            <KmaReveal>
              <KmaSectionHeader
                eyebrow="Discography"
                title="Releases"
                action={
                  <Link
                    to="/albums"
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)] hover:text-[var(--kma-brass-strong)]"
                  >
                    <span>All releases</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
            </KmaReveal>

            {catalogue.releases.length === 0 ? (
              <div className="mt-8 overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)]">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <img
                    src={KMA_ASSETS.listeningArchive}
                    alt="KMA Heritage Sounds vinyl and listening archive"
                    className="h-full w-full object-cover opacity-90"
                  />
                </div>
                <div className="p-6">
                  <p className="text-sm leading-6 text-[var(--kma-ink-secondary)]">
                    No singles, EPs, or albums have been published yet. Releases appear here once curated and cleared by KMA editorial.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-8 grid gap-6 sm:grid-cols-2">
                {catalogue.releases.map((rel, idx) => {
                  const art = resolveArt(rel)
                  return (
                    <KmaReveal key={rel.id} delay={Math.min(idx * 0.05, 0.2)}>
                      <Link
                        to={`/albums/${rel.slug}`}
                        className="group block border border-[var(--kma-line)] bg-[var(--kma-surface)] transition-colors hover:border-[var(--kma-brass)]/70"
                      >
                        <KmaArtwork
                          src={art}
                          alt={rel.title}
                          aspect="aspect-square"
                          fallbackSrc={KMA_ASSETS.acousticStrings}
                        />
                        <div className="p-4">
                          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kma-brass)]">
                            {[rel.release_type, rel.release_year].filter(Boolean).join(" · ") || "Release"}
                          </p>
                          <h3 className="mt-1.5 font-serif text-xl font-normal leading-snug text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
                            {rel.title}
                          </h3>
                          <p className="mt-1 text-xs text-[var(--kma-ink-muted)]">
                            {rel.artist?.display_name || "KMA Heritage Sounds"}
                          </p>
                        </div>
                      </Link>
                    </KmaReveal>
                  )
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <KmaReveal delay={0.06}>
              <KmaSectionHeader
                eyebrow="Listening Sessions"
                title="Curated playlists"
                action={
                  <Link
                    to="/playlists"
                    className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)] hover:text-[var(--kma-brass-strong)]"
                  >
                    <span>All playlists</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                }
              />
            </KmaReveal>

            {catalogue.playlists.length === 0 ? (
              <div className="mt-8 overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)]">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  <img
                    src={KMA_ASSETS.acousticStrings}
                    alt="Handcrafted East African stringed instrument"
                    className="h-full w-full object-cover opacity-90"
                  />
                </div>
                <div className="p-6">
                  <p className="text-sm leading-6 text-[var(--kma-ink-secondary)]">
                    Editorial listening sessions and thematic playlists will appear here as recordings enter the active catalogue.
                  </p>
                </div>
              </div>
            ) : (
              <div className="mt-8 divide-y divide-[var(--kma-line)] border-b border-[var(--kma-line)]">
                {catalogue.playlists.map((pl, idx) => {
                  const art = resolveArt(pl)
                  return (
                    <KmaReveal key={pl.id} delay={Math.min(idx * 0.05, 0.2)}>
                      <Link
                        to={`/playlists/${pl.slug}`}
                        className="group flex items-center gap-4 py-4 transition-colors hover:bg-[var(--kma-surface)]/60 sm:px-2"
                      >
                        <div className="h-16 w-16 shrink-0 overflow-hidden border border-[var(--kma-line)]">
                          <KmaArtwork src={art} alt={pl.title} aspect="aspect-square" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-serif text-xl font-normal text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
                            {pl.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--kma-ink-muted)]">
                            <span className="font-mono tabular-nums">{pl.tracks_count}</span>{" "}
                            recording{pl.tracks_count === 1 ? "" : "s"} · {pl.curator_name || "KMA Editorial"}
                          </p>
                        </div>
                        <ArrowRight className="h-4 w-4 shrink-0 text-[var(--kma-ink-muted)] transition-all group-hover:translate-x-1 group-hover:text-[var(--kma-brass)]" />
                      </Link>
                    </KmaReveal>
                  )
                })}
              </div>
            )}
          </div>
        </section>

        {/* Band 3: Artists Behind the Sound */}
        <section className="border-t border-[var(--kma-line)] py-16 lg:py-20">
          <KmaReveal>
            <KmaSectionHeader
              eyebrow="Voices & Pioneers"
              title="Featured artists"
              description="Contemporary voices and archival icons shaping the sound of East Africa."
              action={
                <Link
                  to="/artists"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)] hover:text-[var(--kma-brass-strong)]"
                >
                  <span>All artists</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          </KmaReveal>

          {loading ? (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {[0, 1, 2].map((idx) => (
                <KmaSkeletonBlock key={idx} className="h-28 w-full rounded-none" />
              ))}
            </div>
          ) : catalogue.artists.length === 0 ? (
            <p className="mt-8 text-sm text-[var(--kma-ink-secondary)]">
              Artist profiles appear here as recordings enter the KMA Heritage Sounds catalogue.
            </p>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {catalogue.artists.map((artist, idx) => {
                const origin = dedupeLocation([
                  artist.place_of_origin || artist.region,
                  artist.country,
                ])
                return (
                  <KmaReveal key={artist.id} delay={Math.min(idx * 0.05, 0.25)}>
                    <Link
                      to={`/artists/${artist.slug}`}
                      className="group flex items-center gap-4 border border-[var(--kma-line)] bg-[var(--kma-surface)] p-4 transition-colors hover:border-[var(--kma-brass)]/70"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface-raised)]">
                        {artist.portrait_url ? (
                          <img
                            src={artist.portrait_url}
                            alt={artist.display_name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-serif text-3xl text-[var(--kma-brass)]">
                            {artist.display_name?.charAt(0)}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)]">
                          {[artist.catalogue_tier, artist.life_status].filter(Boolean).join(" · ")}
                        </p>
                        <h3 className="mt-1 truncate font-serif text-2xl font-normal leading-tight text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
                          {artist.display_name}
                        </h3>
                        {origin && (
                          <p className="mt-1 truncate text-xs text-[var(--kma-ink-muted)]">
                            {origin}
                          </p>
                        )}
                      </div>
                    </Link>
                  </KmaReveal>
                )
              })}
            </div>
          )}
        </section>

        {/* Band 4: Cultural Context — Stories Behind the Music */}
        <section className="border-t border-[var(--kma-line)] py-16 lg:py-20">
          <KmaReveal>
            <KmaSectionHeader
              eyebrow="Cultural Context"
              title="Stories behind the music"
              description="Song histories, artist transitions, and editorial essays linked directly to the catalogue."
              action={
                <Link
                  to="/stories"
                  className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)] hover:text-[var(--kma-brass-strong)]"
                >
                  <span>Read all stories</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              }
            />
          </KmaReveal>

          {catalogue.stories.length === 0 ? (
            <p className="mt-8 max-w-2xl text-sm leading-7 text-[var(--kma-ink-secondary)]">
              Song histories, artist biographies, and cultural essays linked directly to the recordings you stream will appear here.
            </p>
          ) : (
            <div className="mt-8 grid gap-6 md:grid-cols-2">
              {catalogue.stories.map((story, idx) => (
                <KmaReveal key={story.id} delay={Math.min(idx * 0.06, 0.24)}>
                  <Link
                    to={`/stories/${story.slug}`}
                    className="group flex h-full flex-col justify-between border border-[var(--kma-line)] bg-[var(--kma-surface)] p-7 transition-colors hover:border-[var(--kma-brass)]/70"
                  >
                    <div>
                      <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                        {story.story_type?.replaceAll("_", " ") || "Editorial Essay"}
                      </p>
                      <h3 className="mt-3 font-serif text-2xl font-normal leading-snug text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)] sm:text-[1.75rem]">
                        {story.title}
                      </h3>
                      {story.subtitle && (
                        <p className="mt-3 text-sm leading-6 text-[var(--kma-ink-secondary)]">
                          {story.subtitle}
                        </p>
                      )}
                    </div>
                    <span className="mt-6 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)]">
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Read story</span>
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </Link>
                </KmaReveal>
              ))}
            </div>
          )}
        </section>

        {/* Band 5: Legacy Archive */}
        <section className="border-t border-[var(--kma-line)] py-16 lg:py-20">
          {catalogue.legacyArtists.length > 0 ? (
            <>
              <KmaReveal>
                <KmaSectionHeader
                  eyebrow="Cultural Preservation"
                  title="Legacy archive"
                  description="Preserving foundational East African musicians alongside contemporary releases."
                  action={
                    <Link
                      to="/legacy"
                      className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)] hover:text-[var(--kma-brass-strong)]"
                    >
                      <span>Explore legacy archive</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  }
                />
              </KmaReveal>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {catalogue.legacyArtists.map((artist, idx) => (
                  <KmaReveal key={artist.id} delay={Math.min(idx * 0.05, 0.2)}>
                    <Link
                      to={`/artists/${artist.slug}`}
                      className="group block border border-[var(--kma-line)] bg-[var(--kma-surface)] transition-colors hover:border-[var(--kma-brass)]/70"
                    >
                      <div className="aspect-[4/5] w-full overflow-hidden bg-[var(--kma-surface-raised)]">
                        {artist.portrait_url ? (
                          <img
                            src={artist.portrait_url}
                            alt={artist.display_name}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover grayscale-[22%] transition-all duration-700 group-hover:scale-[1.04] group-hover:grayscale-0"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-serif text-5xl text-[var(--kma-brass)]">
                            {artist.display_name?.charAt(0)}
                          </div>
                        )}
                      </div>
                      <div className="p-4">
                        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kma-brass)]">
                          {[artist.country, artist.active_years].filter(Boolean).join(" · ") || "Heritage record"}
                        </p>
                        <h3 className="mt-1.5 font-serif text-2xl font-normal text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
                          {artist.display_name}
                        </h3>
                      </div>
                    </Link>
                  </KmaReveal>
                ))}
              </div>
            </>
          ) : (
            <KmaReveal>
              <div className="flex flex-col gap-6 border border-[var(--kma-line)] bg-[var(--kma-surface)] p-7 sm:flex-row sm:items-center sm:justify-between sm:p-10">
                <div className="max-w-2xl">
                  <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)]">
                    Legacy Archive & Artist Submissions
                  </p>
                  <h2 className="mt-2 font-serif text-3xl font-normal text-[var(--kma-ink)]">
                    Help preserve East African musical memory
                  </h2>
                  <p className="mt-2.5 text-sm leading-6 text-[var(--kma-ink-secondary)]">
                    We document pioneering artists alongside today&apos;s streams. Artists, estates, and researchers can submit verified profiles or leads for editorial review.
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-3">
                  <Link
                    to="/legacy"
                    className="whitespace-nowrap border border-[var(--kma-line-strong)] px-5 py-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] transition-colors hover:border-[var(--kma-brass)] hover:text-[var(--kma-brass)]"
                  >
                    Legacy Archive
                  </Link>
                  <Link
                    to="/artists/apply"
                    className="whitespace-nowrap bg-[var(--kma-brass)] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kma-brass-ink)] transition-colors hover:bg-[var(--kma-brass-strong)]"
                  >
                    Apply as an Artist
                  </Link>
                </div>
              </div>
            </KmaReveal>
          )}
        </section>
      </div>
    </main>
  )
}
