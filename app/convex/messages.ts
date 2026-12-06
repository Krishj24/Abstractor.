import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { areConnected, toPerson } from "./follows"
import { fail, getActiveMember, requireMember } from "./lib/auth"
import { markChatNoticesRead, notify } from "./notifications"

// Chat between connected people, end-to-end encrypted. The server stores ciphertext only:
// the note and any shared artifact are sealed in the browser (see src/lib/chat-crypto.ts).
// The server can see who messaged whom and when, but not what was said or shared.

const CIPHER_MAX = 4000
/** Messages loaded per page of a thread; the client asks for more as you scroll back. */
const THREAD_PAGE = 100
const THREAD_MAX = 2000
const INBOX_MAX = 50
/** Most messages one person can send per minute, across all their chats. */
const SENDS_PER_MINUTE = 30

const personShape = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
})

/** A message as one device sees it: the shared ciphertext plus that device's own key envelope. */
const sealedShape = v.object({
  senderPub: v.string(),
  iv: v.string(),
  ciphertext: v.string(),
  /** Null when the message was sent before this device was set up. */
  envelope: v.union(
    v.object({ iv: v.string(), key: v.string(), fromPub: v.optional(v.string()) }),
    v.null()
  ),
})

const envelopeInput = v.object({ deviceId: v.string(), iv: v.string(), key: v.string() })

function sealedFor(m: Doc<"chatMessages">, deviceId: string) {
  const e = m.envelopes.find((x) => x.deviceId === deviceId)
  return {
    senderPub: m.senderPub,
    iv: m.iv,
    ciphertext: m.ciphertext,
    envelope: e ? { iv: e.iv, key: e.key, ...(e.fromPub ? { fromPub: e.fromPub } : {}) } : null,
  }
}

function pair(a: Id<"profiles">, b: Id<"profiles">) {
  return a < b ? { userA: a, userB: b } : { userA: b, userB: a }
}

async function findThread(ctx: QueryCtx | MutationCtx, a: Id<"profiles">, b: Id<"profiles">) {
  const { userA, userB } = pair(a, b)
  return await ctx.db
    .query("chatThreads")
    .withIndex("by_userA_and_userB", (q) => q.eq("userA", userA).eq("userB", userB))
    .unique()
}

async function profileByHandle(ctx: QueryCtx | MutationCtx, handle: string) {
  return await ctx.db
    .query("profiles")
    .withIndex("by_handle", (q) => q.eq("handle", handle))
    .unique()
}

async function deviceIds(ctx: QueryCtx | MutationCtx, id: Id<"profiles">) {
  const rows = await ctx.db
    .query("chatDevices")
    .withIndex("by_profileId", (q) => q.eq("profileId", id))
    .take(20)
  return rows.map((d) => d.deviceId)
}

const readAtOf = (c: Doc<"chatThreads">, me: Id<"profiles">) => (c.userA === me ? c.readAtA : c.readAtB)

/**
 * Member: send an already-encrypted message to someone I'm connected to. It must carry a key
 * envelope for every current device of both people, so nothing is sealed to a stale list.
 */
export const send = mutation({
  args: {
    toHandle: v.string(),
    senderPub: v.string(),
    iv: v.string(),
    ciphertext: v.string(),
    envelopes: v.array(envelopeInput),
    /**
     * Set when the message shares an artifact. The note and the card both live in the sealed
     * payload; this only lets the server check the artifact is live and tell the recipient.
     */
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
    if (!args.ciphertext || args.ciphertext.length > CIPHER_MAX)
      fail("INVALID", "That message is too long.")
    if (args.artifactId) {
      const shared = await ctx.db.get(args.artifactId)
      if (!shared || shared.status !== "live") fail("INVALID", "Only live artifacts can be shared.")
    }
    const recent = await ctx.db
      .query("chatMessages")
      .withIndex("by_senderId", (q) => q.eq("senderId", me._id).gt("_creationTime", Date.now() - 60_000))
      .take(SENDS_PER_MINUTE)
    if (recent.length >= SENDS_PER_MINUTE)
      fail("INVALID", "You're sending a lot of messages. Give it a minute.")

    const [mine, theirs] = await Promise.all([deviceIds(ctx, me._id), deviceIds(ctx, them._id)])
    if (theirs.length === 0) fail("INVALID", `${them.name} hasn't opened chat yet.`)
    const want = new Set([...mine, ...theirs])
    const got = new Set(args.envelopes.map((e) => e.deviceId))
    if (got.size !== args.envelopes.length || got.size !== want.size || [...want].some((d) => !got.has(d)))
      fail("INVALID", "Chat devices changed. Try sending again.")

    const now = Date.now()
    const existing = await findThread(ctx, me._id, them._id)
    let threadId: Id<"chatThreads">
    const msgFields = {
      senderId: me._id,
      senderPub: args.senderPub,
      iv: args.iv,
      ciphertext: args.ciphertext,
      envelopes: args.envelopes,
    }
    if (existing) {
      threadId = existing._id
    } else {
      const { userA, userB } = pair(me._id, them._id)
      threadId = await ctx.db.insert("chatThreads", {
        userA,
        userB,
        lastMessageAt: now,
        lastSenderId: me._id,
        readAtA: 0,
        readAtB: 0,
      })
    }
    const messageId = await ctx.db.insert("chatMessages", { threadId, ...msgFields })
    const t = (await ctx.db.get(threadId))!
    await ctx.db.patch(threadId, {
      lastMessageAt: now,
      lastSenderId: me._id,
      lastMessageId: messageId,
      ...(t.userA === me._id ? { readAtA: now } : { readAtB: now }),
    })
    await notify(ctx, {
      recipientId: them._id,
      actorId: me._id,
      kind: args.artifactId ? "share" : "message",
      artifactId: args.artifactId,
    })
    return null
  },
})

async function myThreads(ctx: QueryCtx, me: Id<"profiles">) {
  const [asA, asB] = await Promise.all([
    ctx.db
      .query("chatThreads")
      .withIndex("by_userA_and_lastMessageAt", (q) => q.eq("userA", me))
      .order("desc")
      .take(INBOX_MAX),
    ctx.db
      .query("chatThreads")
      .withIndex("by_userB_and_lastMessageAt", (q) => q.eq("userB", me))
      .order("desc")
      .take(INBOX_MAX),
  ])
  return [...asA, ...asB].sort((x, y) => y.lastMessageAt - x.lastMessageAt).slice(0, INBOX_MAX)
}

/** Members: my threads, newest first. The latest message stays encrypted until the browser opens it. */
export const inbox = query({
  args: { deviceId: v.string() },
  returns: v.array(
    v.object({
      person: personShape,
      lastMessageAt: v.number(),
      lastFromMe: v.boolean(),
      unread: v.boolean(),
      sealed: sealedShape,
    })
  ),
  handler: async (ctx, { deviceId }) => {
    const me = await getActiveMember(ctx)
    if (!me) return []
    const rows = await myThreads(ctx, me._id)
    const out = await Promise.all(
      rows.map(async (c) => {
        const [other, last] = await Promise.all([
          ctx.db.get(c.userA === me._id ? c.userB : c.userA),
          c.lastMessageId ? ctx.db.get(c.lastMessageId) : null,
        ])
        if (!other || !last) return null
        const fromMe = c.lastSenderId === me._id
        return {
          person: toPerson(other),
          lastMessageAt: c.lastMessageAt,
          lastFromMe: fromMe,
          unread: !fromMe && c.lastMessageAt > readAtOf(c, me._id),
          sealed: sealedFor(last, deviceId),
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
    const rows = await myThreads(ctx, me._id)
    return rows.filter((c) => c.lastSenderId !== me._id && c.lastMessageAt > readAtOf(c, me._id)).length
  },
})

/** Members: the encrypted messages with one person (oldest first), as this device sees them. */
export const thread = query({
  args: { handle: v.string(), deviceId: v.string(), limit: v.optional(v.number()) },
  returns: v.union(
    v.object({
      person: personShape,
      /** There are older messages than the ones returned. */
      hasMore: v.boolean(),
      connected: v.boolean(),
      /** They have at least one device that can read messages. */
      canReceive: v.boolean(),
      messages: v.array(
        v.object({
          _id: v.id("chatMessages"),
          sentAt: v.number(),
          fromMe: v.boolean(),
          sealed: sealedShape,
        })
      ),
    }),
    v.null()
  ),
  handler: async (ctx, { handle, deviceId, limit }) => {
    const me = await getActiveMember(ctx)
    if (!me) return null
    const take = Math.min(Math.max(Math.floor(Number.isFinite(limit) ? limit! : THREAD_PAGE), 1), THREAD_MAX)
    const them = await profileByHandle(ctx, handle)
    if (!them || them._id === me._id) return null
    const [t, connected, theirDevices] = await Promise.all([
      findThread(ctx, me._id, them._id),
      areConnected(ctx, me._id, them._id),
      deviceIds(ctx, them._id),
    ])
    const rows = t
      ? await ctx.db
          .query("chatMessages")
          .withIndex("by_threadId", (q) => q.eq("threadId", t._id))
          .order("desc")
          .take(take + 1)
      : []
    return {
      person: toPerson(them),
      hasMore: rows.length > take,
      connected,
      canReceive: theirDevices.length > 0,
      messages: rows.slice(0, take).reverse().map((m) => ({
        _id: m._id,
        sentAt: m._creationTime,
        fromMe: m.senderId === me._id,
        sealed: sealedFor(m, deviceId),
      })),
    }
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
    const t = await findThread(ctx, me._id, them._id)
    await markChatNoticesRead(ctx, me._id, them._id)
    if (!t || readAtOf(t, me._id) >= t.lastMessageAt) return null
    await ctx.db.patch(t._id, t.userA === me._id ? { readAtA: Date.now() } : { readAtB: Date.now() })
    return null
  },
})

/**
 * Member: after turning on chat backup, add the backup key's envelope to messages I could
 * already read, so older history is restorable too. Only my own thread messages, only for my
 * own backup key, and only where it isn't there yet.
 */
export const addRecoveryEnvelopes = mutation({
  args: {
    items: v.array(
      v.object({ messageId: v.id("chatMessages"), iv: v.string(), key: v.string(), fromPub: v.string() })
    ),
  },
  returns: v.number(),
  handler: async (ctx, { items }) => {
    const me = await requireMember(ctx)
    if (items.length > 100) fail("INVALID", "Too many at once.")
    const backup = await ctx.db
      .query("chatBackups")
      .withIndex("by_profileId", (q) => q.eq("profileId", me._id))
      .unique()
    if (!backup) fail("INVALID", "Turn on chat backup first.")
    let added = 0
    for (const it of items) {
      if (it.iv.length > 40 || it.key.length > 200 || it.fromPub.length > 200) fail("INVALID", "Bad key.")
      const m = await ctx.db.get(it.messageId)
      if (!m) continue
      const t = await ctx.db.get(m.threadId)
      if (!t || (t.userA !== me._id && t.userB !== me._id)) continue
      if (m.envelopes.some((e) => e.deviceId === backup.deviceId)) continue
      await ctx.db.patch(m._id, {
        envelopes: [...m.envelopes, { deviceId: backup.deviceId, iv: it.iv, key: it.key, fromPub: it.fromPub }],
      })
      added++
    }
    return added
  },
})
