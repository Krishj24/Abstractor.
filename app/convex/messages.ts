import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { areConnected, toPerson } from "./follows"
import { fail, getActiveMember, requireMember } from "./lib/auth"
import { artifactCard, toCard } from "./lib/cards"

// Chat between connected people. A message is a note, an artifact, or both.

const NOTE_MAX = 500
const THREAD_MAX = 200
const INBOX_MAX = 50

const personShape = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
})

/** The pair in a stable order, so one thread exists per pair. */
function pair(a: Id<"profiles">, b: Id<"profiles">) {
  return a < b ? { userA: a, userB: b } : { userA: b, userB: a }
}

async function findConversation(
  ctx: QueryCtx | MutationCtx,
  a: Id<"profiles">,
  b: Id<"profiles">
) {
  const { userA, userB } = pair(a, b)
  return await ctx.db
    .query("conversations")
    .withIndex("by_userA_and_userB", (q) => q.eq("userA", userA).eq("userB", userB))
    .unique()
}

async function profileByHandle(ctx: QueryCtx | MutationCtx, handle: string) {
  return await ctx.db
    .query("profiles")
    .withIndex("by_handle", (q) => q.eq("handle", handle))
    .unique()
}

const readAtOf = (c: Doc<"conversations">, me: Id<"profiles">) =>
  c.userA === me ? c.readAtA : c.readAtB

/** Member: send a note and/or an artifact to someone I'm connected to. */
export const send = mutation({
  args: {
    toHandle: v.string(),
    note: v.string(),
    artifactId: v.optional(v.id("artifacts")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireMember(ctx)
    const them = await profileByHandle(ctx, args.toHandle)
    if (!them || them.status !== "active") fail("NOT_FOUND", "No one here by that name.")
    if (them._id === me._id) fail("INVALID", "You can't message yourself.")
    if (!(await areConnected(ctx, me._id, them._id)))
      fail("FORBIDDEN", "You can message people once you both follow each other.")

    const note = args.note.trim()
    if (note.length > NOTE_MAX)
      fail("INVALID", `Keep the note to ${NOTE_MAX} characters or fewer.`)
    if (!note && !args.artifactId) fail("INVALID", "Write a note or attach an artifact.")

    let artifactTitle: string | null = null
    if (args.artifactId) {
      const a = await ctx.db.get(args.artifactId)
      if (!a || a.status !== "live") fail("INVALID", "Only live artifacts can be sent.")
      artifactTitle = a.title
    }

    const now = Date.now()
    const preview = note || `Shared “${artifactTitle}”`
    const conv = await findConversation(ctx, me._id, them._id)
    let conversationId: Id<"conversations">
    if (conv) {
      conversationId = conv._id
      await ctx.db.patch(conv._id, {
        lastMessageAt: now,
        lastSenderId: me._id,
        lastPreview: preview.slice(0, 120),
        ...(conv.userA === me._id ? { readAtA: now } : { readAtB: now }),
      })
    } else {
      const { userA, userB } = pair(me._id, them._id)
      conversationId = await ctx.db.insert("conversations", {
        userA,
        userB,
        lastMessageAt: now,
        lastSenderId: me._id,
        lastPreview: preview.slice(0, 120),
        readAtA: userA === me._id ? now : 0,
        readAtB: userB === me._id ? now : 0,
      })
    }
    await ctx.db.insert("messages", {
      conversationId,
      senderId: me._id,
      note,
      artifactId: args.artifactId,
    })
    return null
  },
})

/** Members: my threads, newest first, with who they're with and whether they're unread. */
export const inbox = query({
  args: {},
  returns: v.array(
    v.object({
      person: personShape,
      lastPreview: v.string(),
      lastMessageAt: v.number(),
      lastFromMe: v.boolean(),
      unread: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    if (!me) return []
    const [asA, asB] = await Promise.all([
      ctx.db
        .query("conversations")
        .withIndex("by_userA_and_lastMessageAt", (q) => q.eq("userA", me._id))
        .order("desc")
        .take(INBOX_MAX),
      ctx.db
        .query("conversations")
        .withIndex("by_userB_and_lastMessageAt", (q) => q.eq("userB", me._id))
        .order("desc")
        .take(INBOX_MAX),
    ])
    const rows = [...asA, ...asB]
      .sort((x, y) => y.lastMessageAt - x.lastMessageAt)
      .slice(0, INBOX_MAX)
    const out = await Promise.all(
      rows.map(async (c) => {
        const other = await ctx.db.get(c.userA === me._id ? c.userB : c.userA)
        if (!other) return null
        const fromMe = c.lastSenderId === me._id
        return {
          person: toPerson(other),
          lastPreview: c.lastPreview,
          lastMessageAt: c.lastMessageAt,
          lastFromMe: fromMe,
          unread: !fromMe && c.lastMessageAt > readAtOf(c, me._id),
        }
      })
    )
    return out.filter((r) => r !== null)
  },
})

/** Members: how many threads have something I haven't read (for the nav dot). */
export const unreadCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    if (!me) return 0
    const [asA, asB] = await Promise.all([
      ctx.db
        .query("conversations")
        .withIndex("by_userA_and_lastMessageAt", (q) => q.eq("userA", me._id))
        .order("desc")
        .take(INBOX_MAX),
      ctx.db
        .query("conversations")
        .withIndex("by_userB_and_lastMessageAt", (q) => q.eq("userB", me._id))
        .order("desc")
        .take(INBOX_MAX),
    ])
    return [...asA, ...asB].filter(
      (c) => c.lastSenderId !== me._id && c.lastMessageAt > readAtOf(c, me._id)
    ).length
  },
})

/** Members: the messages with one person (oldest first), artifacts expanded to cards. */
export const thread = query({
  args: { handle: v.string() },
  returns: v.union(
    v.object({
      person: personShape,
      connected: v.boolean(),
      messages: v.array(
        v.object({
          _id: v.id("messages"),
          sentAt: v.number(),
          fromMe: v.boolean(),
          note: v.string(),
          artifact: v.union(artifactCard, v.null()),
          /** The artifact was sent but has since been removed or hidden. */
          artifactGone: v.boolean(),
        })
      ),
    }),
    v.null()
  ),
  handler: async (ctx, { handle }) => {
    const me = await getActiveMember(ctx)
    if (!me) return null
    const them = await profileByHandle(ctx, handle)
    if (!them || them._id === me._id) return null
    const [conv, connected] = await Promise.all([
      findConversation(ctx, me._id, them._id),
      areConnected(ctx, me._id, them._id),
    ])
    const rows = conv
      ? await ctx.db
          .query("messages")
          .withIndex("by_conversationId", (q) => q.eq("conversationId", conv._id))
          .order("desc")
          .take(THREAD_MAX)
      : []
    const messages = await Promise.all(
      rows.reverse().map(async (m) => {
        const a = m.artifactId ? await ctx.db.get(m.artifactId) : null
        const card = a && a.status === "live" ? await toCard(ctx, a) : null
        return {
          _id: m._id,
          sentAt: m._creationTime,
          fromMe: m.senderId === me._id,
          note: m.note,
          artifact: card,
          artifactGone: !!m.artifactId && !card,
        }
      })
    )
    return { person: toPerson(them), connected, messages }
  },
})

/** Member: mark a thread as read. */
export const markRead = mutation({
  args: { handle: v.string() },
  returns: v.null(),
  handler: async (ctx, { handle }) => {
    const me = await requireMember(ctx)
    const them = await profileByHandle(ctx, handle)
    if (!them) return null
    const conv = await findConversation(ctx, me._id, them._id)
    if (!conv || readAtOf(conv, me._id) >= conv.lastMessageAt) return null
    await ctx.db.patch(
      conv._id,
      conv.userA === me._id ? { readAtA: Date.now() } : { readAtB: Date.now() }
    )
    return null
  },
})
