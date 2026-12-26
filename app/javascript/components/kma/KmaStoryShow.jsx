import React, { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { ArrowLeft, Disc3, User } from "lucide-react"
import { KmaReveal, KmaSkeletonBlock } from "./KmaMotion"

export default function KmaStoryShow() {
  const { slug } = useParams()
  const [story, setStory] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    fetch(`/stories/${encodeURIComponent(slug)}.json`)
      .then(async (r) => {
        if (!r.ok) throw new Error("Story not found.")
        return r.json()
      })
      .then((d) => setStory(d.story))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [slug])

  if (loading) {
    return (
      <main className="min-h-screen bg-[var(--kma-canvas)] px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-4xl space-y-6">
          <KmaSkeletonBlock className="h-4 w-36" />
          <KmaSkeletonBlock className="h-14 w-3/4" />
          <KmaSkeletonBlock className="h-6 w-1/2" />
          <KmaSkeletonBlock className="h-80 w-full rounded-none" />
        </div>
      </main>
    )
  }

  if (error || !story) {
    return (
      <main className="min-h-screen bg-[var(--kma-canvas)] px-4 py-20 text-[var(--kma-ink)] sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl border border-[var(--kma-line)] bg-[var(--kma-surface)] p-10">
          <p className="font-serif text-3xl font-normal">{error || "Story not found."}</p>
          <Link
            to="/stories"
            className="mt-6 inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to stories</span>
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      <article className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <Link
          to="/stories"
          className="inline-flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.18em] text-[var(--kma-brass)] transition-colors hover:text-[var(--kma-brass-strong)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Stories & Documentation</span>
        </Link>

        <KmaReveal>
          <p className="mt-10 font-mono text-[11px] uppercase tracking-[0.22em] text-[var(--kma-brass)]">
            {story.story_type?.replaceAll("_", " ")} · {story.verification_status}
          </p>
          <h1 className="mt-4 font-serif text-4xl font-normal leading-[1.06] tracking-[-0.015em] text-[var(--kma-ink)] sm:text-5xl lg:text-6xl">
            {story.title}
          </h1>
          {story.subtitle && (
            <p className="mt-5 text-lg leading-8 text-[var(--kma-ink-secondary)]">
              {story.subtitle}
            </p>
          )}
          <p className="mt-6 border-b border-[var(--kma-line)] pb-6 text-xs uppercase tracking-[0.16em] text-[var(--kma-ink-muted)]">
            {story.author_name}
            {story.published_at ? ` · ${new Date(story.published_at).toLocaleDateString()}` : ""}
          </p>
        </KmaReveal>

        {story.cover_url && (
          <KmaReveal as="figure" className="mt-10">
            <img
              src={story.cover_url}
              alt={story.title}
              className="max-h-[540px] w-full border border-[var(--kma-line)] object-cover"
            />
            {story.cover_credit && (
              <figcaption className="mt-2.5 text-xs text-[var(--kma-ink-muted)]">
                {story.cover_credit}
              </figcaption>
            )}
          </KmaReveal>
        )}

        <KmaReveal className="mt-12 whitespace-pre-line font-sans text-[17px] leading-[1.85] text-[var(--kma-ink-secondary)]">
          {story.body}
        </KmaReveal>

        {(story.artists?.length > 0 || story.tracks?.length > 0) && (
          <KmaReveal as="section" className="mt-16 border-t border-[var(--kma-line)] pt-10">
            <h2 className="font-serif text-3xl font-normal text-[var(--kma-ink)]">
              Connected Catalogue Records
            </h2>
            <div className="mt-5 flex flex-wrap gap-3">
              {story.artists?.map((a) => (
                <Link
                  key={a.id}
                  to={`/artists/${a.slug}`}
                  className="inline-flex items-center gap-2 border border-[var(--kma-line-strong)] bg-[var(--kma-surface)] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.15em] text-[var(--kma-ink)] transition-colors hover:border-[var(--kma-brass)] hover:text-[var(--kma-brass)]"
                >
                  <User className="h-3.5 w-3.5 text-[var(--kma-brass)]" />
                  <span>{a.display_name}</span>
                </Link>
              ))}
              {story.tracks?.map((t) => (
                <Link
                  key={t.id}
                  to={`/tracks/${t.slug}`}
                  className="inline-flex items-center gap-2 border border-[var(--kma-brass)]/60 bg-[var(--kma-brass-soft)] px-4 py-2.5 text-[11px] font-medium uppercase tracking-[0.15em] text-[var(--kma-brass)] transition-colors hover:bg-[var(--kma-brass)] hover:text-[var(--kma-brass-ink)]"
                >
                  <Disc3 className="h-3.5 w-3.5" />
                  <span>{t.title}</span>
                </Link>
              ))}
            </div>
          </KmaReveal>
        )}
      </article>
    </main>
  )
}
