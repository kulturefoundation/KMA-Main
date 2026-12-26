import React, { useState } from "react"
import { motion } from "framer-motion"
import { useInfiniteScroll } from "../../hooks/useInfiniteScroll"
import I18n from "@/stores/locales"
import {
  PlaylistShowcaseCard,
  PlaylistShowcaseSkeleton,
} from "@/components/playlists/PlaylistShowcaseCard"
import { KMA_ASSETS, KMA_EASE, KmaReveal } from "@/components/kma/KmaMotion"

const PLAYLIST_TYPES = [
  { id: "all", label: "All" },
  { id: "playlist", label: "Playlists" },
  { id: "album", label: "Albums" },
  { id: "ep", label: "EPs" },
  { id: "demo", label: "Demos" },
]

export default function PlaylistsIndex() {
  const [selectedType, setSelectedType] = useState("all")

  const {
    items: playlists,
    loading,
    lastElementRef,
  } = useInfiniteScroll(`/playlists.json${selectedType !== "all" ? `?type=${selectedType}` : ""}`)
  const showInitialSkeletons = loading && playlists.length === 0
  const showLoadingMoreSkeletons = loading && playlists.length > 0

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
        <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-22">
          <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-[#d2b066]">
            Listening Sessions · KMA Heritage Sounds
          </p>
          <h1 className="mt-4 font-serif text-5xl font-normal leading-[1.03] tracking-[-0.02em] sm:text-6xl">
            Curated Playlists
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-[#cac2b2]">
            Guided listening journeys linking East African genres, eras, regions, and stories.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="mb-10 flex flex-wrap gap-2 border-b border-[var(--kma-line)] pb-6">
          {PLAYLIST_TYPES.map((type) => (
            <button
              key={type.id}
              type="button"
              onClick={() => setSelectedType(type.id)}
              className={`border px-4 py-2 text-[11px] font-medium uppercase tracking-[0.16em] transition-colors ${
                selectedType === type.id
                  ? "border-[var(--kma-brass)] bg-[var(--kma-brass)] text-[var(--kma-brass-ink)]"
                  : "border-[var(--kma-line)] bg-[var(--kma-surface)] text-[var(--kma-ink-secondary)] hover:border-[var(--kma-brass)]/70 hover:text-[var(--kma-ink)]"
              }`}
            >
              {type.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {playlists.map((playlist, index) => (
            <motion.div
              key={playlist.id}
              className="h-full"
              ref={index === playlists.length - 1 ? lastElementRef : null}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: Math.min(index * 0.05, 0.25), ease: KMA_EASE }}
            >
              <PlaylistShowcaseCard playlist={playlist} />
            </motion.div>
          ))}

          {showInitialSkeletons &&
            Array.from({ length: 6 }).map((_, index) => (
              <PlaylistShowcaseSkeleton key={`playlist-skeleton-${index}`} />
            ))}
        </div>

        {showLoadingMoreSkeletons && (
          <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 3 }).map((_, index) => (
              <PlaylistShowcaseSkeleton key={`playlist-loading-more-${index}`} />
            ))}
          </div>
        )}

        {playlists.length === 0 && !loading && (
          <KmaReveal className="border border-[var(--kma-line)] bg-[var(--kma-surface)] p-10 text-center">
            <p className="font-serif text-3xl font-normal text-[var(--kma-ink)]">
              {I18n.t("playlists.no_playlists", { defaultValue: "No curated playlists yet." })}
            </p>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[var(--kma-ink-secondary)]">
              Listening sessions curated by KMA editors will appear here as approved tracks enter the catalogue.
            </p>
          </KmaReveal>
        )}
      </section>
    </main>
  )
}
