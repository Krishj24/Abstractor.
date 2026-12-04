import { cn } from "@/lib/utils"
import { ArtifactCover } from "@/components/ArtifactCover"
import { type ArtifactLike, toArtifactView } from "@/lib/artifact-view"
import type { FolderColor } from "../../convex/lib/validators"

export type { FolderColor }

// A chunky paper folder with artifact covers poking out of the top.
// Used for category browsing and for people's own folders of saves.

export const folderClass: Record<FolderColor, { front: string; back: string; text: string }> = {
  yellow: { front: "bg-folder-yellow", back: "bg-folder-yellow/60", text: "text-ink" },
  orange: { front: "bg-folder-orange", back: "bg-folder-orange/60", text: "text-paper" },
  red: { front: "bg-folder-red", back: "bg-folder-red/60", text: "text-paper" },
  pink: { front: "bg-folder-pink", back: "bg-folder-pink/60", text: "text-ink" },
  violet: { front: "bg-folder-violet", back: "bg-folder-violet/60", text: "text-paper" },
  blue: { front: "bg-folder-blue", back: "bg-folder-blue/60", text: "text-paper" },
  sky: { front: "bg-folder-sky", back: "bg-folder-sky/60", text: "text-ink" },
  teal: { front: "bg-folder-teal", back: "bg-folder-teal/60", text: "text-ink" },
  green: { front: "bg-folder-green", back: "bg-folder-green/60", text: "text-ink" },
  lime: { front: "bg-folder-lime", back: "bg-folder-lime/60", text: "text-ink" },
  white: { front: "bg-folder-white", back: "bg-muted", text: "text-ink" },
}

/** The folder/category palette, in picker order. */
export const folderColors = Object.keys(folderClass) as FolderColor[]

const peek = [
  "left-[10%] -rotate-12",
  "left-[34%] rotate-3 -translate-y-[10%]",
  "left-[58%] rotate-12",
]

export function FolderArt({
  color,
  covers,
  count,
  className,
  active = false,
}: {
  color: FolderColor
  covers: ArtifactLike[]
  count?: number
  className?: string
  active?: boolean
}) {
  const c = folderClass[color]
  return (
    <div className={cn("group/folder relative aspect-[6/5] w-full", className)}>
      {/* back panel + tab */}
      <div className={cn("absolute top-[4%] left-[6%] h-[16%] w-[40%] rounded-t-2xl", c.back)} />
      <div className={cn("absolute inset-x-0 top-[14%] bottom-0 rounded-3xl", c.back)} />

      {/* covers poking out */}
      {covers.slice(0, 3).map((a, i) => (
        <div
          key={toArtifactView(a).id}
          className={cn(
            "absolute top-[6%] w-[34%] transition-transform duration-500 ease-out group-hover/folder:-translate-y-[18%]",
            peek[i],
            active && "-translate-y-[18%]"
          )}
          style={{ transitionDelay: `${i * 40}ms` }}
        >
          <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="rounded-xl shadow-lg ring-2 ring-card" />
        </div>
      ))}

      {/* front pocket */}
      <div
        className={cn(
          "absolute inset-x-0 bottom-0 flex h-[62%] items-end justify-between rounded-3xl p-4 shadow-[0_-6px_20px_-12px] shadow-foreground/30",
          c.front,
          c.text
        )}
      >
        {count !== undefined && <span className="font-mono text-xs opacity-70">{count}</span>}
      </div>
    </div>
  )
}
