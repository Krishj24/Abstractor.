import { v } from "convex/values"
import { mutation } from "./_generated/server"
import { deviceIdArg, getVisitor, utcDay } from "./lib/visitor"
import { BOUNCE_MS, bumpTaste, TASTE } from "./taste"

// Visits: one row per visitor per artifact per UTC day. Creators' own visits are ignored
// entirely (no row, no taste). Only live artifacts count. Never throws for ordinary cases:
// a visit that doesn't count just returns null.

/** Time counted per visitor per artifact per day. */
const MAX_TIME_MS = 30 * 60_000
/** New artifacts one visitor can open in a day before further opens stop counting. */
const MAX_VISITS_PER_DAY = 300

/** Public: an artifact page (or a Drift slide) was opened. Returns the day's visit id, or null. */
export const record = mutation({
  args: { artifactId: v.id("artifacts"), deviceId: deviceIdArg },
  returns: v.union(v.id("visits"), v.null()),
  handler: async (ctx, { artifactId, deviceId }) => {
    const visitor = await getVisitor(ctx, deviceId)
    if (!visitor) return null
    const a = await ctx.db.get(artifactId)
    if (!a || a.status !== "live") return null
    if (visitor.viewer?._id === a.creatorId) return null

    const day = utcDay(Date.now())
    const today = await ctx.db
      .query("visits")
      .withIndex("by_artifactId_and_visitorKey_and_day", (q) =>
        q.eq("artifactId", a._id).eq("visitorKey", visitor.key).eq("day", day)
      )
      .unique()
    // Already counted today: reopening adds nothing.
    if (today) return today._id

    const opened = await ctx.db
      .query("visits")
      .withIndex("by_visitorKey_and_day", (q) =>
        q.eq("visitorKey", visitor.key).eq("day", day)
      )
      .take(MAX_VISITS_PER_DAY)
    if (opened.length >= MAX_VISITS_PER_DAY) return null

    const earlier = await ctx.db
      .query("visits")
      .withIndex("by_artifactId_and_visitorKey_and_day", (q) =>
        q.eq("artifactId", a._id).eq("visitorKey", visitor.key).lt("day", day)
      )
      .first()
    const returning = earlier !== null

    const id = await ctx.db.insert("visits", {
      artifactId: a._id,
      categoryId: a.categoryId,
      visitorKey: visitor.key,
      day,
      timeSpentMs: 0,
      returning,
    })
    await bumpTaste(
      ctx,
      visitor.key,
      a.categoryId,
      TASTE.open + (returning ? TASTE.returning : 0)
    )
    return id
  },
})

/**
 * Public: the visitor launched the artifact (used it in the frame, or clicked through to its
 * own tab). Marks today's visit, once; it earns a small bonus on the boards, so sites that can
 * only open in their own tab aren't ranked below ones that run inside Abstractor.
 */
export const markOpened = mutation({
  args: { artifactId: v.id("artifacts"), deviceId: deviceIdArg },
  returns: v.null(),
  handler: async (ctx, { artifactId, deviceId }) => {
    const visitor = await getVisitor(ctx, deviceId)
    if (!visitor) return null
    const visit = await ctx.db
      .query("visits")
      .withIndex("by_artifactId_and_visitorKey_and_day", (q) =>
        q
          .eq("artifactId", artifactId)
          .eq("visitorKey", visitor.key)
          .eq("day", utcDay(Date.now()))
      )
      .unique()
    // No visit today means it wasn't counted (creator, banned, not live): nothing to mark.
    if (!visit || visit.opened) return null
    await ctx.db.patch(visit._id, { opened: true })
    await bumpTaste(ctx, visitor.key, visit.categoryId, TASTE.open)
    return null
  },
})

/**
 * Public: add time spent to a visit (heartbeat, tab hidden, or leaving with `done`).
 * Only the visitor who owns the visit can add to it. Capped per day and by wall-clock time
 * since the visit started. Leaving within 10s on the day's first open counts as a bounce.
 */
export const addTime = mutation({
  args: {
    visitId: v.id("visits"),
    timeSpentMs: v.number(),
    done: v.optional(v.boolean()),
    deviceId: deviceIdArg,
  },
  returns: v.null(),
  handler: async (ctx, { visitId, timeSpentMs, done, deviceId }) => {
    const visitor = await getVisitor(ctx, deviceId)
    if (!visitor) return null
    const visit = await ctx.db.get(visitId)
    if (!visit || visit.visitorKey !== visitor.key) return null
    if (visit.day !== utcDay(Date.now())) return null // a new day starts a new visit
    if (!Number.isFinite(timeSpentMs) || timeSpentMs < 0) return null

    const before = visit.timeSpentMs
    const wallClock = Date.now() - visit._creationTime
    const after = Math.min(
      MAX_TIME_MS,
      Math.max(before, wallClock),
      before + Math.round(timeSpentMs)
    )

    let delta = 0
    const minutes = (ms: number) =>
      Math.min(TASTE.maxMinutes, Math.floor(ms / 60_000))
    delta += (minutes(after) - minutes(before)) * TASTE.perMinute

    // A bounce: first report of the day's visit, leaving before BOUNCE_MS.
    const bounced = done === true && before === 0 && after < BOUNCE_MS
    if (bounced) delta += TASTE.bounce

    // Store at least 1ms after a bounce so it can't be applied twice.
    const stored = bounced ? Math.max(after, 1) : after
    if (stored !== before) await ctx.db.patch(visit._id, { timeSpentMs: stored })
    if (delta !== 0) await bumpTaste(ctx, visitor.key, visit.categoryId, delta)
    return null
  },
})
