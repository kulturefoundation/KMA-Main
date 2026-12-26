import React from "react"
import { Link } from "react-router-dom"
import { ArrowUpRight } from "lucide-react"

const LISTEN_LINKS = [
  { label: "Explore Music", href: "/tracks" },
  { label: "Releases", href: "/albums" },
  { label: "Curated Playlists", href: "/playlists" },
  { label: "Artists", href: "/artists" },
]

const CULTURE_LINKS = [
  { label: "Stories", href: "/stories" },
  { label: "Legacy Archive", href: "/legacy" },
  { label: "About KMA Heritage Sounds", href: "/about" },
  { label: "Apply as an Artist", href: "/artists/apply" },
]

export default function Footer() {
  return (
    <footer
      className="border-t border-[var(--kma-line)] bg-[var(--kma-surface-sunken)] text-[var(--kma-ink)] transition-colors duration-300"
      aria-labelledby="footer-heading"
    >
      <h2 id="footer-heading" className="sr-only">
        Footer
      </h2>

      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-16">
        <div className="grid gap-12 lg:grid-cols-12">
          {/* Brand Column */}
          <div className="lg:col-span-5">
            <Link to="/" className="inline-flex items-center gap-3.5 group">
              <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-lg border border-[var(--kma-line-strong)] bg-[#090908] p-0.5 transition-transform duration-300 group-hover:scale-105">
                <img
                  src="/logo.png"
                  alt="KMA Heritage Sounds"
                  className="h-full w-full object-contain"
                />
              </span>
              <span className="flex flex-col">
                <span className="font-serif text-2xl font-normal leading-none tracking-[0.01em] text-[var(--kma-ink)]">
                  KMA Heritage Sounds
                </span>
                <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)]">
                  Kulture Media Africa
                </span>
              </span>
            </Link>

            <p className="mt-6 max-w-sm text-sm leading-7 text-[var(--kma-ink-secondary)]">
              Kulture Media Africa&apos;s music streaming and cultural discovery platform — built so East African music leads the listen and heritage gives every song depth.
            </p>

            <p className="mt-5 font-serif text-xl italic text-[var(--kma-brass)]">
              Every Play Shapes History.
            </p>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-7">
            <div>
              <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-ink-muted)]">
                Listen
              </h3>
              <ul className="mt-5 space-y-3 text-sm">
                {LISTEN_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      to={item.href}
                      className="text-[var(--kma-ink-secondary)] transition-colors hover:text-[var(--kma-brass)]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-ink-muted)]">
                Culture
              </h3>
              <ul className="mt-5 space-y-3 text-sm">
                {CULTURE_LINKS.map((item) => (
                  <li key={item.href}>
                    <Link
                      to={item.href}
                      className="text-[var(--kma-ink-secondary)] transition-colors hover:text-[var(--kma-brass)]"
                    >
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>

            <div className="col-span-2 sm:col-span-1">
              <h3 className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-ink-muted)]">
                Access
              </h3>
              <ul className="mt-5 space-y-3 text-sm">
                <li>
                  <Link
                    to="/search"
                    className="text-[var(--kma-ink-secondary)] transition-colors hover:text-[var(--kma-brass)]"
                  >
                    Search Catalogue
                  </Link>
                </li>
                <li>
                  <Link
                    to="/library/likes"
                    className="text-[var(--kma-ink-secondary)] transition-colors hover:text-[var(--kma-brass)]"
                  >
                    Liked Tracks
                  </Link>
                </li>
                <li>
                  <Link
                    to="/artist-workspace"
                    className="text-[var(--kma-ink-secondary)] transition-colors hover:text-[var(--kma-brass)]"
                  >
                    Artist Workspace
                  </Link>
                </li>
                <li>
                  <Link
                    to="/admin"
                    className="inline-flex items-center gap-1 text-[var(--kma-brass)] transition-colors hover:text-[var(--kma-brass-strong)]"
                  >
                    <span>Catalogue Desk</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </Link>
                </li>
              </ul>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-[var(--kma-line)] pt-7 text-xs text-[var(--kma-ink-muted)] sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} KMA Heritage Sounds · A platform by Kulture Media Africa.
          </p>
          <p className="font-mono text-[11px] uppercase tracking-[0.18em]">
            East Africa · Curated Catalogue
          </p>
        </div>
      </div>
    </footer>
  )
}
