import React from "react"
import { cn } from "@/lib/utils"

export function LoadingSpinner({ className, label = "Loading" }) {
  return (
    <div
      className={cn(
        "flex min-h-[220px] w-full flex-col items-center justify-center gap-3 text-[var(--kma-ink-muted)]",
        className
      )}
      role="status"
      aria-live="polite"
    >
      <span className="relative flex h-9 w-9 items-center justify-center">
        <span className="absolute inset-0 rounded-full border border-[var(--kma-line-strong)]" />
        <span className="h-9 w-9 animate-spin rounded-full border-2 border-transparent border-t-[var(--kma-brass)]" />
      </span>
      <span className="text-[11px] uppercase tracking-[0.2em]">{label}</span>
    </div>
  )
}

export default LoadingSpinner
