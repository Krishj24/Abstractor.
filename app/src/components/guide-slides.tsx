import * as React from "react"
import { motion } from "motion/react"
import {
  BellIcon,
  BookmarkIcon,
  CheckIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  LockKeyholeIcon,
  PlusSquareIcon,
  RotateCcwIcon,
  SendIcon,
  ShareIcon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { folderClass } from "@/components/Folder"
import { useSession } from "@/components/session"
import { useTheme } from "@/components/theme-provider"
import { EASE } from "@/components/transitions"
import type { GuideSlide } from "@/lib/guide"
import { useInstall } from "@/lib/install"
import { PRESETS } from "@/lib/mood"
import { THEMES, type ThemeKey } from "@/lib/share-card"
import { cn } from "@/lib/utils"
import { WEIGHTS } from "../../convex/lib/scoring"

// One slide per feature. Each has a "stage" you can play with (the feature in miniature), a
// couple of lines of plain words, and a way to go and do the real thing.

/** Close the guide and go somewhere; with a `reason`, ask to sign in first. */
export type Go = (to: string, reason?: string) => void

export type Slide = {
  id: GuideSlide
  /** Short name, for the dots. */
  name: string
  title: string
  body?: React.ReactNode
  /** Anything longer than a couple of lines (the phone steps). */
  Details?: React.ComponentType<{ go: Go }>
  Stage: React.ComponentType<{ active: boolean }>
  Action?: React.ComponentType<{ go: Go; next: () => void }>
}

/** Counts up every `ms` while the slide is on screen, for the stages that move by themselves. */
function useTick(active: boolean, ms: number) {
  const [tick, setTick] = React.useState(0)
  React.useEffect(() => {
    if (!active || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const t = window.setInterval(() => setTick((n) => n + 1), ms)
    return () => window.clearInterval(t)
  }, [active, ms])
  return tick
}

function Pill({ children, onClick, variant }: { children: React.ReactNode; onClick: () => void; variant?: "outline" }) {
  return (
    <Button variant={variant} size="sm" className="rounded-full px-4" onClick={onClick}>
      {children}
    </Button>
  )
}

// ---------------------------------------------------------------- stages

// What the "I already know everything" button says back, one per tap.
const COMEBACKS = [
  "…do you, though?",
  "Even that you can repaint the whole room?",
  "That your thing gets its own share card?",
  "That coming back is what lifts the charts?",
  "Fine. Swipe, and prove us wrong.",
]

function KnowItAllStage({ active }: { active: boolean }) {
  const [taps, setTaps] = React.useState(0)
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      <button
        type="button"
        onClick={() => setTaps((n) => Math.min(n + 1, COMEBACKS.length))}
        className={cn("rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring", active && taps === 0 && "animate-invite")}
      >
        {/* Keyed by the tap count, so it shakes its head every time. */}
        <motion.span
          key={taps}
          className="block rounded-full border-2 border-dashed border-foreground/40 bg-card px-5 py-2.5 font-semibold shadow-lg"
          initial={false}
          animate={{ rotate: taps ? [0, -7, 6, -4, 0] : -3 }}
          transition={{ duration: 0.5 }}
        >
          I already know everything
        </motion.span>
      </button>
      <div className="flex h-16 items-center" aria-live="polite">
        <motion.p
          key={taps}
          className="font-hand text-2xl leading-tight text-balance"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: EASE }}
        >
          {taps === 0 ? "go on, tap it" : COMEBACKS[taps - 1]}
        </motion.p>
      </div>
    </div>
  )
}

const TILES = ["bg-folder-yellow", "bg-folder-sky", "bg-folder-pink", "bg-folder-green", "bg-folder-violet"]

function WelcomeStage({ active }: { active: boolean }) {
  return (
    <div className="relative h-full w-full">
      {TILES.map((c, i) => (
        <motion.div
          key={c}
          className={cn("absolute top-1/2 left-1/2 -mt-10 -ml-10 size-20 rounded-[28%] shadow-xl ring-4 ring-popover", c)}
          initial={false}
          animate={active ? { x: (i - 2) * 58, y: Math.abs(i - 2) * 14 - 10, rotate: (i - 2) * 11 } : { x: 0, y: 0, rotate: 0 }}
          transition={{ duration: 0.8, ease: EASE, delay: i * 0.04 }}
          whileHover={{ y: Math.abs(i - 2) * 14 - 30, scale: 1.1 }}
        />
      ))}
    </div>
  )
}

function DriftStage({ active }: { active: boolean }) {
  const tick = useTick(active, 1600)
  return (
    <div className="relative h-full w-full">
      {TILES.map((c, i) => {
        // Where this card sits relative to the middle: -2..2, wrapping round.
        const at = ((((i - tick) % TILES.length) + TILES.length + 2) % TILES.length) - 2
        return (
          <motion.div
            key={c}
            className="absolute top-1/2 left-1/2 -mt-14 -ml-20 h-28 w-40 overflow-hidden rounded-2xl border bg-card shadow-xl"
            initial={false}
            animate={{ x: at * 150, scale: at === 0 ? 1 : 0.82, opacity: Math.abs(at) > 1 ? 0 : at === 0 ? 1 : 0.5 }}
            transition={{ duration: 0.7, ease: EASE }}
          >
            <div className="flex gap-1 border-b px-2.5 py-1.5">
              <span className="size-1.5 rounded-full bg-muted-foreground/40" />
              <span className="size-1.5 rounded-full bg-muted-foreground/40" />
              <span className="size-1.5 rounded-full bg-muted-foreground/40" />
            </div>
            <div className={cn("h-full", c)} />
          </motion.div>
        )
      })}
    </div>
  )
}

/** The real thing, not a picture of it: tapping a swatch repaints the whole app. */
function ColourStage({ active }: { active: boolean }) {
  const { mood, setMood } = useTheme()
  const [touched, setTouched] = React.useState(false)
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-4">
      <div className="grid grid-cols-4 gap-3">
        {PRESETS.map((p) => (
          <button
            key={p.name}
            type="button"
            title={p.name}
            aria-label={`Paint the room ${p.name}`}
            aria-pressed={mood?.mode === "mood" && mood.color.toUpperCase() === p.color}
            onClick={() => {
              setTouched(true)
              setMood({ mode: "mood", color: p.color })
            }}
            className={cn(
              "size-10 rounded-full ring-1 ring-foreground/25 transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:ring-2 aria-pressed:ring-foreground",
              active && !touched && "animate-invite"
            )}
            // A wave across the swatches, so it's clear each one can be pressed.
            style={{ background: p.color, animationDelay: `${PRESETS.indexOf(p) * 140}ms` }}
          />
        ))}
      </div>
      <button
        type="button"
        disabled={!mood}
        onClick={() => setMood(null)}
        className="inline-flex items-center gap-1.5 rounded-full px-2 py-1 font-mono text-xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring disabled:hover:text-muted-foreground"
      >
        {mood ? (
          <>
            <RotateCcwIcon className="size-3" /> back to default
          </>
        ) : (
          "tap one, the room changes"
        )}
      </button>
    </div>
  )
}

function KeepStage({ active }: { active: boolean }) {
  const [saved, setSaved] = React.useState(false)
  const [touched, setTouched] = React.useState(false)
  const c = folderClass.sky
  return (
    <div className="flex h-full items-center justify-center">
      <button
        type="button"
        aria-pressed={saved}
        aria-label="Try saving into a folder"
        onClick={() => {
          setTouched(true)
          setSaved((s) => !s)
        }}
        className={cn("group relative h-32 w-44 rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-ring", active && !touched && "animate-invite")}
      >
        <span className={cn("absolute top-0 left-3 h-6 w-16 rounded-t-2xl", c.back)} />
        <span className={cn("absolute inset-x-0 top-3 bottom-0 rounded-3xl", c.back)} />
        <motion.span
          className="absolute left-1/2 -ml-8 size-16 rounded-xl bg-folder-pink shadow-lg ring-2 ring-card"
          initial={false}
          animate={saved ? { top: 22, rotate: 4 } : { top: -26, rotate: -10 }}
          transition={{ type: "spring", stiffness: 260, damping: 20 }}
        />
        <span className={cn("absolute inset-x-0 bottom-0 flex h-20 items-end justify-between rounded-3xl p-3", c.front, c.text)}>
          <span className="font-mono text-xs">{saved ? "Saved ✓" : "tap to save"}</span>
          <BookmarkIcon className={cn("size-5", saved && "fill-current")} />
        </span>
      </button>
    </div>
  )
}

const POINTS = [
  { label: "A first visit", points: WEIGHTS.firstVisit },
  { label: "Someone comes back", points: WEIGHTS.returnVisit },
  { label: "Someone saves it", points: WEIGHTS.save },
  { label: "A 5★ review", points: WEIGHTS.review[5] },
]

function ChartsStage({ active }: { active: boolean }) {
  const top = Math.max(...POINTS.map((p) => p.points))
  return (
    <ul className="flex h-full flex-col justify-center gap-3 px-6">
      {POINTS.map((p, i) => (
        <li key={p.label} className="grid grid-cols-[8.5rem_1fr_2.5rem] items-center gap-3 text-xs">
          <span className="truncate">{p.label}</span>
          <span className="h-2.5 overflow-hidden rounded-full bg-foreground/10">
            <motion.span
              className="block h-full rounded-full bg-glow"
              initial={false}
              animate={{ width: active ? `${Math.max(5, (p.points / top) * 100)}%` : "0%" }}
              transition={{ duration: 0.8, ease: EASE, delay: 0.15 + i * 0.1 }}
            />
          </span>
          <span className="text-right font-mono text-muted-foreground">+{p.points}</span>
        </li>
      ))}
    </ul>
  )
}

const POSTING = ["Paste your live link", "We check it can run inside", "Add a “try this first” note", "It’s on the wall"]

function PostStage({ active }: { active: boolean }) {
  const done = useTick(active, 900) % (POSTING.length + 2)
  return (
    <ol className="mx-auto flex h-full max-w-64 flex-col justify-center gap-2.5 px-4">
      {POSTING.map((step, i) => (
        <li
          key={step}
          className={cn(
            "flex items-center gap-2.5 rounded-full border bg-card px-3 py-1.5 text-xs transition-opacity duration-500",
            i > done && "opacity-40"
          )}
        >
          <span
            className={cn(
              "grid size-4 shrink-0 place-items-center rounded-full border transition-colors duration-300",
              i < done && "border-primary bg-primary text-primary-foreground"
            )}
          >
            {i < done && <CheckIcon className="size-3" />}
          </span>
          {step}
        </li>
      ))}
    </ol>
  )
}

const COLOURWAYS = Object.keys(THEMES) as ThemeKey[]

function ShareStage() {
  const [key, setKey] = React.useState<ThemeKey>("cerulean")
  const t = THEMES[key]
  return (
    <div className="flex h-full items-center justify-center gap-5">
      <motion.div
        key={key}
        initial={{ rotate: -8, scale: 0.9 }}
        animate={{ rotate: -3, scale: 1 }}
        transition={{ type: "spring", stiffness: 300, damping: 18 }}
        className="flex h-40 w-[5.75rem] flex-col justify-between rounded-xl p-2.5 shadow-xl"
        style={{ background: t.bg, color: t.ink, border: `5px dashed ${t.checkA}` }}
        aria-hidden
      >
        <span
          className="self-end rounded-full px-1.5 py-0.5 font-mono text-[0.55rem] font-bold"
          style={{ background: t.accent, color: t.accentInk }}
        >
          #1
        </span>
        <span className="text-sm leading-tight font-bold">
          your
          <br />
          thing.
        </span>
        <span className="font-mono text-[0.5rem]" style={{ color: t.muted }}>
          ABSTRCTOR.
        </span>
      </motion.div>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label="Card colourway">
        {COLOURWAYS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={key === k}
            aria-label={THEMES[k].label}
            title={THEMES[k].label}
            onClick={() => setKey(k)}
            className="size-7 rounded-full ring-1 ring-foreground/25 transition-transform outline-none hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring aria-checked:ring-2 aria-checked:ring-foreground"
            style={{ background: `linear-gradient(135deg, ${THEMES[k].bg} 50%, ${THEMES[k].accent} 50%)` }}
          />
        ))}
      </div>
    </div>
  )
}

function PeopleStage({ active }: { active: boolean }) {
  const bubbles = [
    { mine: false, text: "you have to try this one" },
    { mine: true, text: "ok that’s ridiculous. following them" },
    { mine: false, text: "told you 🙂" },
  ]
  return (
    <div className="mx-auto flex h-full max-w-72 flex-col justify-center gap-2 px-4">
      {bubbles.map((b, i) => (
        <motion.p
          key={b.text}
          className={cn(
            "w-fit rounded-2xl px-3 py-1.5 text-xs shadow-sm",
            b.mine ? "self-end bg-primary text-primary-foreground" : "bg-card"
          )}
          initial={false}
          animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
          transition={{ duration: 0.4, ease: EASE, delay: active ? 0.2 + i * 0.35 : 0 }}
        >
          {b.text}
        </motion.p>
      ))}
      <p className="mt-1 flex items-center justify-center gap-1.5 font-mono text-[0.65rem] text-muted-foreground">
        <LockKeyholeIcon className="size-3" /> end-to-end encrypted
      </p>
    </div>
  )
}

function PhoneStage({ active }: { active: boolean }) {
  return (
    <div className="flex h-full items-center justify-center">
      <div className="relative h-40 w-24 rounded-[1.4rem] border-4 border-foreground/80 bg-card p-2">
        <div className="grid grid-cols-3 gap-1.5 pt-2">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className="aspect-square rounded-[0.3rem] bg-foreground/10" />
          ))}
          <motion.span
            className="grid aspect-square place-items-center rounded-[0.3rem] bg-primary text-[0.5rem] font-bold text-primary-foreground"
            initial={false}
            animate={active ? { scale: 1, opacity: 1 } : { scale: 2.4, opacity: 0 }}
            transition={{ type: "spring", stiffness: 240, damping: 16, delay: active ? 0.3 : 0 }}
          >
            Ab.
          </motion.span>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- the phone steps

function Steps({ children }: { children: React.ReactNode }) {
  return (
    <ol className="list-decimal space-y-1.5 pl-4 marker:font-mono marker:text-xs [&_svg]:inline [&_svg]:size-3.5 [&_svg]:align-[-2px]">
      {children}
    </ol>
  )
}

function PhoneSteps({ go }: { go: Go }) {
  const { canPrompt, install, standalone, ios, android } = useInstall()
  // Start on the tab that matches this device.
  const [device, setDevice] = React.useState(android && !ios ? "android" : "ios")

  if (standalone) return <p>You’re already using Abstrctor as an app on this device. Nothing to do.</p>

  return (
    <div className="space-y-3">
      <p>No app store. Add it to your home screen and it opens full screen, with its own icon.</p>
      {canPrompt && (
        <Button size="sm" className="rounded-full px-4" onClick={() => void install()}>
          <DownloadIcon /> Install Abstrctor
        </Button>
      )}
      <Tabs value={device} onValueChange={setDevice}>
        <TabsList className="w-full">
          <TabsTrigger value="ios">iPhone &amp; iPad</TabsTrigger>
          <TabsTrigger value="android">Android</TabsTrigger>
        </TabsList>
        <TabsContent value="ios" className="space-y-2 pt-1">
          <Steps>
            <li>
              Open Abstrctor in <strong>Safari</strong>.
            </li>
            <li>
              Tap <strong>Share</strong> <ShareIcon /> (at the bottom, or inside the “…” menu).
            </li>
            <li>
              Tap <strong>Add to Home Screen</strong> <PlusSquareIcon />, then <strong>Add</strong>.
            </li>
          </Steps>
          <p className="text-xs">
            The home-screen app keeps its own storage. If you use chat, turn on{" "}
            <button type="button" className="underline underline-offset-4" onClick={() => go("/settings#chat-backup", "back up your chat")}>
              chat backup
            </button>{" "}
            first.
          </p>
        </TabsContent>
        <TabsContent value="android" className="space-y-2 pt-1">
          <Steps>
            <li>
              Open Abstrctor in <strong>Chrome</strong>.
            </li>
            <li>
              Tap the <strong>menu</strong> <EllipsisVerticalIcon /> (three dots, top right).
            </li>
            <li>
              Tap <strong>Install app</strong>, or <strong>Add to Home screen</strong> then <strong>Install</strong>.
            </li>
          </Steps>
          <p className="text-xs">
            Samsung Internet: menu, <strong>Add page to</strong>, <strong>Home screen</strong>. Firefox: menu,{" "}
            <strong>Install</strong>.
          </p>
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ---------------------------------------------------------------- actions

function ShareAction({ go }: { go: Go }) {
  const { viewer } = useSession()
  return viewer ? (
    <Pill onClick={() => go(`/u/${viewer.handle}`)}>Make your card</Pill>
  ) : (
    <Pill onClick={() => go("/feed")}>Pick something to share</Pill>
  )
}

// ---------------------------------------------------------------- the deck

export const SLIDES: Slide[] = [
  {
    // For everyone about to close this because they've got it already.
    id: "start",
    name: "Know it all?",
    title: "We know. You know.",
    body: "We understand that feeling of knowing everything and not needing a guide. But trust us, this one’s worth it.",
    Stage: KnowItAllStage,
    Action: ({ next }) => <Pill onClick={next}>Okay, show me</Pill>,
  },
  {
    id: "welcome",
    name: "Welcome",
    title: "Wander in.",
    body: "A gallery of tools, toys, games and gloriously useless experiments people built. Try them live. Keep the ones that stick. Slide through to see how.",
    Stage: WelcomeStage,
    Action: ({ go }) => <Pill onClick={() => go("/feed")}>Browse the gallery</Pill>,
  },
  {
    id: "drift",
    name: "Drift",
    title: "Drift, don’t scroll.",
    body: "One thing at a time. Swipe or use the arrow keys, starting close to where you began and wandering further out. Stick to one category if you’d rather.",
    Stage: DriftStage,
    Action: ({ go }) => <Pill onClick={() => go("/drift")}>Start drifting</Pill>,
  },
  {
    id: "colour",
    name: "Colour the room",
    title: "Colour the room.",
    body: "Pick one colour and the text and cards follow it, still readable. The palette button at the top also lets you fine-tune every surface and save your own moods.",
    Stage: ColourStage,
  },
  {
    id: "keep",
    name: "Folders",
    title: "Keep what sticks.",
    body: "Save anything into your own folders, as many as you like. Your folders are private.",
    Stage: KeepStage,
    Action: ({ go }) => <Pill onClick={() => go("/folders", "keep folders of saves")}>My folders</Pill>,
  },
  {
    id: "charts",
    name: "Charts",
    title: "Charts that reward coming back.",
    body: "Rising, weekly, monthly and creators. What people return to, save and rate well climbs. Launching something adds a little extra.",
    Stage: ChartsStage,
    Action: ({ go }) => <Pill onClick={() => go("/boards")}>See the charts</Pill>,
  },
  {
    id: "post",
    name: "Post yours",
    title: "Hang your own.",
    body: "Share a live link, a title and a line about it. If your site won’t run inside Abstrctor, we show you the fix for your host, or it can open in its own tab.",
    Stage: PostStage,
    Action: ({ go }) => <Pill onClick={() => go("/submit", "post an artifact")}>Post yours</Pill>,
  },
  {
    id: "share",
    name: "Share cards",
    title: "Show it off.",
    body: "Turn an artifact or your profile into a card made for stories and chats, in four colourways. Creators also get a rank badge for their README.",
    Stage: ShareStage,
    Action: ShareAction,
  },
  {
    id: "people",
    name: "People",
    title: "Bring your people.",
    body: (
      <>
        Follow creators, send artifacts to friends and chat privately. The <BellIcon className="inline size-3.5 align-[-2px]" /> bell and{" "}
        <SendIcon className="inline size-3.5 align-[-2px]" /> plane at the top keep you posted. Want to tell us something? Leave a note on
        Contact.
      </>
    ),
    Stage: PeopleStage,
    Action: ({ go }) => (
      <>
        <Pill onClick={() => go("/messages", "chat with people")}>Messages</Pill>
        <Pill variant="outline" onClick={() => go("/contact")}>
          Contact
        </Pill>
      </>
    ),
  },
  {
    id: "phone",
    name: "On your phone",
    title: "Keep it in your pocket.",
    Stage: PhoneStage,
    Details: PhoneSteps,
  },
]
