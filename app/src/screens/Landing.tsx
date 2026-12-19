import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import { useQuery } from "convex/react"
import { ArrowRightIcon, CircleHelpIcon, PlusIcon, TrophyIcon } from "lucide-react"
import { animate, motion, useMotionValue, useMotionValueEvent, useReducedMotion, useTransform, type MotionValue } from "motion/react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { ArtifactCover } from "@/components/ArtifactCover"
import { Headline } from "@/components/gallery-bits"
import { MoodPicker } from "@/components/MoodPicker"
import { ABs } from "@/components/ABs"
import { ThemeToggle } from "@/components/ThemeToggle"
import { Tunnel, type TunnelTile } from "@/components/Tunnel"
import { useSession } from "@/components/session"
import { EASE } from "@/components/transitions"
import { shuffle } from "@/lib/gallery"
import { hasSeenGuide, useGuide } from "@/lib/guide"
import { usePageMeta } from "@/lib/page-meta"
import { api } from "../../convex/_generated/api"
import type { Doc } from "../../convex/_generated/dataModel"

// The signed-out front door: an arc of artifact covers slowly turning around the name.

const TILE_COUNT = 18
/** How far a hovered tile rises, in screen pixels. */
const LIFT = 28

/** One tile on the ring: a real artifact, linking to its page. */
type Tile = {
  /** Artifact id: where a click goes, and how tiles are de-duplicated. */
  key: string
  title: string
  cover: Doc<"artifacts">["cover"]
  coverUrl: string | null
}

/** Room colours for the empty frames shown while nobody has posted yet. */
const GHOST_COLORS = ["yellow", "sky", "pink", "green", "teal", "violet"]

/** How far back the arrow can be pulled, and how far it must go to launch, in px. */
const PULL_MAX = 160
const PULL_LAUNCH = 90

/** How far the backdrop pulls away at full pull: scale it shrinks to, and blur in px. */
const DEPTH_SCALE = 0.8
const DEPTH_BLUR = 8

/**
 * `depth` (0..1) is how far the arrow is pulled; the page behind it zooms out and blurs by that amount.
 * `onLaunch` returns false when it didn't go anywhere (e.g. a sign-in prompt opened instead).
 */
function PullArrow({ onLaunch, depth }: { onLaunch: () => boolean; depth: MotionValue<number> }) {
  const x = useMotionValue(0)
  const [launching, setLaunching] = React.useState(false)
  // While the launch / spring-back animations drive `depth` themselves, the arrow doesn't.
  const driving = React.useRef(false)
  useMotionValueEvent(x, "change", (v) => {
    if (!driving.current) depth.set(Math.min(1, Math.max(0, -v / PULL_MAX)))
  })
  const dragged = React.useRef(false)
  // The band runs from the arrow back to where it rests; it tightens as you pull.
  const band = useTransform(x, (v) => Math.max(0, -v))
  const bandOpacity = useTransform(x, [-PULL_LAUNCH, -8, 0], [0.9, 0.35, 0])
  const scale = useTransform(x, [-PULL_MAX, 0], [1.12, 1])
  const hintOpacity = useTransform(x, [-40, 0], [0, 1])

  const launch = () => {
    setLaunching(true)
    driving.current = true
    // Snap forward off the right edge, then the page zooms through to the gallery.
    animate(depth, 1, { duration: 0.42, ease: [0.5, 0, 0.75, 0] })
    animate(x, window.innerWidth, { duration: 0.42, ease: [0.5, 0, 0.75, 0] }).then(() => {
      if (onLaunch()) return
      // Didn't go in: bring the arrow and the backdrop back so it can be pulled again.
      setLaunching(false)
      springBack()
    })
  }
  const springBack = () => {
    driving.current = true
    animate(depth, 0, { type: "spring", stiffness: 520, damping: 30 })
    animate(x, 0, { type: "spring", stiffness: 520, damping: 16 }).then(() => {
      driving.current = false
    })
  }

  return (
    <div className="absolute right-[5.25rem] bottom-7 z-10 flex flex-row-reverse items-center gap-3 md:top-1/2 md:right-10 md:bottom-auto md:-translate-y-1/2 md:flex-col md:gap-0">
      <div className="relative size-16 md:size-20">
        <motion.div
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-1/2 h-0.5 -translate-y-1/2 rounded-full bg-foreground"
          style={{ x, width: band, opacity: bandOpacity }}
        />
        <motion.button
          type="button"
          aria-label="Enter the gallery"
          drag={launching ? false : "x"}
          dragConstraints={{ left: -PULL_MAX, right: 0 }}
          dragElastic={0.08}
          dragMomentum={false}
          style={{ x, scale }}
          onDragStart={() => (dragged.current = true)}
          onDragEnd={() => (x.get() <= -PULL_LAUNCH ? launch() : springBack())}
          onClick={(e) => {
            if (dragged.current) {
              dragged.current = false
              return
            }
            // Keyboard (Enter/Space) still goes straight in; a plain click shows how to pull.
            if (e.detail === 0) launch()
            else
              animate(x, [0, -26, 0], { duration: 0.6, ease: EASE })
          }}
          className="relative flex size-full cursor-grab touch-none items-center justify-center rounded-full bg-secondary text-secondary-foreground shadow-lg outline-none select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        >
          <ArrowRightIcon className="size-6" />
        </motion.button>
      </div>
      <motion.p
        aria-hidden
        style={{ opacity: hintOpacity }}
        className="w-28 animate-nudge text-right font-hand md:mt-3 md:text-center text-base leading-tight text-muted-foreground"
      >
        pull the arrow, and release
      </motion.p>
    </div>
  )
}

export default function Landing() {
  usePageMeta({ title: "Abstrctor. A gallery of things developers built", path: "/" })
  const navigate = useNavigate()
  const openGuide = useGuide()
  const { requireSignIn, signIn, viewAs, isLoading } = useSession()
  const ringRef = React.useRef<HTMLDivElement>(null)
  // Preview of the WebGL tunnel in place of the turning ring: open the front page with ?tunnel.
  const tunnelOn = React.useMemo(() => new URLSearchParams(window.location.search).has("tunnel"), [])
  // How far the arrow is pulled (0..1). The backdrop zooms out and blurs with it.
  const depth = useMotionValue(0)
  const reduceMotion = useReducedMotion()
  const backdropScale = useTransform(depth, (d) => (reduceMotion ? 1 : 1 - d * (1 - DEPTH_SCALE)))
  const backdropBlur = useTransform(depth, (d) => (d < 0.01 ? "none" : `blur(${(d * DEPTH_BLUR).toFixed(2)}px)`))

  // First visit: let the front page land, then offer the guide.
  React.useEffect(() => {
    if (hasSeenGuide()) return
    const timer = window.setTimeout(() => {
      // Not if they've already left, or opened something of their own (sign-in, the colour picker).
      if (window.location.pathname === "/" && !document.querySelector('[role="dialog"]')) openGuide()
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [openGuide])

  // The gallery is open to everyone: signing in is only asked for when someone posts, saves,
  // reviews or reports.
  const enter = (path: string) => {
    navigate(path)
    return true
  }

  // Real covers: the newest posts plus each room's newest, de-duplicated. A small gallery
  // repeats round the ring so the arc stays full; an empty one shows no tiles at all.
  const recent = useQuery(api.feed.recent, {})
  const rooms = useQuery(api.feed.rooms, {})
  const tiles = React.useMemo(() => {
    const seen = new Set<string>()
    const pool: Tile[] = [...(recent ?? []), ...(rooms ?? []).flatMap((r) => r.covers)].map((a) => ({
      key: a._id,
      title: a.title,
      cover: a.cover,
      // The ring's tiles are ~100px: the small copy loads in a fraction of the time.
      coverUrl: a.thumbUrl ?? a.coverUrl,
    }))
    const unique = pool.filter((t) => (seen.has(t.key) ? false : (seen.add(t.key), true)))
    if (unique.length === 0) return []
    const order = shuffle(unique, 3)
    return Array.from({ length: TILE_COUNT }, (_, i) => order[i % order.length])
  }, [recent, rooms])

  // Loaded, and still nothing posted: hang empty frames on the ring instead of leaving it bare.
  const bare = recent !== undefined && rooms !== undefined && tiles.length === 0
  const frames = bare

  // The tunnel's tiles: the real artifacts, or soft placeholders that lead to posting the first one.
  const tunnelTiles = React.useMemo<TunnelTile[]>(() => {
    const seen = new Set<string>()
    const unique = tiles.filter((t) => (seen.has(t.key) ? false : (seen.add(t.key), true)))
    if (unique.length > 0)
      return unique.map((t) => ({ key: t.key, title: t.title, hues: t.cover.hues as [number, number], imageUrl: t.coverUrl }))
    return Array.from({ length: 8 }, (_, i) => ({
      key: `ghost-${i}`,
      title: "Hang the first one here",
      hues: [(i * 47 + 20) % 360, (i * 47 + 80) % 360] as [number, number],
      imageUrl: null,
    }))
  }, [tiles])

  // Each tile sits at its own angle on a ring that is itself turning, so "up" inside a
  // tile points away from the centre. On hover the ring pauses; read its angle then and
  // turn the screen's "up" into the tile's own frame, so the lift goes straight up.
  const aimLift = (tile: HTMLElement, i: number) => {
    const ring = ringRef.current
    if (!ring) return
    const m = new DOMMatrixReadOnly(getComputedStyle(ring).transform)
    const ringAngle = Math.atan2(m.b, m.a)
    const angle = ringAngle + ((2 * Math.PI) / TILE_COUNT) * i
    tile.style.setProperty("--lift-x", `${(-LIFT * Math.sin(angle)).toFixed(2)}px`)
    tile.style.setProperty("--lift-y", `${(-LIFT * Math.cos(angle)).toFixed(2)}px`)
    // The title label turns back by the same angle so it reads level, and sits under
    // the tile instead of above it when there's no room at the top of the screen.
    tile.style.setProperty("--unturn", `${(-angle).toFixed(4)}rad`)
    tile.dataset.labelBelow = String(tile.getBoundingClientRect().top < 110)
  }

  return (
    <div className="on-room relative h-svh min-h-[640px] overflow-hidden">
      {/* top bar */}
      <header className="absolute inset-x-0 top-0 z-20 flex items-center justify-between px-6 py-5 md:px-10">
        <Link to="/feed" className="text-lg font-bold tracking-tight">
          ABSTRCTOR<span className="text-glow">.</span>
        </Link>
        <div className="flex items-center gap-2">
          <MoodPicker />
          <ThemeToggle />
          {/* Phones have no room up here; they use the button in the bottom corner. */}
          <Button variant="ghost" size="sm" className="hidden rounded-full md:inline-flex" onClick={() => openGuide()}>
            <CircleHelpIcon /> Guide
          </Button>
          {isLoading ? null : viewAs === "signed-out" ? (
            <>
              <Button variant="ghost" size="sm" className="rounded-full" onClick={() => requireSignIn("join Abstrctor")}>
                Join
              </Button>
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => signIn()}>
                Log in
              </Button>
            </>
          ) : (
            <Button variant="outline" size="sm" className="rounded-full" asChild>
              <Link to="/feed">Back to the gallery</Link>
            </Button>
          )}
        </div>
      </header>

      {/* Everything behind the arrow zooms out and blurs as it's pulled. */}
      <motion.div className="absolute inset-0" style={{ scale: backdropScale, filter: backdropBlur, originY: 0.55 }}>
      {/* the turning arc */}
      {/* The ring stops turning only while a tile is under the cursor (or focused). */}
      <div
        ref={ringRef}
        className={`${tunnelOn ? "hidden " : ""}absolute top-[29%] left-1/2 size-[calc(var(--ring-r)*2)] animate-ring [--ring-r:min(30vw,calc(0.135*max(100svh,640px)))] has-[a:focus-visible]:animate-ring-paused has-[a:hover]:animate-ring-paused has-[button:focus-visible]:animate-ring-paused has-[button:hover]:animate-ring-paused md:top-[60%] md:[--ring-r:min(48vw,max(320px,min(440px,calc(0.6*max(100svh,640px)_-_7.5rem))))]`}
        // Phones: a small ring in the empty space above the copy, with every other tile
        // dropped so the rest have room. From md up the radius is capped by width and by
        // height: the centre sits at 60% of the page, so the top tile should clear the
        // header (~7.5rem), and it never shrinks below 320px or the tiles would run into
        // the hero text.
      >
        {frames &&
          Array.from({ length: TILE_COUNT }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label="Post the first artifact"
              onClick={() => requireSignIn("post an artifact", () => navigate("/submit"))}
              className="group/ghost absolute top-1/2 left-1/2 -mt-[1.625rem] -ml-[1.625rem] block size-[3.25rem] cursor-pointer outline-none max-md:odd:hidden md:-mt-12 md:-ml-12 md:size-24"
              style={{ transform: `rotate(${(360 / TILE_COUNT) * i}deg) translateY(calc(var(--ring-r) * -1))` }}
            >
              <div
                className="grid size-full place-items-center rounded-[28%] border-2 border-dashed border-foreground/25 text-foreground/40 transition-[scale,border-color,color] duration-300 group-hover/ghost:scale-110 group-hover/ghost:border-foreground/60 group-hover/ghost:text-foreground group-focus-visible/ghost:scale-110 group-focus-visible/ghost:border-foreground motion-reduce:transition-none"
                style={{ background: `color-mix(in oklab, var(--folder-${GHOST_COLORS[i % GHOST_COLORS.length]}) 22%, transparent)` }}
              >
                <PlusIcon className="size-5 md:size-6" />
              </div>
            </button>
          ))}
        {tiles.map((a, i) => {
          const props = {
            onPointerEnter: (e: React.PointerEvent<HTMLElement>) => aimLift(e.currentTarget, i),
            onFocus: (e: React.FocusEvent<HTMLElement>) => aimLift(e.currentTarget, i),
            className:
              "group/tile absolute top-1/2 left-1/2 -mt-[1.625rem] -ml-[1.625rem] block size-[3.25rem] cursor-pointer outline-none hover:z-10 focus-visible:z-10 max-md:odd:hidden md:-mt-12 md:-ml-12 md:size-24",
            style: { transform: `rotate(${(360 / TILE_COUNT) * i}deg) translateY(calc(var(--ring-r) * -1))` },
            "aria-label": a.title,
          }
          const inner = (
            <>
              {/* Pops out: lifts straight up the screen and grows, with a soft overshoot; settles back on leave. */}
              <div className="size-full transition-[translate,scale,filter] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover/tile:scale-125 group-hover/tile:drop-shadow-2xl group-hover/tile:[translate:var(--lift-x)_var(--lift-y)] group-focus-visible/tile:scale-125 group-focus-visible/tile:[translate:var(--lift-x)_var(--lift-y)] motion-reduce:transition-none">
                <ArtifactCover
                  artifact={a}
                  aspect="square"
                  showMonogram={false}
                  eager
                  className="size-full rounded-[28%] shadow-xl ring-4 ring-board transition-shadow duration-500 group-focus-visible/tile:ring-foreground"
                />
              </div>

              {/* Title, level on screen: a zero-size pivot at the tile's centre, turned back upright. */}
              <div
                aria-hidden
                className="pointer-events-none absolute top-1/2 left-1/2 size-0"
                style={{ transform: "rotate(var(--unturn, 0rad))" }}
              >
                <span className="absolute bottom-[4.25rem] left-0 -translate-x-1/2 translate-y-1 rounded-2xl bg-background/85 px-3.5 py-1.5 text-center text-sm font-medium whitespace-nowrap opacity-0 shadow-lg ring-1 ring-border backdrop-blur transition-[opacity,translate] duration-300 ease-out group-hover/tile:translate-y-0 group-hover/tile:opacity-100 group-hover/tile:delay-100 group-focus-visible/tile:translate-y-0 group-focus-visible/tile:opacity-100 group-data-[label-below=true]/tile:top-[2.75rem] group-data-[label-below=true]/tile:bottom-auto md:bottom-[6.25rem] md:group-data-[label-below=true]/tile:bottom-auto">
                  {a.title}
                  {/* Say what a click does, so nobody has to find out by trying. */}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {viewAs === "signed-out" ? "Click for a peek →" : "Click to try it →"}
                  </span>
                </span>
              </div>
            </>
          )
          return (
            <Link key={i} to={`/a/${a.key}`} {...props}>
              {inner}
            </Link>
          )
        })}
      </div>

      {tunnelOn && (
        <Tunnel
          tiles={tunnelTiles}
          className="absolute inset-x-0 bottom-[6%] z-0 h-[50%]"
          onOpen={(t) =>
            t.key.startsWith("ghost-")
              ? requireSignIn("post an artifact", () => navigate("/submit"))
              : enter(`/a/${t.key}`)
          }
        />
      )}

      {/* fade the bottom of the ring into the floor */}
      <div className={`${tunnelOn ? "hidden " : ""}pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-background via-background/80 to-transparent`} />

      {/* centre copy */}
      <div className={`absolute inset-x-0 z-10 mx-auto flex flex-col items-center px-6 text-center ${tunnelOn ? "max-w-2xl top-[14%] md:top-[11%]" : "max-w-md top-[calc(0.425*max(100svh,640px)+3.1rem)] md:top-[56%] md:-translate-y-1/2"}`}>
        <p data-blob-perch className={`${tunnelOn ? "order-1 mb-3" : "mb-4"} font-mono text-[0.7rem] tracking-[0.2em] md:tracking-[0.3em] text-muted-foreground uppercase`}>
          A gallery for things people built
        </p>
        <Headline
          light="Wander"
          bold="in."
          className={tunnelOn ? "order-2 md:text-7xl md:[&>span]:mr-4 md:[&>span]:inline" : "md:text-8xl"}
        />
        <p className={`${tunnelOn ? "order-5 mt-5" : "mt-4"} text-sm font-medium tracking-tight text-foreground/70`}>
          {isLoading ? (
            // Still finding out whether there's a saved login: don't claim they're signed out.
            <>{" "}</>
          ) : bare ? (
            <>The walls are bare. <span className="md:hidden">Tap</span>
            <span className="hidden md:inline">Click</span> a frame to hang the first one.</>
          ) : viewAs === "signed-out" ? (
            // Apps only run for members, so don't promise a try that ends at a sign-in wall.
            <>
              <span className="md:hidden">Tap</span>
              <span className="hidden md:inline">Click</span> any tile for a peek. Join free to play.
            </>
          ) : (
            <>
              <span className="md:hidden">Tap any tile to try it out.</span>
              <span className="hidden md:inline">Click any tile to try it out.</span>
            </>
          )}
        </p>
        <p className={`${tunnelOn ? "order-3 mt-3 max-w-xl" : "mt-4"} text-sm text-balance text-muted-foreground max-md:[@media(max-height:799px)]:hidden md:text-base`}>
          Tools, toys, games and gloriously useless experiments from developers and vibe coders. Try them live. Keep the
          ones that stick.
        </p>
        <div className={`${tunnelOn ? "order-4 mt-5" : "mt-8"} flex items-center gap-3`}>
          <Button className="rounded-full px-5" onClick={() => enter("/drift")}>
            Start drifting
          </Button>
          <Button variant="outline" className="rounded-full px-5" onClick={() => enter("/feed")}>
            Browse the gallery
          </Button>
        </div>
      </div>

      </motion.div>

      <p className="pointer-events-none absolute inset-x-0 bottom-6 z-10 text-center font-mono text-xs text-muted-foreground max-md:bottom-2">
        <span className="max-md:hidden">© {new Date().getFullYear()} Krish · </span>
        <Link to="/privacy" className="pointer-events-auto hover:text-foreground">
          Privacy
        </Link>
      </p>

      {/* Bottom left, so the top bar stays uncrowded on phones. */}
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="secondary"
            size="icon-lg"
            className="absolute bottom-6 left-6 z-10 size-12 rounded-full md:left-10"
            onClick={() => openGuide()}
            aria-label="App guide"
          >
            <CircleHelpIcon className="size-5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="right">How it all works</TooltipContent>
      </Tooltip>

      {/* big round arrow: pull it back like a slingshot and let go to fly into the gallery */}
      <PullArrow depth={depth} onLaunch={() => enter("/feed")} />


      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="secondary"
            size="icon-lg"
            className="absolute right-6 bottom-6 z-10 size-12 rounded-full md:right-10"
            onClick={() => enter("/boards")}
            aria-label="Leaderboards"
          >
            <TrophyIcon className="size-5" />
          </Button>
        </TooltipTrigger>
        <TooltipContent side="left">This week's charts</TooltipContent>
      </Tooltip>

      {/* ABs sits on top of the tagline; drag it off and it drops to the floor of the room. */}
      <ABs ground={16} perch="[data-blob-perch]" />
    </div>
  )
}
