// Small shared helpers for the gallery screens: dates, numbers, a seeded shuffle.

const DAY = 86_400_000

/** "3 days ago" for a ms timestamp (relative to now). Today's dates are shown as a date, never "today". */
export function relativeDate(ms: number) {
  const d = Math.floor((Date.now() - ms) / DAY)
  if (d === 1) return "yesterday"
  if (d > 1 && d < 7) return `${d} days ago`
  if (d >= 7 && d < 30) return `${Math.round(d / 7)} wk ago`
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

// ─── Seeded shuffle, so a given seed always gives the same order ─────────

function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function shuffle<T>(list: T[], seed: number): T[] {
  const rand = mulberry32(seed)
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** Where a feed item came from in the taste mix (matches convex/feed.ts `slot`). */
export type FeedSlot = "taste" | "between" | "wildcard" | "even"
