import { v } from "convex/values"
import { env, internalMutation } from "./_generated/server"
import { fail } from "./lib/auth"

// Run by hand (`npx convex run relink:…`) around a WorkOS environment move; nothing in the
// app calls these.

/**
 * Give a profile to a member who signed in with a different email than before.
 * `workosId` is their user id in the current WorkOS environment. An empty profile made for
 * them in the meantime is retired; one that has posted anything is left alone.
 */
export const byHand = internalMutation({
  args: { handle: v.string(), workosId: v.string() },
  returns: v.null(),
  handler: async (ctx, { handle, workosId }) => {
    const target = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!target) fail("NOT_FOUND", "No profile with that handle.")
    const tokenIdentifier = `https://api.workos.com/user_management/${env.WORKOS_CLIENT_ID}|${workosId}`
    if (target.tokenIdentifier === tokenIdentifier) return null

    const other = await ctx.db
      .query("profiles")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", tokenIdentifier))
      .unique()
    if (other) {
      const posted = await ctx.db
        .query("artifacts")
        .withIndex("by_creatorId_and_status", (q) => q.eq("creatorId", other._id))
        .first()
      if (posted) fail("INVALID", `@${other.handle} has posted things; move those first.`)
      await ctx.db.patch(other._id, {
        tokenIdentifier: `retired|${other._id}`,
        role: "member",
        status: "banned", // hides the empty duplicate
      })
    }

    await ctx.db.patch(target._id, {
      tokenIdentifier,
      workosId,
      legacyTokenIdentifier: target.legacyTokenIdentifier ?? target.tokenIdentifier,
      legacyWorkosId: target.legacyWorkosId ?? target.workosId,
    })
    return null
  },
})

/** Rollback: put every moved profile back on its old WorkOS identity. */
export const undo = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    let restored = 0
    for await (const p of ctx.db.query("profiles")) {
      if (!p.legacyTokenIdentifier || !p.legacyWorkosId) continue
      await ctx.db.patch(p._id, {
        tokenIdentifier: p.legacyTokenIdentifier,
        workosId: p.legacyWorkosId,
        legacyTokenIdentifier: undefined,
        legacyWorkosId: undefined,
      })
      restored++
    }
    return restored
  },
})
