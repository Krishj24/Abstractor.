import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { fail, getActiveMember, requireMember } from "./lib/auth"
import { notify } from "./notifications"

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
  /** They've opened the app since chat was added, so messages to them can be read. */
  canChat: v.boolean(),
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
    if (!(await isFollowing(ctx, me._id, them._id))) {
      await ctx.db.insert("follows", { followerId: me._id, followeeId: them._id })
      await notify(ctx, { recipientId: them._id, actorId: me._id, kind: "follow" })
    }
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
        const device = await ctx.db
          .query("chatDevices")
          .withIndex("by_profileId", (q) => q.eq("profileId", them._id))
          .first()
        return { ...toPerson(them), canChat: !!device }
      })
    )
    return out.filter((p) => p !== null).sort((a, b) => a.name.localeCompare(b.name))
  },
})

const listedShape = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
  /** I follow them (so the list can offer Unfollow instead of Follow). */
  iFollow: v.boolean(),
  /** They follow me. */
  followsMe: v.boolean(),
  isMe: v.boolean(),
})

/** Turn follow rows into people (active ones only), each marked with how they relate to `me`. */
async function listed(ctx: QueryCtx, me: Doc<"profiles">, ids: Id<"profiles">[]) {
  const people = await Promise.all(
    ids.map(async (id) => {
      const p = await ctx.db.get(id)
      if (!p || p.status !== "active") return null
      const isMe = p._id === me._id
      const [mine, theirs] = isMe
        ? [null, null]
        : await Promise.all([isFollowing(ctx, me._id, p._id), isFollowing(ctx, p._id, me._id)])
      return { ...toPerson(p), iFollow: !!mine, followsMe: !!theirs, isMe }
    })
  )
  return people.filter((p) => p !== null)
}

/** Members: the people who follow `handle`, newest first. */
export const followers = query({
  args: { handle: v.string() },
  returns: v.array(listedShape),
  handler: async (ctx, { handle }) => {
    const me = await getActiveMember(ctx)
    if (!me) return []
    const them = await byHandle(ctx, handle)
    if (!them) return []
    const rows = await ctx.db
      .query("follows")
      .withIndex("by_followeeId", (q) => q.eq("followeeId", them._id))
      .order("desc")
      .take(LIST_MAX)
    return await listed(
      ctx,
      me,
      rows.map((r) => r.followerId)
    )
  },
})

/** Members: the people `handle` follows, newest first. */
export const following = query({
  args: { handle: v.string() },
  returns: v.array(listedShape),
  handler: async (ctx, { handle }) => {
    const me = await getActiveMember(ctx)
    if (!me) return []
    const them = await byHandle(ctx, handle)
    if (!them) return []
    const rows = await ctx.db
      .query("follows")
      .withIndex("by_followerId_and_followeeId", (q) => q.eq("followerId", them._id))
      .order("desc")
      .take(LIST_MAX)
    return await listed(
      ctx,
      me,
      rows.map((r) => r.followeeId)
    )
  },
})
