import { v } from "convex/values"
import { mutation, query } from "./_generated/server"
import { fail, getActiveMember, requireMember } from "./lib/auth"

// Chat keys. All encryption and decryption happens in the browser (src/lib/chat-crypto.ts);
// the server only stores the public key and the passphrase-wrapped private key.

const keyRecord = v.object({
  publicKey: v.string(),
  wrappedKey: v.string(),
  salt: v.string(),
  iv: v.string(),
  iterations: v.number(),
})

const B64 = /^[A-Za-z0-9+/]+={0,2}$/
const okB64 = (s: string, max: number) => s.length > 0 && s.length <= max && B64.test(s)

/** Member: my own key record (public key + wrapped private key), or null if not set up. */
export const myKey = query({
  args: {},
  returns: v.union(keyRecord, v.null()),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    if (!me) return null
    const k = await ctx.db
      .query("chatKeys")
      .withIndex("by_profileId", (q) => q.eq("profileId", me._id))
      .unique()
    if (!k) return null
    return {
      publicKey: k.publicKey,
      wrappedKey: k.wrappedKey,
      salt: k.salt,
      iv: k.iv,
      iterations: k.iterations,
    }
  },
})

/**
 * Member: set up chat, or replace my keys (a reset). After a reset, messages encrypted to my
 * old key can't be read any more.
 */
export const publishKey = mutation({
  args: keyRecord,
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireMember(ctx)
    if (
      !okB64(args.publicKey, 200) ||
      !okB64(args.wrappedKey, 600) ||
      !okB64(args.salt, 64) ||
      !okB64(args.iv, 64)
    )
      fail("INVALID", "That key doesn't look right.")
    if (args.iterations < 100_000 || args.iterations > 5_000_000)
      fail("INVALID", "That key doesn't look right.")
    const existing = await ctx.db
      .query("chatKeys")
      .withIndex("by_profileId", (q) => q.eq("profileId", me._id))
      .unique()
    const row = { ...args, profileId: me._id, updatedAt: Date.now() }
    if (existing) await ctx.db.replace(existing._id, row)
    else await ctx.db.insert("chatKeys", row)
    return null
  },
})
