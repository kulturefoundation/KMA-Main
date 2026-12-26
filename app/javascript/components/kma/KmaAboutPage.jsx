import React from "react"
import { Link } from "react-router-dom"
import { ArrowRight } from "lucide-react"
import { KMA_ASSETS, KmaReveal } from "./KmaMotion"

export default function KmaAboutPage() {
  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      {/* Editorial Hero Banner */}
      <section className="relative overflow-hidden border-b border-[var(--kma-line)] bg-[#090908] text-[#f5efe3]">
        <img
          src={KMA_ASSETS.listeningArchive}
          alt=""
          aria-hidden="true"
          className="kma-animate-ken-burns absolute inset-0 h-full w-full object-cover opacity-28"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090908] via-[#090908]/75 to-[#090908]/55" />
        <div className="relative mx-auto max-w-5xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#d2b066]">
            KMA Heritage Sounds · Kulture Media Africa
          </p>
          <h1 className="mt-5 font-serif text-5xl font-normal leading-[1.03] tracking-[-0.02em] sm:text-6xl lg:text-7xl">
            Every Play Shapes History.
          </h1>
          <p className="mt-6 max-w-2xl text-base leading-8 text-[#cac2b2] sm:text-lg">
            KMA Heritage Sounds is Kulture Media Africa&apos;s music streaming and cultural discovery platform — built so East African music leads the listen while heritage gives every recording depth.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-5xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <KmaReveal className="grid gap-10 lg:grid-cols-[1.2fr_0.8fr] lg:items-start">
          <div className="space-y-6 text-base leading-8 text-[var(--kma-ink-secondary)]">
            <p>
              Arrive wanting to discover and press play. As you explore, you uncover the biographies, career transitions, recording credits, and cultural context carried inside East African music.
            </p>
            <p>
              Unlike open upload platforms, KMA Heritage Sounds maintains a centrally curated catalogue. Every published recording is reviewed, linked to its artist record, checked for rights clarity, and approved by editorial administrators before it reaches listeners.
            </p>
            <p className="text-sm text-[var(--kma-ink-muted)]">
              Audio delivery runs behind KMA&apos;s own catalogue identity and independent listening analytics. KMA Heritage Sounds is a streaming and discovery platform by Kulture Media Africa.
            </p>
          </div>

          <div className="overflow-hidden border border-[var(--kma-line)] bg-[var(--kma-surface)]">
            <img
              src={KMA_ASSETS.percussion}
              alt="East African handcrafted percussion instruments"
              className="aspect-[4/3] w-full object-cover"
            />
            <p className="p-4 text-xs leading-5 text-[var(--kma-ink-muted)]">
              Preserving sound, context, and attribution side by side — without sacrificing the immediacy of listening.
            </p>
          </div>
        </KmaReveal>

        <KmaReveal className="mt-16 grid gap-8 border-y border-[var(--kma-line)] py-12 sm:grid-cols-2">
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)]">
              Documentation
            </p>
            <h2 className="mt-2 font-serif text-3xl font-normal text-[var(--kma-ink)]">
              Editorial Standards
            </h2>
            <p className="mt-3 text-sm leading-7 text-[var(--kma-ink-secondary)]">
              We distinguish verified historical facts, attributed accounts, and details still under research. We never fabricate biographies, dates, discographies, statistics, or catalogue numbers.
            </p>
          </div>

          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)]">
              Stewardship
            </p>
            <h2 className="mt-2 font-serif text-3xl font-normal text-[var(--kma-ink)]">
              Rights & Estate Claims
            </h2>
            <p className="mt-3 text-sm leading-7 text-[var(--kma-ink-secondary)]">
              Audio availability on external infrastructure does not establish archival or redistribution rights. Profile claims let families and authorised representatives help document history without automatically transferring recording rights.
            </p>
          </div>
        </KmaReveal>

        <KmaReveal className="mt-12 flex flex-wrap gap-3">
          <Link
            to="/tracks"
            className="inline-flex items-center gap-2 bg-[var(--kma-brass)] px-6 py-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--kma-brass-ink)] transition-colors hover:bg-[var(--kma-brass-strong)]"
          >
            <span>Explore Music</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            to="/artists"
            className="inline-flex items-center gap-2 border border-[var(--kma-line-strong)] px-5 py-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] transition-colors hover:border-[var(--kma-brass)] hover:text-[var(--kma-brass)]"
          >
            Browse Artists
          </Link>
          <Link
            to="/legacy"
            className="inline-flex items-center gap-2 border border-[var(--kma-line-strong)] px-5 py-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] transition-colors hover:border-[var(--kma-brass)] hover:text-[var(--kma-brass)]"
          >
            Legacy Archive
          </Link>
          <Link
            to="/artists/apply"
            className="inline-flex items-center gap-2 border border-[var(--kma-brass)]/60 px-5 py-3 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-brass)] transition-colors hover:bg-[var(--kma-brass)] hover:text-[var(--kma-brass-ink)]"
          >
            Apply as an Artist
          </Link>
        </KmaReveal>
      </div>
    </main>
  )
}
