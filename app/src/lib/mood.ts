// Mood: let a visitor repaint the room. Pure colour maths, no React.
//
// Two ways in, one engine:
//   - "mood"   one colour -> every surface is derived from it, ink picked for contrast.
//   - "custom" five colours (room, board, cards, text, accent), set by hand, contrast reported,
//                plus an optional sixth for the words that sit straight on the room.
// Both end up as the same CSS variables, set inline on <html>, which beat :root / .dark.

import { BRAND_THEME } from "../../convex/lib/colours"

export type Rgb = [number, number, number]

export type Inputs = {
  /** The frame around the board. Always painted exactly as picked. */
  room: string
  /** Words that sit straight on the room (front page, Drift, sign-in). Unset: chosen to read well. */
  roomInk?: string
  /** The big surface everything sits on. */
  board: string
  /** Cards, tiles. */
  card: string
  /** Text colour. */
  ink: string
  /** Highlights: the dot in the logo, rings, rising numbers. */
  accent: string
}

export type MoodState =
  | { mode: "mood"; color: string }
  | ({ mode: "custom" } & Inputs)

/** `ownRoom`: the room needs different colours on it than the board does (see .on-room in index.css). */
export type Built = { dark: boolean; ownRoom: boolean; vars: Record<string, string> }

export const MOOD_KEY = "mood"
/** The computed variables, so index.html can paint them before any JS bundle loads. */
export const MOOD_CSS_KEY = "mood-css"

// ---------------------------------------------------------------- colour basics

const clamp = (n: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n))

export function parseHex(input: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(input.trim())
  if (!m) return null
  let h = m[1]
  if (h.length === 3) h = h.split("").map((c) => c + c).join("")
  const n = parseInt(h, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function toHex([r, g, b]: Rgb): string {
  return (
    "#" +
    [r, g, b]
      .map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  )
}

export function normaliseHex(input: string): string | null {
  const rgb = parseHex(input)
  return rgb ? toHex(rgb) : null
}

export function rgbToHsl([r, g, b]: Rgb): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [(h * 60 + 360) % 360, s, l]
}

export function hslToRgb(h: number, s: number, l: number): Rgb {
  h = ((h % 360) + 360) % 360
  s = clamp(s)
  l = clamp(l)
  const c = (1 - Math.abs(2 * l - 1)) * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = l - c / 2
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

/** HSV is what a picker square wants: x = saturation, y = value. */
export function rgbToHsv([r, g, b]: Rgb): [number, number, number] {
  r /= 255
  g /= 255
  b /= 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  let h = 0
  if (d !== 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
  }
  return [(h * 60 + 360) % 360, max === 0 ? 0 : d / max, max]
}

export function hsvToRgb(h: number, s: number, v: number): Rgb {
  h = ((h % 360) + 360) % 360
  const c = v * s
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1))
  const m = v - c
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [(r + m) * 255, (g + m) * 255, (b + m) * 255]
}

function channel(v: number) {
  v /= 255
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

export function luminance([r, g, b]: Rgb): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrast(a: Rgb, b: Rgb): number {
  const la = luminance(a)
  const lb = luminance(b)
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05)
}

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
}

const WHITE: Rgb = [255, 255, 255]
const BLACK: Rgb = [0, 0, 0]

/** Nudge `fg` towards black or white (whichever reads better on `bg`) until it passes `min`. */
export function ensureContrast(fg: Rgb, bg: Rgb, min: number): Rgb {
  if (contrast(fg, bg) >= min) return fg
  const target = contrast(WHITE, bg) >= contrast(BLACK, bg) ? WHITE : BLACK
  for (let t = 0.05; t <= 1.0001; t += 0.05) {
    const c = mix(fg, target, t)
    if (contrast(c, bg) >= min) return c
  }
  return target
}

const css = (rgb: Rgb, alpha?: number) => {
  const [r, g, b] = rgb.map((v) => Math.round(clamp(v, 0, 255)))
  return alpha === undefined ? toHex(rgb) : `rgb(${r} ${g} ${b} / ${Math.round(alpha * 100)}%)`
}

// ---------------------------------------------------------------- the engine

/** Every variable we set. Clearing a mood removes exactly these. */
export const MOOD_VARS = [
  "--room", "--room-foreground", "--room-muted-foreground",
  "--background", "--board", "--foreground", "--card", "--card-foreground", "--popover", "--popover-foreground",
  "--primary", "--primary-foreground", "--secondary", "--secondary-foreground", "--muted", "--muted-foreground",
  "--accent", "--accent-foreground", "--destructive", "--border", "--input", "--ring", "--rise", "--fall", "--glow", "--glow-foreground",
  "--sidebar", "--sidebar-foreground", "--sidebar-primary", "--sidebar-primary-foreground", "--sidebar-accent",
  "--sidebar-accent-foreground", "--sidebar-border", "--sidebar-ring",
] as const

/**
 * The text colour used on the room: the hand-picked one if there is one. Otherwise the main text,
 * or the board colour when that reads and the main text doesn't, or failing both a nudged shade.
 */
export function roomTextFor({ room, board, ink, roomInk }: Inputs): string {
  if (roomInk) return roomInk
  const surface = parseHex(room) ?? BLACK
  const text = parseHex(ink) ?? WHITE
  const paper = parseHex(board) ?? BLACK
  if (contrast(text, surface) >= 4.5) return css(text)
  if (contrast(paper, surface) >= 4.5) return css(paper)
  return css(ensureContrast(contrast(paper, surface) > contrast(text, surface) ? paper : text, surface, 4.5))
}

/** From the picked colours to the full set of variables. */
export function buildTheme(inputs: Inputs): Built {
  const room = parseHex(inputs.room) ?? BLACK
  const board = parseHex(inputs.board) ?? BLACK
  const card = parseHex(inputs.card) ?? board
  const ink = parseHex(inputs.ink) ?? WHITE
  const accent = parseHex(inputs.accent) ?? ink

  const dark = luminance(ink) > luminance(board)
  const popover = mix(card, WHITE, dark ? 0.05 : 0.4)

  const secondary = mix(board, ink, 0.08)
  const muted = mix(board, ink, 0.06)
  const accentSurface = mix(board, ink, 0.11)
  const mutedInk = ensureContrast(mix(ink, board, 0.35), board, 4.5)

  // The room itself is never altered; what changes is the text on it. Controls on the board
  // (outline buttons, tabs) borrow a tint of the room, and that tint must stay readable.
  const roomText = parseHex(roomTextFor(inputs)) ?? ink
  const softer = mix(roomText, room, 0.25)
  const roomMuted = contrast(softer, room) >= 4.5 ? softer : roomText
  const roomSafe = ensureContrast(ensureContrast(room, ink, 4.5), mutedInk, 4.5)
  // Accent shows up as text and dots on the board, so it needs to be visible there, and the
  // ink for badges drawn on it has to be readable on the accent itself.
  const glow = ensureContrast(accent, board, 3.5)
  const glowInk = ensureContrast(contrast(ink, glow) >= contrast(board, glow) ? ink : board, glow, 4.5)

  const destructive = ensureContrast(parseHex(dark ? "#D26A5F" : "#8E2420")!, board, 4)
  const rise = ensureContrast(parseHex(dark ? "#A4BCD4" : "#4E6E8E")!, board, 3)

  const vars: Record<string, string> = {
    "--room": css(room),
    "--room-foreground": css(roomText),
    "--room-muted-foreground": css(roomMuted),
    "--background": css(roomSafe),
    "--board": css(board),
    "--foreground": css(ink),
    "--card": css(card),
    "--card-foreground": css(ink),
    "--popover": css(popover),
    "--popover-foreground": css(ink),
    "--primary": css(ink),
    "--primary-foreground": css(board),
    "--secondary": css(secondary),
    "--secondary-foreground": css(ink),
    "--muted": css(muted),
    "--muted-foreground": css(mutedInk),
    "--accent": css(accentSurface),
    "--accent-foreground": css(ink),
    "--destructive": css(destructive),
    "--border": css(ink, 0.12),
    "--input": css(ink, 0.16),
    "--ring": css(glow),
    "--rise": css(rise),
    "--fall": css(destructive),
    "--glow": css(glow),
    "--glow-foreground": css(glowInk),
    "--sidebar": css(board),
    "--sidebar-foreground": css(ink),
    "--sidebar-primary": css(ink),
    "--sidebar-primary-foreground": css(board),
    "--sidebar-accent": css(accentSurface),
    "--sidebar-accent-foreground": css(ink),
    "--sidebar-border": css(ink, 0.1),
    "--sidebar-ring": css(glow),
  }
  const ownRoom = css(roomText) !== css(ink) || css(roomSafe) !== css(room)
  return { dark, ownRoom, vars }
}

/** The one-colour route: `color` becomes the board, everything else follows from it. */
export function inputsFromMood(color: string): Inputs {
  const board = parseHex(color) ?? parseHex("#2B1D17")!
  const [h, s] = rgbToHsl(board)

  // Ink is tinted with the mood's own hue, then pushed as far as it needs to read well.
  const lightInk = hslToRgb(h, Math.min(s, 0.45), 0.92)
  const darkInk = hslToRgb(h, Math.min(s, 0.45), 0.08)
  const base = contrast(lightInk, board) >= contrast(darkInk, board) ? lightInk : darkInk
  const ink = ensureContrast(base, board, 7)
  const dark = luminance(ink) > luminance(board)

  const room = mix(board, BLACK, dark ? 0.45 : 0.22)
  const card = mix(board, WHITE, dark ? 0.06 : 0.35)

  // Accent leans complementary, but stays a real colour on greys and always readable.
  const accentHue = s < 0.12 ? 12 : h + 180
  const accent = ensureContrast(hslToRgb(accentHue, 0.6, dark ? 0.68 : 0.4), board, 3.5)

  return { room: css(room), board: css(board), card: css(card), ink: css(ink), accent: css(accent) }
}

export function resolveInputs(state: MoodState): Inputs {
  return state.mode === "mood" ? inputsFromMood(state.color) : state
}

export function buildFromState(state: MoodState): Built {
  return buildTheme(resolveInputs(state))
}

/** Lights on / off while a mood is active: each colour keeps its hue and swaps its lightness. */
export function flipState(state: MoodState): MoodState {
  const flip = (hex: string) => {
    const rgb = parseHex(hex)
    if (!rgb) return hex
    const [h, s, l] = rgbToHsl(rgb)
    return css(hslToRgb(h, s, clamp(1 - l, 0.08, 0.93)))
  }
  if (state.mode === "mood") return { mode: "mood", color: flip(state.color) }
  return {
    mode: "custom",
    room: flip(state.room),
    ...(state.roomInk && { roomInk: flip(state.roomInk) }),
    board: flip(state.board),
    card: flip(state.card),
    ink: flip(state.ink),
    accent: flip(state.accent),
  }
}

export function isMoodState(value: unknown): value is MoodState {
  if (!value || typeof value !== "object") return false
  const v = value as Record<string, unknown>
  const ok = (x: unknown) => typeof x === "string" && parseHex(x) !== null
  if (v.mode === "mood") return ok(v.color)
  if (v.mode === "custom")
    return ["room", "board", "card", "ink", "accent"].every((k) => ok(v[k])) && (v.roomInk === undefined || ok(v.roomInk))
  return false
}

export function loadMood(): MoodState | null {
  try {
    const raw = localStorage.getItem(MOOD_KEY)
    if (!raw) return null
    const parsed: unknown = JSON.parse(raw)
    return isMoodState(parsed) ? parsed : null
  } catch {
    return null
  }
}

/** Remember a mood (or forget it) in a form index.html can apply before first paint. */
export function saveMood(state: MoodState | null) {
  try {
    if (!state) {
      localStorage.removeItem(MOOD_KEY)
      localStorage.removeItem(MOOD_CSS_KEY)
      return
    }
    localStorage.setItem(MOOD_KEY, JSON.stringify(state))
    localStorage.setItem(MOOD_CSS_KEY, JSON.stringify(buildFromState(state)))
  } catch {
    /* private mode / full storage: the mood just won't stick */
  }
}

/** The gallery's default look, remembered so the next visit paints it straight away. */
export const SITE_KEY = "site-mood"
/** Its computed variables, for index.html (used only when the visitor has no mood of their own). */
export const SITE_CSS_KEY = "site-css"

/** The brand colours until the server says otherwise; null once Admin has picked the archive look. */
export function loadSiteMood(): MoodState | null {
  try {
    const raw = localStorage.getItem(SITE_KEY)
    if (raw === "null") return null
    const parsed: unknown = JSON.parse(raw || "null")
    return isMoodState(parsed) ? parsed : BRAND_THEME
  } catch {
    return BRAND_THEME
  }
}

export function saveSiteMood(state: MoodState | null, painted: Built | null) {
  try {
    localStorage.setItem(SITE_KEY, JSON.stringify(state))
    if (!painted) localStorage.removeItem(SITE_CSS_KEY)
    else localStorage.setItem(SITE_CSS_KEY, JSON.stringify(painted))
  } catch {
    /* private mode / full storage: it'll just arrive a moment after load */
  }
}

/** Paint a mood onto <html>. Returns whether the page is now dark. */
export function paintMood(built: Built) {
  const root = document.documentElement
  for (const [k, v] of Object.entries(built.vars)) root.style.setProperty(k, v)
  root.style.colorScheme = built.dark ? "dark" : "light"
  root.classList.remove("light", "dark")
  root.classList.add(built.dark ? "dark" : "light")
  if (built.ownRoom) root.dataset.room = "own"
  else delete root.dataset.room
  setBrowserChrome(built.vars["--room"])
}

export function clearMood() {
  const root = document.documentElement
  for (const k of MOOD_VARS) root.style.removeProperty(k)
  root.style.removeProperty("color-scheme")
  delete root.dataset.room
  setBrowserChrome(null)
}

function setBrowserChrome(color: string | null) {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (!meta) return
  if (color) {
    if (!meta.dataset.original) meta.dataset.original = meta.content
    meta.content = color
  } else if (meta.dataset.original) {
    meta.content = meta.dataset.original
  }
}

/** The stock "archive" look as picker colours (mirrors :root and .dark in index.css). */
export function stockInputs(dark: boolean): Inputs {
  return dark
    ? { room: "#1D120E", board: "#2B1D17", card: "#352620", ink: "#F3E5C2", accent: "#D9805F" }
    : { room: "#BFAD8F", board: "#F3E5C2", card: "#F8EFD9", ink: "#1D120E", accent: "#A23A2E" }
}

// ---------------------------------------------------------------- saved moods

export type SavedMood = { id: string; name: string; state: MoodState }

export const SAVED_KEY = "mood-saved"
const MAX_SAVED = 12

export function loadSaved(): SavedMood[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(SAVED_KEY) || "[]")
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (m): m is SavedMood =>
        !!m && typeof m.id === "string" && typeof m.name === "string" && isMoodState(m.state)
    )
  } catch {
    return []
  }
}

/** Remember the list in this browser (the provider calls this whenever it changes). */
export function persistSaved(list: SavedMood[]) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(list))
  } catch {
    /* storage full or blocked: saved moods just won't stick */
  }
}

/** Saving under an existing name replaces it. */
export function withSaved(list: SavedMood[], name: string, state: MoodState): SavedMood[] {
  const clean = name.trim().replace(/\s+/g, " ").slice(0, 24)
  if (!clean) return list
  const id = clean.toLowerCase()
  return [...list.filter((m) => m.id !== id), { id, name: clean, state }].slice(-MAX_SAVED)
}

export function withoutSaved(list: SavedMood[], id: string): SavedMood[] {
  return list.filter((m) => m.id !== id)
}

// ---------------------------------------------------------------- syncing with a profile

/** Everything about moods that follows a member between devices. */
export type Moods = { active: MoodState | null; saved: SavedMood[] }

const canonState = (s: MoodState) =>
  s.mode === "mood"
    ? { mode: "mood", color: s.color }
    : { mode: "custom", room: s.room, roomInk: s.roomInk, board: s.board, card: s.card, ink: s.ink, accent: s.accent }

/**
 * A stable string for comparing moods from the browser and from the server (key order and
 * "nothing set" forms can differ). Null when there's nothing to remember.
 */
export function canonMoods(m: Moods | null): string | null {
  if (!m || (m.active === null && m.saved.length === 0)) return null
  return JSON.stringify({
    active: m.active && canonState(m.active),
    saved: m.saved.map((x) => ({ id: x.id, name: x.name, state: canonState(x.state) })),
  })
}

/** Two lists of saved moods as one: `primary` wins on a shared name, `other`'s extras are kept. */
export function mergeSaved(primary: SavedMood[], other: SavedMood[]): SavedMood[] {
  const have = new Set(primary.map((m) => m.id))
  return [...primary, ...other.filter((m) => !have.has(m.id))].slice(-MAX_SAVED)
}

export const PRESETS: { name: string; color: string }[] = [
  { name: "Midnight", color: "#16213A" },
  { name: "Moss", color: "#26352B" },
  { name: "Ocean", color: "#1B3A4B" },
  { name: "Dusk", color: "#3B2F4F" },
  { name: "Rose", color: "#F2D4D7" },
  { name: "Peach", color: "#FFDCC6" },
  { name: "Mint", color: "#D3ECDC" },
  { name: "Sky", color: "#CFE3F5" },
]
