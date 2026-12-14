import { v } from "convex/values"
import { mutation } from "./_generated/server"
import { fail, requireMember } from "./lib/auth"
import { reportReason } from "./lib/validators"

/** Distinct open reporters that hide an artifact until the owner reviews it (spec: 5). */
export const AUTO_HIDE_REPORTS = 5
/** After a report is dismissed, how long before the same person can report that artifact again. */
const REPORT_AGAIN_MS = 30 * 24 * 60 * 60 * 1000

/**
 * Member: report an artifact. One open report per person per artifact; you can't report
 * your own. The 5th distinct open reporter auto-hides it.
 */
export const create = mutation({
  args: { artifactId: v.id("artifacts"), reason: reportReason },
  returns: v.null(),
  handler: async (ctx, { artifactId, reason }) => {
    const viewer = await requireMember(ctx)
    const a = await ctx.db.get(artifactId)
    if (!a || a.status === "deleted") fail("NOT_FOUND", "That artifact is gone.")
    if (a.status === "hidden")
      fail("INVALID", "This artifact is already hidden and waiting for review.")
    if (a.creatorId === viewer._id)
      fail("INVALID", "You can't report your own artifact.")

    const mine = await ctx.db
      .query("reports")
      .withIndex("by_artifactId_and_reporterId", (q) =>
        q.eq("artifactId", artifactId).eq("reporterId", viewer._id)
      )
      .take(50)
    if (mine.some((r) => r.status === "open"))
      fail("INVALID", "You've already reported this. We'll take a look.")
    const now = Date.now()
    if (mine.some((r) => r.status === "dismissed" && now - (r.resolvedAt ?? 0) < REPORT_AGAIN_MS))
      fail("INVALID", "We looked at your earlier report and left this up.")

    await ctx.db.insert("reports", {
      artifactId,
      reporterId: viewer._id,
      reason,
      status: "open",
    })
    // One open report per person, so open reports == distinct open reporters.
    const openReportCount = a.openReportCount + 1
    if (openReportCount >= AUTO_HIDE_REPORTS) {
      await ctx.db.patch(a._id, {
        openReportCount,
        status: "hidden",
        autoHidden: true,
      })
    } else {
      await ctx.db.patch(a._id, { openReportCount })
    }
    return null
  },
})
