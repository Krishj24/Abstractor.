import type { Doc, Id } from "../_generated/dataModel"
import type { QueryCtx } from "../_generated/server"
import { utcDay } from "./visitor"

// The taste mix shared by the home feed and Drift. Plain and deterministic for a given seed:
// ~60% top categories, ~30% neighbouring ones, ~10% wildcard from never-opened categories;
// newcomers get an even shuffle. Within each slice, newer and less-seen artifacts lean forward.

export type Slot = "taste" | "between" | "wildcard" | "even"

/** Newest live artifacts considered per request. */
export const POOL = 240
const SEEN_CAP = 20
const DAY = 86_400_000

/** Small seeded PRNG so a reshuffle seed gives a repeatable order. */
export function seededRandom(seed: number) {
  let s = Math.floor(seed) | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Newest live artifacts, optionally in one category. */
export async function livePool(ctx: QueryCtx, categoryId?: Id<"categories">) {
  if (categoryId)
    return await ctx.db
      .query("artifacts")
      .withIndex("by_categoryId_and_status_and_postedAt", (q) =>
        q.eq("categoryId", categoryId).eq("status", "live")
      )
      .order("desc")
      .take(POOL)
  return await ctx.db
    .query("artifacts")
    .withIndex("by_status_and_postedAt", (q) => q.eq("status", "live"))
    .order("desc")
    .take(POOL)
}

/** Sort keys: a seeded random draw plus a nudge for newer and less-seen (last 30 days). */
export async function shuffleKeys(
  ctx: QueryCtx,
  pool: Doc<"artifacts">[],
  seed: number
) {
  const now = Date.now()
  const since = utcDay(now - 30 * DAY)
  const seen = await Promise.all(
    pool.map(
      async (a) =>
        (
          await ctx.db
            .query("visits")
            .withIndex("by_artifactId_and_day", (q) =>
              q.eq("artifactId", a._id).gte("day", since)
            )
            .take(SEEN_CAP)
        ).length
    )
  )
  const rand = seededRandom(seed)
  const keys = new Map<Id<"artifacts">, number>()
  pool.forEach((a, i) => {
    const ageDays = Math.max(0, (now - a.postedAt) / DAY)
    const fresh = 1 / (1 + ageDays / 14) + 1 / (1 + seen[i] / 5)
    keys.set(a._id, rand() * 1.4 + fresh)
  })
  return keys
}

export const byKey =
  (keys: Map<Id<"artifacts">, number>) =>
  (x: Doc<"artifacts">, y: Doc<"artifacts">) =>
    (keys.get(y._id) ?? 0) - (keys.get(x._id) ?? 0)

/** 6 : 3 : 1, spread out. */
const PATTERN = [
  "taste",
  "taste",
  "between",
  "taste",
  "taste",
  "between",
  "taste",
  "wildcard",
  "taste",
  "between",
] as const

/**
 * Order a pool by the taste mix. `taste` is the owner's per-category scores (empty for a
 * newcomer); `neighbours` maps each category to its neighbours.
 */
export function mixPool(
  pool: Doc<"artifacts">[],
  keys: Map<Id<"artifacts">, number>,
  taste: Map<Id<"categories">, number>,
  neighbours: Map<Id<"categories">, Id<"categories">[]>
): { artifact: Doc<"artifacts">; slot: Slot }[] {
  const sorted = [...pool].sort(byKey(keys))
  const ranked = [...taste.entries()]
    .filter(([, s]) => s > 0)
    .sort((a, b) => b[1] - a[1])
  if (ranked.length === 0)
    return sorted.map((artifact) => ({ artifact, slot: "even" as const }))

  const top = new Set(ranked.slice(0, 3).map(([c]) => c))
  const between = new Set<Id<"categories">>()
  for (const c of top)
    for (const n of neighbours.get(c) ?? []) if (!top.has(n)) between.add(n)
  for (const [c] of ranked) if (!top.has(c)) between.add(c)
  // Wildcard: categories never opened at all (no taste row, not even a zero).

  const queues = {
    taste: sorted.filter((a) => top.has(a.categoryId)),
    between: sorted.filter((a) => between.has(a.categoryId)),
    wildcard: sorted.filter(
      (a) =>
        !top.has(a.categoryId) &&
        !between.has(a.categoryId) &&
        !taste.has(a.categoryId)
    ),
  }
  // Touched-but-zero categories that aren't neighbours: treat as in-between leftovers.
  const placed = new Set(
    [...queues.taste, ...queues.between, ...queues.wildcard].map((a) => a._id)
  )
  queues.between.push(...sorted.filter((a) => !placed.has(a._id)))

  const out: { artifact: Doc<"artifacts">; slot: Slot }[] = []
  let i = 0
  const left = () =>
    queues.taste.length + queues.between.length + queues.wildcard.length
  while (left() > 0) {
    let slot: "taste" | "between" | "wildcard" = PATTERN[i++ % PATTERN.length]
    if (queues[slot].length === 0)
      slot = (["taste", "between", "wildcard"] as const).find(
        (s) => queues[s].length > 0
      )!
    out.push({ artifact: queues[slot].shift()!, slot })
  }
  return out
}

/** Category id → neighbour ids, for every category. */
export async function neighbourMap(ctx: QueryCtx) {
  const cats = await ctx.db.query("categories").withIndex("by_sortOrder").take(200)
  return new Map(cats.map((c) => [c._id, c.neighbours]))
}

export async function categoryBySlug(ctx: QueryCtx, slug: string) {
  return await ctx.db
    .query("categories")
    .withIndex("by_slug", (q) => q.eq("slug", slug))
    .unique()
}
