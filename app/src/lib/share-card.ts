// Shareable "wrapped"-style cards, drawn on a canvas in the browser and exported as a PNG.
// Nothing is rendered on a server and nothing leaves the device: the card is made from data the
// page already shows, so it works the same for a creator sharing their rank or a visitor sharing
// something they like. 1080x1920 is the story/reel size; it also crops fine to a square feed post.

import { archiveTone, monoTone } from "@/lib/archive-palette"

export const CARD_W = 1080
export const CARD_H = 1920

export type ThemeKey = "cream" | "java" | "cerulean" | "red"

type Theme = {
  label: string
  bg: string
  ink: string
  muted: string
  /** The sticker and the accent bars. */
  accent: string
  accentInk: string
  /** The two colours of the checker frame. */
  checkA: string
  checkB: string
}

// Same four colourways idea as the reference, but from the app's "color archive" palette.
export const THEMES: Record<ThemeKey, Theme> = {
  cream: {
    label: "Cream",
    bg: "#F3E5C2",
    ink: "#1D120E",
    muted: "#6B5446",
    accent: "#8E2420",
    accentInk: "#F3E5C2",
    checkA: "#1D120E",
    checkB: "#F3E5C2",
  },
  java: {
    label: "Java",
    bg: "#1D120E",
    ink: "#F3E5C2",
    muted: "#B9A58A",
    accent: "#E8B04A",
    accentInk: "#1D120E",
    checkA: "#F3E5C2",
    checkB: "#1D120E",
  },
  cerulean: {
    label: "Cerulean",
    bg: "#A4BCD4",
    ink: "#1D120E",
    muted: "#3E5670",
    accent: "#490B0C",
    accentInk: "#F3E5C2",
    checkA: "#1D120E",
    checkB: "#A4BCD4",
  },
  red: {
    label: "Sceptre",
    bg: "#490B0C",
    ink: "#F3E5C2",
    muted: "#D9B8A6",
    accent: "#F3E5C2",
    accentInk: "#490B0C",
    checkA: "#F3E5C2",
    checkB: "#490B0C",
  },
}

export type StatCell = { label: string; value: string }

export type CardInput = {
  kind: "artifact" | "creator"
  /** Small line above the title, e.g. "Top of Dev tools". */
  kicker: string
  title: string
  subtitle: string
  /** "by Name · @handle" for artifacts, "@handle" for creators. */
  byline: string
  /** Big sticker: a rank like "#3" with a caption, or a short word. */
  sticker: { big: string; small: string }
  stats: StatCell[]
  /** Creator card: a short numbered list shown under the title. */
  list?: string[]
  listLabel?: string
  /** Where the card points, e.g. "abstractor.vercel.app/a/…". */
  footer: string
  image: { url: string | null; hues: [number, number]; mono: boolean; initials: string; round: boolean }
}

const HEADING = '"Batica", "Geist Variable", ui-sans-serif, system-ui, sans-serif'
const SANS = '"Geist Variable", ui-sans-serif, system-ui, sans-serif'
const MONO = '"Geist Mono Variable", ui-monospace, monospace'

const M = 72 // outer margin

async function loadFonts() {
  if (!document.fonts) return
  const wanted = [`700 100px "Geist Variable"`, `400 40px "Geist Variable"`, `500 30px "Geist Mono Variable"`, `700 100px "Batica"`]
  await Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => [])))
}

/** Load an image for the canvas. Resolves null when it can't be read cross-origin (a tainted canvas can't be exported). */
function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    img.onload = () => resolve(img)
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = text.trim().split(/\s+/)
  const lines: string[] = []
  let line = ""
  for (const w of words) {
    const test = line ? `${line} ${w}` : w
    if (ctx.measureText(test).width <= maxWidth || !line) line = test
    else {
      lines.push(line)
      line = w
    }
  }
  if (line) lines.push(line)
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines)
    let last = kept[maxLines - 1]
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1)
    kept[maxLines - 1] = `${last.trimEnd()}…`
    return kept
  }
  return lines
}

/** Shrink the font until the longest unbroken word fits, so a long title never runs off the card. */
function fitFont(
  ctx: CanvasRenderingContext2D,
  text: string,
  weight: number,
  family: string,
  start: number,
  min: number,
  maxWidth: number,
  /** Fit the whole string on one line, not just its longest word (stat values, which never wrap). */
  oneLine = false
) {
  let size = start
  const measured = oneLine ? text : text.split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), "")
  for (; size > min; size -= 2) {
    ctx.font = `${weight} ${size}px ${family}`
    if (ctx.measureText(measured).width <= maxWidth) break
  }
  ctx.font = `${weight} ${size}px ${family}`
  return size
}

function checkerFrame(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cell: number, a: string, b: string) {
  ctx.fillStyle = b
  ctx.fillRect(x, y, w, h)
  ctx.fillStyle = a
  for (let r = 0; r * cell < h; r++)
    for (let c = 0; c * cell < w; c++)
      if ((r + c) % 2 === 0) ctx.fillRect(x + c * cell, y + r * cell, Math.min(cell, w - c * cell), Math.min(cell, h - r * cell))
}

/** The cover image when it loaded, otherwise the same generated art the site shows, simplified. */
function drawArt(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  img: HTMLImageElement | null,
  art: CardInput["image"]
) {
  ctx.save()
  ctx.beginPath()
  if (art.round) ctx.arc(x + w / 2, y + h / 2, w / 2, 0, Math.PI * 2)
  else ctx.rect(x, y, w, h)
  ctx.clip()
  if (img) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight)
    const dw = img.naturalWidth * s
    const dh = img.naturalHeight * s
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh)
  } else {
    const from = art.mono ? monoTone : archiveTone(art.hues[0])
    const to = art.mono ? monoTone : archiveTone(art.hues[1])
    const g = ctx.createLinearGradient(x, y, x + w, y + h)
    g.addColorStop(0, from.mid)
    g.addColorStop(1, to.deep)
    ctx.fillStyle = g
    ctx.fillRect(x, y, w, h)
    ctx.strokeStyle = "rgba(243,229,194,0.22)"
    ctx.lineWidth = 3
    for (let i = 1; !art.round && i < 7; i++) {
      ctx.beginPath()
      ctx.arc(x + w * 0.62, y + h * 0.4, (w / 14) * i * 1.3, 0, Math.PI * 2)
      ctx.stroke()
    }
    if (!art.round) {
      ctx.fillStyle = `${from.light}e6`
      ctx.beginPath()
      ctx.arc(x + w * 0.62, y + h * 0.4, w * 0.1, 0, Math.PI * 2)
      ctx.fill()
    }
    if (!art.round) {
      ctx.fillStyle = "rgba(243,229,194,0.9)"
      ctx.font = `500 34px ${MONO}`
      ctx.textBaseline = "alphabetic"
      ctx.textAlign = "left"
      ctx.fillText(art.initials.slice(0, 2).toUpperCase(), x + 28, y + h - 28)
    } else {
      ctx.fillStyle = "rgba(243,229,194,0.9)"
      ctx.font = `700 ${Math.round(w * 0.36)}px ${HEADING}`
      ctx.textAlign = "center"
      ctx.textBaseline = "middle"
      ctx.fillText(art.initials.slice(0, 2).toUpperCase(), x + w / 2, y + h / 2)
    }
  }
  ctx.restore()
}

function sticker(ctx: CanvasRenderingContext2D, cx: number, cy: number, t: Theme, s: CardInput["sticker"]) {
  const R = 168
  ctx.save()
  ctx.translate(cx, cy)
  ctx.rotate((-9 * Math.PI) / 180)
  // A scalloped edge, like a seal: reads as a badge, not a circle.
  const teeth = 22
  ctx.beginPath()
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2
    const r = i % 2 === 0 ? R : R - 14
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fillStyle = t.accent
  ctx.shadowColor = "rgba(0,0,0,0.28)"
  ctx.shadowBlur = 30
  ctx.shadowOffsetY = 12
  ctx.fill()
  ctx.shadowColor = "transparent"
  ctx.fillStyle = t.accentInk
  ctx.textAlign = "center"
  ctx.textBaseline = "alphabetic"
  const big = s.big
  // The caption can carry a long category name, so shrink it, then give it a third line, rather
  // than cut it off. Measured first because three lines need the big text moved up to make room.
  const caption = s.small.toUpperCase()
  let size = 29
  let lines: string[]
  for (;;) {
    ctx.font = `600 ${size}px ${MONO}`
    lines = wrap(ctx, caption, R * 1.5, 3)
    const fits = lines.length <= (size > 23 ? 2 : 3) && !lines[lines.length - 1]?.endsWith("…")
    if (fits || size <= 18) break
    size -= 1
  }
  const tall = lines.length > 2
  const bigY = tall ? 6 : 28
  fitFont(ctx, big, 800, HEADING, big.length > 3 ? 110 : tall ? 140 : 170, 70, R * 1.45)
  ctx.fillText(big, 0, bigY)
  ctx.font = `600 ${size}px ${MONO}`
  lines.forEach((l, i) => ctx.fillText(l, 0, bigY + (tall ? 42 : 50) + i * (size + 7)))
  ctx.restore()
}

/** Draw the card onto a fresh canvas. */
export async function drawCard(input: CardInput, themeKey: ThemeKey): Promise<HTMLCanvasElement> {
  const t = THEMES[themeKey]
  const [, img] = await Promise.all([loadFonts(), input.image.url ? loadImage(input.image.url) : Promise.resolve(null)])
  const canvas = document.createElement("canvas")
  canvas.width = CARD_W
  canvas.height = CARD_H
  const ctx = canvas.getContext("2d")
  if (!ctx) throw new Error("Couldn't draw the card.")
  ctx.textBaseline = "alphabetic"

  // Background, with a faint ring motif bleeding off the bottom corner.
  ctx.fillStyle = t.bg
  ctx.fillRect(0, 0, CARD_W, CARD_H)
  ctx.strokeStyle = t.ink
  ctx.globalAlpha = 0.07
  ctx.lineWidth = 6
  for (let i = 1; i <= 9; i++) {
    ctx.beginPath()
    ctx.arc(CARD_W, CARD_H, i * 130, 0, Math.PI * 2)
    ctx.stroke()
  }
  ctx.globalAlpha = 1

  // Top row: wordmark and date.
  ctx.fillStyle = t.ink
  ctx.textAlign = "left"
  ctx.font = `800 64px ${HEADING}`
  ctx.fillText("Abstractor.", M, 134)

  // The checker frame with the cover (or avatar) inside it.
  const FX = M
  const FY = 190
  const FS = CARD_W - M * 2
  const FH = 800
  const CELL = 32
  const inset = 64
  if (input.image.round) {
    // Creator: a round portrait in a ring of checks.
    const cx = CARD_W / 2
    const cy = FY + 300
    const ring = 300
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, ring, 0, Math.PI * 2)
    ctx.clip()
    checkerFrame(ctx, cx - ring, cy - ring, ring * 2, ring * 2, CELL, t.checkA, t.checkB)
    ctx.restore()
    ctx.fillStyle = t.bg
    ctx.beginPath()
    ctx.arc(cx, cy, ring - 72, 0, Math.PI * 2)
    ctx.fill()
    drawArt(ctx, cx - (ring - 82), cy - (ring - 82), (ring - 82) * 2, (ring - 82) * 2, img, input.image)
    sticker(ctx, cx + 232, cy - 232, t, input.sticker)
  } else {
    checkerFrame(ctx, FX, FY, FS, FH, CELL, t.checkA, t.checkB)
    ctx.fillStyle = t.bg
    ctx.fillRect(FX + inset - 10, FY + inset - 10, FS - (inset - 10) * 2, FH - (inset - 10) * 2)
    drawArt(ctx, FX + inset, FY + inset, FS - inset * 2, FH - inset * 2, img, input.image)
    sticker(ctx, FX + FS - 100, FY + 64, t, input.sticker)
  }

  // Kicker + title + subtitle.
  let y = (input.image.round ? FY + 600 : FY + FH) + 92
  ctx.textAlign = "left"
  ctx.fillStyle = t.accent === t.bg ? t.ink : t.muted
  ctx.font = `500 30px ${MONO}`
  ctx.fillText(input.kicker.toUpperCase(), M, y)
  y += 24
  ctx.fillStyle = t.ink
  const titleSize = fitFont(ctx, input.title, 800, HEADING, 124, 64, CARD_W - M * 2)
  const titleLines = wrap(ctx, input.title, CARD_W - M * 2, 2)
  y += titleSize * 0.95
  titleLines.forEach((l, i) => ctx.fillText(l, M, y + i * titleSize * 1.02))
  y += (titleLines.length - 1) * titleSize * 1.02 + 24

  const statsY = CARD_H - 300
  // However tall the title came out, the subtitle only gets the room that is left above the stats.
  const room = statsY - 54 - y - (input.byline ? 70 : 20) - (input.list ? 66 + 64 * Math.min(input.list.length, 5) + 60 : 0)
  const subLines = Math.max(0, Math.min(2, Math.floor(room / 50)))
  if (input.subtitle && subLines > 0) {
    ctx.fillStyle = t.muted
    ctx.font = `400 38px ${SANS}`
    const sub = wrap(ctx, input.subtitle, CARD_W - M * 2, subLines)
    sub.forEach((l, i) => ctx.fillText(l, M, y + 24 + i * 50))
    y += sub.length * 50 + 12
  }
  if (input.byline) {
    ctx.fillStyle = t.ink
    ctx.font = `500 30px ${MONO}`
    ctx.fillText(input.byline, M, y + 40)
    y += 56
  }

  // Creator card: numbered list, like "Top artists".
  if (input.list?.length) {
    y += 56
    ctx.fillStyle = t.muted
    ctx.font = `500 26px ${MONO}`
    ctx.fillText((input.listLabel ?? "On the wall").toUpperCase(), M, y + 20)
    y += 34
    ctx.fillStyle = t.ink
    ctx.font = `600 46px ${SANS}`
    input.list.slice(0, 5).forEach((item, i) => {
      const line = wrap(ctx, `${i + 1}  ${item}`, CARD_W - M * 2, 1)[0]
      ctx.fillText(line, M, y + 40 + i * 64)
    })
  }

  // Stats row pinned to the bottom, above the footer.
  ctx.fillStyle = t.ink
  ctx.globalAlpha = 0.18
  ctx.fillRect(M, statsY - 54, CARD_W - M * 2, 3)
  ctx.globalAlpha = 1
  const n = input.stats.length || 1
  const col = (CARD_W - M * 2) / n
  input.stats.forEach((s, i) => {
    const x = M + i * col
    ctx.textAlign = "left"
    ctx.fillStyle = t.muted
    ctx.font = `500 27px ${MONO}`
    ctx.fillText(s.label.toUpperCase(), x, statsY)
    ctx.fillStyle = t.ink
    fitFont(ctx, s.value, 700, SANS, 104, 36, col - 24, true)
    // A value still too wide at the smallest size ("#1 Finance & markets") goes onto two lines.
    if (ctx.measureText(s.value).width <= col - 24) ctx.fillText(s.value, x, statsY + 112)
    else wrap(ctx, s.value, col - 24, 2).forEach((l, j) => ctx.fillText(l, x, statsY + 62 + j * 46))
  })

  // Footer: where to find it.
  ctx.fillStyle = t.accent
  ctx.fillRect(M, CARD_H - 128, 12, 56)
  ctx.fillStyle = t.ink
  ctx.font = `500 32px ${MONO}`
  ctx.textAlign = "left"
  ctx.fillText(input.footer, M + 36, CARD_H - 88)
  ctx.textAlign = "right"
  ctx.fillStyle = t.muted
  ctx.font = `500 26px ${MONO}`
  ctx.fillText(
    new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).toUpperCase(),
    CARD_W - M,
    CARD_H - 90
  )

  return canvas
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't export the card."))), "image/png")
  )
}
