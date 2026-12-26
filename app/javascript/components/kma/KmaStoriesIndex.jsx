import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { ArrowRight, BookOpen } from "lucide-react"
import { KMA_ASSETS, KmaReveal, KmaSkeletonBlock } from "./KmaMotion"

export default function KmaStoriesIndex() {
  const [stories, setStories] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch("/stories.json")
      .then((r) => r.json())
      .then((d) => setStories(d.stories || []))
      .catch(() => setStories([]))
      .finally(() => setLoading(false))
  }, [])

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      <section className="relative overflow-hidden border-b border-[var(--kma-line)] bg-[#090908] text-[#f5efe3]">
        <img
          src={KMA_ASSETS.heroStudio}
          alt=""
          aria-hidden="true"
          className="kma-animate-ken-burns absolute inset-0 h-full w-full object-cover opacity-24"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090908] via-[#090908]/78 to-[#090908]/55" />
        <div className="relative mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:px-8 lg:py-22">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#d2b066]">
            Stories & Documentation · KMA Heritage Sounds
          </p>
          <h1 className="mt-4 max-w-3xl font-serif text-5xl font-normal leading-[1.03] tracking-[-0.02em] sm:text-6xl">
            The people, histories, and movements behind the recordings.
          </h1>
          <p className="mt-5 max-w-2xl text-base leading-7 text-[#cac2b2]">
            Song histories, editorial essays, interviews, and attributed memories published directly alongside the recordings you stream.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 lg:py-16">
        {loading ? (
          <div className="space-y-6">
            {[0, 1, 2].map((i) => (
              <KmaSkeletonBlock key={i} className="h-32 w-full rounded-none" />
            ))}
          </div>
        ) : stories.length === 0 ? (
          <KmaReveal className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-8 sm:p-12">
            <h2 className="font-serif text-3xl font-normal text-[var(--kma-ink)]">
              No stories published yet.
            </h2>
            <p className="mt-3 max-w-xl text-sm leading-7 text-[var(--kma-ink-secondary)]">
              Editorial stories appear here once researched, sourced, and published through the KMA Heritage Sounds Catalogue Desk.
            </p>
            <Link
              to="/tracks"
              className="mt-6 inline-flex items-center gap-2 border border-[var(--kma-line-strong)] px-5 py-2.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[var(--kma-ink)] hover:border-[var(--kma-brass)]"
            >
              <span>Explore Music</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </KmaReveal>
        ) : (
          <div className="divide-y divide-[var(--kma-line)] border-y border-[var(--kma-line)]">
            {stories.map((story, idx) => (
              <KmaReveal key={story.id} delay={Math.min(idx * 0.05, 0.25)}>
                <Link
                  to={`/stories/${story.slug}`}
                  className="group grid gap-6 py-9 transition-colors md:grid-cols-[1fr_auto] md:items-center"
                >
                  <div>
                    <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--kma-brass)]">
                      {story.story_type?.replaceAll("_", " ")} · {story.verification_status}
                    </p>
                    <h2 className="mt-3 font-serif text-3xl font-normal leading-snug text-[var(--kma-ink)] transition-colors group-hover:text-[var(--kma-brass)] sm:text-4xl">
                      {story.title}
                    </h2>
                    {story.subtitle && (
                      <p className="mt-2.5 max-w-2xl text-sm leading-6 text-[var(--kma-ink-secondary)]">
                        {story.subtitle}
                      </p>
                    )}
                    <p className="mt-4 text-xs uppercase tracking-[0.14em] text-[var(--kma-ink-muted)]">
                      {story.author_name}
                      {story.published_at
                        ? ` · ${new Date(story.published_at).toLocaleDateString()}`
                        : ""}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)]">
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
    </main>
  )
}
