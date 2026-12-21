import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { get } from "@rails/request.js";
import { Play, Pause, Disc, BookOpen, ListMusic, ArrowRight } from "lucide-react";
import useAudioStore from "@/stores/audioStore";
import useAuthStore from "@/stores/authStore";

function formatDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) return null;
  const total = Math.floor(value);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function dedupeLocation(parts) {
  const seen = new Set();
  return parts
    .filter(Boolean)
    .flatMap((value) => String(value).split(","))
    .map((part) => part.trim())
    .filter((part) => {
      const key = part.toLowerCase();
      if (!part || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(", ");
}

function resolveArt(item) {
  if (!item) return null;
  if (typeof item.artwork_url === "string" && item.artwork_url && !item.artwork_url.includes("default-sq1")) {
    return item.artwork_url;
  }
  const cover = item.cover_url;
  if (typeof cover === "string" && cover && !cover.includes("default-sq1")) {
    return cover;
  }
  if (cover && typeof cover === "object") {
    const candidate = cover.large || cover.medium || cover.small;
    if (typeof candidate === "string" && candidate && !candidate.includes("default-sq1")) {
      return candidate;
    }
  }
  return null;
}

export default function Home() {
  const { currentUser } = useAuthStore();
  const isEditorial = Boolean(
    currentUser?.is_admin || ["owner", "admin", "editor", "archivist"].includes(currentUser?.role)
  );
  const { currentTrackId, isPlaying, play, pause } = useAudioStore();
  const [loading, setLoading] = useState(true);
  const [catalogue, setCatalogue] = useState({
    artists: [],
    legacyArtists: [],
    tracks: [],
    releases: [],
    playlists: [],
    stories: [],
  });

  useEffect(() => {
    let cancelled = false;
    const loadHome = async () => {
      try {
        const [artistsRes, tracksRes, releasesRes, playlistsRes, storiesRes] =
          await Promise.all([
            get("/catalogue/artists.json", { responseKind: "json" }),
            get("/home/latest_releases.json", { responseKind: "json" }),
            get("/home/releases.json", { responseKind: "json" }),
            get("/home/playlists.json", { responseKind: "json" }),
            get("/home/stories.json", { responseKind: "json" }),
          ]);

        const artistsJson = artistsRes.ok ? await artistsRes.json : { artists: [] };
        const tracksJson = tracksRes.ok ? await tracksRes.json : { tracks: [] };
        const releasesJson = releasesRes.ok ? await releasesRes.json : { collection: [] };
        const playlistsJson = playlistsRes.ok ? await playlistsRes.json : { collection: [] };
        const storiesJson = storiesRes.ok ? await storiesRes.json : { collection: [] };

        if (cancelled) return;
        const allArtists = Array.isArray(artistsJson.artists) ? artistsJson.artists : [];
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
        });
      } catch (err) {
        console.error("Error loading KMA home catalogue:", err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadHome();
    return () => {
      cancelled = true;
    };
  }, []);

  const togglePlay = (track) => {
    if (!track || !track.is_playable) return;
    const id = `${track.id}`;
    if (isPlaying && `${currentTrackId}` === id) {
      pause();
    } else {
      play(id);
    }
  };

  const playableTracks = catalogue.tracks.filter((t) => t.is_playable);
  const documentedTracks = catalogue.tracks.filter((t) => !t.is_playable);
  const featuredTrack = playableTracks[0] || catalogue.tracks[0] || null;
  const featuredArt = resolveArt(featuredTrack) || resolveArt(catalogue.releases[0]);
  const featuredPlaying =
    Boolean(featuredTrack) && isPlaying && `${currentTrackId}` === `${featuredTrack.id}`;
  const featuredStory =
    (featuredTrack &&
      catalogue.stories.find(
        (story) =>
          Array.isArray(story.tracks) &&
          story.tracks.some((st) => `${st.id}` === `${featuredTrack.id}`)
      )) ||
    catalogue.stories[0] ||
    null;

  return (
    <main className="min-h-screen bg-[#faf8f3] text-[#0a0a08]">
      {/* Music-First Streaming Hero */}
      <section className="border-b border-[#25221c] bg-[#0a0a08] text-[#faf8f3]">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8 lg:py-16">
          <div className="grid items-stretch gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:gap-14">
            <div className="flex flex-col justify-center">
              <p className="text-xs font-medium uppercase tracking-[0.22em] text-[#d9bc77]">
                KMA Music Platform · Kulture Media Africa
              </p>
              <h1 className="mt-4 max-w-2xl font-serif text-5xl leading-[1.02] tracking-tight text-balance sm:text-6xl lg:text-[4.25rem]">
                Every Play Shapes History.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-7 text-[#cfc9bc]">
                Stream East African music and uncover the artists, stories, and cultural significance behind every recording you press play on.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                {featuredTrack && featuredTrack.is_playable ? (
                  <button
                    type="button"
                    onClick={() => togglePlay(featuredTrack)}
                    className="inline-flex min-h-[44px] items-center gap-2.5 bg-[#c9a962] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#0a0a08] transition hover:bg-[#e2c683]"
                  >
                    {featuredPlaying ? (
                      <>
                        <Pause className="h-4 w-4 shrink-0" />
                        <span>Pause Featured</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4 shrink-0 translate-x-[1px]" />
                        <span>Play Featured Track</span>
                      </>
                    )}
                  </button>
                ) : (
                  <Link
                    to="/tracks"
                    className="inline-flex min-h-[44px] items-center gap-2 bg-[#c9a962] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#0a0a08] transition hover:bg-[#e2c683]"
                  >
                    <Play className="h-4 w-4 shrink-0 translate-x-[1px]" />
                    <span>Explore Music</span>
                  </Link>
                )}

                <Link
                  to="/tracks"
                  className="inline-flex min-h-[44px] items-center gap-2 border border-[#3a352c] px-5 py-3 text-xs font-medium uppercase tracking-[0.16em] text-[#faf8f3] transition hover:border-[#c9a962] hover:text-[#e2c683]"
                >
                  Browse Catalogue
                </Link>
              </div>
            </div>

            {/* Featured Now-Playing / Spotlight Card */}
            <div className="flex flex-col justify-between border border-[#2c271f] bg-[#14120f] p-5 sm:p-6">
              {loading ? (
                <div className="flex aspect-square w-full items-center justify-center bg-[#1c1914] text-xs uppercase tracking-[0.16em] text-[#9e9688]">
                  Loading featured stream…
                </div>
              ) : featuredTrack ? (
                <>
                  <div className="grid gap-5 sm:grid-cols-[180px_1fr] lg:grid-cols-[168px_1fr] sm:items-center">
                    <Link
                      to={`/tracks/${featuredTrack.slug}`}
                      className="group relative block aspect-square w-full overflow-hidden bg-[#1e1b16]"
                    >
                      {featuredArt ? (
                        <img
                          src={featuredArt}
                          alt={featuredTrack.title}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center text-[#c9a962]">
                          <Disc className="h-10 w-10" />
                        </div>
                      )}
                    </Link>

                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase tracking-[0.18em] text-[#d9bc77]">
                        {[
                          featuredTrack.is_playable ? "Featured stream" : "Featured record",
                          featuredTrack.release_year,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      <h2 className="mt-2 font-serif text-2xl leading-tight text-[#faf8f3] sm:text-[1.75rem]">
                        <Link
                          to={`/tracks/${featuredTrack.slug}`}
                          className="transition hover:text-[#e2c683]"
                        >
                          {featuredTrack.title}
                        </Link>
                      </h2>
                      <p className="mt-1.5 text-sm text-[#bfb8aa]">
                        {featuredTrack.user?.username ? (
                          <Link
                            to={`/artists/${featuredTrack.user.username}`}
                            className="hover:text-[#faf8f3] hover:underline"
                          >
                            {featuredTrack.user.display_name}
                          </Link>
                        ) : (
                          featuredTrack.user?.display_name || "Kulture Media Africa"
                        )}
                      </p>
                      <p className="mt-1 text-xs tabular-nums text-[#8f887a]">
                        {[
                          featuredTrack.genre,
                          formatDuration(featuredTrack.duration),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>

                      {featuredTrack.is_playable && (
                        <button
                          type="button"
                          onClick={() => togglePlay(featuredTrack)}
                          className="mt-4 inline-flex min-h-[40px] items-center gap-2 border border-[#c9a962]/70 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[#e2c683] transition hover:bg-[#c9a962] hover:text-[#0a0a08]"
                        >
                          {featuredPlaying ? (
                            <>
                              <Pause className="h-3.5 w-3.5 shrink-0" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="h-3.5 w-3.5 shrink-0 translate-x-[1px]" />
                              <span>Listen now</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {featuredStory && (
                    <div className="mt-5 border-t border-[#2c271f] pt-4">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#9e9688]">
                        Behind the recording
                      </p>
                      <Link
                        to={`/stories/${featuredStory.slug}`}
                        className="group mt-1.5 flex items-start justify-between gap-3 text-sm leading-snug text-[#e8e2d6] transition hover:text-[#e2c683]"
                      >
                        <span className="line-clamp-2">{featuredStory.title}</span>
                        <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-[#c9a962] transition-transform group-hover:translate-x-0.5" />
                      </Link>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-1 flex-col justify-center gap-3 py-8">
                  <p className="text-xs uppercase tracking-[0.18em] text-[#d9bc77]">
                    Curated streaming
                  </p>
                  <p className="font-serif text-2xl text-[#faf8f3]">
                    New East African streams are being prepared.
                  </p>
                  {isEditorial && (
                    <Link
                      to="/admin"
                      className="mt-2 inline-flex w-fit items-center gap-2 border border-[#c9a962] px-4 py-2 text-xs uppercase tracking-[0.14em] text-[#e2c683] hover:bg-[#c9a962] hover:text-[#0a0a08]"
                    >
                      Open Catalogue Desk
                    </Link>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl divide-y divide-[#d9d3c6] px-5 sm:px-8">
        {/* Band 1: Listen Now (Playable Streams first, Documented Discography distinctly below) */}
        <section className="py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7938]">
                Stream now
              </p>
              <h2 className="mt-1.5 font-serif text-3xl sm:text-4xl">Listen to the catalogue</h2>
            </div>
            <Link
              to="/tracks"
              className="whitespace-nowrap text-xs font-medium uppercase tracking-[0.16em] text-[#9a7938] hover:underline"
            >
              All tracks →
            </Link>
          </div>

          {loading ? (
            <p className="mt-8 text-sm text-[#777064]">Loading music…</p>
          ) : playableTracks.length === 0 && documentedTracks.length === 0 ? (
            <div className="mt-8 border border-[#d9d3c6] bg-white p-8">
              <p className="max-w-2xl text-sm leading-7 text-[#5e5a50]">
                No streams are live yet. Tracks appear here once reviewed, linked to an artist profile, and cleared for playback in the Catalogue Desk.
              </p>
              {isEditorial && (
                <Link
                  to="/admin"
                  className="mt-4 inline-block bg-[#0a0a08] px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-[#faf8f3] hover:bg-[#9a7938]"
                >
                  Open Catalogue Desk →
                </Link>
              )}
            </div>
          ) : (
            <div className="mt-8 space-y-10">
              {playableTracks.length > 0 && (
                <div className="divide-y divide-[#d9d3c6] border-y border-[#d9d3c6]">
                  {playableTracks.map((track, idx) => {
                    const isActive = isPlaying && `${currentTrackId}` === `${track.id}`;
                    const art = resolveArt(track);
                    const duration = formatDuration(track.duration);
                    return (
                      <div key={track.id} className="flex items-center gap-4 py-4">
                        <span className="hidden w-6 shrink-0 text-right font-mono text-xs tabular-nums text-[#8d8575] sm:inline">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        <button
                          type="button"
                          onClick={() => togglePlay(track)}
                          aria-label={isActive ? `Pause ${track.title}` : `Play ${track.title}`}
                          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#0a0a08] text-[#faf8f3] transition hover:bg-[#9a7938]"
                        >
                          {isActive ? (
                            <Pause className="h-4 w-4" />
                          ) : (
                            <Play className="h-4 w-4 translate-x-[1px]" />
                          )}
                        </button>
                        <Link
                          to={`/tracks/${track.slug}`}
                          className="h-12 w-12 shrink-0 overflow-hidden bg-[#e8e2d6]"
                        >
                          {art ? (
                            <img
                              src={art}
                              alt={track.title}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-[#8d8575]">
                              <Disc className="h-5 w-5" />
                            </div>
                          )}
                        </Link>
                        <div className="min-w-0 flex-1">
                          <Link
                            to={`/tracks/${track.slug}`}
                            className="block truncate font-serif text-xl text-[#0a0a08] transition hover:text-[#9a7938]"
                          >
                            {track.title}
                          </Link>
                          <p className="truncate text-xs text-[#6a655a]">
                            {[track.user?.display_name, track.genre, track.release_year]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        {duration && (
                          <span className="hidden shrink-0 font-mono text-xs tabular-nums text-[#6a655a] sm:inline">
                            {duration}
                          </span>
                        )}
                        <Link
                          to={`/tracks/${track.slug}`}
                          className="shrink-0 whitespace-nowrap text-xs font-medium uppercase tracking-[0.12em] text-[#9a7938] hover:underline"
                        >
                          Story & notes →
                        </Link>
                      </div>
                    );
                  })}
                </div>
              )}

              {documentedTracks.length > 0 && (
                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3">
                    <h3 className="text-xs font-semibold uppercase tracking-[0.18em] text-[#6a655a]">
                      Documented catalogue — audio pending clearance
                    </h3>
                    <span className="text-xs tabular-nums text-[#8d8575]">
                      {documentedTracks.length} recorded entr{documentedTracks.length === 1 ? "y" : "ies"}
                    </span>
                  </div>
                  <div className="grid gap-x-8 divide-y divide-[#e4dfd5] border-t border-[#e4dfd5] md:grid-cols-2">
                    {documentedTracks.slice(0, 6).map((track) => (
                      <Link
                        key={track.id}
                        to={`/tracks/${track.slug}`}
                        className="group flex items-center justify-between gap-4 py-3.5 transition"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-serif text-lg text-[#0a0a08] group-hover:text-[#9a7938]">
                            {track.title}
                          </p>
                          <p className="truncate text-xs text-[#777064]">
                            {[track.user?.display_name, track.genre, "Documented only"]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </div>
                        <span className="shrink-0 text-xs text-[#8d8575] group-hover:text-[#9a7938]">
                          Notes →
                        </span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Band 2: Releases & Curated Playlists */}
        <section className="grid gap-12 py-14 lg:grid-cols-2">
          <div>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7938]">
                  Singles, EPs & albums
                </p>
                <h2 className="mt-1.5 font-serif text-3xl">Releases</h2>
              </div>
              <Link
                to="/albums"
                className="whitespace-nowrap text-xs uppercase tracking-[0.16em] text-[#9a7938] hover:underline"
              >
                All releases →
              </Link>
            </div>
            {catalogue.releases.length === 0 ? (
              <p className="mt-6 text-sm text-[#6a655a]">
                No releases have been published yet.
              </p>
            ) : (
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                {catalogue.releases.map((rel) => {
                  const art = resolveArt(rel);
                  return (
                    <Link
                      key={rel.id}
                      to={`/albums/${rel.slug}`}
                      className="group border border-[#d9d3c6] bg-white transition hover:border-[#9a7938]"
                    >
                      <div className="aspect-square w-full overflow-hidden bg-[#e8e2d6]">
                        {art ? (
                          <img
                            src={art}
                            alt={rel.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#8d8575]">
                            <Disc className="h-8 w-8" />
                          </div>
                        )}
                      </div>
                      <div className="p-4">
                        <p className="text-[11px] uppercase tracking-[0.14em] text-[#9a7938]">
                          {[rel.release_type, rel.release_year].filter(Boolean).join(" · ")}
                        </p>
                        <h3 className="mt-1 font-serif text-xl leading-snug group-hover:text-[#9a7938]">
                          {rel.title}
                        </h3>
                        <p className="mt-1 text-xs text-[#777064]">
                          {rel.artist?.display_name || "KMA Catalogue"}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7938]">
                  Listening sessions
                </p>
                <h2 className="mt-1.5 font-serif text-3xl">Curated playlists</h2>
              </div>
              <Link
                to="/playlists"
                className="whitespace-nowrap text-xs uppercase tracking-[0.16em] text-[#9a7938] hover:underline"
              >
                All playlists →
              </Link>
            </div>
            {catalogue.playlists.length === 0 ? (
              <p className="mt-6 text-sm text-[#6a655a]">
                No curated playlists have been published yet.
              </p>
            ) : (
              <div className="mt-6 space-y-4">
                {catalogue.playlists.map((pl) => {
                  const art = resolveArt(pl);
                  return (
                    <Link
                      key={pl.id}
                      to={`/playlists/${pl.slug}`}
                      className="group flex items-center gap-4 border border-[#d9d3c6] bg-white p-4 transition hover:border-[#9a7938]"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden bg-[#e8e2d6]">
                        {art ? (
                          <img
                            src={art}
                            alt={pl.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[#8d8575]">
                            <ListMusic className="h-6 w-6" />
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="font-serif text-xl leading-snug group-hover:text-[#9a7938]">
                          {pl.title}
                        </h3>
                        <p className="mt-1 text-xs tabular-nums text-[#777064]">
                          {pl.tracks_count} recording{pl.tracks_count === 1 ? "" : "s"} · Curated by {pl.curator_name || "KMA"}
                        </p>
                      </div>
                      <ArrowRight className="h-4 w-4 shrink-0 text-[#9a7938] transition-transform group-hover:translate-x-0.5" />
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Band 3: Artists Behind the Sound */}
        <section className="py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7938]">
                Voices & pioneers
              </p>
              <h2 className="mt-1.5 font-serif text-3xl sm:text-4xl">Featured artists</h2>
            </div>
            <Link
              to="/artists"
              className="whitespace-nowrap text-xs font-medium uppercase tracking-[0.16em] text-[#9a7938] hover:underline"
            >
              All artists →
            </Link>
          </div>
          {loading ? (
            <p className="mt-8 text-sm text-[#777064]">Loading artists…</p>
          ) : catalogue.artists.length === 0 ? (
            <p className="mt-6 text-sm text-[#6a655a]">
              Artist profiles appear here as recordings enter the catalogue.
            </p>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {catalogue.artists.map((artist) => {
                const origin = dedupeLocation([
                  artist.place_of_origin || artist.region,
                  artist.country,
                ]);
                return (
                  <Link
                    key={artist.id}
                    to={`/artists/${artist.slug}`}
                    className="group flex items-center gap-4 border border-[#d9d3c6] bg-white p-4 transition hover:border-[#9a7938]"
                  >
                    {artist.portrait_url ? (
                      <img
                        src={artist.portrait_url}
                        alt={artist.display_name}
                        referrerPolicy="no-referrer"
                        className="h-16 w-16 shrink-0 object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center bg-[#e8e2d6] font-serif text-2xl text-[#8d8575]">
                        {artist.display_name?.charAt(0)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-[11px] uppercase tracking-[0.14em] text-[#9a7938]">
                        {artist.catalogue_tier} · {artist.life_status}
                      </p>
                      <h3 className="font-serif text-xl leading-snug group-hover:text-[#9a7938]">
                        {artist.display_name}
                      </h3>
                      {origin && (
                        <p className="mt-0.5 truncate text-xs text-[#777064]">
                          {origin}
                        </p>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        {/* Band 4: Cultural Context — Stories Behind the Music */}
        <section className="py-14">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7938]">
                Cultural depth
              </p>
              <h2 className="mt-1.5 font-serif text-3xl sm:text-4xl">
                Stories behind the music
              </h2>
            </div>
            <Link
              to="/stories"
              className="whitespace-nowrap text-xs font-medium uppercase tracking-[0.16em] text-[#9a7938] hover:underline"
            >
              Read all stories →
            </Link>
          </div>
          {catalogue.stories.length === 0 ? (
            <p className="mt-6 max-w-2xl text-sm leading-7 text-[#5e5a50]">
              Song histories, artist biographies, and cultural essays linked directly to the recordings you stream will appear here.
            </p>
          ) : (
            <div className="mt-8 grid gap-6 sm:grid-cols-2">
              {catalogue.stories.map((story) => (
                <Link
                  key={story.id}
                  to={`/stories/${story.slug}`}
                  className="group border border-[#d9d3c6] bg-white p-6 transition hover:border-[#9a7938]"
                >
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#9a7938]">
                    {story.story_type?.replaceAll("_", " ")}
                  </p>
                  <h3 className="mt-2 font-serif text-2xl leading-snug group-hover:text-[#9a7938]">
                    {story.title}
                  </h3>
                  {story.subtitle && (
                    <p className="mt-2 text-sm leading-6 text-[#5e5a50]">{story.subtitle}</p>
                  )}
                  <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-[#9a7938]">
                    <BookOpen className="h-3.5 w-3.5" />
                    Read story
                  </span>
                </Link>
              ))}
            </div>
          )}
        </section>

        {/* Band 5: Legacy Preservation (full grid only when populated; quiet editorial link otherwise) */}
        <section className="py-12">
          {catalogue.legacyArtists.length > 0 ? (
            <>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7938]">
                    Cultural preservation
                  </p>
                  <h2 className="mt-1.5 font-serif text-3xl">Legacy archive</h2>
                </div>
                <Link
                  to="/legacy"
                  className="whitespace-nowrap text-xs font-medium uppercase tracking-[0.16em] text-[#9a7938] hover:underline"
                >
                  Explore legacy archive →
                </Link>
              </div>
              <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
                {catalogue.legacyArtists.map((artist) => (
                  <Link
                    key={artist.id}
                    to={`/artists/${artist.slug}`}
                    className="group border border-[#d9d3c6] bg-white transition hover:border-[#9a7938]"
                  >
                    {artist.portrait_url ? (
                      <img
                        src={artist.portrait_url}
                        alt={artist.display_name}
                        referrerPolicy="no-referrer"
                        className="aspect-[4/5] w-full object-cover grayscale-[20%]"
                      />
                    ) : (
                      <div className="flex aspect-[4/5] w-full items-center justify-center bg-[#e8e2d6] font-serif text-5xl text-[#8d8575]">
                        {artist.display_name?.charAt(0)}
                      </div>
                    )}
                    <div className="p-4">
                      <p className="text-[11px] uppercase tracking-[0.16em] text-[#9a7938]">
                        {[artist.country, artist.active_years].filter(Boolean).join(" · ") || "Heritage record"}
                      </p>
                      <h3 className="mt-1 font-serif text-2xl group-hover:text-[#9a7938]">
                        {artist.display_name}
                      </h3>
                    </div>
                  </Link>
                ))}
              </div>
            </>
          ) : (
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.2em] text-[#9a7938]">
                  Legacy archive & artist submissions
                </p>
                <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[#5e5a50]">
                  We preserve the stories of pioneering East African artists alongside today&apos;s streams. Artists and estates can submit profiles or verified leads for review.
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-3">
                <Link
                  to="/legacy"
                  className="whitespace-nowrap border border-[#d9d3c6] bg-white px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-[#0a0a08] transition hover:border-[#9a7938]"
                >
                  Legacy Archive
                </Link>
                <Link
                  to="/artists/apply"
                  className="whitespace-nowrap border border-[#9a7938]/70 px-4 py-2.5 text-xs font-medium uppercase tracking-[0.14em] text-[#765a25] transition hover:bg-[#9a7938] hover:text-[#faf8f3]"
                >
                  Apply as an Artist
                </Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
