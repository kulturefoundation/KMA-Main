import React from "react"
import { Link } from "react-router-dom"
import { get } from "@rails/request.js"
import { ArrowRight, Search } from "lucide-react"
import useAuthStore from "@/stores/authStore"
import { KMA_ASSETS, KmaReveal, KmaSkeletonBlock } from "./KmaMotion"

export default function KmaArtistCatalogueIndex() {
  const { currentUser } = useAuthStore()
  const [artists, setArtists] = React.useState([])
  const [query, setQuery] = React.useState("")
  const [tier, setTier] = React.useState("")
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")

  React.useEffect(() => {
    let cancelled = false
    const load = async () => {
      setLoading(true)
      setError("")
      try {
        const params = new URLSearchParams()
        if (query.trim()) params.set("q", query.trim())
        if (tier) params.set("tier", tier)
        const response = await get(`/catalogue/artists.json?${params.toString()}`, {
          responseKind: "json",
        })
        if (!response.ok) throw new Error("The KMA Heritage Sounds catalogue could not be loaded.")
        const data = await response.json
        if (!cancelled) setArtists(data.artists || [])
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
  }, [query, tier])

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      <section className="relative overflow-hidden border-b border-[var(--kma-line)] bg-[#090908] text-[#f5efe3]">
        <img
          src={KMA_ASSETS.acousticStrings}
          alt=""
          aria-hidden="true"
          className="kma-animate-ken-burns absolute inset-0 h-full w-full object-cover opacity-26"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090908] via-[#090908]/78 to-[#090908]/55" />
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-22">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#d2b066]">
            KMA Heritage Sounds · Artist Catalogue
          </p>
          <div className="mt-4 grid gap-8 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
            <div>
              <h1 className="max-w-4xl font-serif text-5xl font-normal leading-[1.03] tracking-[-0.02em] sm:text-6xl">
                Preserve the past. Curate the present. Shape the future.
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-[#cac2b2]">
                An evolving record of East African musicians — from living recording artists to foundational heritage figures. Every profile is researched and curated by KMA editorial.
              </p>
            </div>
            <p className="border-t border-[#2e2920] pt-5 text-sm leading-6 text-[#b3aa99] lg:border-t-0 lg:pt-0">
              Artist profiles are curated editorial records, not open self-publishing accounts. Recordings appear once reviewed and cleared for listening.
            </p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        {/* Search & Filter Row */}
        <div className="flex flex-col gap-4 border-b border-[var(--kma-line)] pb-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--kma-ink-muted)]" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search artists or biographies"
              className="w-full border border-[var(--kma-line-strong)] bg-[var(--kma-surface)] py-2.5 pl-10 pr-4 text-sm text-[var(--kma-ink)] placeholder:text-[var(--kma-ink-muted)] outline-none transition-colors focus:border-[var(--kma-brass)]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              ["", "All"],
              ["heritage", "Heritage"],
              ["established", "Established"],
              ["emerging", "Emerging"],
            ].map(([value, label]) => (
              <button
                key={value || "all"}
                type="button"
                onClick={() => setTier(value)}
                className={`border px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
                  tier === value
                    ? "border-[var(--kma-brass)] bg-[var(--kma-brass)] text-[var(--kma-brass-ink)]"
                    : "border-[var(--kma-line)] bg-[var(--kma-surface)] text-[var(--kma-ink-secondary)] hover:border-[var(--kma-brass)]/70 hover:text-[var(--kma-ink)]"
                }`}
              >
                {label}
              </button>
            ))}

            <Link
              to="/artists/apply"
              className="ml-1 border border-[var(--kma-brass)]/60 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-brass)] transition-colors hover:bg-[var(--kma-brass)] hover:text-[var(--kma-brass-ink)]"
            >
              Apply
            </Link>

            {currentUser && (
              <Link
                to="/artist-workspace"
                className="border border-[var(--kma-line-strong)] px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] transition-colors hover:border-[var(--kma-brass)]"
              >
                Workspace
              </Link>
            )}
          </div>
        </div>

        {error && (
          <p className="mt-8 border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-400">
            {error}
          </p>
        )}

        {loading && (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <KmaSkeletonBlock key={i} className="h-72 w-full rounded-none" />
            ))}
          </div>
        )}

        {!loading && !error && artists.length === 0 && (
          <KmaReveal className="mt-12 border border-[var(--kma-line)] bg-[var(--kma-surface)] p-8 sm:p-10">
            <h2 className="font-serif text-3xl font-normal text-[var(--kma-ink)]">
              No verified artist records match your view yet.
            </h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-[var(--kma-ink-secondary)]">
              KMA Heritage Sounds does not fabricate biographies or publish unverified claims. Living artist profiles and heritage records appear once reviewed and approved in the Catalogue Desk.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/artists/apply"
                className="bg-[var(--kma-brass)] px-5 py-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[var(--kma-brass-ink)]"
              >
                Submit Artist Application
              </Link>
              <Link
                to="/tracks"
                className="border border-[var(--kma-line-strong)] px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] hover:border-[var(--kma-brass)]"
              >
                Explore Music
              </Link>
            </div>
          </KmaReveal>
        )}

        {!loading && artists.length > 0 && (
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {artists.map((artist, idx) => (
              <KmaReveal key={artist.id} delay={Math.min(idx * 0.04, 0.24)}>
                <Link
                  to={`/artists/${artist.slug}`}
                  className="group flex h-full flex-col justify-between overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)] transition-colors hover:border-[var(--kma-brass)]/75"
                >
                  <div>
                    <div className="aspect-[16/10] w-full overflow-hidden bg-[var(--kma-surface-raised)]">
                      {artist.portrait_url ? (
                        <img
                          src={artist.portrait_url}
                          alt={artist.display_name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_25%,rgba(210,176,102,0.16),transparent_60%)] font-serif text-5xl text-[var(--kma-brass)]">
                          {artist.display_name?.charAt(0)}
                        </div>
                      )}
                    </div>
                    <div className="p-6">
                      <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--kma-brass)]">
                        {artist.catalogue_tier} ·{" "}
                        {artist.life_status === "deceased"
                          ? "Heritage record"
                          : artist.life_status === "living"
                          ? "Living artist"
                          : "Artist record"}
                      </p>
                      <h2 className="mt-2 font-serif text-3xl font-normal leading-tight text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)]">
                        {artist.display_name}
                      </h2>
                      <p className="mt-3 line-clamp-3 text-sm leading-6 text-[var(--kma-ink-secondary)]">
                        {artist.biography || "A KMA Heritage Sounds curated artist profile."}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between border-t border-[var(--kma-line)] px-6 py-4 text-xs uppercase tracking-[0.14em] text-[var(--kma-ink-muted)]">
                    <span className="truncate">
                      {[artist.region, artist.country].filter(Boolean).join(", ") || "East Africa"}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 transition-colors group-hover:text-[var(--kma-brass)]">
                      Explore
                      <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                    </span>
                  </div>
                </Link>
              </KmaReveal>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
