import React, { useState } from "react"
import { useForm } from "react-hook-form"
import { post } from "@rails/request.js"
import { Search } from "lucide-react"
import { motion } from "framer-motion"
import { useToast } from "@/hooks/use-toast"
import UserCard from "../users/UserCard"
import { MinimalTrackCell } from "../tracks/TrackCell"
import PlaylistCard from "../playlists/PlaylistCard"
import { KMA_EASE, KmaSectionHeader } from "@/components/kma/KmaMotion"

export default function SearchView() {
  const { register, handleSubmit } = useForm()
  const [results, setResults] = useState(null)
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()

  const onSubmit = async (data) => {
    setLoading(true)
    setResults(null)
    try {
      const response = await post("/search", {
        body: JSON.stringify({ q: data.q }),
        contentType: "application/json",
        responseKind: "json",
      })
      if (response.ok) {
        const json = await response.json
        setResults({
          users: Array.isArray(json.users) ? json.users : [],
          playlists: Array.isArray(json.playlists) ? json.playlists : [],
          tracks: Array.isArray(json.tracks) ? json.tracks : [],
        })
      } else {
        toast({ description: "Search failed", variant: "destructive" })
      }
    } catch {
      toast({ description: "Network error", variant: "destructive" })
    }
    setLoading(false)
  }

  return (
    <main className="min-h-screen bg-[var(--kma-canvas)] text-[var(--kma-ink)] transition-colors duration-300">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[var(--kma-brass)]">
          Discovery · KMA Heritage Sounds
        </p>
        <h1 className="mt-3 font-serif text-5xl font-normal leading-[1.04] tracking-[-0.02em] sm:text-6xl">
          Search the catalogue
        </h1>
        <p className="mt-3 max-w-xl text-sm leading-6 text-[var(--kma-ink-secondary)]">
          Find songs, artists, releases, and curated playlists across the KMA Heritage Sounds library.
        </p>

        <form onSubmit={handleSubmit(onSubmit)} className="mt-8 flex max-w-3xl flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--kma-ink-muted)]" />
            <input
              {...register("q", { required: true })}
              placeholder="Search artists, tracks, or playlists…"
              className="w-full border border-[var(--kma-line-strong)] bg-[var(--kma-surface)] py-3.5 pl-11 pr-4 text-sm text-[var(--kma-ink)] placeholder:text-[var(--kma-ink-muted)] outline-none transition-colors focus:border-[var(--kma-brass)]"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="shrink-0 bg-[var(--kma-brass)] px-7 py-3.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--kma-brass-ink)] transition-colors hover:bg-[var(--kma-brass-strong)] disabled:opacity-60"
          >
            {loading ? "Searching…" : "Search"}
          </button>
        </form>

        {!results && !loading && (
          <div className="mt-14 border-t border-[var(--kma-line)] pt-10">
            <p className="text-sm text-[var(--kma-ink-muted)]">
              Enter a track title, artist name, or playlist keyword above to explore the catalogue.
            </p>
          </div>
        )}

        {results && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: KMA_EASE }}
            className="mt-14 space-y-14"
          >
            <section>
              <KmaSectionHeader eyebrow="Recordings" title="Songs" />
              <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-5">
                {results.tracks.length > 0 ? (
                  results.tracks.map((track) => (
                    <MinimalTrackCell key={track.id} track={track} />
                  ))
                ) : (
                  <p className="col-span-full text-sm text-[var(--kma-ink-muted)]">
                    No matching songs found.
                  </p>
                )}
              </div>
            </section>

            <section>
              <KmaSectionHeader eyebrow="Voices" title="Artists" />
              <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-5">
                {results.users.length > 0 ? (
                  results.users.map((user) => (
                    <UserCard key={user.id} user={user} />
                  ))
                ) : (
                  <p className="col-span-full text-sm text-[var(--kma-ink-muted)]">
                    No matching artists found.
                  </p>
                )}
              </div>
            </section>

            <section>
              <KmaSectionHeader eyebrow="Sessions" title="Playlists" />
              <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-5">
                {results.playlists.length > 0 ? (
                  results.playlists.map((playlist) => (
                    <PlaylistCard playlist={playlist} key={playlist.id} />
                  ))
                ) : (
                  <p className="col-span-full text-sm text-[var(--kma-ink-muted)]">
                    No matching playlists found.
                  </p>
                )}
              </div>
            </section>
          </motion.div>
        )}
      </div>
    </main>
  )
}
