import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { areConnected, toPerson } from "./follows"
import { fail, getActiveMember, requireMember } from "./lib/auth"

// Chat between connected people, end-to-end encrypted. The server stores ciphertext only:
// the note and any shared artifact are sealed in the browser (see src/lib/chat-crypto.ts).
// The server can see who messaged whom and when, but not what was said or shared.

const CIPHER_MAX = 4000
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

async function chatKeyOf(ctx: QueryCtx | MutationCtx, id: Id<"profiles">) {
  const k = await ctx.db
    .query("chatKeys")
    .withIndex("by_profileId", (q) => q.eq("profileId", id))
    .unique()
  return k?.publicKey ?? null
}

const readAtOf = (c: Doc<"conversations">, me: Id<"profiles">) =>
  c.userA === me ? c.readAtA : c.readAtB

/**
 * Member: send an already-encrypted message to someone I'm connected to. The keys named in
 * the message must be both people's current keys, so nothing gets sealed to a stale key.
 */
export const send = mutation({
  args: {
    toHandle: v.string(),
    ciphertext: v.string(),
    iv: v.string(),
    senderPub: v.string(),
    recipientPub: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireMember(ctx)
    const them = await profileByHandle(ctx, args.toHandle)
    if (!them || them.status !== "active") fail("NOT_FOUND", "No one here by that name.")
    if (them._id === me._id) fail("INVALID", "You can't message yourself.")
    if (!(await areConnected(ctx, me._id, them._id)))
      fail("FORBIDDEN", "You can message people once you both follow each other.")
    if (!args.ciphertext || args.ciphertext.length > CIPHER_MAX || args.iv.length > 64)
      fail("INVALID", "That message is too long.")

    const [myKey, theirKey] = await Promise.all([
      chatKeyOf(ctx, me._id),
      chatKeyOf(ctx, them._id),
    ])
    if (!myKey) fail("INVALID", "Set up chat first.")
    if (!theirKey) fail("INVALID", `${them.name} hasn't set up chat yet.`)
    if (args.senderPub !== myKey || args.recipientPub !== theirKey)
      fail("INVALID", "Chat keys changed. Reload and try again.")

    const now = Date.now()
    const last = {
      lastMessageAt: now,
      lastSenderId: me._id,
      lastCiphertext: args.ciphertext,
      lastIv: args.iv,
      lastSenderPub: args.senderPub,
      lastRecipientPub: args.recipientPub,
    }
    const conv = await findConversation(ctx, me._id, them._id)
    let conversationId: Id<"conversations">
    if (conv) {
      conversationId = conv._id
      await ctx.db.patch(conv._id, {
        ...last,
        ...(conv.userA === me._id ? { readAtA: now } : { readAtB: now }),
      })
    } else {
      const { userA, userB } = pair(me._id, them._id)
      conversationId = await ctx.db.insert("conversations", {
        userA,
        userB,
        ...last,
        readAtA: userA === me._id ? now : 0,
        readAtB: userB === me._id ? now : 0,
      })
    }
    await ctx.db.insert("messages", {
      conversationId,
      senderId: me._id,
      ciphertext: args.ciphertext,
      iv: args.iv,
      senderPub: args.senderPub,
      recipientPub: args.recipientPub,
    })
    return null
  },
})

async function myConversations(ctx: QueryCtx, me: Id<"profiles">) {
  const [asA, asB] = await Promise.all([
    ctx.db
      .query("conversations")
      .withIndex("by_userA_and_lastMessageAt", (q) => q.eq("userA", me))
      .order("desc")
      .take(INBOX_MAX),
    ctx.db
      .query("conversations")
      .withIndex("by_userB_and_lastMessageAt", (q) => q.eq("userB", me))
      .order("desc")
      .take(INBOX_MAX),
  ])
  return [...asA, ...asB].sort((x, y) => y.lastMessageAt - x.lastMessageAt).slice(0, INBOX_MAX)
}

/** Members: my threads, newest first. The latest message is still encrypted. */
export const inbox = query({
  args: {},
  returns: v.array(
    v.object({
      person: personShape,
      lastMessageAt: v.number(),
      lastFromMe: v.boolean(),
      unread: v.boolean(),
      ciphertext: v.string(),
      iv: v.string(),
      senderPub: v.string(),
      recipientPub: v.string(),
    })
  ),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    if (!me) return []
    const rows = await myConversations(ctx, me._id)
    const out = await Promise.all(
      rows.map(async (c) => {
        const other = await ctx.db.get(c.userA === me._id ? c.userB : c.userA)
        if (!other) return null
        const fromMe = c.lastSenderId === me._id
        return {
          person: toPerson(other),
          lastMessageAt: c.lastMessageAt,
          lastFromMe: fromMe,
          unread: !fromMe && c.lastMessageAt > readAtOf(c, me._id),
          ciphertext: c.lastCiphertext,
          iv: c.lastIv,
          senderPub: c.lastSenderPub,
          recipientPub: c.lastRecipientPub,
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
    const rows = await myConversations(ctx, me._id)
    return rows.filter((c) => c.lastSenderId !== me._id && c.lastMessageAt > readAtOf(c, me._id))
      .length
  },
})

/** Members: the encrypted messages with one person (oldest first). */
export const thread = query({
  args: { handle: v.string() },
  returns: v.union(
    v.object({
      person: personShape,
      connected: v.boolean(),
      /** Their current chat public key; null until they've set up chat. */
      theirKey: v.union(v.string(), v.null()),
      messages: v.array(
        v.object({
          _id: v.id("messages"),
          sentAt: v.number(),
          fromMe: v.boolean(),
          ciphertext: v.string(),
          iv: v.string(),
          senderPub: v.string(),
          recipientPub: v.string(),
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
    const [conv, connected, theirKey] = await Promise.all([
      findConversation(ctx, me._id, them._id),
      areConnected(ctx, me._id, them._id),
      chatKeyOf(ctx, them._id),
    ])
    const rows = conv
      ? await ctx.db
          .query("messages")
          .withIndex("by_conversationId", (q) => q.eq("conversationId", conv._id))
          .order("desc")
          .take(THREAD_MAX)
      : []
    return {
      person: toPerson(them),
      connected,
      theirKey,
      messages: rows.reverse().map((m) => ({
        _id: m._id,
        sentAt: m._creationTime,
        fromMe: m.senderId === me._id,
        ciphertext: m.ciphertext,
        iv: m.iv,
        senderPub: m.senderPub,
        recipientPub: m.recipientPub,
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
    const conv = await findConversation(ctx, me._id, them._id)
    if (!conv || readAtOf(conv, me._id) >= conv.lastMessageAt) return null
    await ctx.db.patch(
      conv._id,
      conv.userA === me._id ? { readAtA: Date.now() } : { readAtB: Date.now() }
    )
    return null
  },
})
