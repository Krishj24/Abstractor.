import * as React from "react"
import { Link, useNavigate, useSearchParams } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { ArrowLeftIcon, ArrowRightIcon, ExternalLinkIcon, XIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Carousel, type CarouselApi, CarouselContent, CarouselItem } from "@/components/ui/carousel"
import { Kbd } from "@/components/ui/kbd"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ArtifactCover } from "@/components/ArtifactCover"
import { SaveButton } from "@/components/SaveButton"
import { MoodPicker } from "@/components/MoodPicker"
import { ThemeToggle } from "@/components/ThemeToggle"
import { WallLabel } from "@/components/gallery-bits"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { cn } from "@/lib/utils"
import { toArtifactView } from "@/lib/artifact-view"
import { getDeviceId } from "@/lib/device"
import { toastError } from "@/lib/errors"
import { useVisit } from "@/lib/visits"
import { useSession } from "@/components/session"
import { useConvex, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api as convexApi } from "../../convex/_generated/api"

type Slides = FunctionReturnType<typeof convexApi.feed.drift>

/** A slide counts as a visit once it has been on screen this long. */
const SLIDE_VISIT_MS = 4000

// Drift is one long track you glide along — slides slide, they never pop.
// Neighbours peek in at the edges; drag, swipe, arrow keys or the round buttons move it.

const distanceCopy = {
  here: "Close to where you started",
  near: "Drifting a little further",
  far: "Somewhere new",
}

export default function Drift() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const from = params.get("from")
  const filter = params.get("cat") ?? "all"
  const convex = useConvex()
  const { viewer, isLoading: sessionLoading } = useSession()
  const categories = useQuery(convexApi.categories.list) ?? []
  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug

  // Fetched once per start point (not live), so slides never reshuffle mid-drift.
  const viewerId = viewer?._id ?? null
  const key = `${from}|${filter}|${viewerId}`
  const [loaded, setLoaded] = React.useState<{ key: string; slides: Slides } | null>(null)
  React.useEffect(() => {
    if (sessionLoading) return
    let cancelled = false
    convex
      .query(convexApi.feed.drift, {
        deviceId: getDeviceId(),
        from: from ?? undefined,
        categorySlug: filter === "all" ? undefined : filter,
        seed: Math.floor(Math.random() * 2 ** 31),
      })
      .then((slides) => !cancelled && setLoaded({ key, slides }))
      .catch((err) => {
        if (cancelled) return
        toastError(err)
        setLoaded({ key, slides: [] })
      })
    return () => {
      cancelled = true
    }
  }, [convex, key, from, filter, sessionLoading])
  const seq = loaded?.key === key ? loaded.slides : null

  const [api, setApi] = React.useState<CarouselApi>()
  const [index, setIndex] = React.useState(0)
  const downAt = React.useRef({ x: 0, y: 0 })
  const current = seq?.[index] ?? seq?.[0]
  const a = current?.artifact
  // Each slide that stays on screen a few seconds counts as a visit.
  useVisit(a?._id, { delayMs: SLIDE_VISIT_MS })

  React.useEffect(() => {
    if (!api) return
    const onSelect = () => setIndex(api.selectedScrollSnap())
    onSelect()
    api.on("select", onSelect)
    api.on("reInit", onSelect)
    return () => {
      api.off("select", onSelect)
      api.off("reInit", onSelect)
    }
  }, [api])

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === "ArrowRight") api?.scrollNext()
      if (e.key === "ArrowLeft") api?.scrollPrev()
      if (e.key === "Escape") navigate(-1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [api, navigate])

  return (
    <div className="relative flex h-svh min-h-[640px] flex-col overflow-hidden bg-background">
      {/* colour wash from the current artifact — cross-fades, never snaps */}
      <AnimatePresence initial={false}>
        {a && <motion.div
          key={a._id}
          className="pointer-events-none absolute inset-0 blur-3xl"
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.3 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1, ease: "easeInOut" }}
        >
          <ArtifactCover artifact={a} aspect="fill" showMonogram={false} className="size-full scale-125" />
        </motion.div>}
      </AnimatePresence>
      <div className="pointer-events-none absolute inset-0 bg-background/70" />

      {/* top bar */}
      <header className="relative z-10 flex flex-wrap items-center gap-3 px-6 py-4">
        <Button variant="ghost" size="icon" className="rounded-full" onClick={() => navigate(-1)} aria-label="Close Drift">
          <XIcon />
        </Button>
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Drift</p>
        <div className="ml-auto flex items-center gap-2">
          <MoodPicker />
          <ThemeToggle />
          <Select
            value={filter}
            onValueChange={(v) => {
              const p = new URLSearchParams(params)
              if (v === "all") p.delete("cat")
              else p.set("cat", v)
              setParams(p)
              api?.scrollTo(0, true)
            }}
          >
            <SelectTrigger className="w-56 rounded-full bg-background/60 backdrop-blur">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Drift through everything</SelectItem>
              {categories.map((c) => (
                <SelectItem key={c._id} value={c.slug}>
                  Only {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </header>

      {/* the track */}
      <div className="relative z-10 flex flex-1 items-center">
        {seq && seq.length === 0 && (
          <Empty className="mx-auto">
            <EmptyHeader>
              <EmptyTitle>{filter === "all" ? "Nothing here yet." : "Nothing in this room yet."}</EmptyTitle>
              <EmptyDescription>Be the first to post.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button className="rounded-full" asChild>
                <Link to="/feed">Back to the gallery</Link>
              </Button>
            </EmptyContent>
          </Empty>
        )}
        {seq && seq.length > 0 && (<>
        <Carousel
          key={key}
          setApi={setApi}
          opts={{ align: "center", loop: true, duration: 38, skipSnaps: false }}
          className="w-full"
        >
          <CarouselContent className="-ml-6 md:-ml-10">
            {seq.map(({ artifact: s }, i) => {
              const active = i === index
              return (
                <CarouselItem key={s._id} className="basis-[86%] pl-6 md:basis-[62%] md:pl-10 xl:basis-[54%]">
                  <div
                    className={cn(
                      "flex flex-col gap-5 transition-all duration-700 ease-[cubic-bezier(0.22,1,0.36,1)]",
                      active ? "scale-100 opacity-100" : "scale-[0.9] opacity-35 blur-[1px]"
                    )}
                    onClick={() => !active && api?.scrollTo(i)}
                  >
                    <div
                      role={active ? "link" : undefined}
                      tabIndex={active ? 0 : -1}
                      aria-label={active ? `Open ${s.title}` : undefined}
                      onPointerDown={(e) => (downAt.current = { x: e.clientX, y: e.clientY })}
                      onClick={(e) => {
                        // A drag that ends on the slide isn't a click; a side slide just comes to the centre.
                        const moved = Math.hypot(e.clientX - downAt.current.x, e.clientY - downAt.current.y)
                        if (!active || moved > 6) return
                        e.stopPropagation()
                        navigate(`/a/${s._id}`)
                      }}
                      onKeyDown={(e) => active && e.key === "Enter" && navigate(`/a/${s._id}`)}
                      className={cn(
                        "group/frame overflow-hidden rounded-3xl border bg-card shadow-2xl transition-shadow duration-500",
                        active ? "cursor-pointer hover:shadow-[0_30px_80px_-20px] hover:shadow-foreground/40" : "cursor-pointer"
                      )}
                    >
                      <div className="flex items-center gap-2 border-b px-4 py-2.5">
                        <span className="size-2.5 rounded-full bg-muted" />
                        <span className="size-2.5 rounded-full bg-muted" />
                        <span className="size-2.5 rounded-full bg-muted" />
                        <span className="ml-3 truncate font-mono text-xs text-muted-foreground">{s.url}</span>
                        {!s.embeddable && (
                          <Badge variant="outline" className="ml-auto">
                            Opens in a new tab
                          </Badge>
                        )}
                      </div>
                      <div className="relative">
                        <ArtifactCover
                          artifact={s}
                          aspect="fill"
                          className="aspect-[16/9] w-full transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/frame:scale-[1.02]"
                        />
                        {active && (
                          <span className="absolute inset-x-0 bottom-4 mx-auto w-fit translate-y-2 rounded-full bg-background/80 px-4 py-1.5 text-sm opacity-0 backdrop-blur transition-all duration-500 group-hover/frame:translate-y-0 group-hover/frame:opacity-100">
                            Click to open {s.title}
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className={cn(
                        "flex flex-wrap items-end justify-between gap-4 transition-opacity duration-500",
                        active ? "opacity-100 delay-200" : "pointer-events-none opacity-0"
                      )}
                    >
                      <div className="max-w-xl space-y-2">
                        <WallLabel artifact={s} className="[&>p:first-child]:font-heading [&>p:first-child]:text-3xl [&>p:first-child]:font-bold" />
                        <p className="text-sm text-muted-foreground">{s.pitch}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <SaveButton artifact={toArtifactView(s)} />
                        {!s.embeddable && (
                          <Button variant="outline" className="rounded-full" asChild>
                            <a href={s.url} target="_blank" rel="noreferrer">
                              Open <ExternalLinkIcon />
                            </a>
                          </Button>
                        )}
                        <Button className="rounded-full" asChild>
                          <Link to={`/a/${s._id}`}>Stay here</Link>
                        </Button>
                      </div>
                    </div>
                  </div>
                </CarouselItem>
              )
            })}
          </CarouselContent>
        </Carousel>

        <Button
          variant="secondary"
          className="absolute top-[38%] left-4 z-20 size-14 rounded-full shadow-lg md:left-8"
          onClick={() => api?.scrollPrev()}
          aria-label="Previous"
        >
          <ArrowLeftIcon className="size-5" />
        </Button>
        <Button
          variant="secondary"
          className="absolute top-[38%] right-4 z-20 size-14 rounded-full shadow-lg md:right-8"
          onClick={() => api?.scrollNext()}
          aria-label="Next"
        >
          <ArrowRightIcon className="size-5" />
        </Button>
        </>)}
      </div>

      {/* where you are in the drift */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-3 px-6 py-5 font-mono text-xs text-muted-foreground">
        <div className="flex items-center gap-3">
          <div className="flex gap-1">
            {(["here", "near", "far"] as const).map((d) => (
              <span
                key={d}
                className={cn(
                  "h-1 w-8 rounded-full bg-muted transition-colors duration-700",
                  current?.distance === d && "bg-foreground"
                )}
              />
            ))}
          </div>
          <span className="tracking-wide uppercase">
            {filter !== "all" ? `Only ${categoryName(filter)}` : current ? distanceCopy[current.distance] : ""}
          </span>
          <span className="text-muted-foreground/60">
            {seq && seq.length > 0 ? `${index + 1} / ${seq.length}` : ""}
          </span>
        </div>
        <span>© {new Date().getFullYear()} Krish</span>
        <span className="hidden items-center gap-2 md:flex">
          <Kbd>←</Kbd> <Kbd>→</Kbd> or drag to drift · <Kbd>Esc</Kbd> to leave {a && (
            <>
              · by{" "}
              <Link to={`/u/${a.creator.handle}`} className="underline underline-offset-4">
                {a.creator.name}
              </Link>
            </>
          )}
        </span>
      </footer>
    </div>
  )
}
