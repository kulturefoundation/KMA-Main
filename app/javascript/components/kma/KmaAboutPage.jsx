import React from "react"
import { Link } from "react-router-dom"

export default function KmaAboutPage() {
  return (
    <main className="min-h-screen bg-[#faf8f3] text-[#0a0a08]">
      <div className="mx-auto max-w-4xl px-5 py-14 sm:px-8 lg:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#9a7938]">KMA Music Platform · Kulture Media Africa</p>
        <h1 className="mt-4 font-serif text-5xl leading-[1.06] sm:text-6xl">
          Every Play Shapes History.
        </h1>
        <div className="mt-10 space-y-6 text-base leading-8 text-[#4f4b43]">
          <p>
            KMA Music Platform is first and foremost an East African music streaming platform. Cultural preservation is what makes every listen deeper, richer, and more lasting — connecting the songs you discover directly to biographies, career timelines, credits, and verified history.
          </p>
          <p>
            Come to discover and press play. As you listen, explore the stories, collaborators, and heritage behind the sound. Every published recording is reviewed, organised, and rights-checked by KMA editors.
          </p>
          <div className="grid gap-6 border-y border-[#d9d3c6] py-8 sm:grid-cols-2">
            <div>
              <h2 className="font-serif text-2xl">Editorial Standards</h2>
              <p className="mt-2 text-sm leading-6 text-[#625d53]">
                We distinguish verified historical facts, attributed accounts, and uncertain details. We never fabricate biographies, dates, discographies, or catalogue numbers.
              </p>
            </div>
            <div>
              <h2 className="font-serif text-2xl">Rights & Estate Claims</h2>
              <p className="mt-2 text-sm leading-6 text-[#625d53]">
                Audio availability on external infrastructure does not establish archival or redistribution rights. Profile claims allow families and authorised representatives to help document history — they do not automatically transfer recording rights.
              </p>
            </div>
          </div>
          <p className="text-sm text-[#625d53]">
            Audio delivery uses replaceable external infrastructure behind KMA&apos;s own catalogue identity. KMA-originated listening metrics are recorded separately from any external provider counts.
          </p>
          <div className="flex flex-wrap gap-3 pt-4">
            <Link to="/artists" className="bg-[#0a0a08] px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-[#faf8f3]">
              Explore Artists
            </Link>
            <Link to="/legacy" className="border border-[#9a7938] px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-[#765a25]">
              Legacy Archive
            </Link>
            <Link to="/artists/apply" className="border border-[#d9d3c6] px-5 py-2.5 text-xs uppercase tracking-[0.16em] text-[#4f4b43]">
              Apply as an Artist
            </Link>
          </div>
        </div>
      </div>
    </main>
  )
}
