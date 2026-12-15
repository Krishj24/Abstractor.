import { paginationOptsValidator } from "convex/server"
import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  internalAction,
  internalMutation,
  internalQuery,
  query,
  type QueryCtx,
} from "./_generated/server"
import { canSee } from "./artifacts"
import { getActiveMember } from "./lib/auth"
import { artifactCard, toCard } from "./lib/cards"
import { firstDate } from "./lib/firstDates"
import {
  dayStart,
  daysAgo,
  daysBefore,
  reviewWeight,
  risingGrowth,
  visitWeight,
  WEIGHTS,
} from "./lib/scoring"
import { board as boardValidator } from "./lib/validators"
import { isMemberKey, utcDay } from "./lib/visitor"

// Leaderboards (spec.md › Scoring, Leaderboards). An hourly job (convex/crons.ts) scores every
// live artifact over the last 30 UTC days and writes today's ranks into boardSnapshots, one set
// per board × (overall + each category). Movement compares with the previous day's run.

/** Ranked entries kept per board per category. */
export const TOP_N = 100
/** A board with fewer scoring entries than this shows its "too quiet" state. */
export const QUIET_MIN = 3
/** Rows of a chart a signed-out visitor sees. */
export const PUBLIC_ROWS = 10
/** Snapshot days kept for movement. */
const KEEP_DAYS = 35
const WINDOW_DAYS = 30
const WEEK = 7
const PAGE = 1000
/** Smaller: each save also looks up that person's other saves of the artifact. */
const SAVES_PAGE = 250

type Board = "rising" | "weekly" | "monthly" | "creators"

// ─── Reads ─────────────────────────────────────────────────────────────────

const creatorShape = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
})

const boardRow = v.object({
  rank: v.number(),
  /** Places moved since the previous day's run (+ up, − down); null = new on the board. */
  movement: v.union(v.number(), v.null()),
  score: v.number(),
  artifact: v.optional(artifactCard),
  creator: v.optional(creatorShape),
  artifactCount: v.optional(v.number()),
})

export async function latestRuns(ctx: QueryCtx) {
  const run = await ctx.db.query("boardRuns").withIndex("by_day").order("desc").first()
  if (!run) return { day: null, prevDay: null }
  const prev = await ctx.db
    .query("boardRuns")
    .withIndex("by_day", (q) => q.lt("day", run.day))
    .order("desc")
    .first()
  return { day: run.day, prevDay: prev?.day ?? null }
}

function snapshot(
  ctx: QueryCtx,
  board: Board,
  categoryId: Id<"categories"> | null,
  day: string
) {
  return ctx.db
    .query("boardSnapshots")
    .withIndex("by_board_and_categoryId_and_day_and_rank", (q) =>
      q.eq("board", board).eq("categoryId", categoryId).eq("day", day)
    )
    .take(TOP_N)
}

const entryId = (r: Doc<"boardSnapshots">) => r.artifactId ?? r.creatorId ?? ""

/** Public: one board, overall or for one category, with movement and a "too quiet" flag. */
export const get = query({
  args: { board: boardValidator, categorySlug: v.optional(v.string()) },
  returns: v.object({ quiet: v.boolean(), rows: v.array(boardRow), more: v.boolean() }),
  handler: async (ctx, { board, categorySlug }) => {
    const member = (await getActiveMember(ctx)) !== null
    let categoryId: Id<"categories"> | null = null
    if (categorySlug) {
      const c = await ctx.db
        .query("categories")
        .withIndex("by_slug", (q) => q.eq("slug", categorySlug))
        .unique()
      if (!c) return { quiet: true, rows: [], more: false }
      categoryId = c._id
    }
    const { day, prevDay } = await latestRuns(ctx)
    if (!day) return { quiet: true, rows: [], more: false }
    const [now, before] = await Promise.all([
      snapshot(ctx, board, categoryId, day),
      prevDay ? snapshot(ctx, board, categoryId, prevDay) : Promise.resolve([]),
    ])
    const prevRank = new Map(before.map((r) => [entryId(r), r.rank]))

    const rows = []
    for (const r of now) {
      const was = prevRank.get(entryId(r))
      const base = {
        movement: was === undefined ? null : was - r.rank,
        score: r.score,
      }
      if (r.artifactId) {
        // Deleted / hidden since the last run: drop it now rather than wait an hour.
        const a = await ctx.db.get(r.artifactId)
        if (!a || a.status !== "live") continue
        const card = await toCard(ctx, a, member)
        if (!card) continue
        rows.push({ ...base, artifact: card })
      } else if (r.creatorId) {
        const p = await ctx.db.get(r.creatorId)
        if (!p || p.status !== "active") continue
        rows.push({
          ...base,
          artifactCount: r.artifactCount ?? 0,
          creator: {
            _id: p._id,
            handle: p.handle,
            name: p.name,
            hue: p.hue,
            avatarUrl: p.avatarUrl ?? null,
          },
        })
      }
    }
    const ranked = rows.map((r, i) => ({ ...r, rank: i + 1 }))
    // The top of every chart is public (that's the shareable part); the full chart is for members.
    const shown = member ? ranked : ranked.slice(0, PUBLIC_ROWS)
    return {
      quiet: ranked.filter((r) => r.score > 0).length < QUIET_MIN,
      rows: shown,
      more: shown.length < ranked.length,
    }
  },
})

/** Public: a creator's Creators-board rank overall and in their strongest category. */
export const creatorRank = query({
  args: { handle: v.string() },
  returns: v.object({
    overall: v.union(v.number(), v.null()),
    best: v.union(
      v.object({ rank: v.number(), categoryName: v.string(), categorySlug: v.string() }),
      v.null()
    ),
  }),
  handler: async (ctx, { handle }) => {
    const none = { overall: null, best: null }
    const p = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!p || p.status !== "active") return none
    const { day } = await latestRuns(ctx)
    if (!day) return none
    const rows = (
      await ctx.db
        .query("boardSnapshots")
        .withIndex("by_creatorId_and_day", (q) => q.eq("creatorId", p._id).eq("day", day))
        .take(200)
    ).filter((r) => r.board === "creators")
    const overall = rows.find((r) => r.categoryId === null)?.rank ?? null
    let bestRow: Doc<"boardSnapshots"> | null = null
    for (const r of rows)
      if (r.categoryId !== null && (!bestRow || r.rank < bestRow.rank)) bestRow = r
    const category = bestRow?.categoryId ? await ctx.db.get(bestRow.categoryId) : null
    return {
      overall,
      best:
        bestRow && category
          ? { rank: bestRow.rank, categoryName: category.name, categorySlug: category.slug }
          : null,
    }
  },
})

/** Distinct visitors counted per stats call (keeps the read bounded). */
const STATS_MAX_VISITS = 4000

/** Public: an artifact's stats strip — distinct visitors and returners in 7 days, weekly rank. */
export const artifactStats = query({
  args: { artifactId: v.id("artifacts") },
  returns: v.union(
    v.object({
      visitors: v.number(),
      cameBack: v.number(),
      /** Rank on this week's board for its category, or null when unranked. */
      weeklyRank: v.union(v.number(), v.null()),
    }),
    v.null()
  ),
  handler: async (ctx, { artifactId }) => {
    const a = await ctx.db.get(artifactId)
    if (!a) return null
    const viewer = await getActiveMember(ctx)
    if (!canSee(a, viewer)) return null

    const since = daysBefore(utcDay(Date.now()), WEEK - 1)
    const visits = await ctx.db
      .query("visits")
      .withIndex("by_artifactId_and_day", (q) => q.eq("artifactId", a._id).gte("day", since))
      .take(STATS_MAX_VISITS)
    const visitors = new Set<string>()
    const returners = new Set<string>()
    for (const row of visits) {
      // Only member visits count (anonymous device ids can be made up at will).
      if (!isMemberKey(row.visitorKey)) continue
      visitors.add(row.visitorKey)
      if (row.returning) returners.add(row.visitorKey)
    }

    let weeklyRank: number | null = null
    const { day } = await latestRuns(ctx)
    if (day && a.status === "live") {
      const mine = await ctx.db
        .query("boardSnapshots")
        .withIndex("by_artifactId_and_day", (q) => q.eq("artifactId", a._id).eq("day", day))
        .take(20)
      weeklyRank =
        mine.find((r) => r.board === "weekly" && r.categoryId === a.categoryId)?.rank ?? null
    }
    return { visitors: visitors.size, cameBack: returners.size, weeklyRank }
  },
})

// ─── The board job ─────────────────────────────────────────────────────────

/** Live artifacts whose creator is active, a page at a time. */
export const artifactsPage = internalQuery({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const res = await ctx.db
      .query("artifacts")
      .withIndex("by_status_and_postedAt", (q) => q.eq("status", "live"))
      .paginate(paginationOpts)
    const page = []
    for (const a of res.page) {
      const creator = await ctx.db.get(a.creatorId)
      if (!creator || creator.status !== "active") continue
      page.push({
        _id: a._id,
        creatorId: a.creatorId,
        categoryId: a.categoryId,
        postedAt: a.postedAt,
      })
    }
    return { page, isDone: res.isDone, continueCursor: res.continueCursor }
  },
})

/** Banned people's visits, saves and reviews don't count towards any board. */
async function bannedIds(ctx: QueryCtx) {
  const rows = await ctx.db
    .query("profiles")
    .withIndex("by_status", (q) => q.eq("status", "banned"))
    .collect()
  return new Set<string>(rows.map((p) => p._id))
}

/** One day's visits, a page at a time. */
export const visitsPage = internalQuery({
  args: { day: v.string(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { day, paginationOpts }) => {
    const res = await ctx.db
      .query("visits")
      .withIndex("by_day", (q) => q.eq("day", day))
      .paginate(paginationOpts)
    const banned = new Set([...(await bannedIds(ctx))].map((id) => `p:${id}`))
    return {
      page: res.page.filter((r) => !banned.has(r.visitorKey)).map((r) => ({
        artifactId: r.artifactId,
        visitorKey: r.visitorKey,
        returning: r.returning,
        opened: r.opened === true,
      })),
      isDone: res.isDone,
      continueCursor: res.continueCursor,
    }
  },
})

/** Saves since `since`, each with when that person first saved that artifact (any folder). */
export const savesPage = internalQuery({
  args: { since: v.number(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { since, paginationOpts }) => {
    const res = await ctx.db
      .query("saves")
      .withIndex("by_savedAt", (q) => q.gte("savedAt", since))
      .paginate(paginationOpts)
    const banned = await bannedIds(ctx)
    const page = []
    for (const s of res.page) {
      if (banned.has(s.ownerId)) continue
      const all = await ctx.db
        .query("saves")
        .withIndex("by_ownerId_and_artifactId", (q) =>
          q.eq("ownerId", s.ownerId).eq("artifactId", s.artifactId)
        )
        .take(100)
      const current = Math.min(s.savedAt, ...all.map((x) => x.savedAt))
      const firstSavedAt = await firstDate(ctx, "save", s.ownerId, s.artifactId, current)
      page.push({ artifactId: s.artifactId, ownerId: s.ownerId, firstSavedAt })
    }
    return { page, isDone: res.isDone, continueCursor: res.continueCursor }
  },
})

/**
 * Reviews written or edited since `since`, a page at a time, each with when that person first
 * reviewed the artifact.
 */
export const reviewsPage = internalQuery({
  args: { since: v.number(), paginationOpts: paginationOptsValidator },
  handler: async (ctx, { since, paginationOpts }) => {
    const res = await ctx.db
      .query("reviews")
      .withIndex("by_updatedAt", (q) => q.gte("updatedAt", since))
      .paginate(paginationOpts)
    const banned = await bannedIds(ctx)
    const page = []
    for (const r of res.page) {
      if (banned.has(r.reviewerId)) continue
      page.push({
        artifactId: r.artifactId,
        reviewerId: r.reviewerId,
        stars: r.stars,
        firstAt: await firstDate(ctx, "review", r.reviewerId, r.artifactId, r._creationTime),
      })
    }
    return {
      page,
      isDone: res.isDone,
      continueCursor: res.continueCursor,
    }
  },
})

export const categoryIds = internalQuery({
  args: {},
  returns: v.array(v.id("categories")),
  handler: async (ctx) =>
    (await ctx.db.query("categories").withIndex("by_sortOrder").take(500)).map((c) => c._id),
})

const snapshotRow = v.object({
  rank: v.number(),
  score: v.number(),
  artifactId: v.optional(v.id("artifacts")),
  creatorId: v.optional(v.id("profiles")),
  artifactCount: v.optional(v.number()),
})

/** Replace one board's ranks for one category on one day. */
export const writeBoard = internalMutation({
  args: {
    board: boardValidator,
    categoryId: v.union(v.id("categories"), v.null()),
    day: v.string(),
    rows: v.array(snapshotRow),
  },
  returns: v.null(),
  handler: async (ctx, { board, categoryId, day, rows }) => {
    const old = await ctx.db
      .query("boardSnapshots")
      .withIndex("by_board_and_categoryId_and_day_and_rank", (q) =>
        q.eq("board", board).eq("categoryId", categoryId).eq("day", day)
      )
      .take(TOP_N * 2)
    await Promise.all(old.map((r) => ctx.db.delete(r._id)))
    for (const r of rows) await ctx.db.insert("boardSnapshots", { board, categoryId, day, ...r })
    return null
  },
})

/** Mark `day`'s run finished, so reads switch to it. */
export const finishRun = internalMutation({
  args: { day: v.string() },
  returns: v.null(),
  handler: async (ctx, { day }) => {
    const row = await ctx.db
      .query("boardRuns")
      .withIndex("by_day", (q) => q.eq("day", day))
      .unique()
    if (row) await ctx.db.patch(row._id, { finishedAt: Date.now() })
    else await ctx.db.insert("boardRuns", { day, finishedAt: Date.now() })
    return null
  },
})

/** Delete snapshots and runs older than `before`, a batch at a time. Returns true when done. */
export const pruneOld = internalMutation({
  args: { before: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { before }) => {
    const rows = await ctx.db
      .query("boardSnapshots")
      .withIndex("by_day", (q) => q.lt("day", before))
      .take(500)
    await Promise.all(rows.map((r) => ctx.db.delete(r._id)))
    const runs = await ctx.db
      .query("boardRuns")
      .withIndex("by_day", (q) => q.lt("day", before))
      .take(100)
    await Promise.all(runs.map((r) => ctx.db.delete(r._id)))
    return rows.length < 500 && runs.length < 100
  },
})

type Meta = {
  creatorId: Id<"profiles">
  categoryId: Id<"categories">
  postedAt: number
}
type Entry = {
  id: string
  score: number
  postedAt: number
  artifactId?: Id<"artifacts">
  creatorId?: Id<"profiles">
  artifactCount?: number
}

/** Highest score first; ties go to the older entry, then by id, so ranks are stable. */
function rank(entries: Entry[]) {
  return entries
    .filter((e) => e.score > 0)
    .sort((x, y) => y.score - x.score || x.postedAt - y.postedAt || x.id.localeCompare(y.id))
    .slice(0, TOP_N)
    .map((e, i) => ({
      rank: i + 1,
      score: e.score,
      artifactId: e.artifactId,
      creatorId: e.creatorId,
      artifactCount: e.artifactCount,
    }))
}

/**
 * Recompute every board for today (UTC). Reads go through paged internal queries so the job
 * scales with the data; each board × category is written in its own mutation.
 */
export const recompute = internalAction({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const nowMs = Date.now()
    const today = utcDay(nowMs)
    const oldest = daysBefore(today, WINDOW_DAYS - 1)
    const since = dayStart(oldest)

    // Live artifacts with active creators.
    const meta = new Map<string, Meta>()
    let cursor: string | null = null
    for (;;) {
      const res: {
        page: { _id: Id<"artifacts">; creatorId: Id<"profiles">; categoryId: Id<"categories">; postedAt: number }[]
        isDone: boolean
        continueCursor: string
      } = await ctx.runQuery(internal.boards.artifactsPage, {
        paginationOpts: { numItems: PAGE, cursor },
      })
      for (const a of res.page) meta.set(a._id, a)
      if (res.isDone) break
      cursor = res.continueCursor
    }

    // Per-artifact score per day (index 0 = today … 29 = oldest).
    const buckets = new Map<string, number[]>()
    const add = (artifactId: string, ago: number, points: number) => {
      if (ago < 0 || ago >= WINDOW_DAYS || points === 0) return
      let b = buckets.get(artifactId)
      if (!b) buckets.set(artifactId, (b = new Array<number>(WINDOW_DAYS).fill(0)))
      b[ago] += points
    }

    for (let ago = 0; ago < WINDOW_DAYS; ago++) {
      const day = daysBefore(today, ago)
      cursor = null
      for (;;) {
        const res: {
          page: {
            artifactId: Id<"artifacts">
            visitorKey: string
            returning: boolean
            opened: boolean
          }[]
          isDone: boolean
          continueCursor: string
        } = await ctx.runQuery(internal.boards.visitsPage, {
          day,
          paginationOpts: { numItems: PAGE, cursor },
        })
        for (const r of res.page) {
          const m = meta.get(r.artifactId)
          // Member visits only: a device id is free to invent, so it can't earn rank.
          if (!m || !isMemberKey(r.visitorKey) || r.visitorKey === `p:${m.creatorId}`) continue
          add(r.artifactId, ago, visitWeight(r.returning, r.opened))
        }
        if (res.isDone) break
        cursor = res.continueCursor
      }
    }

    // Saves: once per person per artifact, on the day they first saved it.
    const counted = new Set<string>()
    cursor = null
    for (;;) {
      const res: {
        page: { artifactId: Id<"artifacts">; ownerId: Id<"profiles">; firstSavedAt: number }[]
        isDone: boolean
        continueCursor: string
      } = await ctx.runQuery(internal.boards.savesPage, {
        since,
        paginationOpts: { numItems: SAVES_PAGE, cursor },
      })
      for (const s of res.page) {
        const m = meta.get(s.artifactId)
        const key = `${s.ownerId}:${s.artifactId}`
        if (!m || s.ownerId === m.creatorId || counted.has(key)) continue
        if (s.firstSavedAt < since) continue // first saved before the window
        counted.add(key)
        add(s.artifactId, daysAgo(today, utcDay(s.firstSavedAt)), WEIGHTS.save)
      }
      if (res.isDone) break
      cursor = res.continueCursor
    }

    // Reviews, on the day they were first written; a later edit changes the stars, not the day.
    cursor = null
    for (;;) {
      const res: {
        page: { artifactId: Id<"artifacts">; reviewerId: Id<"profiles">; stars: number; firstAt: number }[]
        isDone: boolean
        continueCursor: string
      } = await ctx.runQuery(internal.boards.reviewsPage, {
        since,
        paginationOpts: { numItems: PAGE, cursor },
      })
      for (const r of res.page) {
        const m = meta.get(r.artifactId)
        if (!m || r.reviewerId === m.creatorId) continue
        if (r.firstAt < since) continue // first written before the window
        add(r.artifactId, daysAgo(today, utcDay(r.firstAt)), reviewWeight(r.stars))
      }
      if (res.isDone) break
      cursor = res.continueCursor
    }

    const sum = (b: number[] | undefined, from: number, to: number) => {
      let s = 0
      if (b) for (let i = from; i < to; i++) s += b[i]
      return s
    }
    const risingSince = nowMs - WINDOW_DAYS * 24 * 60 * 60 * 1000
    const all = [...meta.entries()].map(([id, m]) => {
      const b = buckets.get(id)
      const weekly = sum(b, 0, WEEK)
      return {
        id,
        m,
        weekly,
        monthly: sum(b, 0, WINDOW_DAYS),
        growth: m.postedAt >= risingSince ? risingGrowth(weekly, sum(b, WEEK, 2 * WEEK)) : null,
      }
    })

    const boardsFor = (pool: typeof all) => {
      const art = (pick: (x: (typeof all)[number]) => number | null): Entry[] =>
        pool.map((x) => ({
          id: x.id,
          score: pick(x) ?? 0,
          postedAt: x.m.postedAt,
          artifactId: x.id as Id<"artifacts">,
        }))
      const creators = new Map<string, Entry>()
      for (const x of pool) {
        const e = creators.get(x.m.creatorId) ?? {
          id: x.m.creatorId,
          score: 0,
          postedAt: x.m.postedAt,
          creatorId: x.m.creatorId,
          artifactCount: 0,
        }
        e.score += x.weekly
        e.artifactCount = (e.artifactCount ?? 0) + 1
        e.postedAt = Math.min(e.postedAt, x.m.postedAt)
        creators.set(x.m.creatorId, e)
      }
      return {
        rising: rank(art((x) => x.growth)),
        weekly: rank(art((x) => x.weekly)),
        monthly: rank(art((x) => x.monthly)),
        creators: rank([...creators.values()]),
      }
    }

    const categories: Id<"categories">[] = await ctx.runQuery(internal.boards.categoryIds, {})
    const scopes: (Id<"categories"> | null)[] = [null, ...categories]
    for (const categoryId of scopes) {
      const pool = categoryId === null ? all : all.filter((x) => x.m.categoryId === categoryId)
      const boards = boardsFor(pool)
      for (const board of ["rising", "weekly", "monthly", "creators"] as const) {
        await ctx.runMutation(internal.boards.writeBoard, {
          board,
          categoryId,
          day: today,
          rows: boards[board],
        })
      }
    }
    await ctx.runMutation(internal.boards.finishRun, { day: today })

    const before = daysBefore(today, KEEP_DAYS)
    while (!(await ctx.runMutation(internal.boards.pruneOld, { before }))) {
      // keep pruning until a short batch comes back
    }
    return null
  },
})
