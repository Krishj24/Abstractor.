import { v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { internalMutation } from "./_generated/server"
import type { FolderColor } from "./lib/validators"

// Configuration, not demo data: the spec's starting categories.
// Slugs and colours match src/mock-data.ts. Run: npx convex run seed:categories
const STARTING_CATEGORIES: {
  slug: string
  name: string
  color: FolderColor
  neighbours: string[]
}[] = [
  {
    slug: "daily",
    color: "yellow",
    name: "Daily tools",
    neighbours: ["office", "data"],
  },
  {
    slug: "office",
    color: "blue",
    name: "Office tools",
    neighbours: ["daily", "dev"],
  },
  {
    slug: "fun",
    color: "pink",
    name: "Fun tools",
    neighbours: ["toys", "games"],
  },
  {
    slug: "finance",
    color: "orange",
    name: "Finance & markets",
    neighbours: ["data", "daily"],
  },
  {
    slug: "dev",
    color: "green",
    name: "Dev tools",
    neighbours: ["ai", "office"],
  },
  {
    slug: "ai",
    color: "violet",
    name: "AI & agents",
    neighbours: ["dev", "learn"],
  },
  { slug: "games", color: "red", name: "Games", neighbours: ["toys", "fun"] },
  {
    slug: "toys",
    color: "sky",
    name: "Toys & experiments",
    neighbours: ["fun", "art"],
  },
  {
    slug: "art",
    color: "white",
    name: "Visual & generative art",
    neighbours: ["toys", "learn"],
  },
  {
    slug: "data",
    color: "teal",
    name: "Data & dashboards",
    neighbours: ["finance", "learn"],
  },
  {
    slug: "learn",
    color: "lime",
    name: "Learning & explainers",
    neighbours: ["data", "ai"],
  },
]

/** Idempotent: inserts the starting categories only when the table is empty. */
export const categories = internalMutation({
  args: {},
  returns: v.object({ inserted: v.number() }),
  handler: async (ctx) => {
    const any = await ctx.db.query("categories").first()
    if (any) return { inserted: 0 }

    const ids = new Map<string, Id<"categories">>()
    for (const [i, c] of STARTING_CATEGORIES.entries()) {
      ids.set(
        c.slug,
        await ctx.db.insert("categories", {
          name: c.name,
          slug: c.slug,
          color: c.color,
          sortOrder: i,
          neighbours: [],
        })
      )
    }
    for (const c of STARTING_CATEGORIES) {
      await ctx.db.patch(ids.get(c.slug)!, {
        neighbours: c.neighbours.map((s) => ids.get(s)!),
      })
    }
    return { inserted: STARTING_CATEGORIES.length }
  },
})
