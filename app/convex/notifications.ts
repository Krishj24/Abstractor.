import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import {
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { getActiveMember, requireMember } from "./lib/auth"
import { notificationKind, type NotificationKind } from "./lib/validators"

// The bell. Rows are written by the actions that cause them (follow, send a message, share an
// artifact) through `notify`; members only ever read their own.

const LIST_MAX = 40
const UNREAD_MAX = 100
const FOLLOW_REPEAT_MS = 24 * 60 * 60 * 1000

/**
 * Tell `recipientId` that `actorId` did something. Messages fold into one unread row per
 * person, a repeated share of the same artifact folds into its unread row, and following again
 * (follow, unfollow, follow…) only re-notifies after a day.
 */
export async function notify(
  ctx: MutationCtx,
  n: {
    recipientId: Id<"profiles">
    actorId: Id<"profiles">
    kind: NotificationKind
    artifactId?: Id<"artifacts">
  }
) {
  if (n.recipientId === n.actorId) return
  const now = Date.now()
  const recent = await ctx.db
    .query("notifications")
    .withIndex("by_recipientId_and_actorId_and_kind", (q) =>
      q
        .eq("recipientId", n.recipientId)
        .eq("actorId", n.actorId)
        .eq("kind", n.kind)
    )
    .order("desc")
    .take(5)

  if (n.kind === "follow") {
    const last = recent[0]
    if (last) {
      if (now - last.updatedAt > FOLLOW_REPEAT_MS)
        await ctx.db.patch(last._id, { read: false, updatedAt: now })
      return
    }
  } else {
    const open = recent.find(
      (r) => !r.read && (n.kind === "message" || r.artifactId === n.artifactId)
    )
    if (open) {
      await ctx.db.patch(open._id, { count: open.count + 1, updatedAt: now })
      return
    }
  }
  await ctx.db.insert("notifications", {
    recipientId: n.recipientId,
    actorId: n.actorId,
    kind: n.kind,
    artifactId: n.artifactId,
    count: 1,
    read: false,
    updatedAt: now,
  })
}

/** Mark what `actorId` sent `recipientId` (messages and shares) as read: they opened the chat. */
export async function markChatNoticesRead(
  ctx: MutationCtx,
  recipientId: Id<"profiles">,
  actorId: Id<"profiles">
) {
  for (const kind of ["message", "share"] as const) {
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_recipientId_and_actorId_and_kind", (q) =>
        q.eq("recipientId", recipientId).eq("actorId", actorId).eq("kind", kind)
      )
      .order("desc")
      .take(20)
    for (const r of rows) if (!r.read) await ctx.db.patch(r._id, { read: true })
  }
}

const personShape = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
})

const unreadRows = (ctx: QueryCtx | MutationCtx, recipientId: Id<"profiles">) =>
  ctx.db
    .query("notifications")
    .withIndex("by_recipientId_and_read", (q) =>
      q.eq("recipientId", recipientId).eq("read", false)
    )

/** Members: how many unread notifications I have (capped at 100). */
export const unreadCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    if (!me) return 0
    return (await unreadRows(ctx, me._id).take(UNREAD_MAX)).length
  },
})

/** Members: my newest notifications, newest first. Someone who's since been banned drops out. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("notifications"),
      kind: notificationKind,
      count: v.number(),
      read: v.boolean(),
      at: v.number(),
      actor: personShape,
      artifact: v.union(
        v.object({ _id: v.id("artifacts"), title: v.string() }),
        v.null()
      ),
    })
  ),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    if (!me) return []
    const rows = await ctx.db
      .query("notifications")
      .withIndex("by_recipientId_and_updatedAt", (q) =>
        q.eq("recipientId", me._id)
      )
      .order("desc")
      .take(LIST_MAX)
    const out = await Promise.all(
      rows.map(async (n: Doc<"notifications">) => {
        const [actor, artifact] = await Promise.all([
          ctx.db.get(n.actorId),
          n.artifactId ? ctx.db.get(n.artifactId) : null,
        ])
        if (!actor || actor.status !== "active") return null
        return {
          _id: n._id,
          kind: n.kind,
          count: n.count,
          read: n.read,
          at: n.updatedAt,
          actor: {
            _id: actor._id,
            handle: actor.handle,
            name: actor.name,
            hue: actor.hue,
            avatarUrl: actor.avatarUrl ?? null,
          },
          artifact:
            artifact && artifact.status === "live"
              ? { _id: artifact._id, title: artifact.title }
              : null,
        }
      })
    )
    return out.filter((n) => n !== null)
  },
})

/** Member: mark everything as read (opening the bell). */
export const markAllRead = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const me = await requireMember(ctx)
    const rows = await unreadRows(ctx, me._id).take(UNREAD_MAX)
    for (const r of rows) await ctx.db.patch(r._id, { read: true })
    return null
  },
})
