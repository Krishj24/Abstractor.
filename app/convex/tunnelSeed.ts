import { v } from "convex/values"
import { internalMutation } from "./_generated/server"

// TEMPORARY: sample covers for checking the front-page tunnel on a preview deployment.
// Delete this file and tunnelSeedNode.ts once the preview has been looked at.

export const addSamples = internalMutation({
  args: {
    items: v.array(
      v.object({
        title: v.string(),
        pitch: v.string(),
        category: v.string(),
        hues: v.array(v.number()),
        storageId: v.id("_storage"),
      })
    ),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    let creator = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", "tunnel-demo"))
      .unique()
    if (!creator) {
      const id = await ctx.db.insert("profiles", {
        tokenIdentifier: "seed|tunnel-demo",
        workosId: "seed_tunnel_demo",
        handle: "tunnel-demo",
        name: "Tunnel demo",
        hue: 200,
        bio: "Throwaway sample member for checking the tunnel.",
        links: {},
        role: "member",
        status: "active",
      })
      creator = await ctx.db.get(id)
    }
    if (!creator) throw new Error("profile missing")
    const categories = new Map((await ctx.db.query("categories").take(200)).map((c) => [c.slug, c._id]))
    const shapes = ["orb", "grid", "wave", "stripe", "ring"] as const
    const now = Date.now()
    let created = 0
    for (const [i, item] of args.items.entries()) {
      const categoryId = categories.get(item.category) ?? [...categories.values()][0]
      if (!categoryId) throw new Error("no categories: run seed:categories first")
      await ctx.db.insert("artifacts", {
        creatorId: creator._id,
        url: `https://example.com/tunnel-demo-${i}`,
        title: item.title,
        pitch: item.pitch,
        categoryId,
        coverStorageId: item.storageId,
        thumbStorageId: item.storageId,
        cover: { hues: item.hues, shape: shapes[i % shapes.length], aspect: "square" },
        embeddable: false,
        status: "live",
        autoHidden: false,
        postedAt: now - i * 1000,
        updatedAt: now - i * 1000,
        reviewCount: 0,
        starSum: 0,
        openReportCount: 0,
      })
      created++
    }
    return created
  },
})
