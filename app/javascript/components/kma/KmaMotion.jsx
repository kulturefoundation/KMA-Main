import React from "react"
import { motion } from "framer-motion"
import { Disc3 } from "lucide-react"
import { cn } from "@/lib/utils"

import heroStudioImg from "../../../../src/assets/images/kma_hero_studio_1797855746314.jpg"
import percussionImg from "../../../../src/assets/images/kma_heritage_percussion_1797855745091.jpg"
import listeningArchiveImg from "../../../../src/assets/images/kma_listening_archive_1797855747968.jpg"
import acousticStringsImg from "../../../../src/assets/images/kma_acoustic_strings_1797855746735.jpg"

/**
 * Shared KMA Heritage Sounds motion curve — weighted, unhurried, editorial.
 */
export const KMA_EASE = [0.22, 1, 0.36, 1]

/**
 * Generated atmospheric East African music & heritage photography assets.
 */
export const KMA_ASSETS = {
  heroStudio: heroStudioImg,
  percussion: percussionImg,
  listeningArchive: listeningArchiveImg,
  acousticStrings: acousticStringsImg,
  brandMark: "/logo.png",
}

/**
 * Scroll-linked editorial reveal. Uses amount: "some" so tall blocks never stall at opacity 0.
 */
export function KmaReveal({
  children,
  className,
  delay = 0,
  y = 18,
  as = "div",
}) {
  const Component = motion[as] || motion.div
  return (
    <Component
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.62, delay, ease: KMA_EASE }}
      className={className}
    >
      {children}
    </Component>
  )
}

/**
 * Live audio equalizer bars — compositor-only scaleY animation.
 */
export function KmaEqualizer({ active = true, className, barClassName, bars = 3 }) {
  const delays = ["0ms", "180ms", "340ms", "120ms"]
  const heights = ["h-2.5", "h-3.5", "h-3", "h-2"]
  return (
    <span
      className={cn("inline-flex items-end gap-[2.5px] h-3.5", className)}
      aria-hidden="true"
    >
      {Array.from({ length: bars }).map((_, index) => (
        <span
          key={index}
          className={cn(
            "w-[2px] rounded-full bg-[var(--kma-brass)] transition-transform duration-300",
            heights[index % heights.length],
            active ? "kma-eq-bar" : "scale-y-[0.28]",
            barClassName
          )}
          style={active ? { animationDelay: delays[index % delays.length] } : undefined}
        />
      ))}
    </span>
  )
}

/**
 * Consistent artwork frame with gentle hover zoom and atmospheric fallback when cover art is absent.
 */
export function KmaArtwork({
  src,
  alt = "",
  aspect = "aspect-square",
  className,
  imgClassName,
  fallbackSrc,
  children,
}) {
  const [failed, setFailed] = React.useState(false)
  const effectiveSrc = !failed && src ? src : fallbackSrc || null

  React.useEffect(() => {
    setFailed(false)
  }, [src])

  return (
    <div
      className={cn(
        "relative overflow-hidden bg-[var(--kma-surface-raised)]",
        aspect,
        className
      )}
    >
      {effectiveSrc ? (
        <img
          src={effectiveSrc}
          alt={alt}
          loading="lazy"
          onError={() => setFailed(true)}
          className={cn(
            "h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]",
            imgClassName
          )}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_30%_25%,rgba(210,176,102,0.16),transparent_60%)] text-[var(--kma-ink-muted)]">
          <Disc3 className="h-7 w-7 opacity-60" strokeWidth={1.35} />
        </div>
      )}
      {children}
    </div>
  )
}

/**
 * Consistent editorial section header with brass eyebrow, serif heading, and optional right action.
 */
export function KmaSectionHeader({ eyebrow, title, description, action, className }) {
  return (
    <div
      className={cn(
        "flex flex-col gap-4 border-b border-[var(--kma-line)] pb-6 sm:flex-row sm:items-end sm:justify-between",
        className
      )}
    >
      <div className="max-w-2xl">
        {eyebrow && (
          <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-[var(--kma-brass)]">
            {eyebrow}
          </p>
        )}
        <h2 className="mt-2 font-serif text-3xl font-normal leading-[1.08] tracking-[-0.015em] text-[var(--kma-ink)] sm:text-4xl">
          {title}
        </h2>
        {description && (
          <p className="mt-2.5 text-sm leading-6 text-[var(--kma-ink-secondary)]">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

/**
 * Subtle shimmer skeleton block aligned with KMA surface tokens.
 */
export function KmaSkeletonBlock({ className }) {
  return <div className={cn("kma-skeleton rounded-md", className)} aria-hidden="true" />
}
