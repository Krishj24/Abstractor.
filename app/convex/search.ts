import { v } from "convex/values"
import type { Doc } from "./_generated/dataModel"
import { query } from "./_generated/server"
import { getActiveMember } from "./lib/auth"
import { artifactCard, toCards } from "./lib/cards"

// Members: search artifact titles and creator names. Live artifacts and active creators only.

const Q_MAX = 100
const ARTIFACTS = 12
const CREATORS = 6
const PER_CREATOR = 4

const creatorResult = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
})

export const search = query({
  args: { q: v.string() },
  returns: v.object({
    artifacts: v.array(artifactCard),
    creators: v.array(creatorResult),
  }),
  handler: async (ctx, { q }) => {
    if (!(await getActiveMember(ctx))) return { artifacts: [], creators: [] }
    const text = q.trim().slice(0, Q_MAX)
    if (!text) {
      // Nothing typed yet: a few of the newest things.
      const rows = await ctx.db
        .query("artifacts")
        .withIndex("by_status_and_postedAt", (r) => r.eq("status", "live"))
        .order("desc")
        .take(8)
      return { artifacts: await toCards(ctx, rows), creators: [] }
    }

    const [byTitle, people] = await Promise.all([
      ctx.db
        .query("artifacts")
        .withSearchIndex("search_title", (s) =>
          s.search("title", text).eq("status", "live")
        )
        .take(ARTIFACTS),
      ctx.db
        .query("profiles")
        .withSearchIndex("search_name", (s) =>
          s.search("name", text).eq("status", "active")
        )
        .take(CREATORS),
    ])

    // Artifacts by matching creators come after title matches.
    const byCreator = (
      await Promise.all(
        people.map((p) =>
          ctx.db
            .query("artifacts")
            .withIndex("by_creatorId_and_status", (r) =>
              r.eq("creatorId", p._id).eq("status", "live")
            )
            .take(PER_CREATOR)
        )
      )
    ).flat()
    const seen = new Set<string>()
    const rows: Doc<"artifacts">[] = []
    for (const a of [...byTitle, ...byCreator]) {
      if (seen.has(a._id)) continue
      seen.add(a._id)
      rows.push(a)
    }

    return {
      artifacts: await toCards(ctx, rows.slice(0, ARTIFACTS + CREATORS)),
      creators: people.map((p) => ({
        _id: p._id,
        handle: p.handle,
        name: p.name,
        hue: p.hue,
        avatarUrl: p.avatarUrl ?? null,
      })),
    }
  },
})
