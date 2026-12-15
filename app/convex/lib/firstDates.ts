import type { Id } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"

// The day a person first saved or reviewed an artifact. Boards count a save or review on that
// day only, so removing it and doing it again can't make it new. While the save or review
// exists it carries its own date; a row is kept here when one is removed.

type Kind = "save" | "review"

function find(ctx: QueryCtx, kind: Kind, profileId: Id<"profiles">, artifactId: Id<"artifacts">) {
  return ctx.db
    .query("firstDates")
    .withIndex("by_profileId_and_artifactId_and_kind", (q) =>
      q.eq("profileId", profileId).eq("artifactId", artifactId).eq("kind", kind)
    )
    .unique()
}

/** Call before removing a save or review dated `at`. The earliest date wins. */
export async function keepFirstDate(
  ctx: MutationCtx,
  kind: Kind,
  profileId: Id<"profiles">,
  artifactId: Id<"artifacts">,
  at: number
) {
  const row = await find(ctx, kind, profileId, artifactId)
  if (!row) await ctx.db.insert("firstDates", { profileId, artifactId, kind, at })
  else if (at < row.at) await ctx.db.patch(row._id, { at })
}

/** The first date, given the earliest date still on record (`current`). */
export async function firstDate(
  ctx: QueryCtx,
  kind: Kind,
  profileId: Id<"profiles">,
  artifactId: Id<"artifacts">,
  current: number
) {
  const row = await find(ctx, kind, profileId, artifactId)
  return row ? Math.min(row.at, current) : current
}
