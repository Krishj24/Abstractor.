import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import { ShuffleIcon, SparklesIcon, WindIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Label } from "@/components/ui/label"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { BlurFade } from "@/components/ui/blur-fade"
import { Marquee } from "@/components/ui/marquee"
import { cn } from "@/lib/utils"
import { ArtifactCover } from "@/components/ArtifactCover"
import { ArtifactCard, CoverStrip, HandNote, Headline, Masonry, NoteTile } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { buildFeed, daysAgo, relativeDate, shuffle } from "@/lib/gallery"
import {
  type CategoryId,
  type FeedSort,
  categories,
  categoryName,
  FEED_MIX,
  FEED_NOTE_EVERY,
  feedNotes,
  feedSorts,
  liveArtifacts,
  myTaste,
} from "@/mock-data"

const fresh = [...liveArtifacts].sort((a, b) => daysAgo(a.postedAt) - daysAgo(b.postedAt)).slice(0, 10)

const copy = {
  taste: { light: "Things people", bold: "built, lately." },
  newcomer: { light: "Wander in,", bold: "nothing's tuned yet." },
  empty: { light: "A brand-new", bold: "empty gallery." },
}

export default function Feed({ variant = "taste" }: { variant?: "taste" | "newcomer" | "empty" }) {
  const { requireSignIn } = useSession()
  const navigate = useNavigate()
  const [seed, setSeed] = React.useState(7)
  const [filter, setFilter] = React.useState<CategoryId | "all">("all")
  const [showWhy, setShowWhy] = React.useState(false)

  const [sort, setSort] = React.useState<FeedSort>("for-you")

  const mixed = variant === "empty" ? [] : buildFeed(variant === "newcomer" ? null : myTaste, seed, filter)
  const items =
    sort === "newest"
      ? [...mixed].sort((a, b) => daysAgo(a.artifact.postedAt) - daysAgo(b.artifact.postedAt))
      : sort === "random"
        ? shuffle(mixed, seed * 31 + 5)
        : mixed

  return (
    <div className="mx-auto max-w-[1500px] space-y-14">
      {/* hero */}
      <section className="grid items-end gap-8 md:grid-cols-[1fr_auto]">
        <div className="space-y-6">
          <p className="font-mono text-xs tracking-widest text-muted-foreground">
            01<span className="text-muted-foreground/50">/03</span> · THE GALLERY
          </p>
          <Headline light={copy[variant].light} bold={copy[variant].bold} />
          <div className="flex flex-wrap items-center gap-3">
            <Button size="lg" className="rounded-full px-6" onClick={() => navigate("/drift")}>
              <WindIcon /> Drift
            </Button>
            <Button size="lg" variant="link" className="text-foreground underline underline-offset-4" onClick={() => setSeed((s) => s + 1)}>
              <ShuffleIcon /> Reshuffle
            </Button>
          </div>
        </div>
        <div className="max-w-xs space-y-4 pb-2">
          <p className="text-sm font-semibold">Made by developers & vibe coders</p>
          <p className="text-sm text-muted-foreground">
            Tools you'll open every morning, toys you'll show a friend once, and everything in between. Try them right here.
          </p>
        </div>
      </section>

      {/* just posted — a slow ticker of the newest things on the walls */}
      {variant !== "empty" && (
        <section className="-mx-5 md:-mx-12">
          <Marquee pauseOnHover className="[--duration:60s] [--gap:1rem]">
            {fresh.map((a) => (
              <Link
                key={a.id}
                to={`/a/${a.id}`}
                className="flex items-center gap-3 rounded-full border bg-card py-1.5 pr-4 pl-1.5 transition-colors hover:bg-accent"
              >
                <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-8 rounded-full" />
                <span className="text-sm font-medium">{a.title}</span>
                <span className="font-mono text-[0.65rem] text-muted-foreground uppercase">{relativeDate(a.postedAt)}</span>
              </Link>
            ))}
          </Marquee>
        </section>
      )}

      {/* rooms — each category as a strip of three covers; click to drift through it */}
      {variant !== "empty" && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight">Rooms to wander</h2>
            <HandNote>each one drifts →</HandNote>
          </div>
          <ScrollArea className="w-full">
            <div className="flex gap-5 pb-4">
              {categories.map((c) => {
                const inRoom = liveArtifacts.filter((a) => a.category === c.id)
                if (inRoom.length === 0) return null
                return (
                  <CoverStrip
                    key={c.id}
                    className="w-72 shrink-0 md:w-80"
                    covers={shuffle(inRoom, c.id.length)}
                    title={c.name}
                    meta={`${inRoom.length} thing${inRoom.length === 1 ? "" : "s"} · picked by Abstractor`}
                    to={`/drift?cat=${c.id}`}
                  />
                )
              })}
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </section>
      )}

      {variant === "newcomer" && (
        <Alert className="rounded-3xl">
          <SparklesIcon />
          <AlertTitle>This is an even mix — the gallery doesn't know you yet.</AlertTitle>
          <AlertDescription>
            Open things, stay a while, come back tomorrow. The feed leans toward what you linger on, keeps some room for the
            in-between, and slips in a wildcard now and then.
          </AlertDescription>
        </Alert>
      )}

      {/* the wall */}
      <section className="space-y-6">
        {/* category pills — filled when picked, quiet otherwise */}
        <div className="sticky top-24 z-20 md:top-32 -mx-2 rounded-full bg-board/85 px-2 py-2 backdrop-blur">
          <ScrollArea className="w-full">
            <div className="flex gap-1.5">
              {(["all", ...categories.map((c) => c.id)] as const).map((id) => {
                const active = filter === id
                return (
                  <Button
                    key={id}
                    size="sm"
                    variant={active ? "default" : "ghost"}
                    className={cn("shrink-0 rounded-full px-4", !active && "text-muted-foreground")}
                    onClick={() => setFilter(id)}
                    aria-pressed={active}
                  >
                    {id === "all" ? "Everything" : categoryName(id)}
                  </Button>
                )
              })}
            </div>
            <ScrollBar orientation="horizontal" className="invisible" />
          </ScrollArea>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <ToggleGroup
            type="single"
            variant="outline"
            size="sm"
            value={sort}
            onValueChange={(v) => {
              if (!v) return
              setSort(v as FeedSort)
              if (v === "random") setSeed((s) => s + 1)
            }}
          >
            {feedSorts.map((s) => (
              <ToggleGroupItem key={s.id} value={s.id} className="px-3">
                {s.id === "for-you" && variant === "newcomer" ? "Mixed" : s.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          {variant === "taste" && filter === "all" && sort === "for-you" && (
            <div className="flex items-center gap-2">
              <Switch id="why" checked={showWhy} onCheckedChange={setShowWhy} />
              <Label htmlFor="why" className="text-xs text-muted-foreground">
                Show why ({FEED_MIX.taste * 100}% your taste · {FEED_MIX.between * 100}% in between · {FEED_MIX.wildcard * 100}%
                wildcard)
              </Label>
            </div>
          )}
        </div>

        {items.length === 0 ? (
          <Empty className="min-h-[45vh] rounded-3xl border-2 border-dashed">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <WindIcon />
              </EmptyMedia>
              <EmptyTitle>Nothing on the walls yet.</EmptyTitle>
              <EmptyDescription>Abstractor opens with an empty gallery. Be the first thing people stumble on.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button className="rounded-full" onClick={() => requireSignIn("post an artifact", () => navigate("/submit"))}>
                Post the first artifact
              </Button>
            </EmptyContent>
          </Empty>
        ) : (
          <Masonry>
            {items.map(({ artifact, slot }, i) => {
              // Every few cards, a text-only tile: a review, a maker, a room.
              const note = filter === "all" && i > 0 && i % FEED_NOTE_EVERY === 0 ? feedNotes[(i / FEED_NOTE_EVERY - 1) % feedNotes.length] : null
              const key = `${seed}-${sort}-${filter}`
              return (
                <React.Fragment key={`${key}-${artifact.id}`}>
                  {note && (
                    <BlurFade delay={0.04} inView>
                      <NoteTile note={note} />
                    </BlurFade>
                  )}
                  <BlurFade delay={Math.min(i, 8) * 0.04} inView>
                    <ArtifactCard artifact={artifact} slot={slot} showSlot={showWhy && sort === "for-you"} />
                  </BlurFade>
                </React.Fragment>
              )
            })}
          </Masonry>
        )}
      </section>
    </div>
  )
}
