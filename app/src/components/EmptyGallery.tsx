import { Link } from "react-router-dom"
import { PlusIcon, TrophyIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { HandNote } from "@/components/gallery-bits"
import { cn } from "@/lib/utils"

// What the gallery shows before anyone has posted: say what the place is for, and leave
// visible empty frames where the first artifacts will hang. No fake content.

const STEPS = [
  {
    n: "01",
    title: "Post a link",
    body: "Anything that runs on the web: a tool you use daily, a toy, a game, a gloriously useless experiment.",
  },
  {
    n: "02",
    title: "People wander in",
    body: "Visitors try it right in the page, stay a while, and leave a review if it earned one.",
  },
  {
    n: "03",
    title: "Climb the charts",
    body: "Footfall and reviews rank artifacts and their makers by the week, by the month, and as new hits.",
  },
]

// Frames of mixed shapes in the room colours, so the wall reads like a wall.
const FRAMES: { aspect: string; color: string }[] = [
  { aspect: "aspect-[4/5]", color: "var(--folder-yellow)" },
  { aspect: "aspect-square", color: "var(--folder-sky)" },
  { aspect: "aspect-[4/3]", color: "var(--folder-pink)" },
  { aspect: "aspect-square", color: "var(--folder-green)" },
  { aspect: "aspect-[4/5]", color: "var(--folder-teal)" },
  { aspect: "aspect-[4/3]", color: "var(--folder-violet)" },
]

export function EmptyGalleryIntro({ onPost }: { onPost: () => void }) {
  return (
    <section className="space-y-12">
      <div className="grid gap-4 md:grid-cols-3">
        {STEPS.map((s) => (
          <div key={s.n} className="space-y-2 rounded-3xl border bg-card p-6">
            <p className="font-mono text-xs tracking-widest text-muted-foreground">
              {s.n}
            </p>
            <h2 className="text-xl font-semibold tracking-tight">{s.title}</h2>
            <p className="text-sm text-muted-foreground">{s.body}</p>
          </div>
        ))}
      </div>

      <div className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <h2 className="text-2xl font-semibold tracking-tight">
            The walls are bare
          </h2>
          <HandNote>hang the first one →</HandNote>
        </div>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
          {FRAMES.map((f, i) => (
            <button
              key={i}
              type="button"
              onClick={onPost}
              aria-label="Post an artifact"
              className={cn(
                "group relative grid w-full place-items-center rounded-3xl border-2 border-dashed border-foreground/20 transition-[scale,border-color] duration-300 outline-none hover:scale-[1.03] hover:border-foreground/50 focus-visible:ring-2 focus-visible:ring-ring",
                f.aspect,
                i >= 4 && "max-md:hidden"
              )}
              style={{
                background: `color-mix(in oklab, ${f.color} 22%, transparent)`,
              }}
            >
              <span className="flex flex-col items-center gap-2 text-foreground/50 transition-colors group-hover:text-foreground">
                <PlusIcon className="size-6" />
                <span className="font-hand text-xl leading-none">
                  your artifact here
                </span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button size="lg" className="rounded-full px-6" onClick={onPost}>
          Post the first artifact
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="rounded-full px-6"
          asChild
        >
          <Link to="/boards">
            <TrophyIcon /> See the charts
          </Link>
        </Button>
      </div>
    </section>
  )
}
