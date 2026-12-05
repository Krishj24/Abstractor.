import { v } from "convex/values"
import type { Doc } from "./_generated/dataModel"
import { query } from "./_generated/server"
import { cover, folderColor } from "./lib/validators"

// The sneak peek: the one gallery read that is open to signed-out visitors, so the front door
// can show a taste of what's inside. It is a deliberately thin shape (title, pitch, cover,
// room, maker's name, rating) and never carries the artifact's link, its reviews or anything
// else a member gets. The link is only handed out one artifact at a time, on an explicit click
// (`tryOut`), so a signed-out visitor can try a thing for free. Everything else stays members-only.

/** Tiles on the landing ring. */
const PEEK_MAX = 18
/** Newest live artifacts looked at per room, to fill up what the weekly chart doesn't cover. */
const PER_ROOM = 3

const peekCard = v.object({
  /** Place on this week's overall chart, or null when it was filled in from a room. */
  weeklyRank: v.union(v.number(), v.null()),
  /** Only used so signing in can land the visitor on this artifact. Reads of it stay gated. */
  _id: v.id("artifacts"),
  title: v.string(),
  pitch: v.string(),
  cover,
  coverUrl: v.union(v.string(), v.null()),
  /** Small copy of the cover for the ring tiles. */
  thumbUrl: v.union(v.string(), v.null()),
  reviewCount: v.number(),
  starSum: v.number(),
  category: v.object({ name: v.string(), color: folderColor }),
  creatorName: v.string(),
})

type Pick = {
  a: Doc<"artifacts">
  category: Doc<"categories">
  creator: Doc<"profiles">
  weeklyRank: number | null
}

/**
 * Public: the free taste. Hands a signed-out visitor the link to ONE live artifact they clicked
 * on in the sneak peek, so they can try it before deciding to sign up. Nothing else about the
 * artifact (reviews, stats, creator page) opens up, and hidden, deleted or banned-creator
 * artifacts return null. Visits from signed-out people are not counted (see lib/visitor.ts).
 */
export const tryOut = query({
  args: { id: v.id("artifacts") },
  returns: v.union(v.object({ url: v.string(), embeddable: v.boolean() }), v.null()),
  handler: async (ctx, { id }) => {
    const a = await ctx.db.get(id)
    if (!a || a.status !== "live") return null
    const creator = await ctx.db.get(a.creatorId)
    if (!creator || creator.status !== "active") return null
    return { url: a.url, embeddable: a.embeddable }
  },
})

/**
 * Public: teasers for the landing page. The top of this week's overall chart comes first; if the
 * chart is young or quiet, the newest artifacts from each room fill the rest, so it is never bare.
 */
export const sneak = query({
  args: {},
  returns: v.array(peekCard),
  handler: async (ctx) => {
    const cats = await ctx.db.query("categories").withIndex("by_sortOrder").take(50)
    const catById = new Map(cats.map((c) => [c._id, c]))
    const picked: Pick[] = []
    const seen = new Set<string>()

    // 1. This week's chart (latest run, overall board).
    const run = await ctx.db.query("boardRuns").withIndex("by_day").order("desc").first()
    if (run) {
      const rows = await ctx.db
        .query("boardSnapshots")
        .withIndex("by_board_and_categoryId_and_day_and_rank", (q) =>
          q.eq("board", "weekly").eq("categoryId", null).eq("day", run.day)
        )
        .take(PEEK_MAX * 2)
      for (const r of rows) {
        if (picked.length === PEEK_MAX) break
        if (!r.artifactId) continue
        const a = await ctx.db.get(r.artifactId)
        if (!a || a.status !== "live") continue
        const [category, creator] = [catById.get(a.categoryId), await ctx.db.get(a.creatorId)]
        if (!category || !creator || creator.status !== "active") continue
        seen.add(a._id)
        picked.push({ a, category, creator, weeklyRank: r.rank })
      }
    }

    // 2. Fill: the newest few per room, dealt one from each room in turn so it shows range.
    if (picked.length < PEEK_MAX) {
      const perRoom = await Promise.all(
        cats.map(async (category) => {
          const rows = await ctx.db
            .query("artifacts")
            .withIndex("by_categoryId_and_status_and_postedAt", (q) =>
              q.eq("categoryId", category._id).eq("status", "live")
            )
            .order("desc")
            .take(PER_ROOM * 2)
          const out: Pick[] = []
          for (const a of rows) {
            if (out.length === PER_ROOM) break
            if (seen.has(a._id)) continue
            const creator = await ctx.db.get(a.creatorId)
            if (creator && creator.status === "active")
              out.push({ a, category, creator, weeklyRank: null })
          }
          return out
        })
      )
      for (let i = 0; i < PER_ROOM && picked.length < PEEK_MAX; i++)
        for (const room of perRoom)
          if (room[i] && picked.length < PEEK_MAX) picked.push(room[i])
    }

    return await Promise.all(
      picked.map(async ({ a, category, creator, weeklyRank }) => ({
        _id: a._id,
        weeklyRank,
        title: a.title,
        pitch: a.pitch,
        cover: a.cover,
        coverUrl: a.coverStorageId ? await ctx.storage.getUrl(a.coverStorageId) : null,
        thumbUrl: a.thumbStorageId ? await ctx.storage.getUrl(a.thumbStorageId) : null,
        reviewCount: a.reviewCount,
        starSum: a.starSum,
        category: { name: category.name, color: category.color },
        creatorName: creator.name,
      }))
    )
  },
})
