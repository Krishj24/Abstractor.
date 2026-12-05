import { v } from "convex/values"
import { mutation, query } from "./_generated/server"
import { areConnected } from "./follows"
import { fail, getActiveMember, requireMember } from "./lib/auth"

// Chat devices. Keys are made silently in each browser (src/lib/chat-crypto.ts); the server
// only keeps the public half so people can seal messages to every device someone uses.

const B64 = /^[A-Za-z0-9+/]+={0,2}$/
const DEVICES_MAX = 8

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
    all.sort((a, b) => b.lastSeenAt - a.lastSeenAt)
    for (const d of all.slice(DEVICES_MAX)) await ctx.db.delete(d._id)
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
          .take(DEVICES_MAX)
      ).map((d) => ({ deviceId: d.deviceId, publicKey: d.publicKey }))
    return { mine: await list(me._id), theirs: await list(them._id) }
  },
})
