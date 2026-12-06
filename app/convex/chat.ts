import { v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server"
import { areConnected } from "./follows"
import { fail, getActiveMember, requireMember } from "./lib/auth"

// Chat devices. Keys are made silently in each browser (src/lib/chat-crypto.ts); the server
// only keeps the public half so people can seal messages to every device someone uses.

const B64 = /^[A-Za-z0-9+/]+={0,2}$/
const DEVICES_MAX = 8
/** Wrapped private key (PKCS8 + tag) is ~210 base64 chars; allow headroom. */
const WRAPPED_MAX = 600

const deviceShape = v.object({ deviceId: v.string(), publicKey: v.string() })

/** Member: register (or refresh) this browser's chat key. Called automatically on load. */
export const registerDevice = mutation({
  args: { deviceId: v.string(), publicKey: v.string() },
  returns: v.null(),
  handler: async (ctx, { deviceId, publicKey }) => {
    const me = await requireMember(ctx)
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(deviceId) || publicKey.length > 200 || !B64.test(publicKey))
      fail("INVALID", "That chat key doesn't look right.")
    const now = Date.now()
    const existing = await ctx.db
      .query("chatDevices")
      .withIndex("by_profileId_and_deviceId", (q) => q.eq("profileId", me._id).eq("deviceId", deviceId))
      .unique()
    if (existing) {
      if (existing.publicKey !== publicKey) fail("INVALID", "That device already has a different key.")
      if (now - existing.lastSeenAt > 6 * 60 * 60 * 1000) await ctx.db.patch(existing._id, { lastSeenAt: now })
      return null
    }
    await ctx.db.insert("chatDevices", { profileId: me._id, deviceId, publicKey, lastSeenAt: now })
    // Keep the list short: drop the least recently used beyond the cap.
    const all = await ctx.db
      .query("chatDevices")
      .withIndex("by_profileId", (q) => q.eq("profileId", me._id))
      .collect()
    // The backup key never counts against the cap and is never dropped.
    const browsers = all.filter((d) => !d.recovery)
    browsers.sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    for (const d of browsers.slice(DEVICES_MAX)) await ctx.db.delete(d._id)
    return null
  },
})

/** Member: the devices to seal a message to: mine (so my other devices can read it) and theirs. */
export const devicesFor = query({
  args: { handle: v.string() },
  returns: v.union(v.object({ mine: v.array(deviceShape), theirs: v.array(deviceShape) }), v.null()),
  handler: async (ctx, { handle }) => {
    const me = await getActiveMember(ctx)
    if (!me) return null
    const them = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!them || them.status !== "active" || !(await areConnected(ctx, me._id, them._id))) return null
    const list = async (id: typeof me._id) =>
      (
        await ctx.db
          .query("chatDevices")
          .withIndex("by_profileId", (q) => q.eq("profileId", id))
          .take(DEVICES_MAX + 2)
      ).map((d) => ({ deviceId: d.deviceId, publicKey: d.publicKey }))
    return { mine: await list(me._id), theirs: await list(them._id) }
  },
})

const backupShape = v.object({
  deviceId: v.string(),
  publicKey: v.string(),
  wrappedKey: v.string(),
  salt: v.string(),
  iv: v.string(),
  iterations: v.number(),
})

const myBackup = async (ctx: QueryCtx | MutationCtx, id: Id<"profiles">) =>
  await ctx.db
    .query("chatBackups")
    .withIndex("by_profileId", (q) => q.eq("profileId", id))
    .unique()

/** Member: is chat backup on, and which device id is the recovery key. */
export const backupStatus = query({
  args: {},
  returns: v.object({ enabled: v.boolean(), deviceId: v.union(v.string(), v.null()) }),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    const b = me ? await myBackup(ctx, me._id) : null
    return { enabled: !!b, deviceId: b?.deviceId ?? null }
  },
})

/** Member: my wrapped recovery key, to restore on a new browser. Only ever returns my own. */
export const getBackup = query({
  args: {},
  returns: v.union(backupShape, v.null()),
  handler: async (ctx) => {
    const me = await getActiveMember(ctx)
    const b = me ? await myBackup(ctx, me._id) : null
    if (!b) return null
    return {
      deviceId: b.deviceId,
      publicKey: b.publicKey,
      wrappedKey: b.wrappedKey,
      salt: b.salt,
      iv: b.iv,
      iterations: b.iterations,
    }
  },
})

/**
 * Member: turn on chat backup. The browser made the recovery key and wrapped it with the
 * passphrase; here its public half becomes one more chat device (so new messages are sealed to
 * it) and the wrapped private half is stored.
 */
export const enableBackup = mutation({
  args: backupShape,
  returns: v.null(),
  handler: async (ctx, a) => {
    const me = await requireMember(ctx)
    if (await myBackup(ctx, me._id)) fail("INVALID", "Chat backup is already on.")
    if (!/^[A-Za-z0-9_-]{8,64}$/.test(a.deviceId) || a.publicKey.length > 200 || !B64.test(a.publicKey))
      fail("INVALID", "That chat key doesn't look right.")
    if (![a.wrappedKey, a.salt, a.iv].every((s) => B64.test(s)) || a.wrappedKey.length > WRAPPED_MAX)
      fail("INVALID", "That backup doesn't look right.")
    if (a.iterations < 100_000 || a.iterations > 5_000_000) fail("INVALID", "That backup doesn't look right.")
    const now = Date.now()
    await ctx.db.insert("chatDevices", {
      profileId: me._id,
      deviceId: a.deviceId,
      publicKey: a.publicKey,
      lastSeenAt: now,
      recovery: true,
    })
    await ctx.db.insert("chatBackups", { profileId: me._id, ...a, updatedAt: now })
    return null
  },
})

/** Member: turn chat backup off. New messages stop being sealed to the recovery key. */
export const removeBackup = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const me = await requireMember(ctx)
    const b = await myBackup(ctx, me._id)
    if (!b) return null
    const dev = await ctx.db
      .query("chatDevices")
      .withIndex("by_profileId_and_deviceId", (q) => q.eq("profileId", me._id).eq("deviceId", b.deviceId))
      .unique()
    if (dev) await ctx.db.delete(dev._id)
    await ctx.db.delete(b._id)
    return null
  },
})
