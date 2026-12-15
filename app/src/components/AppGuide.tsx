import * as React from "react"
import { useLocation, useNavigate } from "react-router-dom"
import { useReducedMotion } from "motion/react"
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Carousel, type CarouselApi, CarouselContent, CarouselItem } from "@/components/ui/carousel"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { SLIDES, type Go } from "@/components/guide-slides"
import { useSession } from "@/components/session"
import { GuideContext, markGuideSeen, type GuideSlide } from "@/lib/guide"
import { cn } from "@/lib/utils"

/**
 * Holds the guide popup so it can open over any page. It closes if the page underneath changes;
 * a navigation can also ask for it to open on arrival with `state: { guide: "phone" }`, which is
 * how the old /install address still works.
 */
export function GuideProvider({ children }: { children: React.ReactNode }) {
  const location = useLocation()
  const [slide, setSlide] = React.useState<GuideSlide | null>(null)
  const [path, setPath] = React.useState(location.pathname)

  if (path !== location.pathname) {
    setPath(location.pathname)
    setSlide((location.state as { guide?: GuideSlide } | null)?.guide ?? null)
  }

  const open = React.useCallback((to: GuideSlide = "start") => setSlide(to), [])

  React.useEffect(() => {
    if (slide !== null) markGuideSeen()
  }, [slide])

  return (
    <GuideContext.Provider value={open}>
      {children}
      <Dialog open={slide !== null} onOpenChange={(o) => !o && setSlide(null)}>
        <DialogContent
          className="flex h-[min(38rem,calc(100dvh-2rem))] flex-col gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-md"
          // Don't put a focus ring on the first swatch or button just for opening.
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            ;(e.currentTarget as HTMLElement).focus()
          }}
        >
          {slide !== null && <Deck start={slide} close={() => setSlide(null)} />}
        </DialogContent>
      </Dialog>
    </GuideContext.Provider>
  )
}

function Deck({ start, close }: { start: GuideSlide; close: () => void }) {
  const navigate = useNavigate()
  const { requireSignIn } = useSession()
  const reduce = !!useReducedMotion()
  const [startIndex] = React.useState(() => Math.max(0, SLIDES.findIndex((s) => s.id === start)))
  const [index, setIndex] = React.useState(startIndex)
  const [api, setApi] = React.useState<CarouselApi>()
  const bar = React.useRef<HTMLSpanElement>(null)
  // Until they slide once, the deck gives little hints that it slides (a peek, a pulsing arrow).
  const [moved, setMoved] = React.useState(false)

  React.useEffect(() => {
    if (!api) return
    const onSelect = () => {
      setIndex(api.selectedScrollSnap())
      if (api.selectedScrollSnap() !== startIndex) setMoved(true)
    }
    const onGrab = () => setMoved(true)
    // The bar follows your finger, not just the slide you land on.
    const onScroll = () => {
      const progress = Math.min(1, Math.max(0, api.scrollProgress()))
      if (bar.current) bar.current.style.transform = `scaleX(${(1 + progress * (SLIDES.length - 1)) / SLIDES.length})`
    }
    onSelect()
    onScroll()
    api.on("select", onSelect)
    api.on("pointerDown", onGrab)
    api.on("scroll", onScroll)
    api.on("reInit", onScroll)
    return () => {
      api.off("select", onSelect)
      api.off("pointerDown", onGrab)
      api.off("scroll", onScroll)
      api.off("reInit", onScroll)
    }
  }, [api, startIndex])

  const go: Go = (to, reason) => {
    close()
    if (reason) requireSignIn(reason, () => navigate(to))
    else navigate(to)
  }

  const last = index === SLIDES.length - 1
  const hinting = !moved && !last

  return (
    <Carousel
      setApi={setApi}
      opts={{ startIndex, duration: reduce ? 1 : 32 }}
      aria-label="App guide"
      className="flex min-h-0 flex-1 flex-col [&>[data-slot=carousel-content]]:min-h-0 [&>[data-slot=carousel-content]]:flex-1"
    >
      <div className="px-5 pt-4 pb-3">
        <div className="flex items-center justify-between pr-8">
          <p className="font-mono text-[0.65rem] tracking-widest text-muted-foreground uppercase">
            Guide · {index + 1} of {SLIDES.length}
          </p>
          <p
            aria-hidden
            className={cn(
              "inline-flex items-center gap-1 font-mono text-[0.65rem] tracking-widest text-foreground uppercase transition-opacity duration-500",
              hinting ? "opacity-100" : "opacity-0"
            )}
          >
            swipe
            <ArrowRightIcon className="animate-hint-arrow size-3" />
          </p>
        </div>
        <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-foreground/10">
          <span ref={bar} className="block h-full origin-left rounded-full bg-glow" />
        </div>
      </div>
      <DialogDescription className="sr-only">Swipe, drag or use the arrow keys to move through the guide.</DialogDescription>

      <CarouselContent className={cn("ml-0 h-full cursor-grab active:cursor-grabbing", hinting && "animate-guide-peek")}>
        {SLIDES.map(({ id, title, body, Stage, Action, Details }, i) => {
          const active = i === index
          const Title = active ? DialogTitle : "h2"
          return (
            // `inert` keeps Tab and screen readers on the slide you can see.
            <CarouselItem key={id} inert={!active} aria-label={`${i + 1} of ${SLIDES.length}`} className="h-full overflow-y-auto px-5 pb-2">
              <div
                className={cn(
                  "flex min-h-full flex-col gap-4 transition-[opacity,scale] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
                  active ? "scale-100 opacity-100" : "scale-95 opacity-40"
                )}
              >
                <div className="h-48 shrink-0 overflow-hidden rounded-2xl bg-board ring-1 ring-foreground/10">
                  <Stage active={active} />
                </div>
                <Title className="font-heading text-2xl leading-tight font-bold tracking-tight">{title}</Title>
                {body && <p className="leading-relaxed text-muted-foreground">{body}</p>}
                {Details && (
                  <div className="cursor-auto leading-relaxed text-muted-foreground">
                    <Details go={go} />
                  </div>
                )}
                {Action && (
                  <div className="mt-auto flex flex-wrap gap-2 pt-1">
                    <Action go={go} next={() => api?.scrollNext(reduce)} />
                  </div>
                )}
              </div>
            </CarouselItem>
          )
        })}
      </CarouselContent>

      <div className="flex items-center justify-between gap-2 border-t px-3 py-3">
        <Button
          variant="ghost"
          size="icon"
          className={cn("rounded-full", index === 0 && "invisible")}
          aria-label="Previous"
          onClick={() => api?.scrollPrev(reduce)}
        >
          <ArrowLeftIcon />
        </Button>
        <div className="flex items-center">
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              aria-label={s.name}
              aria-current={i === index ? "step" : undefined}
              title={s.name}
              onClick={() => api?.scrollTo(i, reduce)}
              className="group grid h-6 place-items-center px-1 outline-none"
            >
              <span
                className={cn(
                  "block h-1.5 rounded-full transition-all duration-300 group-focus-visible:ring-2 group-focus-visible:ring-ring",
                  i === index ? "w-5 bg-foreground" : "w-1.5 bg-foreground/25 group-hover:bg-foreground/60"
                )}
              />
            </button>
          ))}
        </div>
        {last ? (
          <Button className="rounded-full px-4" onClick={close}>
            Done
          </Button>
        ) : (
          <div className="relative">
            {hinting && <span aria-hidden className="animate-invite-ring pointer-events-none absolute inset-0 rounded-full bg-primary/40" />}
            <Button size="icon" className="relative rounded-full" aria-label="Next" onClick={() => api?.scrollNext(reduce)}>
              <ArrowRightIcon className={hinting ? "animate-hint-arrow" : undefined} />
            </Button>
          </div>
        )}
      </div>
    </Carousel>
  )
}
