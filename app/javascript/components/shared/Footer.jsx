import React from 'react'
import { Link } from 'react-router-dom'

const Footer = () => {
  return (
    <footer className="border-t border-[#d9d3c6] bg-[#faf8f3] text-[#0a0a08] dark:border-zinc-800 dark:bg-[#0a0a08] dark:text-[#faf8f3]" aria-labelledby="footer-heading">
      <h2 id="footer-heading" className="sr-only">Footer</h2>
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-8">
        <div className="grid gap-10 md:grid-cols-3">
          <div className="space-y-4">
            <Link to="/" className="flex items-center gap-3">
              <img
                src="/logo.png"
                alt="Kulture Media Africa"
                className="h-9 w-9 rounded-md bg-[#0a0a08] object-contain p-0.5 dark:bg-transparent dark:p-0"
              />
              <span className="text-sm font-semibold tracking-tight text-foreground">
                Kulture Media Africa
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-6 text-muted-foreground">
              <strong className="font-medium text-foreground">Every Play Shapes History.</strong> An East African music streaming platform where cultural preservation deepens every listen.
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Listen
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/tracks" className="text-foreground/80 hover:text-foreground transition-colors">
                  Stream Music
                </Link>
              </li>
              <li>
                <Link to="/albums" className="text-foreground/80 hover:text-foreground transition-colors">
                  Releases
                </Link>
              </li>
              <li>
                <Link to="/playlists" className="text-foreground/80 hover:text-foreground transition-colors">
                  Curated Playlists
                </Link>
              </li>
              <li>
                <Link to="/artists" className="text-foreground/80 hover:text-foreground transition-colors">
                  Artists
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">
              Culture & Platform
            </h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/stories" className="text-foreground/80 hover:text-foreground transition-colors">
                  Stories Behind the Music
                </Link>
              </li>
              <li>
                <Link to="/legacy" className="text-foreground/80 hover:text-foreground transition-colors">
                  Legacy Archive
                </Link>
              </li>
              <li>
                <Link to="/artists/apply" className="text-foreground/80 hover:text-foreground transition-colors">
                  Apply as an Artist
                </Link>
              </li>
              <li>
                <Link to="/about" className="text-foreground/80 hover:text-foreground transition-colors">
                  About KMA Music Platform
                </Link>
              </li>
              <li>
                <Link to="/admin" className="text-[#9a7938] hover:underline transition-colors">
                  Catalogue Desk (Admin)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 border-t border-[#d9d3c6] pt-6 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
          <p className="text-xs leading-5 text-muted-foreground">
            &copy; {new Date().getFullYear()} KMA Music Platform · Kulture Media Africa.
          </p>
          <p className="text-xs leading-5 text-muted-foreground">
            Every Play Shapes History.
          </p>
        </div>
      </div>
    </footer>
  )
}

export default Footer
