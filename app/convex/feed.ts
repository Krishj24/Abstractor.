import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { query } from "./_generated/server"
import { artifactCard, toCards } from "./lib/cards"
import { folderColor } from "./lib/validators"
import {
  byKey,
  categoryBySlug,
  livePool,
  mixPool,
  neighbourMap,
  shuffleKeys,
  type Slot,
} from "./lib/mix"
import { getActiveMember } from "./lib/auth"
import { deviceIdArg, getVisitor } from "./lib/visitor"
import { readTaste } from "./taste"

// Public reads for the home feed (a first page for signed-out visitors, then a sign-in wall) and
// rooms. Drift is members-only.
// Live artifacts only. No ranking here.
// Clients fetch the feed/Drift once per seed (not as a live subscription) so the grid
// doesn't reorder itself under the visitor whenever someone else opens something.

/** Cards a signed-out visitor sees before the sign-in wall. */
const PUBLIC_FEED = 12
const FEED_PAGE = 60
const FEED_MAX = 240
const DRIFT_MAX = 40
const ROOM_COVERS = 3
const ROOM_COUNT_CAP = 100
const RECENT = 10

const slot = v.union(
  v.literal("taste"),
  v.literal("between"),
  v.literal("wildcard"),
  v.literal("even")
)

const clampLimit = (n: number | undefined, def: number, max: number) =>
  Math.max(1, Math.min(max, Math.floor(n ?? def)))

async function tasteFor(
  ctx: Parameters<typeof readTaste>[0],
  deviceId: string | undefined
) {
  const visitor = await getVisitor(ctx, deviceId)
  return visitor
    ? await readTaste(ctx, visitor.key)
    : new Map<Id<"categories">, number>()
}

/**
 * Public: the home feed for this visitor (signed-in person, else device), in the taste mix.
 * `seed` reshuffles; `categorySlug` narrows to one category; `limit` grows for "load more".
 */
export const feed = query({
  args: {
    deviceId: deviceIdArg,
    categorySlug: v.optional(v.string()),
    seed: v.number(),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    /** No taste history yet: an even shuffled mix. */
    newcomer: v.boolean(),
    items: v.array(v.object({ artifact: artifactCard, slot })),
    hasMore: v.boolean(),
    /** Signed-out visitors get a first page; this says there is more behind signing in. */
    walled: v.boolean(),
  }),
  handler: async (ctx, { deviceId, categorySlug, seed, limit }) => {
    const member = (await getActiveMember(ctx)) !== null
    const n = member ? clampLimit(limit, FEED_PAGE, FEED_MAX) : PUBLIC_FEED
    let categoryId: Id<"categories"> | undefined
    if (categorySlug) {
      const cat = await categoryBySlug(ctx, categorySlug)
      if (!cat) return { newcomer: true, items: [], hasMore: false, walled: false }
      categoryId = cat._id
    }
    const taste = await tasteFor(ctx, deviceId)
    const newcomer = ![...taste.values()].some((s) => s > 0)

    const pool = await livePool(ctx, categoryId)
    const keys = await shuffleKeys(ctx, pool, seed)
    let ordered: { artifact: Doc<"artifacts">; slot: Slot }[]
    if (categoryId) {
      // One category: a freshness-leaning shuffle of just that room.
      const s: Slot = newcomer ? "even" : "taste"
      ordered = [...pool]
        .sort(byKey(keys))
        .map((artifact) => ({ artifact, slot: s }))
    } else {
      ordered = mixPool(pool, keys, taste, await neighbourMap(ctx))
    }

    const page = ordered.slice(0, n)
    const walled = !member && ordered.length > n
    const cards = await toCards(
      ctx,
      page.map((p) => p.artifact)
    )
    const slotOf = new Map(page.map((p) => [p.artifact._id, p.slot]))
    return {
      newcomer,
      items: cards.map((artifact) => ({
        artifact,
        slot: slotOf.get(artifact._id) ?? "even",
      })),
      hasMore: member && ordered.length > n,
      walled,
    }
  },
})

const distance = v.union(v.literal("here"), v.literal("near"), v.literal("far"))
type Distance = "here" | "near" | "far"
const slotDistance: Record<Slot, Distance> = {
  taste: "here",
  even: "here",
  between: "near",
  wildcard: "far",
}

/**
 * Public: Drift slides. Starts at `from` (an artifact id) or its category and drifts outward:
 * same category → neighbouring categories → everything else in the taste mix.
 * With `categorySlug` it stays inside that category.
 */
export const drift = query({
  args: {
    deviceId: deviceIdArg,
    from: v.optional(v.string()),
    categorySlug: v.optional(v.string()),
    seed: v.number(),
  },
  returns: v.array(v.object({ artifact: artifactCard, distance })),
  handler: async (ctx, { deviceId, from, categorySlug, seed }) => {
    // Drift is a members' way of wandering.
    if (!(await getActiveMember(ctx))) return []
    let categoryId: Id<"categories"> | undefined
    if (categorySlug) {
      const cat = await categoryBySlug(ctx, categorySlug)
      if (!cat) return []
      categoryId = cat._id
    }
    const fromId = from ? ctx.db.normalizeId("artifacts", from) : null
    let start = fromId ? await ctx.db.get(fromId) : null
    if (start && (start.status !== "live" || (categoryId && start.categoryId !== categoryId)))
      start = null

    const pool = (await livePool(ctx, categoryId)).filter(
      (a) => a._id !== start?._id
    )
    const keys = await shuffleKeys(ctx, pool, seed)
    let slides: { artifact: Doc<"artifacts">; distance: Distance }[]

    if (categoryId) {
      slides = [...(start ? [start] : []), ...[...pool].sort(byKey(keys))].map(
        (artifact) => ({ artifact, distance: "here" as const })
      )
    } else {
      const neighbours = await neighbourMap(ctx)
      const taste = await tasteFor(ctx, deviceId)
      if (start) {
        const home = start.categoryId
        const near = new Set(neighbours.get(home) ?? [])
        const sorted = [...pool].sort(byKey(keys))
        const same = sorted.filter((a) => a.categoryId === home)
        const nearby = sorted.filter((a) => near.has(a.categoryId))
        const rest = pool.filter(
          (a) => a.categoryId !== home && !near.has(a.categoryId)
        )
        const far = mixPool(rest, keys, taste, neighbours).map((m) => m.artifact)
        const tag = (d: Distance) => (artifact: Doc<"artifacts">) => ({
          artifact,
          distance: d,
        })
        slides = [
          tag("here")(start),
          ...same.slice(0, 2).map(tag("here")),
          ...nearby.slice(0, 4).map(tag("near")),
          ...same.slice(2).map(tag("here")),
          ...nearby.slice(4).map(tag("near")),
          ...far.map(tag("far")),
        ]
      } else {
        slides = mixPool(pool, keys, taste, neighbours).map((m) => ({
          artifact: m.artifact,
          distance: slotDistance[m.slot],
        }))
      }
    }

    const page = slides.slice(0, DRIFT_MAX)
    const cards = await toCards(
      ctx,
      page.map((s) => s.artifact)
    )
    const distOf = new Map(page.map((s) => [s.artifact._id, s.distance]))
    return cards.map((artifact) => ({
      artifact,
      distance: distOf.get(artifact._id) ?? "far",
    }))
  },
})

/** Public: every category as a "room" with its newest covers and a live count (capped). */
export const rooms = query({
  args: {},
  returns: v.array(
    v.object({
      category: v.object({
        _id: v.id("categories"),
        name: v.string(),
        slug: v.string(),
        color: folderColor,
      }),
      count: v.number(),
      /** True when there are more than `count`. */
      more: v.boolean(),
      covers: v.array(artifactCard),
    })
  ),
  handler: async (ctx) => {
    const cats = await ctx.db.query("categories").withIndex("by_sortOrder").take(200)
    return await Promise.all(
      cats.map(async (c) => {
        const rows = await ctx.db
          .query("artifacts")
          .withIndex("by_categoryId_and_status_and_postedAt", (q) =>
            q.eq("categoryId", c._id).eq("status", "live")
          )
          .order("desc")
          .take(ROOM_COUNT_CAP + 1)
        return {
          category: { _id: c._id, name: c.name, slug: c.slug, color: c.color },
          count: Math.min(rows.length, ROOM_COUNT_CAP),
          more: rows.length > ROOM_COUNT_CAP,
          covers: await toCards(ctx, rows.slice(0, ROOM_COVERS)),
        }
      })
    )
  },
})

/** Public: the newest live artifacts, for the "just posted" strip. */
export const recent = query({
  args: {},
  returns: v.array(artifactCard),
  handler: async (ctx) => {
    const rows = await ctx.db
      .query("artifacts")
      .withIndex("by_status_and_postedAt", (q) => q.eq("status", "live"))
      .order("desc")
      .take(RECENT)
    return await toCards(ctx, rows)
  },
})
