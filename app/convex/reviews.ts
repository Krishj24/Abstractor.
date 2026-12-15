import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { canSee } from "./artifacts"
import { fail, getActiveMember, getViewer, requireMember } from "./lib/auth"
import { keepFirstDate } from "./lib/firstDates"
import { profileKey } from "./lib/visitor"
import { bumpTaste } from "./taste"

// Reviews: 1–5★ and a short note, at most one per person per artifact (editable), never on
// your own artifact. artifacts.reviewCount / starSum are kept in step on every write.

export const NOTE_MAX = 280
const LIST_MAX = 200

/** Taste for a review, by stars: good reviews add the most, poor ones take a little away. */
const REVIEW_TASTE: Record<number, number> = { 1: -1, 2: -1, 3: 1, 4: 4, 5: 4 }
const tasteFor = (stars: number) => REVIEW_TASTE[stars] ?? 0

const reviewShape = v.object({
  _id: v.id("reviews"),
  stars: v.number(),
  note: v.string(),
  updatedAt: v.number(),
  mine: v.boolean(),
  reviewer: v.object({
    _id: v.id("profiles"),
    handle: v.string(),
    name: v.string(),
    hue: v.number(),
    avatarUrl: v.union(v.string(), v.null()),
  }),
})

/** Public: an artifact's reviews, newest first (same visibility as the artifact). */
export const forArtifact = query({
  args: { artifactId: v.id("artifacts") },
  returns: v.array(reviewShape),
  handler: async (ctx, { artifactId }) => {
    const a = await ctx.db.get(artifactId)
    const viewer = await getActiveMember(ctx)
    if (!a || !canSee(a, viewer)) return []
    const rows = await ctx.db
      .query("reviews")
      .withIndex("by_artifactId_and_updatedAt", (q) => q.eq("artifactId", a._id))
      .order("desc")
      .take(LIST_MAX)
    const out = []
    for (const r of rows) {
      const p = await ctx.db.get(r.reviewerId)
      if (!p || p.status !== "active") continue
      out.push({
        _id: r._id,
        stars: r.stars,
        note: r.note,
        updatedAt: r.updatedAt,
        mine: viewer?._id === r.reviewerId,
        reviewer: {
          _id: p._id,
          handle: p.handle,
          name: p.name,
          hue: p.hue,
          avatarUrl: p.avatarUrl ?? null,
        },
      })
    }
    return out
  },
})

async function findMine(
  ctx: QueryCtx | MutationCtx,
  artifactId: Id<"artifacts">,
  reviewerId: Id<"profiles">
) {
  return await ctx.db
    .query("reviews")
    .withIndex("by_artifactId_and_reviewerId", (q) =>
      q.eq("artifactId", artifactId).eq("reviewerId", reviewerId)
    )
    .unique()
}

/** Signed-in: the viewer's own review of an artifact, or null. */
export const mine = query({
  args: { artifactId: v.id("artifacts") },
  returns: v.union(
    v.object({ _id: v.id("reviews"), stars: v.number(), note: v.string(), updatedAt: v.number() }),
    v.null()
  ),
  handler: async (ctx, { artifactId }) => {
    const viewer = await getViewer(ctx)
    if (!viewer) return null
    const r = await findMine(ctx, artifactId, viewer._id)
    return r ? { _id: r._id, stars: r.stars, note: r.note, updatedAt: r.updatedAt } : null
  },
})

async function adjustCounters(
  ctx: MutationCtx,
  a: Doc<"artifacts">,
  countDelta: number,
  starDelta: number
) {
  // Deleted artifacts have their counters zeroed and their reviews swept separately.
  if (a.status === "deleted") return
  await ctx.db.patch(a._id, {
    reviewCount: Math.max(0, a.reviewCount + countDelta),
    starSum: Math.max(0, a.starSum + starDelta),
  })
}

/** Member: leave or edit your review of a live artifact that isn't yours. */
export const upsert = mutation({
  args: { artifactId: v.id("artifacts"), stars: v.number(), note: v.string() },
  returns: v.id("reviews"),
  handler: async (ctx, { artifactId, stars, note }) => {
    const viewer = await requireMember(ctx)
    const a = await ctx.db.get(artifactId)
    if (!a || a.status !== "live") fail("NOT_FOUND", "This artifact can't be reviewed right now.")
    if (a.creatorId === viewer._id) fail("FORBIDDEN", "You can't review your own artifact.")
    if (!Number.isInteger(stars) || stars < 1 || stars > 5)
      fail("INVALID", "Pick between 1 and 5 stars.")
    const text = note.trim()
    if (text.length > NOTE_MAX) fail("INVALID", `Keep the note under ${NOTE_MAX} characters.`)

    const now = Date.now()
    const existing = await findMine(ctx, a._id, viewer._id)
    const key = profileKey(viewer._id)
    if (existing) {
      await ctx.db.patch(existing._id, { stars, note: text, updatedAt: now })
      await adjustCounters(ctx, a, 0, stars - existing.stars)
      const delta = tasteFor(stars) - tasteFor(existing.stars)
      if (delta !== 0) await bumpTaste(ctx, key, a.categoryId, delta)
      return existing._id
    }
    const id = await ctx.db.insert("reviews", {
      artifactId: a._id,
      reviewerId: viewer._id,
      stars,
      note: text,
      updatedAt: now,
    })
    await adjustCounters(ctx, a, 1, stars)
    await bumpTaste(ctx, key, a.categoryId, tasteFor(stars))
    return id
  },
})

/** Member: delete your own review. */
export const remove = mutation({
  args: { reviewId: v.id("reviews") },
  returns: v.null(),
  handler: async (ctx, { reviewId }) => {
    const viewer = await requireMember(ctx)
    const r = await ctx.db.get(reviewId)
    if (!r) return null // already gone
    if (r.reviewerId !== viewer._id) fail("FORBIDDEN", "That isn't your review.")
    await keepFirstDate(ctx, "review", viewer._id, r.artifactId, r._creationTime)
    await ctx.db.delete(r._id)
    const a = await ctx.db.get(r.artifactId)
    if (a) {
      await adjustCounters(ctx, a, -1, -r.stars)
      const delta = -tasteFor(r.stars)
      if (delta !== 0) await bumpTaste(ctx, profileKey(viewer._id), a.categoryId, delta)
    }
    return null
  },
})
