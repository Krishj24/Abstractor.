import { v } from "convex/values"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { fail, requireOwner } from "./lib/auth"
import { BRAND_THEME, validColours } from "./lib/colours"
import { moodState, siteTheme } from "./lib/validators"

// The gallery's default look. Anyone can read the resulting colours; only the owner can
// change which ones they are.

const settingsRow = (ctx: QueryCtx) => ctx.db.query("siteSettings").first()

/** Public: the colours to show someone who hasn't picked their own. Null = the brown archive look. */
export const theme = query({
  args: {},
  returns: v.union(moodState, v.null()),
  handler: async (ctx) => {
    const setting = (await settingsRow(ctx))?.theme ?? { source: "brand" as const }
    if (setting.source === "brand") return BRAND_THEME
    if (setting.source === "fixed") return setting.state
    if (setting.source === "archive") return null
    const owner = await ctx.db
      .query("profiles")
      .withIndex("by_role", (q) => q.eq("role", "owner"))
      .first()
    if (!owner || owner.status !== "active") return null
    return owner.moods?.active ?? null
  },
})

/** Owner: what the default is set to. */
export const themeSetting = query({
  args: {},
  returns: siteTheme,
  handler: async (ctx) => {
    await requireOwner(ctx)
    return (await settingsRow(ctx))?.theme ?? { source: "brand" as const }
  },
})

/** Owner: change the default look for everyone. */
export const setTheme = mutation({
  args: { theme: siteTheme },
  returns: v.null(),
  handler: async (ctx, { theme: next }) => {
    await requireOwner(ctx)
    if (next.source === "fixed") {
      if (!validColours(next.state)) fail("INVALID", "Those colours aren't valid.")
      if (!next.name.trim() || next.name.length > 24) fail("INVALID", "Name the theme in 24 characters or fewer.")
    }
    const row = await settingsRow(ctx)
    if (row) await ctx.db.patch(row._id, { theme: next })
    else await ctx.db.insert("siteSettings", { theme: next })
    return null
  },
})
