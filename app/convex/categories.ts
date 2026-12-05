import { v } from "convex/values"
import { query } from "./_generated/server"
import { getActiveMember } from "./lib/auth"
import { folderColor } from "./lib/validators"

/** Members: the category list in the owner's order. Small, owner-managed table. */
export const list = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("categories"),
      name: v.string(),
      slug: v.string(),
      color: folderColor,
      sortOrder: v.number(),
      neighbours: v.array(v.id("categories")),
    })
  ),
  handler: async (ctx) => {
    if (!(await getActiveMember(ctx))) return []
    const rows = await ctx.db
      .query("categories")
      .withIndex("by_sortOrder")
      .take(200)
    return rows.map(({ _id, name, slug, color, sortOrder, neighbours }) => ({
      _id,
      name,
      slug,
      color,
      sortOrder,
      neighbours,
    }))
  },
})
