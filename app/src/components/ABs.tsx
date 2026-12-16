import * as React from "react"
import { createPortal } from "react-dom"
import { useSession } from "@/components/session"

// ABs, the paint-drop character. It stands on the pinned footer.
// Tap it and it changes to the next colour with a little hop and splash, and says something
// cheeky. Pick it up and it dangles. Let go and it falls, bounces off the walls,
// and splats into a puddle if you drop it from high enough.
// It greets each visitor once per browser session ("What's up, <first name>?").

const COLOURS = [
  "#1E3245", // ink navy
  "#A6D6CF", // mint
  "#7A1316", // oxblood
  "#24504A", // deep teal
  "#CBDB3A", // lime
  "#45BDEB", // sky
  "#E9C46A", // yolk
  "#7A4E66", // plum
]

type Pose = "idle" | "happy" | "held" | "falling" | "splat" | "asleep" | "waking"

const COLOUR_NAMES = ["navy", "mint", "oxblood", "teal", "lime", "sky", "yolk", "plum"]

// What ABs says as you keep tapping, in order, then it falls back to the pool.
const TAP_LINES = [
  "Oh! Hi.",
  "Come on, don't try to press me.",
  "Okay, that tickles.",
  "Stop poking me!",
  "I'm not a button. ...Okay, a little bit a button.",
  "New colour, who dis?",
  "You really like this, huh?",
  "Fine. You win.",
]
const TAP_POOL = [
  "Again? Bold.",
  "Easy, easy!",
  "Do I look like a doorbell?",
  "Careful, I bruise like paint.",
  "Press me one more time. I dare you.",
  "Okay okay, I'm awake!",
]
// Unprompted nudges when nobody has touched it for a bit.
const NUDGES = [
  "Psst. Click me.",
  "Don't press me. ...Go on, press me.",
  "Bored. Poke me?",
  "I change colour, you know.",
]
const NUDGE_AFTER_MS = 14000
const GREETED = "abstractor.abs.greeted"
const MET = "abstractor.abs.met" // set once ABs has introduced itself on this device

/** ABs introducing itself, the first time someone ever shows up. Each line gets a few seconds. */
const introLines = (name: string | null) => [
  name ? `Hi ${name}! I'm ABs.` : "Hi! I'm ABs.",
  "I live down here and keep an eye on the gallery.",
  "Tap me and I change colour. Drag me and I fly. Hold me and I get a new shape.",
  "Now go wander. I'll be right here.",
]

const STORE = "abstractor.blob" // old name, kept so saved colour and shape carry over
const GRAVITY = 0.7
const SIZE_DESKTOP = 76
const SIZE_PHONE = 58
const DOZE_AFTER_MS = 25000 // nods off when left alone this long

function mix(hex: string, to: string, t: number) {
  const a = parseInt(hex.slice(1), 16)
  const b = parseInt(to.slice(1), 16)
  const m = (s: number) => {
    const x = (a >> s) & 255
    const y = (b >> s) & 255
    return Math.round(x + (y - x) * t)
      .toString(16)
      .padStart(2, "0")
  }
  return `#${m(16)}${m(8)}${m(0)}`
}

// ---- Shape: every user gets their own abstract body, grown from a seed. ----

function hashString(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function rng(seed: number) {
  let a = seed || 1
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A smooth closed blob: K lobes of random size, fitted into the body box (x 10–90, y 8–82). */
function blobPath(seed: number) {
  const r = rng(seed)
  const k = 5 + Math.floor(r() * 5) // 5–9 lobes
  const wobble = 0.12 + r() * 0.22 // how lumpy
  const squat = 0.85 + r() * 0.3 // wide or tall
  const spin = r() * Math.PI * 2
  const pts: [number, number][] = []
  for (let i = 0; i < k; i++) {
    const a = spin + (i / k) * Math.PI * 2 + (r() - 0.5) * 0.5
    const rad = 1 - wobble + r() * wobble * 2
    pts.push([Math.cos(a) * rad * squat, Math.sin(a) * rad])
  }
  // Fit to the box so arms, legs and face always line up.
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  const fit = pts.map(([x, y]) => [10 + ((x - x0) / (x1 - x0)) * 80, 8 + ((y - y0) / (y1 - y0)) * 74] as [number, number])
  // Catmull-Rom through the points, as cubic Béziers.
  const n = fit.length
  let d = `M${fit[0][0].toFixed(1)} ${fit[0][1].toFixed(1)}`
  for (let i = 0; i < n; i++) {
    const p0 = fit[(i - 1 + n) % n]
    const p1 = fit[i]
    const p2 = fit[(i + 1) % n]
    const p3 = fit[(i + 2) % n]
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`
  }
  return d + " Z"
}

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16)
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255
}

type Stored = { colour: number; x: number | null; shape: number | null }

function readStore(): Stored {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? "{}")
    return {
      colour: Number.isInteger(v.colour) ? v.colour % COLOURS.length : 0,
      x: typeof v.x === "number" ? v.x : null,
      shape: Number.isInteger(v.shape) ? v.shape : null,
    }
  } catch {
    return { colour: 0, x: null, shape: null }
  }
}

function BlobArt({ colour, pose, blink, id, shape }: { colour: string; pose: Pose; blink: boolean; id: string; shape: string }) {
  const light = mix(colour, "#ffffff", 0.3)
  const shade = mix(colour, "#000000", 0.35)
  const eye = luminance(colour) < 0.5 ? "#F3EBDD" : "#16202B"
  const armsUp = pose === "held" || pose === "happy"
  const stroke = { stroke: eye, strokeWidth: 2.6, strokeLinecap: "round" as const, fill: "none" }
  const tr = { transition: "stop-color 280ms ease, fill 280ms ease" }

  let face: React.ReactNode
  if (pose === "happy") {
    face = (
      <>
        <path d="M37 48 q4.5 -6 9 0" {...stroke} />
        <path d="M54 48 q4.5 -6 9 0" {...stroke} />
        <path d="M45 56 q5 4.5 10 0" {...stroke} />
      </>
    )
  } else if (pose === "held") {
    face = (
      <>
        <path d="M38 42 l7 4.5 l-7 4.5" {...stroke} />
        <path d="M62 42 l-7 4.5 l7 4.5" {...stroke} />
      </>
    )
  } else if (pose === "falling") {
    face = (
      <>
        <ellipse cx="42" cy="45" rx="4" ry="5.5" fill={eye} />
        <ellipse cx="58" cy="45" rx="4" ry="5.5" fill={eye} />
        <ellipse cx="50" cy="57" rx="3" ry="3.6" fill={eye} />
      </>
    )
  } else if (pose === "waking") {
    face = (
      <>
        <ellipse cx="42" cy="45" rx="4.6" ry="6.2" fill={eye} />
        <ellipse cx="58" cy="45" rx="4.6" ry="6.2" fill={eye} />
        <circle cx="43.4" cy="43" r="1.4" fill="#fff" opacity="0.8" />
        <circle cx="59.4" cy="43" r="1.4" fill="#fff" opacity="0.8" />
      </>
    )
  } else if (pose === "splat" || pose === "asleep") {
    face = (
      <>
        <path d="M37 47 q4.5 3.5 9 0" {...stroke} />
        <path d="M54 47 q4.5 3.5 9 0" {...stroke} />
      </>
    )
  } else {
    face = (
      <>
        <ellipse cx="42" cy="46" rx="3.3" ry={blink ? 0.6 : 4.8} fill={eye} style={{ transition: "ry 90ms" }} />
        <ellipse cx="58" cy="46" rx="3.3" ry={blink ? 0.6 : 4.8} fill={eye} style={{ transition: "ry 90ms" }} />
      </>
    )
  }

  return (
    <svg viewBox="0 0 100 100" className="block size-full overflow-visible" aria-hidden>
      <defs>
        <radialGradient id={`${id}-body`} cx="36%" cy="30%" r="75%">
          <stop offset="0%" style={{ ...tr, stopColor: light }} />
          <stop offset="55%" style={{ ...tr, stopColor: colour }} />
          <stop offset="100%" style={{ ...tr, stopColor: shade }} />
        </radialGradient>
      </defs>

      {/* Legs, behind the body. They swing when it's held. */}
      <g className={pose === "held" ? "blob-dangle" : undefined} style={{ transformOrigin: "50px 78px" }}>
        <rect x="35" y="74" width="9" height="20" rx="4.5" style={{ ...tr, fill: shade }} />
        <rect x="56" y="74" width="9" height="20" rx="4.5" style={{ ...tr, fill: shade }} />
        <ellipse cx="38.5" cy="93.5" rx="6.5" ry="3.6" style={{ ...tr, fill: shade }} />
        <ellipse cx="61.5" cy="93.5" rx="6.5" ry="3.6" style={{ ...tr, fill: shade }} />
      </g>

      {/* Arms: down by its sides, up when picked up or tapped. */}
      <g style={{ transition: "transform 200ms ease", transformOrigin: "14px 54px", transform: `rotate(${armsUp ? 110 : 0}deg)` }}>
        <rect x="4" y="51" width="13" height="7.5" rx="3.75" transform="rotate(35 14 54)" style={{ ...tr, fill: shade }} />
      </g>
      <g style={{ transition: "transform 200ms ease", transformOrigin: "86px 54px", transform: `rotate(${armsUp ? -110 : 0}deg)` }}>
        <rect x="83" y="51" width="13" height="7.5" rx="3.75" transform="rotate(-35 86 54)" style={{ ...tr, fill: shade }} />
      </g>

      {/* Body. */}
      <path d={shape} fill={`url(#${id}-body)`} style={{ transition: "d 420ms cubic-bezier(.3,1.4,.5,1)" }} />
      {/* Gloss. */}
      <ellipse cx="33" cy="27" rx="10" ry="5.5" transform="rotate(-28 33 27)" fill="#fff" opacity="0.5" />
      <circle cx="46" cy="17" r="2.4" fill="#fff" opacity="0.55" />
      {/* The loose drop above its head. */}
      <circle cx="84" cy="12" r="3.4" fill={`url(#${id}-body)`} />
      <circle cx="83" cy="11" r="1" fill="#fff" opacity="0.6" />

      {face}
    </svg>
  )
}

/**
 * `ground`: "footer" stands it on the pinned footer (inside the app frame); a number stands it that many
 * pixels above the bottom of the screen (pages with no footer, like the landing page).
 * `perch`: a CSS selector for an element it sits on top of, like a ledge. It starts there every time
 * (`perchAt` of the way along it); pull it off and it drops to the ground, put it back and it stands on it.
 * Without a perch it always starts in the same spot on the ground.
 */
export function ABs({
  ground = "footer",
  perch,
  perchAt = 0.75,
}: { ground?: "footer" | number; perch?: string; perchAt?: number } = {}) {
  const id = React.useId().replace(/:/g, "")
  const [stored] = React.useState(readStore)
  const [colourIndex, setColourIndex] = React.useState(stored.colour)
  const [pose, setPose] = React.useState<Pose>("idle")
  const [blink, setBlink] = React.useState(false)
  // Shape: grown from the signed-in user's handle, unless they've squeezed it into a new one.
  const { viewer, isLoading } = useSession()
  const [shapeSeed, setShapeSeed] = React.useState<number | null>(stored.shape)
  const seed = shapeSeed ?? hashString(viewer?.handle ?? "abstractor")
  const firstName = viewer ? (viewer.name || viewer.handle).trim().split(/\s+/)[0] : null

  // The speech bubble. Its text is kept while it fades out.
  const [bubble, setBubble] = React.useState({ text: "", show: false })
  const bubbleRef = React.useRef<HTMLDivElement>(null)
  const bubbleTimer = React.useRef(0)
  const nudgeTimer = React.useRef(0)
  const taps = React.useRef({ n: 0, last: 0 })
  const speak = React.useCallback((text: string, ms = 3400) => {
    window.clearTimeout(bubbleTimer.current)
    setBubble({ text, show: true })
    bubbleTimer.current = window.setTimeout(() => setBubble((b) => ({ ...b, show: false })), ms)
  }, [])
  /** A run of lines, one after another. Anything else ABs says (a tap, say) cuts it short. */
  const speakAll = React.useCallback(
    (lines: string[]) => {
      const ms = (l: string) => Math.max(2600, 1400 + l.length * 55)
      const run = (i: number) => {
        speak(lines[i], ms(lines[i]))
        if (i < lines.length - 1) bubbleTimer.current = window.setTimeout(() => run(i + 1), ms(lines[i]) + 250)
      }
      run(0)
    },
    [speak]
  )
  const shape = React.useMemo(() => blobPath(seed), [seed])
  const shapeRef = React.useRef<number | null>(stored.shape)

  const rootRef = React.useRef<HTMLButtonElement>(null)
  const bodyRef = React.useRef<HTMLDivElement>(null)
  const shadowRef = React.useRef<HTMLDivElement>(null)
  const splashRef = React.useRef<HTMLDivElement>(null)

  // All motion lives in refs and is written straight to the DOM, so dragging never re-renders React.
  const sim = React.useRef({
    x: 0,
    y: 0, // feet position, in viewport pixels
    vx: 0,
    vy: 0,
    squash: 0, // spring: negative = squashed flat, positive = stretched tall
    squashV: 0,
    tilt: 0,
    mode: "idle" as "idle" | "held" | "falling" | "splat",
    splatUntil: 0,
    size: SIZE_DESKTOP,
    grab: { dx: 0, dy: 0 },
    down: null as null | { x: number; y: number; t: number; id: number },
    holdTimer: 0,
    perchT: null as number | null, // how far along its perch it's standing; null when on the ground
    reshaped: false,
    samples: [] as { x: number; y: number; t: number }[],
    raf: 0,
    lastT: 0,
  })
  const colourRef = React.useRef(stored.colour)
  const poseRef = React.useRef(pose)
  const setPoseSafe = React.useCallback((p: Pose) => {
    if (poseRef.current !== p) {
      poseRef.current = p
      setPose(p)
    }
  }, [])

  /** The bottom it lands on when nothing else catches it. */
  const groundY = React.useCallback(() => {
    if (typeof ground === "number") return window.innerHeight - ground
    const footer = document.querySelector("footer")
    const top = footer?.getBoundingClientRect().top
    return (top && top > 100 ? top : window.innerHeight) + 3
  }, [ground])

  const ledge = React.useCallback(() => {
    if (!perch) return null
    const r = document.querySelector(perch)?.getBoundingClientRect()
    return r && r.width > 0 ? r : null
  }, [perch])

  /** Where its feet come to rest from (x, y): the perch if it's above it and over it, else the ground. */
  const floorAt = React.useCallback(
    (x: number, y: number) => {
      const r = ledge()
      if (r && x >= r.left + 4 && x <= r.right - 4 && y <= r.top + 6) return r.top + 1
      return groundY()
    },
    [groundY, ledge]
  )

  const save = React.useCallback(() => {
    try {
      localStorage.setItem(
        STORE,
        JSON.stringify({ colour: colourRef.current, shape: shapeRef.current })
      )
    } catch {
      /* private mode: just don't remember */
    }
  }, [])

  const paint = React.useCallback(() => {
    const s = sim.current
    const root = rootRef.current
    const body = bodyRef.current
    const shadow = shadowRef.current
    if (!root || !body || !shadow) return
    const w = s.size
    root.style.transform = `translate3d(${s.x - w / 2}px, ${s.y - w}px, 0)`
    const sy = 1 + s.squash
    const sx = 1 - s.squash * 0.7
    body.style.transform = `rotate(${s.tilt}deg) scale(${sx}, ${sy})`
    const f = floorAt(s.x, s.y)
    const lift = Math.max(0, f - s.y)
    const k = Math.max(0.25, 1 - lift / 400)
    shadow.style.transform = `translate3d(${s.x - w * 0.35}px, ${f - 6}px, 0) scale(${k * (1 - s.squash * 0.6)}, ${k})`
    shadow.style.opacity = String(0.22 * k)
    // The speech bubble rides above its head, kept on screen, with its tail pointing at it.
    const bub = bubbleRef.current
    if (bub) {
      const cx = Math.min(window.innerWidth - 116, Math.max(116, s.x))
      bub.style.transform = `translate3d(${cx}px, ${Math.max(56, s.y - w + 2)}px, 0)`
      bub.style.setProperty("--tail", `${s.x - cx}px`)
    }
  }, [floorAt])

  // Place the bubble as soon as it appears or its words change (ABs may be resting).
  React.useLayoutEffect(() => {
    paint()
  }, [bubble, paint])

  const splash = React.useCallback((count: number, power: number) => {
    const layer = splashRef.current
    if (!layer) return
    const s = sim.current
    const colour = COLOURS[colourRef.current]
    for (let i = 0; i < count; i++) {
      const d = document.createElement("span")
      const r = 4 + Math.random() * 6
      Object.assign(d.style, {
        position: "fixed",
        left: `${s.x - r / 2}px`,
        top: `${s.y - s.size * 0.25 - r / 2}px`,
        width: `${r}px`,
        height: `${r}px`,
        borderRadius: "50%",
        background: colour,
        boxShadow: "inset -1px -1px 0 rgba(0,0,0,.18), inset 1px 1px 0 rgba(255,255,255,.4)",
        pointerEvents: "none",
      })
      layer.appendChild(d)
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.3
      const dist = power * (0.5 + Math.random())
      const dx = Math.cos(angle) * dist
      const dy = Math.sin(angle) * dist
      const anim = d.animate(
        [
          { transform: "translate(0,0) scale(1)", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1, offset: 0.45 },
          { transform: `translate(${dx * 1.4}px, ${dy * 0.2 + 30}px) scale(0.4)`, opacity: 0 },
        ],
        { duration: 650 + Math.random() * 300, easing: "cubic-bezier(.2,.7,.4,1)" }
      )
      anim.onfinish = () => d.remove()
    }
  }, [])

  // The physics loop. It runs only while something is moving, then stops.
  const stepRef = React.useRef<(t: number) => void>(() => {})
  const step = React.useCallback(
    (t: number) => {
      const s = sim.current
      const dt = Math.min(2.5, s.lastT ? (t - s.lastT) / 16.67 : 1)
      s.lastT = t
      const f = floorAt(s.x, s.y)
      const half = s.size / 2
      const W = window.innerWidth

      if (s.mode === "falling") {
        s.vy += GRAVITY * dt
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.tilt += (s.vx * 1.2 - s.tilt) * 0.15 * dt
        if (s.x < half) {
          s.x = half
          s.vx = Math.abs(s.vx) * 0.6
        } else if (s.x > W - half) {
          s.x = W - half
          s.vx = -Math.abs(s.vx) * 0.6
        }
        if (s.y < s.size) {
          s.y = s.size
          s.vy = Math.abs(s.vy) * 0.3
        }
        // Stretched by speed while falling.
        if (s.vy > 2) setPoseSafe("falling")
        s.squash += (Math.min(0.22, Math.abs(s.vy) * 0.012) - s.squash) * 0.3 * dt

        if (s.y >= f) {
          s.y = f
          const impact = s.vy
          s.vx *= 0.75
          if (impact > 17) {
            s.mode = "splat"
            s.splatUntil = t + 900
            s.vy = 0
            s.squash = -0.62
            s.squashV = 0
            s.tilt = 0
            setPoseSafe("splat")
            splash(14, 30 + impact * 2)
            speak("Ow. Worth it.", 2600)
          } else if (impact > 3.5) {
            s.vy = -impact * 0.38
            s.squash = -Math.min(0.4, impact * 0.03)
            s.squashV = 0
            if (impact > 8) splash(4, 25)
          } else {
            s.vy = 0
            s.mode = "idle"
            setPoseSafe("idle")
            save()
          }
        }
      } else if (s.mode === "splat") {
        s.squash = -0.62
        s.x += s.vx * dt
        s.vx *= 0.85
        if (t > s.splatUntil) {
          s.mode = "idle"
          s.squash = -0.62
          s.squashV = 0.12 // pops back up
          setPoseSafe("idle")
          save()
        }
      } else if (s.mode === "idle") {
        s.tilt += (0 - s.tilt) * 0.2 * dt
        s.vx *= 0.8
        s.x = Math.min(W - half, Math.max(half, s.x + s.vx * dt))
        // Short hops from taps.
        if (s.y < f || s.vy < 0) {
          s.vy += GRAVITY * dt
          s.y += s.vy * dt
          if (s.y >= f) {
            s.y = f
            if (s.vy > 2) {
              s.squash = -Math.min(0.3, s.vy * 0.03)
              s.squashV = 0
            }
            s.vy = 0
          }
        }
      }

      // The squash spring (not while held or flat).
      if (s.mode !== "held" && s.mode !== "splat" && s.mode !== "falling") {
        const k = 0.18
        const c = 0.22
        s.squashV += (-k * s.squash - c * s.squashV) * dt
        s.squash += s.squashV * dt
      }

      paint()

      const resting =
        s.mode === "idle" &&
        s.y >= f &&
        s.vy === 0 &&
        Math.abs(s.squash) < 0.002 &&
        Math.abs(s.squashV) < 0.002 &&
        Math.abs(s.tilt) < 0.1 &&
        Math.abs(s.vx) < 0.05
      if (resting) {
        const r = ledge()
        s.perchT = r && Math.abs(s.y - (r.top + 1)) < 1.5 ? (s.x - r.left) / r.width : null
        s.squash = 0
        s.squashV = 0
        s.tilt = 0
        s.raf = 0
        s.lastT = 0
        paint()
        return
      }
      s.raf = requestAnimationFrame((t) => stepRef.current(t))
    },
    [floorAt, ledge, paint, save, setPoseSafe, speak, splash]
  )

  React.useEffect(() => {
    stepRef.current = step
  }, [step])

  const wake = React.useCallback(() => {
    const s = sim.current
    if (!s.raf) {
      s.lastT = 0
      s.raf = requestAnimationFrame(step)
    }
  }, [step])

  // Always starts in the same spot: on its perch, or a fixed place on the ground. When the window
  // changes size (or the page shifts under it) it stays where it was on its perch.
  React.useEffect(() => {
    const s = sim.current
    let placed = false
    const place = () => {
      s.size = window.innerWidth < 640 ? SIZE_PHONE : SIZE_DESKTOP
      const half = s.size / 2
      const r = ledge()
      if (!placed || (r && s.perchT !== null)) {
        if (r) {
          if (!placed || s.perchT === null) s.perchT = perchAt
          s.x = r.left + r.width * s.perchT
          if (s.mode === "idle") s.y = r.top + 1
        } else if (!placed) {
          s.x = window.innerWidth < 640 ? window.innerWidth - 50 : 240
        }
        placed = true
      }
      s.x = Math.min(window.innerWidth - half, Math.max(half, s.x))
      if (s.mode === "idle" && s.perchT === null) s.y = groundY()
      if (rootRef.current) {
        rootRef.current.style.width = `${s.size}px`
        rootRef.current.style.height = `${s.size}px`
      }
      if (shadowRef.current) shadowRef.current.style.width = `${s.size * 0.7}px`
      paint()
    }
    // The footer may not be laid out on the very first frame.
    place()
    const t = window.setTimeout(place, 300)
    window.addEventListener("resize", place)
    return () => {
      window.clearTimeout(t)
      window.removeEventListener("resize", place)
      cancelAnimationFrame(s.raf)
      s.raf = 0
    }
  }, [groundY, ledge, paint, perchAt])

  // The perch can move (fonts loading, the page animating in): keep its feet on it while it rests.
  React.useEffect(() => {
    if (!perch) return
    const t = window.setInterval(() => {
      const s = sim.current
      const r = ledge()
      if (!r || s.perchT === null || s.mode !== "idle" || s.raf) return
      const x = r.left + r.width * s.perchT
      if (Math.abs(r.top + 1 - s.y) > 0.5 || Math.abs(x - s.x) > 0.5) {
        s.x = x
        s.y = r.top + 1
        paint()
      }
    }, 250)
    return () => window.clearInterval(t)
  }, [perch, ledge, paint])

  // Blinks now and then.
  React.useEffect(() => {
    let t: number
    const loop = () => {
      t = window.setTimeout(() => {
        setBlink(true)
        window.setTimeout(() => setBlink(false), 130)
        loop()
      }, 2200 + Math.random() * 3200)
    }
    loop()
    return () => window.clearTimeout(t)
  }, [])

  // Dozing: it nods off when left alone, and sometimes it's already asleep when you arrive.
  const dozeTimer = React.useRef(0)
  const poke = React.useCallback(() => {
    window.clearTimeout(dozeTimer.current)
    const check = () => {
      if (poseRef.current === "idle" && sim.current.mode === "idle") setPoseSafe("asleep")
      else dozeTimer.current = window.setTimeout(check, 4000) // busy: try again shortly
    }
    dozeTimer.current = window.setTimeout(check, DOZE_AFTER_MS + Math.random() * 15000)
    // Left alone for a bit (before it dozes), it tries to get a click.
    window.clearTimeout(nudgeTimer.current)
    nudgeTimer.current = window.setTimeout(() => {
      if (poseRef.current === "idle" && sim.current.mode === "idle" && !document.hidden) {
        speak(NUDGES[Math.floor(Math.random() * NUDGES.length)], 3600)
      }
    }, NUDGE_AFTER_MS + Math.random() * 6000)
  }, [setPoseSafe, speak])
  React.useEffect(() => {
    if (Math.random() < 0.4) setPoseSafe("asleep")
    else poke()
    return () => {
      window.clearTimeout(dozeTimer.current)
      window.clearTimeout(nudgeTimer.current)
      window.clearTimeout(bubbleTimer.current)
    }
  }, [poke, setPoseSafe])

  /** Startled awake: eyes pop open and it gives a little jump. */
  const wakeUp = React.useCallback(() => {
    if (poseRef.current !== "asleep") return false
    const s = sim.current
    setPoseSafe("waking")
    s.vy = -5
    s.squash = 0.15
    s.squashV = 0
    wake()
    window.setTimeout(() => {
      if (poseRef.current === "waking") setPoseSafe("idle")
    }, 900)
    poke()
    speak("Mmh? Oh. Hi.", 2400)
    return true
  }, [poke, setPoseSafe, speak, wake])

  // The hello: once per browser session, and again if they sign in during it, by first name.
  React.useEffect(() => {
    if (isLoading) return
    const key = firstName ?? "guest"
    const t = window.setTimeout(() => {
      let seen: string | null = null
      try {
        seen = sessionStorage.getItem(GREETED)
      } catch {
        /* private mode: greet every load */
      }
      if (seen === key) return
      try {
        sessionStorage.setItem(GREETED, key)
      } catch {
        /* nothing to remember with */
      }
      wakeUp()
      let met = true
      try {
        met = localStorage.getItem(MET) !== null
        localStorage.setItem(MET, "1")
      } catch {
        /* can't remember: just say the short hello */
      }
      if (met) speak(firstName ? `What's up, ${firstName}?` : "Hey, I'm ABs. Go on, click me.", 5200)
      else speakAll(introLines(firstName))
    }, 1400)
    return () => window.clearTimeout(t)
  }, [isLoading, firstName, wakeUp, speak, speakAll])

  const reshape = React.useCallback(() => {
    const s = sim.current
    const next = (Math.random() * 2 ** 31) | 0
    shapeRef.current = next
    setShapeSeed(next)
    setPoseSafe("happy")
    window.setTimeout(() => {
      if (poseRef.current === "happy") setPoseSafe("idle")
    }, 650)
    s.squash = -0.35 // squeezed, then springs back in its new shape
    s.squashV = 0
    splash(10, 40)
    speak("Whoa, new look!", 2600)
    navigator.vibrate?.(15)
    save()
    wake()
  }, [save, setPoseSafe, speak, splash, wake])

  const tap = React.useCallback(() => {
    const s = sim.current
    if (s.mode === "splat") return
    poke()
    if (wakeUp()) return
    const next = (colourRef.current + 1) % COLOURS.length
    colourRef.current = next
    setColourIndex(next)
    setPoseSafe("happy")
    window.setTimeout(() => {
      if (poseRef.current === "happy") setPoseSafe("idle")
    }, 650)
    s.mode = "idle"
    s.vy = -7.5
    s.squash = -0.18
    s.squashV = 0.05
    splash(7, 34)
    // A run of taps gets a run of lines; a quiet spell starts the sequence over.
    const now = performance.now()
    const t = taps.current
    t.n = now - t.last > 8000 ? 0 : t.n + 1
    t.last = now
    const line =
      t.n < TAP_LINES.length
        ? TAP_LINES[t.n]
        : Math.random() < 0.35
          ? `Feeling ${COLOUR_NAMES[next]}.`
          : TAP_POOL[Math.floor(Math.random() * TAP_POOL.length)]
    speak(line, 2800)
    save()
    wake()
  }, [poke, save, setPoseSafe, speak, splash, wake, wakeUp])

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    const s = sim.current
    s.down = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }
    s.grab = { dx: e.clientX - s.x, dy: e.clientY - s.y }
    s.samples = [{ x: e.clientX, y: e.clientY, t: performance.now() }]
    s.reshaped = false
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      /* pointer already gone */
    }
    poke()
    // Press and hold (without moving) squeezes it into a new shape.
    window.clearTimeout(s.holdTimer)
    s.holdTimer = window.setTimeout(() => {
      if (s.down && s.mode !== "held") {
        s.reshaped = true
        wakeUp()
        reshape()
      }
    }, 550)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const s = sim.current
    if (!s.down || e.pointerId !== s.down.id) return
    const now = performance.now()
    if (s.mode !== "held") {
      if (Math.hypot(e.clientX - s.down.x, e.clientY - s.down.y) < 6) return
      window.clearTimeout(s.holdTimer)
      s.mode = "held"
      s.perchT = null
      s.vx = s.vy = 0
      setPoseSafe("held")
      speak("Put me down!", 2400)
      wake()
    }
    const prevX = s.x
    s.x = e.clientX - s.grab.dx
    s.y = Math.min(groundY(), e.clientY - s.grab.dy)
    s.samples.push({ x: e.clientX, y: e.clientY, t: now })
    while (s.samples.length > 2 && now - s.samples[0].t > 90) s.samples.shift()
    s.tilt += ((s.x - prevX) * 2.2 - s.tilt) * 0.35
    s.tilt = Math.max(-28, Math.min(28, s.tilt))
    s.squash += (0.1 - s.squash) * 0.3 // stretched, hanging
    paint()
  }

  const onPointerUp = (e: React.PointerEvent) => {
    const s = sim.current
    if (!s.down || e.pointerId !== s.down.id) return
    s.down = null
    window.clearTimeout(s.holdTimer)
    if (s.reshaped) return
    if (s.mode === "held") {
      const a = s.samples[0]
      const b = s.samples[s.samples.length - 1]
      const ms = Math.max(16, b.t - a.t)
      // Throw velocity, in pixels per frame.
      s.vx = Math.max(-28, Math.min(28, ((b.x - a.x) / ms) * 16.67))
      s.vy = Math.max(-28, Math.min(28, ((b.y - a.y) / ms) * 16.67))
      s.mode = "falling"
      setPoseSafe(s.vy > 2 ? "falling" : "held")
      if (Math.hypot(s.vx, s.vy) > 12) speak("Wheeeee!", 2000)
      wake()
    } else {
      tap()
    }
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      tap()
    }
  }

  // Portalled to <body>: the page transitions wrap the shell in a transform, which would
  // otherwise pin "fixed" to the moving page instead of the screen.
  return createPortal(
    <>
      <style>{`
        @keyframes blob-dangle { 0%,100% { transform: rotate(-9deg) } 50% { transform: rotate(9deg) } }
        .blob-dangle { animation: blob-dangle 420ms ease-in-out infinite; }
        @keyframes blob-breathe { 0%,100% { transform: scale(1,1) } 50% { transform: scale(1.025,.975) } }
        .blob-breathe { animation: blob-breathe 2.8s ease-in-out infinite; transform-origin: 50% 100%; }
        @keyframes blob-snooze { 0%,100% { transform: scale(1.04,.9) } 50% { transform: scale(1.09,.84) } }
        .blob-snooze { animation: blob-snooze 3.6s ease-in-out infinite; transform-origin: 50% 100%; }
        @keyframes blob-z { 0% { transform: translate(0,0); opacity: 0 } 20% { opacity: .9 } 100% { transform: translate(14px,-26px); opacity: 0 } }
        .blob-z { animation: blob-z 2.7s ease-out infinite; opacity: 0 }
        .abs-say { transform: translate(-50%,-100%); transition: opacity 180ms ease, transform 220ms cubic-bezier(.3,1.5,.5,1); }
        .abs-say[data-show="false"] { opacity: 0; transform: translate(-50%,-100%) translateY(6px) scale(.92); }
        @media (prefers-reduced-motion: reduce) { .blob-dangle, .blob-breathe, .blob-snooze { animation: none } .blob-z { opacity: .7 } .abs-say { transition: opacity 180ms ease } }
      `}</style>
      {/* What ABs is saying. Positioned from paint(); announced politely to screen readers. */}
      <div ref={bubbleRef} role="status" aria-live="polite" className="pointer-events-none fixed top-0 left-0 z-40" style={{ width: 0, height: 0 }}>
        <div
          data-show={bubble.show}
          className="abs-say absolute w-max max-w-[220px] rounded-2xl border border-border bg-popover px-3 py-1.5 text-center text-sm leading-snug text-popover-foreground shadow-lg"
          style={{ left: 0, top: 0 }}
        >
          {bubble.show ? bubble.text : ""}
          <span
            aria-hidden
            className="absolute -bottom-[5px] size-2.5 -translate-x-1/2 rotate-45 border-r border-b border-border bg-popover"
            style={{ left: "calc(50% + var(--tail, 0px))" }}
          />
        </div>
      </div>
      <div
        ref={shadowRef}
        aria-hidden
        className="pointer-events-none fixed top-0 left-0 z-40 h-3 rounded-[50%] bg-black blur-[2px]"
        style={{ transformOrigin: "50% 50%", opacity: 0 }}
      />
      <div ref={splashRef} aria-hidden className="pointer-events-none fixed inset-0 z-40" />
      <button
        ref={rootRef}
        type="button"
        aria-label="ABs, the paint-drop. Tap to change its colour, drag to pick it up, press and hold for a new shape."
        title="Tap: colour · Drag: pick up · Hold: new shape"
        className="fixed top-0 left-0 z-40 cursor-grab touch-none rounded-full outline-none select-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
        style={{ width: SIZE_DESKTOP, height: SIZE_DESKTOP, WebkitTapHighlightColor: "transparent" }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerEnter={(e) => {
          if (e.pointerType === "mouse") wakeUp()
        }}
        onKeyDown={onKeyDown}
      >
        <div ref={bodyRef} className="relative size-full" style={{ transformOrigin: "50% 100%" }}>
          <div className={pose === "idle" ? "blob-breathe size-full" : pose === "asleep" ? "blob-snooze size-full" : "size-full"}>
            <BlobArt colour={COLOURS[colourIndex]} pose={pose} blink={blink} id={id} shape={shape} />
          </div>
          {pose === "asleep" && (
            <span aria-hidden className="pointer-events-none absolute -top-2 right-0 font-mono font-bold text-muted-foreground">
              <span className="blob-z absolute text-[11px]" style={{ animationDelay: "0s" }}>z</span>
              <span className="blob-z absolute text-[14px]" style={{ animationDelay: "0.9s" }}>z</span>
              <span className="blob-z absolute text-[17px]" style={{ animationDelay: "1.8s" }}>Z</span>
            </span>
          )}
        </div>
      </button>
    </>,
    document.body
  )
}
