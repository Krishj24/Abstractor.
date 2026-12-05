import { ConvexError, v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { internal } from "./_generated/api"
import { internalMutation } from "./_generated/server"
import { PITCH_MAX, TITLE_MAX, cleanText, cleanUrl } from "./artifacts"
import type { FolderColor } from "./lib/validators"

// Configuration, not demo data: the spec's starting categories.
// Run: npx convex run seed:categories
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

const COVER_SHAPES = ["orb", "grid", "wave", "stripe", "ring"] as const
const COVER_ASPECTS = ["tall", "square", "wide"] as const

/** A stable hash, so re-importing the same title gives the same generated cover. */
function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return h >>> 0
}

function coverFor(title: string) {
  const h = hash(title)
  const h1 = h % 360
  return {
    hues: [h1, (h1 + 40 + ((h >>> 9) % 120)) % 360],
    shape: COVER_SHAPES[(h >>> 4) % COVER_SHAPES.length],
    aspect: COVER_ASPECTS[(h >>> 13) % COVER_ASPECTS.length],
  }
}

// Bulk-post artifacts as an existing member (sign in once so the profile exists).
// Same validation as a normal post; links this member already posted are skipped, so
// re-running a list is safe. Easiest via: node scripts/import-artifacts.mjs <file> --handle <you>
export const importArtifacts = internalMutation({
  args: {
    handle: v.string(),
    items: v.array(
      v.object({
        url: v.string(),
        title: v.string(),
        pitch: v.string(),
        /** A category slug, e.g. "games" (see STARTING_CATEGORIES above). */
        category: v.string(),
      })
    ),
  },
  returns: v.object({ created: v.number(), skipped: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const handle = args.handle.trim().replace(/^@/, "").toLowerCase()
    const creator = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!creator)
      throw new Error(`No member with the handle "${handle}". Sign in to the app once to create it.`)
    if (creator.status !== "active") throw new Error(`"${handle}" isn't an active member.`)

    const categories = new Map(
      (await ctx.db.query("categories").take(200)).map((c) => [c.slug, c._id])
    )
    const have = new Set<string>()
    for (const status of ["live", "hidden"] as const) {
      const rows = await ctx.db
        .query("artifacts")
        .withIndex("by_creatorId_and_status", (q) => q.eq("creatorId", creator._id).eq("status", status))
        .take(1000)
      for (const r of rows) have.add(r.url)
    }

    const skipped: string[] = []
    const now = Date.now()
    let created = 0
    for (const [i, item] of args.items.entries()) {
      const label = item.title.trim() || item.url
      try {
        const url = cleanUrl(item.url)
        const title = cleanText(item.title, "title", TITLE_MAX)
        const pitch = cleanText(item.pitch, "pitch", PITCH_MAX)
        const categoryId = categories.get(item.category.trim().toLowerCase())
        if (!categoryId) throw new Error(`unknown category "${item.category}"`)
        if (have.has(url)) throw new Error("already posted")
        have.add(url)

        // Earlier in the list reads as newer, a second apart, so the feed keeps your order.
        const postedAt = now - i * 1000
        const id = await ctx.db.insert("artifacts", {
          creatorId: creator._id,
          url,
          title,
          pitch,
          categoryId,
          cover: coverFor(title),
          embeddable: false,
          status: "live",
          autoHidden: false,
          postedAt,
          updatedAt: postedAt,
          reviewCount: 0,
          starSum: 0,
          openReportCount: 0,
        })
        await ctx.scheduler.runAfter(0, internal.artifacts.checkEmbeddable, { id, url })
        created++
      } catch (err) {
        const msg =
          err instanceof ConvexError ? (err.data as { message?: string }).message : (err as Error).message
        skipped.push(`${label}: ${msg ?? "invalid"}`)
      }
    }
    return { created, skipped }
  },
})
