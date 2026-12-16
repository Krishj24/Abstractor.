import { paginationOptsValidator, paginationResultValidator } from "convex/server"
import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import {
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { checkUpload, THUMB_MAX_BYTES } from "./artifacts"
import { latestRuns } from "./boards"
import { fail, requireOwner } from "./lib/auth"
import { artifactCard, toCard } from "./lib/cards"
import { AUTO_HIDE_REPORTS } from "./reports"
import { feedbackTopic, folderColor, profileStatus, reportReason, role } from "./lib/validators"

// Owner-only moderation and category management. EVERY function here starts with
// requireOwner: hiding the Admin screen in the UI is not access control.

const QUEUE_SCAN = 500
const NAME_MAX = 40

// ── helpers ────────────────────────────────────────────────────────────────

async function openReportsFor(ctx: MutationCtx, artifactId: Id<"artifacts">) {
  return await ctx.db
    .query("reports")
    .withIndex("by_artifactId_and_status", (q) =>
      q.eq("artifactId", artifactId).eq("status", "open")
    )
    .take(QUEUE_SCAN)
}

/** Close every open report on an artifact with the given outcome. */
async function resolveOpenReports(
  ctx: MutationCtx,
  artifactId: Id<"artifacts">,
  outcome: "dismissed" | "actioned",
  owner: Doc<"profiles">
) {
  const now = Date.now()
  const open = await openReportsFor(ctx, artifactId)
  await Promise.all(
    open.map((r) =>
      ctx.db.patch(r._id, {
        status: outcome,
        resolvedAt: now,
        resolvedBy: owner._id,
      })
    )
  )
}

async function requireArtifact(ctx: MutationCtx, id: Id<"artifacts">) {
  const a = await ctx.db.get(id)
  if (!a || a.status === "deleted") fail("NOT_FOUND", "That artifact is gone.")
  return a
}

/** Add (+1) or take away (-1) one review in an artifact's totals. */
async function countReview(ctx: MutationCtx, r: Doc<"reviews">, sign: 1 | -1) {
  const a = await ctx.db.get(r.artifactId)
  if (!a || a.status === "deleted") return
  await ctx.db.patch(a._id, {
    reviewCount: Math.max(0, a.reviewCount + sign),
    starSum: Math.max(0, a.starSum + sign * r.stars),
  })
}

const reviewsBy = (ctx: MutationCtx, id: Id<"profiles">) =>
  ctx.db
    .query("reviews")
    .withIndex("by_reviewerId", (q) => q.eq("reviewerId", id))
    .take(1000)

/**
 * Take a banned person's weight off other people's work: their reviews leave the totals, and
 * the reports they filed are dropped (lifting an auto-hide that no longer has enough). Their
 * visits and saves are skipped by the board job. Safe to run more than once.
 */
async function removeInfluence(
  ctx: MutationCtx,
  profileId: Id<"profiles">,
  owner?: Doc<"profiles">
) {
  for (const r of await reviewsBy(ctx, profileId)) {
    if (r.excluded) continue
    await ctx.db.patch(r._id, { excluded: true })
    await countReview(ctx, r, -1)
  }

  const open = await ctx.db
    .query("reports")
    .withIndex("by_reporterId_and_status", (q) =>
      q.eq("reporterId", profileId).eq("status", "open")
    )
    .take(QUEUE_SCAN)
  const now = Date.now()
  for (const report of open) {
    await ctx.db.patch(report._id, {
      status: "dismissed",
      resolvedAt: now,
      resolvedBy: owner?._id,
    })
    const a = await ctx.db.get(report.artifactId)
    if (!a || a.status === "deleted") continue
    const openReportCount = Math.max(0, a.openReportCount - 1)
    const patch: Partial<Doc<"artifacts">> = { openReportCount }
    if (a.status === "hidden" && a.autoHidden && openReportCount < AUTO_HIDE_REPORTS) {
      const creator = await ctx.db.get(a.creatorId)
      if (creator?.status === "banned") patch.hiddenByBan = true
      else patch.status = "live"
      patch.autoHidden = false
      patch.updatedAt = now
    }
    await ctx.db.patch(a._id, patch)
  }
}

/** Ban a member: profile banned, open reports on their artifacts actioned, live artifacts hidden. */
async function banProfile(
  ctx: MutationCtx,
  owner: Doc<"profiles">,
  profileId: Id<"profiles">
) {
  const p = await ctx.db.get(profileId)
  if (!p) fail("NOT_FOUND", "That person doesn't exist.")
  if (p._id === owner._id) fail("INVALID", "You can't ban yourself.")
  if (p.role === "owner") fail("FORBIDDEN", "Admins can't be banned.")
  if (p.status !== "banned") await ctx.db.patch(p._id, { status: "banned" })
  await removeInfluence(ctx, p._id, owner)

  const now = Date.now()
  for (const status of ["live", "hidden"] as const) {
    const rows = await ctx.db
      .query("artifacts")
      .withIndex("by_creatorId_and_status", (q) =>
        q.eq("creatorId", p._id).eq("status", status)
      )
      .take(500)
    for (const a of rows) {
      await resolveOpenReports(ctx, a._id, "actioned", owner)
      if (status === "live") {
        await ctx.db.patch(a._id, {
          status: "hidden",
          hiddenByBan: true,
          openReportCount: 0,
          updatedAt: now,
        })
      } else {
        await ctx.db.patch(a._id, { openReportCount: 0 })
      }
    }
  }
  return p
}

function cleanName(raw: string) {
  const name = raw.trim().replace(/\s+/g, " ")
  if (!name) fail("INVALID", "Give the category a name.")
  if (name.length > NAME_MAX)
    fail("INVALID", `Keep the name under ${NAME_MAX} characters.`)
  return name
}

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "")
}

// ── reports ────────────────────────────────────────────────────────────────

/** Owner: how many artifacts have open reports (the menu badge). */
export const openReportCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const open = await ctx.db
      .query("reports")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .take(QUEUE_SCAN)
    const ids = [...new Set(open.map((r) => r.artifactId))]
    const docs = await Promise.all(ids.map((id) => ctx.db.get(id)))
    return docs.filter((a) => a && a.status !== "deleted").length
  },
})

/** Owner: open reports grouped by artifact. Auto-hidden first, then most-reported. */
export const reportsQueue = query({
  args: {},
  returns: v.array(
    v.object({
      artifact: artifactCard,
      autoHidden: v.boolean(),
      reports: v.array(
        v.object({
          _id: v.id("reports"),
          reason: reportReason,
          createdAt: v.number(),
          reporter: v.union(
            v.object({ name: v.string(), handle: v.string() }),
            v.null()
          ),
        })
      ),
    })
  ),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const open = await ctx.db
      .query("reports")
      .withIndex("by_status", (q) => q.eq("status", "open"))
      .take(QUEUE_SCAN)
    const byArtifact = new Map<Id<"artifacts">, Doc<"reports">[]>()
    for (const r of open) {
      const list = byArtifact.get(r.artifactId) ?? []
      list.push(r)
      byArtifact.set(r.artifactId, list)
    }
    const groups = await Promise.all(
      [...byArtifact.entries()].map(async ([artifactId, rs]) => {
        const a = await ctx.db.get(artifactId)
        if (!a) return null
        const card = await toCard(ctx, a)
        if (!card) return null
        const reports = await Promise.all(
          rs.map(async (r) => {
            const p = await ctx.db.get(r.reporterId)
            return {
              _id: r._id,
              reason: r.reason,
              createdAt: r._creationTime,
              reporter: p ? { name: p.name, handle: p.handle } : null,
            }
          })
        )
        return {
          artifact: card,
          autoHidden: a.status === "hidden" && a.autoHidden,
          reports,
        }
      })
    )
    return groups
      .filter((g) => g !== null)
      .sort(
        (x, y) =>
          Number(y.autoHidden) - Number(x.autoHidden) ||
          y.reports.length - x.reports.length
      )
  },
})

/** Owner: dismiss an artifact's open reports. An auto-hidden artifact goes back on the walls. */
export const dismissReports = mutation({
  args: { artifactId: v.id("artifacts") },
  returns: v.null(),
  handler: async (ctx, { artifactId }) => {
    const owner = await requireOwner(ctx)
    const a = await requireArtifact(ctx, artifactId)
    await resolveOpenReports(ctx, a._id, "dismissed", owner)
    const patch: Partial<Doc<"artifacts">> = { openReportCount: 0 }
    if (a.status === "hidden" && a.autoHidden) {
      const creator = await ctx.db.get(a.creatorId)
      // A banned creator's work stays hidden until they're unbanned.
      if (creator?.status === "banned") patch.hiddenByBan = true
      else patch.status = "live"
      patch.autoHidden = false
      patch.updatedAt = Date.now()
    }
    await ctx.db.patch(a._id, patch)
    return null
  },
})

/** Owner: hide an artifact; its open reports are marked actioned. */
export const hideArtifact = mutation({
  args: { artifactId: v.id("artifacts") },
  returns: v.null(),
  handler: async (ctx, { artifactId }) => {
    const owner = await requireOwner(ctx)
    const a = await requireArtifact(ctx, artifactId)
    await resolveOpenReports(ctx, a._id, "actioned", owner)
    await ctx.db.patch(a._id, {
      status: "hidden",
      // Hidden by the owner now, not by reports: stays hidden until restored by hand.
      autoHidden: false,
      openReportCount: 0,
      updatedAt: Date.now(),
    })
    return null
  },
})

/** Owner: ban the creator of a reported artifact (see `ban` for side effects). */
export const banCreator = mutation({
  args: { artifactId: v.id("artifacts") },
  returns: v.null(),
  handler: async (ctx, { artifactId }) => {
    const owner = await requireOwner(ctx)
    const a = await requireArtifact(ctx, artifactId)
    await banProfile(ctx, owner, a.creatorId)
    return null
  },
})

// ── hidden artifacts ───────────────────────────────────────────────────────

/** Owner: every hidden artifact and why it's hidden. */
export const hiddenArtifacts = query({
  args: {},
  returns: v.array(
    v.object({
      artifact: artifactCard,
      why: v.union(v.literal("reports"), v.literal("ban"), v.literal("owner")),
      openReports: v.number(),
      creatorBanned: v.boolean(),
    })
  ),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const rows = await ctx.db
      .query("artifacts")
      .withIndex("by_status_and_autoHidden", (q) => q.eq("status", "hidden"))
      .order("desc")
      .take(300)
    // Auto-hidden first (the index sorts false before true).
    rows.sort((x, y) => Number(y.autoHidden) - Number(x.autoHidden))
    const out = await Promise.all(
      rows.map(async (a) => {
        const card = await toCard(ctx, a)
        if (!card) return null
        const creator = await ctx.db.get(a.creatorId)
        return {
          artifact: card,
          why: a.autoHidden
            ? ("reports" as const)
            : a.hiddenByBan
              ? ("ban" as const)
              : ("owner" as const),
          openReports: a.openReportCount,
          creatorBanned: creator?.status === "banned",
        }
      })
    )
    return out.filter((x) => x !== null)
  },
})

/** Owner: put a hidden artifact back on the walls. Open reports on it are dismissed. */
export const restoreArtifact = mutation({
  args: { artifactId: v.id("artifacts") },
  returns: v.null(),
  handler: async (ctx, { artifactId }) => {
    const owner = await requireOwner(ctx)
    const a = await requireArtifact(ctx, artifactId)
    if (a.status !== "hidden") return null
    const creator = await ctx.db.get(a.creatorId)
    if (creator?.status === "banned")
      fail("INVALID", "Its creator is banned. Unban them first.")
    await resolveOpenReports(ctx, a._id, "dismissed", owner)
    await ctx.db.patch(a._id, {
      status: "live",
      autoHidden: false,
      hiddenByBan: undefined,
      openReportCount: 0,
      updatedAt: Date.now(),
    })
    return null
  },
})

// ── private notes from the Contact page ────────────────────────────────────

const NOTES_SHOWN = 200

/** Owner: how many notes are unread (the Admin tab badge). */
export const feedbackUnreadCount = query({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const unread = await ctx.db
      .query("feedback")
      .withIndex("by_read", (q) => q.eq("read", false))
      .take(99)
    return unread.length
  },
})

/** Owner: the newest notes first, with who sent each. */
export const feedbackList = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("feedback"),
      createdAt: v.number(),
      topic: feedbackTopic,
      message: v.string(),
      read: v.boolean(),
      author: v.union(
        v.object({
          handle: v.string(),
          name: v.string(),
          avatarUrl: v.union(v.string(), v.null()),
          hue: v.number(),
        }),
        v.null()
      ),
    })
  ),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const rows = await ctx.db.query("feedback").order("desc").take(NOTES_SHOWN)
    return await Promise.all(
      rows.map(async (r) => {
        const p = await ctx.db.get(r.authorId)
        return {
          _id: r._id,
          createdAt: r._creationTime,
          topic: r.topic,
          message: r.message,
          read: r.read,
          author: p
            ? { handle: p.handle, name: p.name, avatarUrl: p.avatarUrl ?? null, hue: p.hue }
            : null,
        }
      })
    )
  },
})

/** Owner: mark a note read or unread. */
export const setFeedbackRead = mutation({
  args: { id: v.id("feedback"), read: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { id, read }) => {
    await requireOwner(ctx)
    if (!(await ctx.db.get(id))) fail("NOT_FOUND", "That note is gone.")
    await ctx.db.patch(id, { read })
    return null
  },
})

/** Owner: delete a note for good. */
export const deleteFeedback = mutation({
  args: { id: v.id("feedback") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await requireOwner(ctx)
    if (!(await ctx.db.get(id))) fail("NOT_FOUND", "That note is gone.")
    await ctx.db.delete(id)
    return null
  },
})

// ── categories ─────────────────────────────────────────────────────────────

/** Owner: categories in order, with how many live artifacts each holds. */
export const categories = query({
  args: {},
  returns: v.array(
    v.object({
      _id: v.id("categories"),
      name: v.string(),
      slug: v.string(),
      color: folderColor,
      sortOrder: v.number(),
      neighbours: v.array(
        v.object({ _id: v.id("categories"), name: v.string() })
      ),
      liveCount: v.number(),
    })
  ),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const rows = await ctx.db
      .query("categories")
      .withIndex("by_sortOrder")
      .take(200)
    const names = new Map(rows.map((c) => [c._id, c.name]))
    return await Promise.all(
      rows.map(async (c) => {
        const live = await ctx.db
          .query("artifacts")
          .withIndex("by_categoryId_and_status_and_postedAt", (q) =>
            q.eq("categoryId", c._id).eq("status", "live")
          )
          .take(1000)
        return {
          _id: c._id,
          name: c.name,
          slug: c.slug,
          color: c.color,
          sortOrder: c.sortOrder,
          neighbours: c.neighbours
            .filter((n) => names.has(n))
            .map((n) => ({ _id: n, name: names.get(n)! })),
          liveCount: live.length,
        }
      })
    )
  },
})

/** Owner: add a category at the end of the list. */
export const addCategory = mutation({
  args: { name: v.string(), color: v.optional(folderColor) },
  returns: v.id("categories"),
  handler: async (ctx, args) => {
    await requireOwner(ctx)
    const name = cleanName(args.name)
    const all = await ctx.db
      .query("categories")
      .withIndex("by_sortOrder")
      .take(200)
    if (all.length >= 200) fail("INVALID", "That's a lot of categories already.")
    if (all.some((c) => c.name.toLowerCase() === name.toLowerCase()))
      fail("INVALID", "A category with that name already exists.")
    const root = slugify(name) || "category"
    let slug = root
    for (let n = 2; all.some((c) => c.slug === slug); n++) slug = `${root}-${n}`
    const last = all[all.length - 1]
    return await ctx.db.insert("categories", {
      name,
      slug,
      color: args.color ?? "white",
      sortOrder: last ? last.sortOrder + 1 : 0,
      neighbours: [],
    })
  },
})

/** Owner: rename a category. The slug (used in links) stays the same. */
export const renameCategory = mutation({
  args: { id: v.id("categories"), name: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireOwner(ctx)
    const c = await ctx.db.get(args.id)
    if (!c) fail("NOT_FOUND", "That category is gone.")
    const name = cleanName(args.name)
    const all = await ctx.db.query("categories").withIndex("by_sortOrder").take(200)
    if (
      all.some(
        (o) => o._id !== c._id && o.name.toLowerCase() === name.toLowerCase()
      )
    )
      fail("INVALID", "A category with that name already exists.")
    await ctx.db.patch(c._id, { name })
    return null
  },
})

/** Owner: set the full category order. `ids` must list every category exactly once. */
export const reorderCategories = mutation({
  args: { ids: v.array(v.id("categories")) },
  returns: v.null(),
  handler: async (ctx, { ids }) => {
    await requireOwner(ctx)
    const all = await ctx.db.query("categories").withIndex("by_sortOrder").take(200)
    const given = new Set(ids)
    if (
      given.size !== ids.length ||
      ids.length !== all.length ||
      all.some((c) => !given.has(c._id))
    )
      fail("INVALID", "The category list changed. Refresh and try again.")
    await Promise.all(
      ids.map((id, i) => ctx.db.patch(id, { sortOrder: i }))
    )
    return null
  },
})

// ── people ─────────────────────────────────────────────────────────────────

const personRow = v.object({
  _id: v.id("profiles"),
  handle: v.string(),
  name: v.string(),
  hue: v.number(),
  avatarUrl: v.union(v.string(), v.null()),
  role,
  status: profileStatus,
  joinedAt: v.number(),
  artifactCount: v.number(),
  founding: v.boolean(),
})

/** Owner: everyone, newest first, or searched by name. Paged. */
export const people = query({
  args: { q: v.optional(v.string()), paginationOpts: paginationOptsValidator },
  returns: paginationResultValidator(personRow),
  handler: async (ctx, { q, paginationOpts }) => {
    await requireOwner(ctx)
    const term = q?.trim()
    const result = term
      ? await ctx.db
          .query("profiles")
          .withSearchIndex("search_name", (s) => s.search("name", term))
          .paginate(paginationOpts)
      : await ctx.db.query("profiles").order("desc").paginate(paginationOpts)
    const page = await Promise.all(
      result.page.map(async (p) => {
        const counts = await Promise.all(
          (["live", "hidden"] as const).map(async (status) =>
            (
              await ctx.db
                .query("artifacts")
                .withIndex("by_creatorId_and_status", (x) =>
                  x.eq("creatorId", p._id).eq("status", status)
                )
                .take(500)
            ).length
          )
        )
        return {
          _id: p._id,
          handle: p.handle,
          name: p.name,
          hue: p.hue,
          avatarUrl: p.avatarUrl ?? null,
          role: p.role,
          status: p.status,
          joinedAt: p._creationTime,
          artifactCount: counts[0] + counts[1],
          founding: p.founding === true,
        }
      })
    )
    return { ...result, page }
  },
})

// ── founding creators ──────────────────────────────────────────────────────

/** How many Founding Creator badges exist. The invite DMs promise "the first 50". */
export const FOUNDING_LIMIT = 50

const foundingProfiles = (ctx: QueryCtx) =>
  ctx.db
    .query("profiles")
    .withIndex("by_founding", (q) => q.eq("founding", true))
    .take(FOUNDING_LIMIT + 1)

/** Owner: how many Founding Creator badges are given out, and the cap. */
export const foundingCount = query({
  args: {},
  returns: v.object({ count: v.number(), limit: v.number() }),
  handler: async (ctx) => {
    await requireOwner(ctx)
    return { count: (await foundingProfiles(ctx)).length, limit: FOUNDING_LIMIT }
  },
})

/** Owner: give or take away someone's Founding Creator badge. Capped at FOUNDING_LIMIT. */
export const setFounding = mutation({
  args: { profileId: v.id("profiles"), founding: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { profileId, founding }) => {
    await requireOwner(ctx)
    const p = await ctx.db.get(profileId)
    if (!p) fail("NOT_FOUND", "That person doesn't exist.")
    if (founding === (p.founding === true)) return null
    if (founding) {
      if (p.status === "banned") fail("INVALID", "Unban them first.")
      if ((await foundingProfiles(ctx)).length >= FOUNDING_LIMIT)
        fail("INVALID", `All ${FOUNDING_LIMIT} Founding Creator badges are taken.`)
    }
    await ctx.db.patch(p._id, { founding: founding ? true : undefined })
    return null
  },
})

/**
 * Owner: ban a member. Side effects: their live artifacts are hidden (marked hiddenByBan),
 * open reports on their artifacts are actioned, and every write they try fails (requireMember).
 * Owners (including yourself) can't be banned.
 */
export const ban = mutation({
  args: { profileId: v.id("profiles") },
  returns: v.null(),
  handler: async (ctx, { profileId }) => {
    const owner = await requireOwner(ctx)
    await banProfile(ctx, owner, profileId)
    return null
  },
})

/** Owner: unban. Artifacts hidden by the ban go back live; ones hidden for other reasons stay hidden. */
export const unban = mutation({
  args: { profileId: v.id("profiles") },
  returns: v.null(),
  handler: async (ctx, { profileId }) => {
    await requireOwner(ctx)
    const p = await ctx.db.get(profileId)
    if (!p) fail("NOT_FOUND", "That person doesn't exist.")
    if (p.status !== "active") await ctx.db.patch(p._id, { status: "active" })
    // Their reviews count again. Reports dropped by the ban stay dropped.
    for (const r of await reviewsBy(ctx, p._id)) {
      if (!r.excluded) continue
      await ctx.db.patch(r._id, { excluded: undefined })
      await countReview(ctx, r, 1)
    }
    const hidden = await ctx.db
      .query("artifacts")
      .withIndex("by_creatorId_and_status", (q) =>
        q.eq("creatorId", p._id).eq("status", "hidden")
      )
      .take(500)
    const now = Date.now()
    await Promise.all(
      hidden
        .filter((a) => a.hiddenByBan)
        .map((a) =>
          ctx.db.patch(a._id, {
            hiddenByBan: undefined,
            ...(a.autoHidden ? {} : { status: "live" as const, updatedAt: now }),
          })
        )
    )
    return null
  },
})

/**
 * Run once after deploying, for people banned before bans removed their influence:
 * npx convex run admin:reapplyBans --prod
 */
export const reapplyBans = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const banned = await ctx.db
      .query("profiles")
      .withIndex("by_status", (q) => q.eq("status", "banned"))
      .take(200)
    for (const p of banned) await removeInfluence(ctx, p._id)
    return banned.length
  },
})

// ── overview stats ─────────────────────────────────────────────────────────

/** Most rows any one stat will read. Past this the figure is shown as "N+". */
const STATS_CAP = 5000
const SIGNUP_DAYS = 30
const ACTIVITY_DAYS = 7
const DAY_MS = 86_400_000

const utcDayOf = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/**
 * Owner: how many people opened the site, per day for the last 7 days, split into members
 * (signed in that day) and signed-out visitors. A browser counts once a day; a member on two
 * browsers counts once. The week and month totals are distinct across the days.
 */
export const traffic = query({
  args: {},
  returns: v.object({
    days: v.array(
      v.object({ day: v.string(), visitors: v.number(), members: v.number(), guests: v.number() })
    ),
    today: v.object({ visitors: v.number(), members: v.number(), guests: v.number() }),
    last7: v.object({ visitors: v.number(), members: v.number(), guests: v.number() }),
    last30: v.object({ visitors: v.number(), members: v.number(), guests: v.number() }),
    capped: v.boolean(),
  }),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const now = Date.now()
    let capped = false
    // A person is their profile when they were signed in, else the browser.
    const seen = (days: number) => {
      const all = new Set<string>()
      const members = new Set<string>()
      return { all, members, days }
    }
    const windows = { today: seen(1), last7: seen(7), last30: seen(30) }
    const days: { day: string; visitors: number; members: number; guests: number }[] = []

    for (let i = 29; i >= 0; i--) {
      const day = utcDayOf(now - i * DAY_MS)
      const rows = await ctx.db
        .query("siteVisits")
        .withIndex("by_day", (q) => q.eq("day", day))
        .take(STATS_CAP + 1)
      if (rows.length > STATS_CAP) capped = true
      const todays = seen(1)
      for (const r of rows.slice(0, STATS_CAP)) {
        const key = r.profileId ?? `d:${r.deviceId}`
        for (const w of [todays, ...Object.values(windows)]) {
          if (i >= w.days) continue
          w.all.add(key)
          if (r.profileId) w.members.add(key)
        }
      }
      if (i < ACTIVITY_DAYS)
        days.push({
          day,
          visitors: todays.all.size,
          members: todays.members.size,
          guests: todays.all.size - todays.members.size,
        })
    }
    const out = (w: ReturnType<typeof seen>) => ({
      visitors: w.all.size,
      members: w.members.size,
      guests: w.all.size - w.members.size,
    })
    return {
      days,
      today: out(windows.today),
      last7: out(windows.last7),
      last30: out(windows.last30),
      capped,
    }
  },
})

/** Owner: headline numbers for the Overview tab. Bounded reads; `capped` says if any were cut short. */
export const stats = query({
  args: {},
  returns: v.object({
    members: v.object({
      total: v.number(),
      active: v.number(),
      banned: v.number(),
      owners: v.number(),
      today: v.number(),
      last7: v.number(),
      last30: v.number(),
    }),
    signups: v.array(v.object({ day: v.string(), count: v.number() })),
    activity: v.array(
      v.object({ day: v.string(), visitors: v.number(), opens: v.number() })
    ),
    activeVisitors7d: v.number(),
    artifacts: v.object({ live: v.number(), hidden: v.number() }),
    reviews: v.number(),
    saves: v.number(),
    openReports: v.number(),
    latest: v.array(
      v.object({
        _id: v.id("profiles"),
        handle: v.string(),
        name: v.string(),
        hue: v.number(),
        avatarUrl: v.union(v.string(), v.null()),
        joinedAt: v.number(),
      })
    ),
    /** Sign-ups in the last 30 days by first-touch source ("direct" when unknown), biggest first. */
    sources: v.array(v.object({ source: v.string(), count: v.number() })),
    capped: v.boolean(),
  }),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const now = Date.now()
    let capped = false
    const bounded = <T>(rows: T[]) => {
      if (rows.length > STATS_CAP) {
        capped = true
        return rows.slice(0, STATS_CAP)
      }
      return rows
    }

    // People: newest first, so the recent windows are always inside the scan.
    const profiles = bounded(
      await ctx.db.query("profiles").order("desc").take(STATS_CAP + 1)
    )
    const since = (days: number) => now - days * DAY_MS
    const signupCounts = new Map<string, number>()
    for (const p of profiles) {
      const d = utcDayOf(p._creationTime)
      signupCounts.set(d, (signupCounts.get(d) ?? 0) + 1)
    }
    const signups = Array.from({ length: SIGNUP_DAYS }, (_, i) => {
      const day = utcDayOf(now - (SIGNUP_DAYS - 1 - i) * DAY_MS)
      return { day, count: signupCounts.get(day) ?? 0 }
    })

    // Visits: one row per member per artifact per day, so distinct visitorKeys = active members.
    const activity: { day: string; visitors: number; opens: number }[] = []
    const weekVisitors = new Set<string>()
    for (let i = ACTIVITY_DAYS - 1; i >= 0; i--) {
      const day = utcDayOf(now - i * DAY_MS)
      const rows = bounded(
        await ctx.db
          .query("visits")
          .withIndex("by_day", (q) => q.eq("day", day))
          .take(STATS_CAP + 1)
      )
      const keys = new Set(rows.map((r) => r.visitorKey))
      keys.forEach((k) => weekVisitors.add(k))
      activity.push({ day, visitors: keys.size, opens: rows.length })
    }

    const count = async (
      table: "reviews" | "saves"
    ): Promise<number> => bounded(await ctx.db.query(table).take(STATS_CAP + 1)).length
    const artifactCount = async (status: "live" | "hidden") =>
      bounded(
        await ctx.db
          .query("artifacts")
          .withIndex("by_status_and_postedAt", (q) => q.eq("status", status))
          .take(STATS_CAP + 1)
      ).length

    const [reviews, saves, live, hidden, reports] = await Promise.all([
      count("reviews"),
      count("saves"),
      artifactCount("live"),
      artifactCount("hidden"),
      ctx.db
        .query("reports")
        .withIndex("by_status", (q) => q.eq("status", "open"))
        .take(QUEUE_SCAN),
    ])

    return {
      members: {
        total: profiles.length,
        active: profiles.filter((p) => p.status === "active").length,
        banned: profiles.filter((p) => p.status === "banned").length,
        owners: profiles.filter((p) => p.role === "owner").length,
        today: signupCounts.get(utcDayOf(now)) ?? 0,
        last7: profiles.filter((p) => p._creationTime >= since(7)).length,
        last30: profiles.filter((p) => p._creationTime >= since(30)).length,
      },
      signups,
      activity,
      activeVisitors7d: weekVisitors.size,
      artifacts: { live, hidden },
      reviews,
      saves,
      openReports: new Set(reports.map((r) => r.artifactId)).size,
      latest: profiles.slice(0, 6).map((p) => ({
        _id: p._id,
        handle: p.handle,
        name: p.name,
        hue: p.hue,
        avatarUrl: p.avatarUrl ?? null,
        joinedAt: p._creationTime,
      })),
      sources: (() => {
        const bySource = new Map<string, number>()
        for (const p of profiles)
          if (p._creationTime >= since(30)) {
            const s = p.ref ?? "direct"
            bySource.set(s, (bySource.get(s) ?? 0) + 1)
          }
        return [...bySource]
          .map(([source, count]) => ({ source, count }))
          .sort((a, b) => b.count - a.count)
      })(),
      capped,
    }
  },
})

// ── covers ─────────────────────────────────────────────────────────────────

/** Artifacts looked at per status when hunting for covers without a thumbnail. */
const COVER_SCAN = 1000
/** How many the Covers tab works on per round. */
const COVER_BATCH = 20

/**
 * Owner: artifacts that still have an original-size cover and no thumbnail yet. The Covers tab
 * shrinks these in the browser (Convex storage can't resize), one batch at a time.
 */
export const coversToShrink = query({
  args: {},
  returns: v.object({
    total: v.number(),
    batch: v.array(v.object({ _id: v.id("artifacts"), title: v.string(), coverUrl: v.string() })),
  }),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const todo: Doc<"artifacts">[] = []
    for (const status of ["live", "hidden"] as const) {
      const rows = await ctx.db
        .query("artifacts")
        .withIndex("by_status_and_postedAt", (q) => q.eq("status", status))
        .order("desc")
        .take(COVER_SCAN)
      for (const a of rows) if (a.coverStorageId && !a.thumbStorageId) todo.push(a)
    }
    const batch = []
    for (const a of todo.slice(0, COVER_BATCH)) {
      const coverUrl = await ctx.storage.getUrl(a.coverStorageId!)
      if (coverUrl) batch.push({ _id: a._id, title: a.title, coverUrl })
    }
    return { total: todo.length, batch }
  },
})

/**
 * Owner: attach a thumbnail to an artifact, and swap its cover for a smaller one when given.
 * The old cover file is deleted once it's replaced.
 */
export const attachThumb = mutation({
  args: {
    id: v.id("artifacts"),
    thumbStorageId: v.id("_storage"),
    coverStorageId: v.optional(v.id("_storage")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await requireOwner(ctx)
    const a = await requireArtifact(ctx, args.id)
    if (!a.coverStorageId) fail("INVALID", "That artifact has no uploaded cover.")
    await checkUpload(ctx, args.thumbStorageId, THUMB_MAX_BYTES)
    const patch: Partial<Doc<"artifacts">> = { thumbStorageId: args.thumbStorageId }
    if (args.coverStorageId && args.coverStorageId !== a.coverStorageId) {
      await checkUpload(ctx, args.coverStorageId)
      await ctx.storage.delete(a.coverStorageId)
      patch.coverStorageId = args.coverStorageId
    }
    if (a.thumbStorageId) await ctx.storage.delete(a.thumbStorageId)
    await ctx.db.patch(a._id, patch)
    return null
  },
})

// ── weekly chart post ──────────────────────────────────────────────────────

/** Turn a stored X link ("@name", "name" or an x.com / twitter.com URL) into a bare handle. */
function xHandle(raw: string | undefined) {
  if (!raw) return null
  const s = raw.trim().replace(/^https?:\/\/(www\.)?(x|twitter)\.com\//i, "").replace(/^@/, "")
  const handle = s.split(/[/?#]/)[0]
  return /^[A-Za-z0-9_]{1,15}$/.test(handle) ? handle : null
}

/**
 * Owner: this week's overall top 5, with each creator's X handle where they've set one, for the
 * Monday "This week on Abstrctor" post. Empty until the board job has run.
 */
export const weeklyChartPost = query({
  args: {},
  returns: v.array(
    v.object({
      rank: v.number(),
      artifactId: v.id("artifacts"),
      title: v.string(),
      creatorName: v.string(),
      xHandle: v.union(v.string(), v.null()),
    })
  ),
  handler: async (ctx) => {
    await requireOwner(ctx)
    const { day } = await latestRuns(ctx)
    if (!day) return []
    const rows = await ctx.db
      .query("boardSnapshots")
      .withIndex("by_board_and_categoryId_and_day_and_rank", (q) =>
        q.eq("board", "weekly").eq("categoryId", null).eq("day", day)
      )
      .take(20)
    const out = []
    for (const r of rows) {
      if (out.length >= 5 || !r.artifactId) continue
      const a = await ctx.db.get(r.artifactId)
      if (!a || a.status !== "live") continue
      const creator = await ctx.db.get(a.creatorId)
      if (!creator || creator.status !== "active") continue
      out.push({
        rank: out.length + 1,
        artifactId: a._id,
        title: a.title,
        creatorName: creator.name,
        xHandle: xHandle(creator.links.x),
      })
    }
    return out
  },
})
