import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { fail, getActiveMember, requireMember } from "./lib/auth"

// Follow = one-way. Connected = both people follow each other. Only connected people can
// message each other (keeps chat free of cold spam).

const LIST_MAX = 200

export async function isFollowing(
  ctx: QueryCtx | MutationCtx,
  followerId: Id<"profiles">,
  followeeId: Id<"profiles">
) {
  const row = await ctx.db
    .query("follows")
    .withIndex("by_followerId_and_followeeId", (q) =>
      q.eq("followerId", followerId).eq("followeeId", followeeId)
    )
    .unique()
  return row
}

export async function areConnected(
  ctx: QueryCtx | MutationCtx,
  a: Id<"profiles">,
  b: Id<"profiles">
) {
  const [ab, ba] = await Promise.all([isFollowing(ctx, a, b), isFollowing(ctx, b, a)])
  return !!ab && !!ba
}

const connectionShape = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
  /** Their chat public key; null until they've set up chat. */
  chatKey: v.union(v.string(), v.null()),
})

export function toPerson(p: Doc<"profiles">) {
  return {
    _id: p._id,
    handle: p.handle,
    name: p.name,
    hue: p.hue,
    avatarUrl: p.avatarUrl ?? null,
  }
}

async function byHandle(ctx: QueryCtx | MutationCtx, handle: string) {
  return await ctx.db
    .query("profiles")
    .withIndex("by_handle", (q) => q.eq("handle", handle))
    .unique()
}

/** Member: follow someone (idempotent). */
export const follow = mutation({
  args: { handle: v.string() },
  returns: v.null(),
  handler: async (ctx, { handle }) => {
    const me = await requireMember(ctx)
    const them = await byHandle(ctx, handle)
    if (!them || them.status !== "active") fail("NOT_FOUND", "No one here by that name.")
    if (them._id === me._id) fail("INVALID", "You can't follow yourself.")
    if (!(await isFollowing(ctx, me._id, them._id)))
      await ctx.db.insert("follows", { followerId: me._id, followeeId: them._id })
    return null
  },
})

/** Member: unfollow (idempotent). This also ends the connection. */
export const unfollow = mutation({
  args: { handle: v.string() },
  returns: v.null(),
  handler: async (ctx, { handle }) => {
    const me = await requireMember(ctx)
    const them = await byHandle(ctx, handle)
    if (!them) return null
    const row = await isFollowing(ctx, me._id, them._id)
    if (row) await ctx.db.delete(row._id)
    return null
  },
})

/** Members: how I relate to a person, plus their follower counts. */
export const status = query({
  args: { handle: v.string() },
  returns: v.union(
    v.object({
      following: v.boolean(),
      followedBy: v.boolean(),
      connected: v.boolean(),
      followers: v.number(),
      followingCount: v.number(),
    }),
    v.null()
  ),
  handler: async (ctx, { handle }) => {
    const me = await getActiveMember(ctx)
    if (!me) return null
    const them = await byHandle(ctx, handle)
    if (!them) return null
    const [mine, theirs, followers, following] = await Promise.all([
      isFollowing(ctx, me._id, them._id),
      isFollowing(ctx, them._id, me._id),
      ctx.db
        .query("follows")
        .withIndex("by_followeeId", (q) => q.eq("followeeId", them._id))
        .take(LIST_MAX + 1),
      ctx.db
        .query("follows")
        .withIndex("by_followerId_and_followeeId", (q) => q.eq("followerId", them._id))
        .take(LIST_MAX + 1),
    ])
    return {
      following: !!mine,
      followedBy: !!theirs,
      connected: !!mine && !!theirs,
      followers: followers.length,
      followingCount: following.length,
    }
  },
})

/** Members: people I'm connected to (mutual follows), for the "send to" picker. */
export const connections = query({
  args: {},
  returns: v.array(connectionShape),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    if (!me) return []
    const mine = await ctx.db
      .query("follows")
      .withIndex("by_followerId_and_followeeId", (q) => q.eq("followerId", me._id))
      .take(LIST_MAX)
    const out = await Promise.all(
      mine.map(async (f) => {
        const [them, back] = await Promise.all([
          ctx.db.get(f.followeeId),
          isFollowing(ctx, f.followeeId, me._id),
        ])
        if (!back || !them || them.status !== "active") return null
        const key = await ctx.db
          .query("chatKeys")
          .withIndex("by_profileId", (q) => q.eq("profileId", them._id))
          .unique()
        return { ...toPerson(them), chatKey: key?.publicKey ?? null }
      })
    )
    return out.filter((p) => p !== null).sort((a, b) => a.name.localeCompare(b.name))
  },
})
