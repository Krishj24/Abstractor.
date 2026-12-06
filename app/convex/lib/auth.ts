import { ConvexError } from "convex/values"
import type { Doc } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"

// Every Convex function that reads "who is calling" goes through these.
// Errors are ConvexError({ code, message }) so the client can show `message` as-is.

type Ctx = QueryCtx | MutationCtx

export type ErrorCode =
  | "UNAUTHENTICATED"
  | "NO_PROFILE"
  | "BANNED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID"

export function fail(code: ErrorCode, message: string): never {
  throw new ConvexError({ code, message })
}

/** The signed-in person's profile, or null when signed out / not yet provisioned. */
export async function getViewer(ctx: Ctx): Promise<Doc<"profiles"> | null> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) return null
  return await ctx.db
    .query("profiles")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier)
    )
    .unique()
}

/**
 * The caller if they're a signed-in, active (not banned) member, else null.
 * The gallery is members-only: every read that returns gallery content starts with this and
 * returns nothing (empty / null) for anyone else, so the data isn't reachable by calling
 * Convex directly, whatever the UI does.
 */
export async function getActiveMember(ctx: Ctx): Promise<Doc<"profiles"> | null> {
  const viewer = await getViewer(ctx)
  return viewer && viewer.status === "active" ? viewer : null
}

/** Signed in, provisioned and not banned. Use at the top of every write. */
export async function requireMember(ctx: Ctx): Promise<Doc<"profiles">> {
  const identity = await ctx.auth.getUserIdentity()
  if (!identity) fail("UNAUTHENTICATED", "Sign in to do that.")
  const viewer = await ctx.db
    .query("profiles")
    .withIndex("by_tokenIdentifier", (q) =>
      q.eq("tokenIdentifier", identity.tokenIdentifier)
    )
    .unique()
  if (!viewer)
    fail(
      "NO_PROFILE",
      "Your account is still being set up. Try again in a moment."
    )
  if (viewer.status === "banned")
    fail("BANNED", "Your account has been suspended.")
  return viewer
}

/** An active owner. Use for every admin read and write. */
export async function requireOwner(ctx: Ctx): Promise<Doc<"profiles">> {
  const viewer = await requireMember(ctx)
  if (viewer.role !== "owner") fail("FORBIDDEN", "You don't have access to do that.")
  return viewer
}
