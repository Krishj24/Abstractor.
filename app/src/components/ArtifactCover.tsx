import type { CSSProperties } from "react"
import { archiveTone, monoTone } from "@/lib/archive-palette"
import { cn } from "@/lib/utils"
import type { ArtifactCardData } from "@/lib/artifact-view"

/** All the cover needs: a full artifact card or a sneak-peek teaser both fit. */
type CoverSource = { title: string; cover: ArtifactCardData["cover"]; coverUrl: string | null }

// The uploaded cover image when there is one, over generated cover art (two hues + a motif)
// that gives every artifact its own colour and is the fallback when nothing was uploaded.

const aspectClass = {
  tall: "aspect-[4/5]",
  square: "aspect-square",
  wide: "aspect-[4/3]",
} as const

function coverStyle(a: CoverSource): CSSProperties {
  const [h1, h2] = a.cover.hues
  const mono = h1 === h2 && h1 === 0
  const from = mono ? monoTone : archiveTone(h1)
  const to = mono ? monoTone : archiveTone(h2)
  // When both hues land on the same tone, run mid -> deep of it; otherwise blend the two.
  const base = `linear-gradient(145deg, ${from.mid}, ${to.deep})`
  const light = `${from.light}e6`
  const line = `rgb(243 229 194 / 0.16)`

  switch (a.cover.shape) {
    case "orb":
      return { background: `radial-gradient(circle at 62% 38%, ${light} 0 16%, transparent 34%), ${base}` }
    case "ring":
      return {
        background: `radial-gradient(circle at 50% 55%, transparent 0 24%, ${light} 24.5% 27%, transparent 27.5% 38%, rgb(243 229 194 / 0.35) 38.5% 39.5%, transparent 40%), ${base}`,
      }
    case "grid":
      return {
        background: `repeating-linear-gradient(0deg, ${line} 0 1px, transparent 1px 22px), repeating-linear-gradient(90deg, ${line} 0 1px, transparent 1px 22px), radial-gradient(circle at 30% 70%, ${light} 0 8%, transparent 22%), ${base}`,
      }
    case "wave":
      return {
        background: `repeating-radial-gradient(circle at 0% 100%, ${line} 0 2px, transparent 2px 18px), radial-gradient(circle at 80% 20%, ${light} 0 6%, transparent 20%), ${base}`,
      }
    case "stripe":
      return {
        background: `repeating-linear-gradient(120deg, ${line} 0 10px, transparent 10px 28px), ${base}`,
      }
  }
}

export function ArtifactCover({
  artifact,
  aspect,
  className,
  showMonogram = true,
  eager = false,
}: {
  artifact: CoverSource
  aspect?: keyof typeof aspectClass | "fill"
  className?: string
  showMonogram?: boolean
  /** Load the image straight away instead of when it scrolls near (for tiles that are on screen at once). */
  eager?: boolean
}) {
  const view = artifact
  const a = aspect ?? view.cover.aspect
  return (
    <div
      className={cn("relative overflow-hidden", a !== "fill" && aspectClass[a], className)}
      style={coverStyle(view)}
      aria-hidden
    >
      {view.coverUrl ? (
        <img
          src={view.coverUrl}
          alt=""
          loading={eager ? "eager" : "lazy"}
          decoding="async"
          className="absolute inset-0 size-full object-cover" />
      ) : (
        showMonogram && (
          <span className="absolute bottom-2 left-3 font-mono text-[0.65rem] tracking-widest text-paper/85 uppercase">
            {view.title.slice(0, 2)}
          </span>
        )
      )}
    </div>
  )
}
