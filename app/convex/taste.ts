import { v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { mutation, type MutationCtx, type QueryCtx } from "./_generated/server"
import { getViewer } from "./lib/auth"
import { deviceKey, isDeviceId, profileKey } from "./lib/visitor"

// Taste: a plain score per category for a person ("p:<id>") or signed-out device ("d:<id>").
// Not a recommendation engine. Newcomers have no rows and get an even mix.

/** Weights. Reviews (Phase 5) call bumpTaste with their own deltas. */
export const TASTE = {
  open: 1, // first open of an artifact on a day
  perMinute: 1, // each full minute spent on an artifact in a day…
  maxMinutes: 5, // …up to this many
  returning: 3, // a visit on a later day to something seen before
  bounce: -0.5, // left within BOUNCE_MS on the first open of the day
} as const
export const BOUNCE_MS = 10_000

const MIN_SCORE = 0
const MAX_SCORE = 10_000

/** Add `delta` to one owner's score for one category (creating the row on first touch). */
export async function bumpTaste(
  ctx: MutationCtx,
  ownerKey: string,
  categoryId: Id<"categories">,
  delta: number
) {
  const row = await ctx.db
    .query("tasteScores")
    .withIndex("by_ownerKey_and_categoryId", (q) =>
      q.eq("ownerKey", ownerKey).eq("categoryId", categoryId)
    )
    .unique()
  const clamp = (n: number) => Math.min(MAX_SCORE, Math.max(MIN_SCORE, n))
  if (row) {
    const score = clamp(row.score + delta)
    if (score !== row.score) await ctx.db.patch(row._id, { score })
  } else {
    // The row itself records "this category has been opened" (for the wildcard slice).
    await ctx.db.insert("tasteScores", {
      ownerKey,
      categoryId,
      score: clamp(delta),
    })
  }
}

/** Every category this owner has touched, with its score. */
export async function readTaste(ctx: QueryCtx, ownerKey: string) {
  const rows = await ctx.db
    .query("tasteScores")
    .withIndex("by_ownerKey_and_categoryId", (q) => q.eq("ownerKey", ownerKey))
    .take(500)
  return new Map(rows.map((r) => [r.categoryId, r.score]))
}

/**
 * Signed-in: after sign-in, fold this device's signed-out taste into the person's and drop the
 * device rows. Taste only: the device's visit rows stay keyed to the device.
 */
export const claimDevice = mutation({
  args: { deviceId: v.string() },
  returns: v.null(),
  handler: async (ctx, { deviceId }) => {
    const viewer = await getViewer(ctx)
    // Signed out, not provisioned or banned: nothing to merge into (not worth an error).
    if (!viewer || viewer.status !== "active" || !isDeviceId(deviceId)) return null
    const from = deviceKey(deviceId)
    const rows = await ctx.db
      .query("tasteScores")
      .withIndex("by_ownerKey_and_categoryId", (q) => q.eq("ownerKey", from))
      .take(500)
    const to = profileKey(viewer._id)
    for (const r of rows) {
      await bumpTaste(ctx, to, r.categoryId, r.score)
      await ctx.db.delete(r._id)
    }
    return null
  },
})
