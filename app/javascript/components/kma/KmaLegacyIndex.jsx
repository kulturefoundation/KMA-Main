import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"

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
    <main className="min-h-screen bg-[#faf8f3] text-[#0a0a08]">
      <section className="mx-auto max-w-7xl px-5 py-14 sm:px-8 lg:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#9a7938]">
          The Legacy Artists Project
        </p>
        <div className="mt-5 grid gap-8 border-b border-[#d9d3c6] pb-12 lg:grid-cols-[1.35fr_0.65fr] lg:items-end">
          <div>
            <h1 className="max-w-4xl font-serif text-5xl leading-[1.04] tracking-tight sm:text-6xl lg:text-7xl">
              Preserving the musicians who shaped East African sound.
            </h1>
            <p className="mt-6 max-w-2xl text-base leading-7 text-[#5e5a50]">
              Deceased and overlooked East African artists are documented here as archival records — not ordinary user accounts. Every biography distinguishes verified facts, attributed accounts, and history still being researched.
            </p>
          </div>
          <div className="border-l border-[#c9b88f] pl-5 text-sm leading-6 text-[#6a655a]">
            Families and authorised estate representatives can submit profile claims, corrections, photographs, and source references. All additions undergo editorial verification before publication.
          </div>
        </div>

        {loading ? (
          <p className="mt-12 text-sm text-[#777064]">Loading legacy archive…</p>
        ) : artists.length === 0 ? (
          <div className="mt-12 border-y border-[#d9d3c6] py-12">
            <h2 className="font-serif text-3xl">Archival records are being researched and verified.</h2>
            <p className="mt-4 max-w-2xl text-sm leading-7 text-[#625d53]">
              KMA builds this archive carefully, artist by artist, without fabricating biographies or unverified dates. Legacy profiles appear here once documentation and rights review are complete.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link to="/artists" className="bg-[#0a0a08] px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-[#faf8f3]">
                Browse Artist Catalogue
              </Link>
              <Link to="/about" className="border border-[#9a7938] px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-[#765a25]">
                Editorial & Verification Standards
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-10 grid gap-px border border-[#d9d3c6] bg-[#d9d3c6] sm:grid-cols-2 lg:grid-cols-3">
            {artists.map((artist) => (
              <Link
                key={artist.id}
                to={`/artists/${artist.slug}`}
                className="group flex flex-col justify-between bg-[#faf8f3] p-6 transition hover:bg-white sm:p-8"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono uppercase tracking-[0.2em] text-[#9a7938]">
                    <span>{artist.active_years || "Archival record"}</span>
                    <span>{artist.verification_status}</span>
                  </div>
                  {artist.portrait_url && (
                    <img
                      src={artist.portrait_url}
                      alt={artist.display_name}
                      loading="lazy"
                      className="mt-5 h-56 w-full object-cover grayscale-[20%]"
                    />
                  )}
                  <h2 className="mt-6 font-serif text-3xl leading-tight">{artist.display_name}</h2>
                  <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#625d53]">
                    {artist.biography || artist.historical_background || "Documented archival artist profile."}
                  </p>
                </div>
                <div className="mt-6 flex items-center justify-between border-t border-[#e4dfd5] pt-4 text-xs uppercase tracking-wider text-[#6a655a]">
                  <span>
                    {(() => {
                      const seen = new Set()
                      const parts = [artist.place_of_origin, artist.country]
                        .filter(Boolean)
                        .flatMap((value) => String(value).split(","))
                        .map((part) => part.trim())
                        .filter((part) => {
                          const key = part.toLowerCase()
                          if (!part || seen.has(key)) return false
                          seen.add(key)
                          return true
                        })
                      return parts.length > 0 ? parts.join(", ") : "East Africa"
                    })()}
                  </span>
                  <span className="group-hover:text-[#9a7938]">Read archive ↗</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
