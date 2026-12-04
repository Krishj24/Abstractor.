// Derived views over the mock data: boards, the taste-shaped feed, Drift order.
// This is the logic the real app will run on real data.

import {
  type Artifact,
  type BoardWindow,
  type CategoryId,
  artifacts,
  categories,
  liveArtifacts,
  people,
  TODAY,
  weekScore,
} from "@/mock-data"

// ─── Dates ────────────────────────────────────────────────────────────────

const DAY = 86_400_000
export const daysAgo = (iso: string) =>
  Math.round((Date.parse(TODAY) - Date.parse(iso)) / DAY)

/** "3 days ago" for a mock ISO day (relative to TODAY) or a real ms timestamp (relative to now). */
export function relativeDate(iso: string | number) {
  const d = typeof iso === "number" ? Math.floor((Date.now() - iso) / DAY) : daysAgo(iso)
  if (d <= 0) return "today"
  if (d === 1) return "yesterday"
  if (d < 7) return `${d} days ago`
  if (d < 30) return `${Math.round(d / 7)} wk ago`
  return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })
}

export const formatNumber = (n: number) =>
  n >= 10_000 ? `${(n / 1000).toFixed(1)}k` : n.toLocaleString("en-IN")

// ─── Seeded shuffle, so "reshuffle" is repeatable in the prototype ────────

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

// ─── Boards ────────────────────────────────────────────────────────────────

export type BoardRow = {
  rank: number
  artifact: Artifact
  score: number
  movement: number | null
}

export function scoreFor(a: Artifact, window: BoardWindow) {
  if (window === "monthly") return a.monthScore
  if (window === "rising") return Math.round(a.growth * 100)
  return weekScore(a)
}

export function board(window: BoardWindow, category: CategoryId | "all" = "all"): BoardRow[] {
  let pool = liveArtifacts.filter((a) => category === "all" || a.category === category)
  if (window === "rising") pool = pool.filter((a) => daysAgo(a.postedAt) <= 30 && a.growth > 0)
  return pool
    .map((a) => ({ artifact: a, score: scoreFor(a, window) }))
    .sort((x, y) => y.score - x.score)
    .map((row, i) => ({
      ...row,
      rank: i + 1,
      movement: window === "rising" ? (daysAgo(row.artifact.postedAt) <= 7 ? null : row.artifact.movement) : row.artifact.movement,
    }))
}

export type CreatorRow = {
  rank: number
  handle: string
  score: number
  artifacts: number
  movement: number
}

export function creatorBoard(category: CategoryId | "all" = "all"): CreatorRow[] {
  return people
    .filter((p) => p.status === "active")
    .map((p) => {
      const mine = liveArtifacts.filter(
        (a) => a.creator === p.handle && (category === "all" || a.category === category)
      )
      return {
        handle: p.handle,
        score: mine.reduce((s, a) => s + weekScore(a), 0),
        artifacts: mine.length,
        movement: mine.reduce((s, a) => s + (a.movement ?? 0), 0),
      }
    })
    .filter((row) => row.artifacts > 0)
    .sort((a, b) => b.score - a.score)
    .map((row, i) => ({ ...row, rank: i + 1 }))
}

export function creatorRanks(handle: string) {
  const overall = creatorBoard().find((r) => r.handle === handle)?.rank ?? null
  let best: { category: CategoryId; rank: number } | null = null
  for (const c of categories) {
    const rank = creatorBoard(c.id).find((r) => r.handle === handle)?.rank
    if (rank && (!best || rank < best.rank)) best = { category: c.id, rank }
  }
  return { overall, best }
}

// ─── The feed ─────────────────────────────────────────────────────────────

export type FeedSlot = "taste" | "between" | "wildcard" | "even"
export type FeedItem = { artifact: Artifact; slot: FeedSlot }

/** Newer and less-seen artifacts get a small nudge up the shuffle. */
const freshness = (a: Artifact) => 1 / (1 + daysAgo(a.postedAt) / 14) + 1 / (1 + a.week.visitors / 1500)

export function buildFeed(
  taste: Record<CategoryId, number> | null,
  seed: number,
  filter: CategoryId | "all" = "all"
): FeedItem[] {
  const pool = liveArtifacts.filter((a) => filter === "all" || a.category === filter)

  // Newcomers, or a single-category filter: an even, freshness-weighted shuffle.
  if (!taste || filter !== "all") {
    const rand = mulberry32(seed)
    return [...pool]
      .map((a) => ({ a, k: rand() * 1.4 + freshness(a) }))
      .sort((x, y) => y.k - x.k)
      .map(({ a }) => ({ artifact: a, slot: taste ? "taste" : "even" }))
  }

  const ranked = (Object.entries(taste) as [CategoryId, number][])
    .sort((a, b) => b[1] - a[1])
  const top = ranked.slice(0, 3).filter(([, s]) => s > 0).map(([c]) => c)
  const touched = new Set(ranked.filter(([, s]) => s > 0).map(([c]) => c))
  const between = new Set<CategoryId>()
  top.forEach((c) => categories.find((x) => x.id === c)?.neighbours.forEach((n) => !top.includes(n) && between.add(n)))
  ranked.forEach(([c, s]) => s > 0 && !top.includes(c) && between.add(c))

  const tasteItems = shuffle(pool.filter((a) => top.includes(a.category)), seed)
  const betweenItems = shuffle(pool.filter((a) => between.has(a.category)), seed + 1)
  const wildItems = shuffle(pool.filter((a) => !touched.has(a.category) && !between.has(a.category)), seed + 2)

  // Interleave roughly 6 : 3 : 1
  const pattern: FeedSlot[] = ["taste", "taste", "between", "taste", "taste", "between", "taste", "wildcard", "taste", "between"]
  const queues = { taste: tasteItems, between: betweenItems, wildcard: wildItems }
  const out: FeedItem[] = []
  let i = 0
  while (queues.taste.length + queues.between.length + queues.wildcard.length > 0) {
    let slot = pattern[i++ % pattern.length] as "taste" | "between" | "wildcard"
    if (queues[slot].length === 0) {
      slot = (["taste", "between", "wildcard"] as const).find((s) => queues[s].length > 0)!
    }
    out.push({ artifact: queues[slot].shift()!, slot })
  }
  return out
}

// ─── Drift: start close, drift further out ────────────────────────────────

export function driftSequence(startId: string | null, filter: CategoryId | "all", seed: number): { artifact: Artifact; distance: "here" | "near" | "far" }[] {
  const start = startId ? artifacts.find((a) => a.id === startId) : undefined
  const pool = liveArtifacts.filter((a) => filter === "all" || a.category === filter)

  if (filter !== "all" || !start) {
    const list = shuffle(pool, seed)
    if (start) list.sort((a) => (a.id === start.id ? -1 : 0))
    return list.map((artifact) => ({ artifact, distance: "here" as const }))
  }

  const home = start.category
  const near = categories.find((c) => c.id === home)?.neighbours ?? []
  const same = shuffle(pool.filter((a) => a.category === home && a.id !== start.id), seed)
  const nearby = shuffle(pool.filter((a) => near.includes(a.category)), seed + 1)
  const far = shuffle(pool.filter((a) => a.category !== home && !near.includes(a.category)), seed + 2)

  return [
    { artifact: start, distance: "here" as const },
    ...same.slice(0, 2).map((artifact) => ({ artifact, distance: "here" as const })),
    ...nearby.slice(0, 4).map((artifact) => ({ artifact, distance: "near" as const })),
    ...same.slice(2).map((artifact) => ({ artifact, distance: "here" as const })),
    ...nearby.slice(4).map((artifact) => ({ artifact, distance: "near" as const })),
    ...far.map((artifact) => ({ artifact, distance: "far" as const })),
  ]
}
