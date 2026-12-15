import { v } from "convex/values"
import type { Doc } from "./_generated/dataModel"
import { internalQuery, type QueryCtx } from "./_generated/server"
import { latestRuns } from "./boards"

// What link previews (convex/http.ts) and rank badges need. Internal: only the HTTP routes call
// these, and they return nothing a signed-out visitor couldn't already see on the page — never the
// artifact's live link.

/** This week's rank in the artifact's own category, or null when unranked. */
export async function weeklyCategoryRank(ctx: QueryCtx, a: Doc<"artifacts">) {
  if (a.status !== "live") return null
  const { day } = await latestRuns(ctx)
  if (!day) return null
  const rows = await ctx.db
    .query("boardSnapshots")
    .withIndex("by_artifactId_and_day", (q) => q.eq("artifactId", a._id).eq("day", day))
    .take(20)
  return rows.find((r) => r.board === "weekly" && r.categoryId === a.categoryId)?.rank ?? null
}

const artifactMeta = v.object({
  title: v.string(),
  pitch: v.string(),
  imageUrl: v.union(v.string(), v.null()),
  creatorName: v.string(),
  categoryName: v.string(),
  weeklyRank: v.union(v.number(), v.null()),
})

/** A live artifact by id (any string; malformed means not found). */
export const artifact = internalQuery({
  args: { id: v.string() },
  returns: v.union(artifactMeta, v.null()),
  handler: async (ctx, { id }) => {
    const artifactId = ctx.db.normalizeId("artifacts", id)
    const a = artifactId ? await ctx.db.get(artifactId) : null
    if (!a || a.status !== "live") return null
    const [creator, category] = await Promise.all([ctx.db.get(a.creatorId), ctx.db.get(a.categoryId)])
    if (!creator || creator.status !== "active" || !category) return null
    return {
      title: a.title,
      pitch: a.pitch,
      imageUrl: a.coverStorageId ? await ctx.storage.getUrl(a.coverStorageId) : null,
      creatorName: creator.name,
      categoryName: category.name,
      weeklyRank: await weeklyCategoryRank(ctx, a),
    }
  },
})

/** An active member's public profile summary by handle. */
export const profile = internalQuery({
  args: { handle: v.string() },
  returns: v.union(
    v.object({
      name: v.string(),
      handle: v.string(),
      bio: v.string(),
      avatarUrl: v.union(v.string(), v.null()),
      artifactCount: v.number(),
    }),
    v.null()
  ),
  handler: async (ctx, { handle }) => {
    const p = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!p || p.status !== "active") return null
    const live = await ctx.db
      .query("artifacts")
      .withIndex("by_creatorId_and_status", (q) => q.eq("creatorId", p._id).eq("status", "live"))
      .take(100)
    return {
      name: p.name,
      handle: p.handle,
      bio: p.bio,
      avatarUrl: p.avatarUrl ?? null,
      artifactCount: live.length,
    }
  },
})

/**
 * Public URLs for /sitemap.xml: live, visible artifacts whose creator is active, and those
 * creators' profiles. Capped so the query stays small; newest first.
 */
export const sitemap = internalQuery({
  args: {},
  returns: v.object({
    artifacts: v.array(v.object({ id: v.string(), updatedAt: v.number() })),
    profiles: v.array(v.object({ handle: v.string(), updatedAt: v.number() })),
  }),
  handler: async (ctx) => {
    const live = await ctx.db
      .query("artifacts")
      .withIndex("by_status_and_postedAt", (q) => q.eq("status", "live"))
      .order("desc")
      .take(2000)
    const creators = new Map<string, Doc<"profiles"> | null>()
    const artifacts: { id: string; updatedAt: number }[] = []
    const profiles = new Map<string, number>()
    for (const a of live) {
      if (a.autoHidden) continue
      if (!creators.has(a.creatorId)) creators.set(a.creatorId, await ctx.db.get(a.creatorId))
      const c = creators.get(a.creatorId)
      if (!c || c.status !== "active") continue
      artifacts.push({ id: a._id, updatedAt: a.updatedAt })
      profiles.set(c.handle, Math.max(profiles.get(c.handle) ?? 0, a.updatedAt))
    }
    return {
      artifacts,
      profiles: [...profiles].map(([handle, updatedAt]) => ({ handle, updatedAt })),
    }
  },
})
