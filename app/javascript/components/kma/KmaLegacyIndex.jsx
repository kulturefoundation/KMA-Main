import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRight } from "lucide-react"
import { KMA_ASSETS, KmaReveal, KmaSkeletonBlock } from "./KmaMotion"

export default function KmaLegacyIndex() {
  const [artists, setArtists] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch("/catalogue/artists.json?life_status=deceased")
      .then((r) => r.json())
      .then((d) => setArtists(d.artists || []))
      .catch(() => setArtists([]))
      .finally(() => setLoading(false))
  }, [])

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      <section className="relative overflow-hidden border-b border-[var(--kma-line)] bg-[#090908] text-[#f5efe3]">
        <img
          src={KMA_ASSETS.percussion}
          alt=""
          aria-hidden="true"
          className="kma-animate-ken-burns absolute inset-0 h-full w-full object-cover opacity-26"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090908] via-[#090908]/78 to-[#090908]/55" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-22">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#d2b066]">
            The Legacy Artists Project · KMA Heritage Sounds
          </p>
          <div className="mt-4 grid gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
            <div>
              <h1 className="max-w-4xl font-serif text-5xl font-normal leading-[1.03] tracking-[-0.02em] sm:text-6xl">
                Preserving the musicians who shaped East African sound.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-[#cac2b2]">
                Deceased and overlooked East African artists are documented here as archival records — preserving lineage, attributions, and verified history alongside living streams.
              </p>
            </div>
            <p className="border-t border-[#2e2920] pt-5 text-sm leading-6 text-[#b3aa99] lg:border-t-0 lg:pt-0">
              Families and authorised estate representatives can submit profile claims, corrections, photographs, and source references for editorial verification.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        {loading ? (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <KmaSkeletonBlock key={i} className="h-80 w-full rounded-none" />
            ))}
          </div>
        ) : artists.length === 0 ? (
          <KmaReveal className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-8 sm:p-12">
            <h2 className="font-serif text-3xl font-normal text-[var(--kma-ink)]">
              Archival records are being researched and verified.
            </h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[var(--kma-ink-secondary)]">
              KMA Heritage Sounds builds this archive artist by artist, without fabricating biographies or unverified dates. Legacy profiles appear once documentation and rights review are complete.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to="/artists"
                className="bg-[var(--kma-brass)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kma-brass-ink)]"
              >
                Browse Artist Catalogue
              </Link>
              <Link
                to="/about"
                className="border border-[var(--kma-line-strong)] px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] hover:border-[var(--kma-brass)]"
              >
                Editorial Standards
              </Link>
            </div>
          </KmaReveal>
        ) : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {artists.map((artist, idx) => {
              const seen = new Set()
              const locationLabel = [artist.place_of_origin, artist.country]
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

              return (
                <KmaReveal key={artist.id} delay={Math.min(idx * 0.04, 0.24)}>
                  <Link
                    to={`/artists/${artist.slug}`}
                    className="group flex h-full flex-col justify-between overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)] transition-colors hover:border-[var(--kma-brass)]/75"
                  >
                    <div>
                      <div className="aspect-[4/3] w-full overflow-hidden bg-[var(--kma-surface-raised)]">
                        {artist.portrait_url ? (
                          <img
                            src={artist.portrait_url}
                            alt={artist.display_name}
                            loading="lazy"
                            className="h-full w-full object-cover grayscale-[25%] transition-all duration-700 group-hover:scale-[1.04] group-hover:grayscale-0"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center font-serif text-5xl text-[var(--kma-brass)]">
                            {artist.display_name?.charAt(0)}
                          </div>
                        )}
                      </div>
                      <div className="p-6">
                        <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kma-brass)]">
                          {[artist.active_years || "Archival record", artist.verification_status]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        <h2 className="mt-2 font-serif text-3xl font-normal leading-tight text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
                          {artist.display_name}
                        </h2>
                        <p className="mt-3 line-clamp-3 text-sm leading-6 text-[var(--kma-ink-secondary)]">
                          {artist.biography ||
                            artist.historical_background ||
                            "Documented archival artist profile."}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between border-t border-[var(--kma-line)] px-6 py-4 text-xs uppercase tracking-[0.14em] text-[var(--kma-ink-muted)]">
                      <span>{locationLabel || "East Africa"}</span>
                      <span className="inline-flex items-center gap-1 transition-colors group-hover:text-[var(--kma-brass)]">
                        Read
                        <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                      </span>
                    </div>
                  </Link>
                </KmaReveal>
              )
            })}
          </div>
        )}
      </section>
    </main>
  )
}
