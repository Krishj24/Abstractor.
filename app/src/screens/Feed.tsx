import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import { ShuffleIcon, SparklesIcon, WindIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { SignInWall } from "@/components/SignInWall"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Label } from "@/components/ui/label"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { Switch } from "@/components/ui/switch"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { BlurFade } from "@/components/ui/blur-fade"
import { Marquee } from "@/components/ui/marquee"
import { cn } from "@/lib/utils"
import { ArtifactCover } from "@/components/ArtifactCover"
import { EmptyGalleryIntro } from "@/components/EmptyGallery"
import { ArtifactCard, CoverStrip, HandNote, Headline, Masonry } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { Skeleton } from "@/components/ui/skeleton"
import { relativeDate, shuffle } from "@/lib/gallery"
import { getDeviceId } from "@/lib/device"
import { toastError } from "@/lib/errors"
import { usePageMeta } from "@/lib/page-meta"
import { useConvex, useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../convex/_generated/api"

const FEED_MIX = { taste: 0.6, between: 0.3, wildcard: 0.1 }
const PAGE = 60

const feedSorts = [
  { id: "for-you", label: "For you" },
  { id: "newest", label: "Newest" },
  { id: "random", label: "Random" },
] as const
type FeedSort = (typeof feedSorts)[number]["id"]

type FeedResult = FunctionReturnType<typeof api.feed.feed>
type FeedState = FeedResult & { key: string; failed?: boolean }

const randomSeed = () => Math.floor(Math.random() * 2 ** 31)

const copy = {
  taste: { light: "Things people", bold: "built, lately." },
  newcomer: { light: "Wander in,", bold: "nothing's tuned yet." },
  empty: { light: "A brand-new", bold: "empty gallery." },
}

export default function Feed() {
  usePageMeta({
    title: "The gallery feed",
    description: "Browse what developers and vibe coders built: apps, tools, games and experiments you can try live.",
    path: "/feed",
  })
  const { requireSignIn, viewer, isLoading: sessionLoading } = useSession()
  const navigate = useNavigate()
  const convex = useConvex()
  // A fresh shuffle every visit; Reshuffle picks another.
  const [seed, setSeed] = React.useState(randomSeed)
  const [filter, setFilter] = React.useState<string>("all")
  const [showWhy, setShowWhy] = React.useState(false)
  const [sort, setSort] = React.useState<FeedSort>("for-you")

  const categories = useQuery(api.categories.list) ?? []
  const rooms = useQuery(api.feed.rooms)
  const fresh = useQuery(api.feed.recent) ?? []

  // Fetched once per seed/filter/person (not live), so the wall doesn't reorder while you look.
  const viewerId = viewer?._id ?? null
  const key = `${seed}|${filter}|${viewerId}`
  const [feed, setFeed] = React.useState<FeedState | null>(null)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const args = React.useCallback(
    (limit: number) => ({
      deviceId: getDeviceId(),
      seed,
      categorySlug: filter === "all" ? undefined : filter,
      limit,
    }),
    [seed, filter]
  )
  React.useEffect(() => {
    if (sessionLoading) return
    let cancelled = false
    convex
      .query(api.feed.feed, args(PAGE))
      .then((r) => !cancelled && setFeed({ ...r, key }))
      .catch((err) => {
        if (cancelled) return
        toastError(err)
        setFeed({ key, newcomer: false, items: [], hasMore: false, walled: false, failed: true })
      })
    return () => {
      cancelled = true
    }
  }, [convex, args, key, sessionLoading])

  const loading = !feed || feed.key !== key
  const loadMore = React.useCallback(() => {
    if (!feed || feed.key !== key || !feed.hasMore || loadingMore) return
    setLoadingMore(true)
    convex
      .query(api.feed.feed, args(feed.items.length + PAGE))
      .then((r) =>
        setFeed((cur) => {
          if (!cur || cur.key !== key) return cur
          const have = new Set(cur.items.map((i) => i.artifact._id))
          return { ...cur, items: [...cur.items, ...r.items.filter((i) => !have.has(i.artifact._id))], hasMore: r.hasMore }
        })
      )
      .catch(toastError)
      .finally(() => setLoadingMore(false))
  }, [convex, args, feed, key, loadingMore])

  // Endless grid: fetch the next page when the bottom comes into view.
  const sentinel = React.useRef<HTMLDivElement>(null)
  React.useEffect(() => {
    const el = sentinel.current
    if (!el) return
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && loadMore(), {
      rootMargin: "600px",
    })
    io.observe(el)
    return () => io.disconnect()
  }, [loadMore])

  const galleryEmpty = rooms !== undefined && rooms.every((r) => r.count === 0)
  const variant: keyof typeof copy = galleryEmpty ? "empty" : feed?.newcomer ? "newcomer" : "taste"
  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug

  const mixed = loading ? [] : feed.items
  const items =
    sort === "newest"
      ? [...mixed].sort((a, b) => b.artifact.postedAt - a.artifact.postedAt)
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
            <Button size="lg" variant="link" className="text-foreground underline underline-offset-4" onClick={() => setSeed(randomSeed())}>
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
      {variant !== "empty" && fresh.length > 0 && (
        <section className="-mx-5 md:-mx-12">
          <Marquee pauseOnHover className="[--duration:60s] [--gap:1rem]">
            {fresh.map((a) => (
              <Link
                key={a._id}
                to={`/a/${a._id}`}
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
      {variant !== "empty" && (rooms ?? []).some((r) => r.count > 0) && (
        <section className="space-y-4">
          <div className="flex items-end justify-between gap-4">
            <h2 className="text-2xl font-semibold tracking-tight">Rooms to wander</h2>
            <HandNote>each one drifts →</HandNote>
          </div>
          <ScrollArea className="w-full">
            <div className="flex gap-5 pb-4">
              {(rooms ?? [])
                .filter((r) => r.count > 0)
                .map((r) => (
                  <CoverStrip
                    key={r.category._id}
                    className="w-72 shrink-0 md:w-80"
                    covers={r.covers}
                    title={r.category.name}
                    meta={`${r.count}${r.more ? "+" : ""} thing${r.count === 1 && !r.more ? "" : "s"} · picked by Abstrctor`}
                    to={`/drift?cat=${r.category.slug}`}
                  />
                ))}
            </div>
            <ScrollBar orientation="horizontal" />
          </ScrollArea>
        </section>
      )}

      {variant === "newcomer" && (
        <Alert className="rounded-3xl">
          <SparklesIcon />
          <AlertTitle>This is an even mix — we don't know you yet.</AlertTitle>
          <AlertDescription>
            Open things, stay a while, come back tomorrow. We'll lean toward what you linger on, keep some room for the
            in-between, and slip in a wildcard now and then.
          </AlertDescription>
        </Alert>
      )}

      {/* nothing posted yet: say what this is for and leave frames for the first ones */}
      {variant === "empty" && !feed?.failed && (
        <EmptyGalleryIntro onPost={() => requireSignIn("post an artifact", () => navigate("/submit"))} />
      )}

      {(variant !== "empty" || feed?.failed) && (
        <>
          {/* the wall */}
          <section className="space-y-6">
            {/* category pills — filled when picked, quiet otherwise */}
            <div className="sticky top-24 z-20 md:top-32 -mx-2 rounded-full bg-board/85 px-2 py-2 backdrop-blur">
              <ScrollArea className="w-full">
                <div className="flex gap-1.5">
                  {["all", ...categories.map((c) => c.slug)].map((id) => {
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
                  if (v === "random") setSeed(randomSeed())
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

            {loading ? (
              <Masonry>
                {Array.from({ length: 10 }).map((_, i) => (
                  <Skeleton key={i} className={cn("w-full rounded-3xl", i % 3 === 0 ? "aspect-[4/5]" : i % 3 === 1 ? "aspect-square" : "aspect-[4/3]")} />
                ))}
              </Masonry>
            ) : items.length === 0 ? (
              <Empty className="min-h-[45vh] rounded-3xl border-2 border-dashed">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <WindIcon />
                  </EmptyMedia>
                  <EmptyTitle>
                    {feed.failed ? "The gallery didn't load." : filter === "all" ? "Nothing here yet." : "Nothing in this room yet."}
                  </EmptyTitle>
                  <EmptyDescription>{feed.failed ? "Try reshuffling in a moment." : "Be the first to post."}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  {feed.failed ? (
                    <Button className="rounded-full" onClick={() => setSeed(randomSeed())}>
                      <ShuffleIcon /> Try again
                    </Button>
                  ) : (
                    <Button className="rounded-full" onClick={() => requireSignIn("post an artifact", () => navigate("/submit"))}>
                      Post the first artifact
                    </Button>
                  )}
                </EmptyContent>
              </Empty>
            ) : (
              <>
                <Masonry>
                  {items.map(({ artifact, slot }, i) => (
                    <BlurFade key={`${seed}-${sort}-${filter}-${artifact._id}`} delay={Math.min(i, 8) * 0.04} inView>
                      <ArtifactCard artifact={artifact} slot={slot} showSlot={showWhy && sort === "for-you"} />
                    </BlurFade>
                  ))}
                </Masonry>
                {feed.hasMore && <div ref={sentinel} aria-hidden />}
                {feed.walled && (
                  <SignInWall title="That's the free look.">
                    Join to keep wandering, open things live, save them into folders and get a feed that learns your taste.
                  </SignInWall>
                )}
              </>
            )}
          </section>
        </>
      )}
    </div>
  )
}
