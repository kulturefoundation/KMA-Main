import React, { useEffect, useState } from "react"
import { Link } from "react-router-dom"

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
    <main className="min-h-screen bg-[#faf8f3] text-[#0a0a08]">
      <section className="mx-auto max-w-6xl px-5 py-14 sm:px-8 lg:py-20">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#9a7938]">
          Stories & Documentation
        </p>
        <h1 className="mt-4 max-w-3xl font-serif text-5xl leading-[1.06] sm:text-6xl">
          The people, histories and movements behind the recordings.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-7 text-[#5e5a50]">
          Song histories, archival essays, interviews, and attributed oral memories published alongside the KMA catalogue.
        </p>

        {loading ? (
          <p className="mt-12 text-sm text-[#777064]">Loading stories…</p>
        ) : stories.length === 0 ? (
          <div className="mt-12 border-y border-[#d9d3c6] py-12">
            <p className="font-serif text-2xl">No stories published yet.</p>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#625d53]">
              Editorial stories appear here once researched, sourced, and published through the KMA catalogue desk.
            </p>
          </div>
        ) : (
          <div className="mt-12 divide-y divide-[#d9d3c6] border-y border-[#d9d3c6]">
            {stories.map((story) => (
              <Link key={story.id} to={`/stories/${story.slug}`} className="group block py-8">
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#9a7938]">
                  {story.story_type.replaceAll("_", " ")} · {story.verification_status}
                </p>
                <h2 className="mt-3 font-serif text-3xl group-hover:text-[#765a25]">{story.title}</h2>
                {story.subtitle && <p className="mt-2 max-w-2xl text-sm leading-6 text-[#5e5a50]">{story.subtitle}</p>}
                <p className="mt-3 text-xs uppercase tracking-wider text-[#777064]">
                  {story.author_name}{story.published_at ? ` · ${new Date(story.published_at).toLocaleDateString()}` : ""}
                </p>
              </Link>
            ))}
          </div>
        )}
      </section>
    </main>
  )
}
