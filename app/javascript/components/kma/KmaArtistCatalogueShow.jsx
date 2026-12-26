import React from "react"
import { Link, useParams } from "react-router-dom"
import { get, post } from "@rails/request.js"
import { Play, Pause, ExternalLink, BookOpen, Image as ImageIcon } from "lucide-react"
import useAudioStore from "@/stores/audioStore"

const VERIFICATION_LABEL = {
  verified: "Verified",
  attributed: "Attributed",
  uncertain: "Uncertain",
}

const VERIFICATION_CLASS = {
  verified: "border-[var(--kma-brass)]/60 bg-[#9a7938]/10 text-[var(--kma-brass)]",
  attributed: "border-[var(--kma-brass)] bg-[#f4efe3] text-[var(--kma-ink-muted)]",
  uncertain: "border-[var(--kma-line)] bg-[var(--kma-surface)] text-[var(--kma-ink-muted)]",
}

function VerificationTag({ status }) {
  if (!status) return null
  return (
    <span
      className={`inline-block border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
        VERIFICATION_CLASS[status] || VERIFICATION_CLASS.uncertain
      }`}
    >
      {VERIFICATION_LABEL[status] || status}
    </span>
  )
}

export default function KmaArtistCatalogueShow() {
  const { slug } = useParams()
  const { currentTrackId, isPlaying, play, pause } = useAudioStore()
  const [data, setData] = React.useState(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [claim, setClaim] = React.useState({
    claimant_name: "",
    email: "",
    relationship: "",
    authority_statement: "",
  })
  const [submittingClaim, setSubmittingClaim] = React.useState(false)
  const [claimMessage, setClaimMessage] = React.useState("")
  const [contrib, setContrib] = React.useState({
    contributor_name: "",
    email: "",
    contribution_type: "correction",
    content: "",
    source_reference: "",
  })
  const [submittingContrib, setSubmittingContrib] = React.useState(false)
  const [contribMessage, setContribMessage] = React.useState("")

  React.useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError("")
      try {
        const response = await get(`/artists/${encodeURIComponent(slug)}.json`, {
          responseKind: "json",
        })
        if (!response.ok) throw new Error("This artist profile could not be found.")
        const result = await response.json
        if (!cancelled) setData(result)
      } catch (err) {
        if (!cancelled) setError(err.message || "Something went wrong.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => {
      cancelled = true
    }
  }, [slug])

  const submitClaim = async (event) => {
    event.preventDefault()
    setSubmittingClaim(true)
    setClaimMessage("")
    try {
      const response = await post("/legacy-artist-claims", {
        responseKind: "json",
        body: JSON.stringify({ artist_slug: slug, claim }),
      })
      const result = await response.json
      if (!response.ok) {
        throw new Error(
          result.error ||
            Object.values(result.errors || {}).flat().join(", ") ||
            "The claim could not be submitted."
        )
      }
      setClaimMessage(result.message || "Your claim has been received.")
      setClaim({
        claimant_name: "",
        email: "",
        relationship: "",
        authority_statement: "",
      })
    } catch (err) {
      setClaimMessage(err.message || "The claim could not be submitted.")
    } finally {
      setSubmittingClaim(false)
    }
  }

  const submitContribution = async (event) => {
    event.preventDefault()
    setSubmittingContrib(true)
    setContribMessage("")
    try {
      const response = await post("/legacy-contributions", {
        responseKind: "json",
        body: JSON.stringify({ artist_slug: slug, contribution: contrib }),
      })
      const result = await response.json
      if (!response.ok) {
        throw new Error(result.error || "Your contribution could not be submitted.")
      }
      setContribMessage(
        result.message ||
          "Thank you. Your contribution has been queued for editorial review."
      )
      setContrib({
        contributor_name: "",
        email: "",
        contribution_type: "correction",
        content: "",
        source_reference: "",
      })
    } catch (err) {
      setContribMessage(err.message || "Your contribution could not be submitted.")
    } finally {
      setSubmittingContrib(false)
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen bg-[var(--kma-canvas)] px-6 py-16 text-[var(--kma-ink)]">
        Loading artist record…
      </main>
    )
  }

  if (error || !data) {
    return (
      <main className="min-h-screen bg-[var(--kma-canvas)] px-6 py-16 text-[var(--kma-ink)]">
        <p>{error || "Artist not found."}</p>
        <Link className="mt-6 inline-block text-[var(--kma-brass)]" to="/artists">
          ← Back to catalogue
        </Link>
      </main>
    )
  }

  const { artist, tracks = [], releases = [], stories = [], collaborators = [] } = data
  const lifeSpan =
    artist.birth_year || artist.death_year
      ? `${artist.birth_year || "?"}–${artist.death_year || (artist.life_status === "deceased" ? "?" : "present")}`
      : null
  const timeline = Array.isArray(artist.timeline)
    ? artist.timeline.slice().sort((a, b) => (a.year || 9999) - (b.year || 9999))
    : []
  const archivalMedia = Array.isArray(artist.archival_media) ? artist.archival_media : []
  const citations = Array.isArray(artist.citations) ? artist.citations : []
  const externalLinks = Array.isArray(artist.external_links) ? artist.external_links : []

  const toggleTrackPlayback = (track) => {
    if (!track.is_playable) return
    const id = `${track.id}`
    if (isPlaying && `${currentTrackId}` === id) {
      pause()
    } else {
      play(id)
    }
  }

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)]">
      <div className="mx-auto max-w-6xl px-5 py-12 sm:px-8 lg:py-16">
        <div className="flex flex-wrap items-center gap-4 text-xs uppercase tracking-[0.2em] text-[var(--kma-brass)]">
          <Link to={artist.life_status === "deceased" ? "/legacy" : "/artists"}>
            ← {artist.life_status === "deceased" ? "Legacy Archive" : "KMA Artist Catalogue"}
          </Link>
        </div>

        {/* Hero Header */}
        <header className="mt-10 grid gap-10 border-b border-[var(--kma-line)] pb-12 lg:grid-cols-[260px_1fr]">
          <div>
            {artist.portrait_url ? (
              <figure>
                <img
                  src={artist.portrait_url}
                  alt={artist.display_name}
                  className="aspect-[4/5] w-full object-cover grayscale-[10%]"
                />
                {artist.portrait_credit && (
                  <figcaption className="mt-2 text-[11px] leading-4 text-[var(--kma-ink-muted)]">
                    Photo: {artist.portrait_credit}
                  </figcaption>
                )}
              </figure>
            ) : (
              <div className="flex aspect-[4/5] w-full items-center justify-center bg-[var(--kma-surface-raised)] font-serif text-6xl text-[var(--kma-ink-muted)]">
                {artist.display_name?.charAt(0)}
              </div>
            )}
          </div>

          <div className="flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-[0.24em] text-[var(--kma-brass)]">
                  {artist.catalogue_tier} · {artist.life_status}
                </span>
                <VerificationTag status={artist.verification_status} />
              </div>

              <h1 className="mt-4 font-serif text-5xl leading-[1.03] sm:text-7xl">
                {artist.display_name}
              </h1>

              <dl className="mt-6 grid gap-4 border-y border-[var(--kma-line)] py-4 text-xs sm:grid-cols-3">
                <div>
                  <dt className="uppercase tracking-[0.16em] text-[var(--kma-ink-muted)]">Origin</dt>
                  <dd className="mt-1 font-medium text-[var(--kma-ink)]">
                    {(() => {
                      const seen = new Set()
                      const parts = [artist.place_of_origin, artist.region, artist.country]
                        .filter(Boolean)
                        .flatMap((value) => String(value).split(","))
                        .map((part) => part.trim())
                        .filter((part) => {
                          const key = part.toLowerCase()
                          if (!part || seen.has(key)) return false
                          seen.add(key)
                          return true
                        })
                      return parts.length > 0 ? parts.join(", ") : "Not recorded"
                    })()}
                  </dd>
                </div>
                <div>
                  <dt className="uppercase tracking-[0.16em] text-[var(--kma-ink-muted)]">Years</dt>
                  <dd className="mt-1 font-medium text-[var(--kma-ink)]">
                    {artist.active_years || lifeSpan || "Not recorded"}
                    {artist.active_years && lifeSpan ? ` (${lifeSpan})` : ""}
                  </dd>
                </div>
                <div>
                  <dt className="uppercase tracking-[0.16em] text-[var(--kma-ink-muted)]">Record status</dt>
                  <dd className="mt-1 font-medium capitalize text-[var(--kma-ink)]">
                    {artist.claim_status?.replaceAll("_", " ") || "Unclaimed"}
                  </dd>
                </div>
              </dl>

              {artist.biography && (
                <div className="mt-7 max-w-3xl whitespace-pre-line text-base leading-8 text-[var(--kma-ink-secondary)]">
                  {artist.biography}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Documentary Context */}
        {(artist.historical_background || artist.musical_contributions || artist.influences) && (
          <section className="grid gap-10 border-b border-[var(--kma-line)] py-12 lg:grid-cols-3">
            {artist.historical_background && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Historical background
                </p>
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[var(--kma-ink-secondary)]">
                  {artist.historical_background}
                </p>
              </div>
            )}
            {artist.musical_contributions && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Musical contributions
                </p>
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[var(--kma-ink-secondary)]">
                  {artist.musical_contributions}
                </p>
              </div>
            )}
            {artist.influences && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Influences & lineage
                </p>
                <p className="mt-4 whitespace-pre-line text-sm leading-7 text-[var(--kma-ink-secondary)]">
                  {artist.influences}
                </p>
              </div>
            )}
          </section>
        )}

        {/* Career Timeline */}
        {timeline.length > 0 && (
          <section className="border-b border-[var(--kma-line)] py-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              Chronology
            </p>
            <h2 className="mt-2 font-serif text-3xl">Timeline & milestones</h2>
            <ol className="mt-8 space-y-6 border-l border-[var(--kma-brass)] pl-6">
              {timeline.map((event) => (
                <li key={event.id || `${event.year}-${event.title}`} className="relative">
                  <span className="absolute -left-[29px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#9a7938]" />
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-xs font-semibold text-[var(--kma-brass)]">
                      {event.date_label || event.year || "Date unrecorded"}
                    </span>
                    <VerificationTag status={event.verification_status} />
                  </div>
                  <h3 className="mt-1 font-serif text-xl">{event.title}</h3>
                  {event.description && (
                    <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--kma-ink-secondary)]">
                      {event.description}
                    </p>
                  )}
                  {(event.source_citation || event.source) && (
                    <p className="mt-1 text-xs text-[var(--kma-ink-muted)]">
                      Source: {event.source_citation || event.source}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
        )}

        {/* Releases */}
        {releases.length > 0 && (
          <section className="border-b border-[var(--kma-line)] py-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              Discography
            </p>
            <h2 className="mt-2 font-serif text-3xl">Releases</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {releases.map((release) => (
                <Link
                  key={release.id}
                  to={`/albums/${release.slug}`}
                  className="group border border-[var(--kma-line)] bg-[var(--kma-surface)] transition hover:border-[var(--kma-brass)]"
                >
                  {release.cover_url?.medium ? (
                    <img
                      src={release.cover_url.medium}
                      alt={release.title}
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <div className="aspect-square w-full bg-[var(--kma-surface-raised)]" />
                  )}
                  <div className="p-4">
                    <p className="text-[11px] uppercase tracking-[0.16em] text-[var(--kma-brass)]">
                      {release.release_type}
                      {release.release_year ? ` · ${release.release_year}` : ""}
                    </p>
                    <h3 className="mt-1 font-serif text-xl group-hover:text-[var(--kma-brass)]">
                      {release.title}
                    </h3>
                    <p className="mt-1 text-xs text-[var(--kma-ink-muted)]">
                      {release.tracks_count} recording{release.tracks_count === 1 ? "" : "s"}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Recordings */}
        <section className="border-b border-[var(--kma-line)] py-12">
          <div className="flex items-end justify-between border-b border-[var(--kma-line)] pb-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                Documented catalogue
              </p>
              <h2 className="mt-2 font-serif text-3xl">Recordings</h2>
            </div>
            <span className="text-xs text-[var(--kma-ink-muted)]">
              {tracks.length} published record{tracks.length === 1 ? "" : "s"}
            </span>
          </div>
          {tracks.length === 0 ? (
            <p className="py-8 text-sm leading-6 text-[var(--kma-ink-muted)]">
              No recordings are currently published on this profile. KMA publishes audio only after rights and permissions are verified.
            </p>
          ) : (
            <div className="mt-4 divide-y divide-[var(--kma-line)]">
              {tracks.map((track) => {
                const isActive = isPlaying && `${currentTrackId}` === `${track.id}`
                return (
                  <div key={track.id} className="flex items-center gap-4 py-4">
                    <button
                      type="button"
                      onClick={() => toggleTrackPlayback(track)}
                      disabled={!track.is_playable}
                      aria-label={
                        !track.is_playable
                          ? "Documented only — audio not cleared for streaming"
                          : isActive
                            ? `Pause ${track.title}`
                            : `Play ${track.title}`
                      }
                      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border transition ${
                        track.is_playable
                          ? "border-[var(--kma-brass)] bg-[var(--kma-brass)] text-[var(--kma-brass-ink)] hover:bg-[var(--kma-brass)] hover:border-[var(--kma-brass)]"
                          : "cursor-not-allowed border-[var(--kma-line)] bg-[#f4efe3] text-[var(--kma-ink-muted)]"
                      }`}
                    >
                      {isActive ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 translate-x-[1px]" />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/tracks/${track.slug}`}
                        className="font-serif text-xl hover:text-[var(--kma-brass)]"
                      >
                        {track.title}
                      </Link>
                      <p className="mt-1 text-xs text-[var(--kma-ink-muted)]">
                        {[
                          track.genre,
                          track.release_year,
                          track.role ? track.role.replaceAll("_", " ") : null,
                          track.is_playable
                            ? "Streamable"
                            : "Documented only (audio not cleared)",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    </div>
                    <Link
                      to={`/tracks/${track.slug}`}
                      className="text-xs uppercase tracking-[0.14em] text-[var(--kma-brass)] hover:underline"
                    >
                      Details →
                    </Link>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Collaborators */}
        {collaborators.length > 0 && (
          <section className="border-b border-[var(--kma-line)] py-12">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              Connections
            </p>
            <h2 className="mt-2 font-serif text-3xl">Collaborators</h2>
            <div className="mt-6 flex flex-wrap gap-4">
              {collaborators.map((collab) => (
                <Link
                  key={collab.id}
                  to={`/artists/${collab.slug}`}
                  className="flex items-center gap-3 border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-3 hover:border-[var(--kma-brass)]"
                >
                  {collab.portrait_url ? (
                    <img src={collab.portrait_url} alt="" className="h-10 w-10 object-cover" />
                  ) : (
                    <div className="flex h-10 w-10 items-center justify-center bg-[var(--kma-surface-raised)] font-serif text-lg">
                      {collab.display_name?.charAt(0)}
                    </div>
                  )}
                  <span className="font-serif text-lg">{collab.display_name}</span>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Archival Media Gallery */}
        {archivalMedia.length > 0 && (
          <section className="border-b border-[var(--kma-line)] py-12">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              <ImageIcon className="h-4 w-4" />
              <span>Preserved visual archive</span>
            </div>
            <h2 className="mt-2 font-serif text-3xl">Archival photographs & material</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {archivalMedia.map((item) => (
                <figure key={item.id || item.url} className="border border-[var(--kma-line)] bg-[var(--kma-surface)]">
                  <img
                    src={item.url}
                    alt={item.alt_text || item.caption || artist.display_name}
                    className="aspect-[4/3] w-full object-cover"
                  />
                  <figcaption className="p-4 text-xs leading-5 text-[var(--kma-ink-secondary)]">
                    <p className="font-medium text-[var(--kma-ink)]">{item.caption}</p>
                    <p className="mt-1 text-[var(--kma-ink-muted)]">
                      {[item.year_label || item.year, item.credit ? `Credit: ${item.credit}` : null]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        {/* Linked Stories */}
        {stories.length > 0 && (
          <section className="border-b border-[var(--kma-line)] py-12">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
              <BookOpen className="h-4 w-4" />
              <span>Editorial essays & context</span>
            </div>
            <h2 className="mt-2 font-serif text-3xl">Connected stories</h2>
            <div className="mt-6 grid gap-6 sm:grid-cols-2">
              {stories.map((story) => (
                <Link
                  key={story.id}
                  to={`/stories/${story.slug}`}
                  className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-6 transition hover:border-[var(--kma-brass)]"
                >
                  <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--kma-brass)]">
                    {story.story_type?.replaceAll("_", " ")}
                  </p>
                  <h3 className="mt-2 font-serif text-2xl">{story.title}</h3>
                  {story.subtitle && (
                    <p className="mt-2 text-sm leading-6 text-[var(--kma-ink-secondary)]">{story.subtitle}</p>
                  )}
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* Citations & External Links */}
        {(citations.length > 0 || externalLinks.length > 0) && (
          <section className="grid gap-10 border-b border-[var(--kma-line)] py-12 lg:grid-cols-2">
            {citations.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Sources & references
                </p>
                <ul className="mt-4 space-y-3 text-sm text-[var(--kma-ink-secondary)]">
                  {citations.map((src, idx) => (
                    <li key={src.id || idx} className="border-l-2 border-[var(--kma-line)] pl-4">
                      <p className="font-medium text-[var(--kma-ink)]">{src.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--kma-ink-muted)]">
                        {[src.author_or_outlet || src.author, src.publisher, src.publication_date || src.published_date]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                      {src.url && (
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-xs text-[var(--kma-brass)] hover:underline"
                        >
                          Source link <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {externalLinks.length > 0 && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Verified external links
                </p>
                <ul className="mt-4 space-y-2 text-sm">
                  {externalLinks.map((link, idx) => (
                    <li key={link.id || idx}>
                      <a
                        href={link.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-[var(--kma-ink)] hover:text-[var(--kma-brass)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-[var(--kma-brass)]" />
                        {link.label || link.url}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Suggest a Correction or Contribution */}
        <section className="border-b border-[var(--kma-line)] py-12">
          <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                Community documentation
              </p>
              <h2 className="mt-3 font-serif text-3xl">
                Suggest a correction or contribution
              </h2>
              <p className="mt-4 text-sm leading-6 text-[var(--kma-ink-muted)]">
                Have a sourced correction, discography detail, memory, or archival photograph lead? Submissions are reviewed by KMA archivists before appearing on this record.
              </p>
            </div>
            <form onSubmit={submitContribution} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">
                  Your name
                  <input
                    required
                    type="text"
                    value={contrib.contributor_name}
                    onChange={(e) =>
                      setContrib((c) => ({ ...c, contributor_name: e.target.value }))
                    }
                    className="mt-2 w-full border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-2.5 text-sm normal-case tracking-normal text-[var(--kma-ink)] outline-none focus:border-[var(--kma-brass)]"
                  />
                </label>
                <label className="block text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">
                  Email (optional)
                  <input
                    type="email"
                    value={contrib.email}
                    onChange={(e) => setContrib((c) => ({ ...c, email: e.target.value }))}
                    className="mt-2 w-full border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-2.5 text-sm normal-case tracking-normal text-[var(--kma-ink)] outline-none focus:border-[var(--kma-brass)]"
                  />
                </label>
              </div>
              <label className="block text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">
                Contribution type
                <select
                  value={contrib.contribution_type}
                  onChange={(e) =>
                    setContrib((c) => ({ ...c, contribution_type: e.target.value }))
                  }
                  className="mt-2 w-full border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-2.5 text-sm normal-case tracking-normal text-[var(--kma-ink)] outline-none focus:border-[var(--kma-brass)]"
                >
                  <option value="correction">Factual correction</option>
                  <option value="discography">Discography / credit detail</option>
                  <option value="source">Source or citation</option>
                  <option value="photograph_lead">Archival photograph lead</option>
                  <option value="memory">Historical memory / note</option>
                </select>
              </label>
              <label className="block text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">
                Details
                <textarea
                  required
                  rows={4}
                  value={contrib.content}
                  onChange={(e) => setContrib((c) => ({ ...c, content: e.target.value }))}
                  className="mt-2 w-full border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-2.5 text-sm normal-case tracking-normal text-[var(--kma-ink)] outline-none focus:border-[var(--kma-brass)]"
                />
              </label>
              <label className="block text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">
                Source reference (optional)
                <input
                  type="text"
                  placeholder="Book, newspaper, URL, or archival collection"
                  value={contrib.source_reference}
                  onChange={(e) =>
                    setContrib((c) => ({ ...c, source_reference: e.target.value }))
                  }
                  className="mt-2 w-full border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-2.5 text-sm normal-case tracking-normal text-[var(--kma-ink)] outline-none focus:border-[var(--kma-brass)]"
                />
              </label>
              <button
                disabled={submittingContrib}
                className="border border-[var(--kma-brass)] px-6 py-3 text-xs uppercase tracking-[0.16em] text-[var(--kma-ink)] transition hover:bg-[var(--kma-brass)] hover:text-[var(--kma-brass-ink)] disabled:opacity-50"
              >
                {submittingContrib ? "Sending…" : "Send for review"}
              </button>
              {contribMessage && (
                <p role="status" className="text-sm text-[var(--kma-ink-secondary)]">
                  {contribMessage}
                </p>
              )}
            </form>
          </div>
        </section>

        {/* Family / Estate Profile Claim */}
        {artist.claimable && (
          <section className="py-12">
            <div className="grid gap-8 lg:grid-cols-[0.8fr_1.2fr]">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                  Family & estate representatives
                </p>
                <h2 className="mt-3 font-serif text-3xl">Claim this artist profile</h2>
                <p className="mt-4 text-sm leading-6 text-[var(--kma-ink-muted)]">
                  If you are authorised to represent this artist or their estate, submit a verification request. A profile claim does not automatically transfer rights or grant audio publishing permissions.
                </p>
              </div>
              <form onSubmit={submitClaim} className="space-y-4">
                {[
                  ["claimant_name", "Your full name", "text"],
                  ["email", "Email address", "email"],
                  ["relationship", "Your relationship to the artist", "text"],
                ].map(([key, label, type]) => (
                  <label key={key} className="block text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">
                    {label}
                    <input
                      required
                      type={type}
                      value={claim[key]}
                      onChange={(event) =>
                        setClaim((current) => ({ ...current, [key]: event.target.value }))
                      }
                      className="mt-2 w-full border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-2.5 text-sm normal-case tracking-normal text-[var(--kma-ink)] outline-none focus:border-[var(--kma-brass)]"
                    />
                  </label>
                ))}
                <label className="block text-xs uppercase tracking-wider text-[var(--kma-ink-muted)]">
                  Explain your authority to represent the artist or estate
                  <textarea
                    required
                    rows={4}
                    value={claim.authority_statement}
                    onChange={(event) =>
                      setClaim((current) => ({
                        ...current,
                        authority_statement: event.target.value,
                      }))
                    }
                    className="mt-2 w-full border border-[var(--kma-line)] bg-[var(--kma-surface)] px-4 py-2.5 text-sm normal-case tracking-normal text-[var(--kma-ink)] outline-none focus:border-[var(--kma-brass)]"
                  />
                </label>
                <button
                  disabled={submittingClaim}
                  className="bg-[var(--kma-brass)] px-6 py-3 text-xs uppercase tracking-[0.16em] text-[var(--kma-brass-ink)] disabled:opacity-50"
                >
                  {submittingClaim ? "Submitting…" : "Submit profile claim"}
                </button>
                {claimMessage && (
                  <p role="status" className="text-sm text-[var(--kma-ink-secondary)]">
                    {claimMessage}
                  </p>
                )}
              </form>
            </div>
          </section>
        )}
      </div>
    </main>
  )
}
