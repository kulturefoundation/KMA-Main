import React, { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"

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

  if (loading) return <main className="min-h-screen bg-[#faf8f3] px-6 py-16 text-[#0a0a08]">Loading story…</main>
  if (error || !story) {
    return (
      <main className="min-h-screen bg-[#faf8f3] px-6 py-16 text-[#0a0a08]">
        <p>{error || "Story not found."}</p>
        <Link to="/stories" className="mt-4 inline-block text-xs uppercase tracking-wider text-[#9a7938]">← Back to stories</Link>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-[#faf8f3] text-[#0a0a08]">
      <article className="mx-auto max-w-4xl px-5 py-14 sm:px-8 lg:py-20">
        <Link to="/stories" className="text-xs uppercase tracking-[0.2em] text-[#9a7938]">← Stories & Documentation</Link>
        <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.2em] text-[#9a7938]">
          {story.story_type.replaceAll("_", " ")} · {story.verification_status}
        </p>
        <h1 className="mt-4 font-serif text-5xl leading-[1.06] sm:text-6xl">{story.title}</h1>
        {story.subtitle && <p className="mt-5 text-lg leading-8 text-[#5e5a50]">{story.subtitle}</p>}
        <p className="mt-5 border-b border-[#d9d3c6] pb-6 text-xs uppercase tracking-wider text-[#777064]">
          {story.author_name}{story.published_at ? ` · ${new Date(story.published_at).toLocaleDateString()}` : ""}
        </p>

        {story.cover_url && (
          <figure className="mt-8">
            <img src={story.cover_url} alt={story.title} className="w-full max-h-[520px] object-cover" />
            {story.cover_credit && <figcaption className="mt-2 text-xs text-[#777064]">{story.cover_credit}</figcaption>}
          </figure>
        )}

        <div className="mt-10 whitespace-pre-line text-base leading-8 text-[#36332d]">{story.body}</div>

        {(story.artists?.length > 0 || story.tracks?.length > 0) && (
          <section className="mt-14 border-t border-[#d9d3c6] pt-8">
            <h2 className="font-serif text-2xl">Connected Catalogue Records</h2>
            <div className="mt-4 flex flex-wrap gap-3">
              {story.artists?.map((a) => (
                <Link key={a.id} to={`/artists/${a.slug}`} className="border border-[#d9d3c6] px-4 py-2 text-xs uppercase tracking-wider hover:border-[#9a7938]">
                  Artist: {a.display_name}
                </Link>
              ))}
              {story.tracks?.map((t) => (
                <Link key={t.id} to={`/tracks/${t.slug}`} className="border border-[#9a7938] px-4 py-2 text-xs uppercase tracking-wider text-[#765a25]">
                  Track: {t.title}
                </Link>
              ))}
            </div>
          </section>
        )}
      </article>
    </main>
  )
}
