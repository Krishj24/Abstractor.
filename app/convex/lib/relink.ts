import type { UserIdentity } from "convex/server"
import type { Doc } from "../_generated/dataModel"
import { env, type MutationCtx } from "../_generated/server"
import { fail } from "./auth"

// Moving to another WorkOS environment gives every person a new user id and token issuer, so
// their profile no longer matches. While LEGACY_WORKOS_CLIENT_ID names the old environment,
// a first sign-in with the same verified email takes the old profile over.

/** True if this tokenIdentifier ("issuer|subject") was issued for that WorkOS client. */
const issuedFor = (tokenIdentifier: string, clientId: string) =>
  tokenIdentifier.split("|")[0].endsWith(`/${clientId}`)

/**
 * For a caller with no profile: move their old-environment profile to this identity and
 * return it, or null if there is none. `email` must be lowercased.
 */
export async function claimLegacyProfile(
  ctx: MutationCtx,
  identity: UserIdentity,
  email: string | null,
  emailVerified: boolean
): Promise<Doc<"profiles"> | null> {
  const legacy = env.LEGACY_WORKOS_CLIENT_ID?.trim()
  if (!legacy || legacy === env.WORKOS_CLIENT_ID || !email) return null

  const matches = (
    await ctx.db
      .query("profiles")
      .withIndex("by_email", (q) => q.eq("email", email))
      .take(10)
  ).filter((p) => issuedFor(p.tokenIdentifier, legacy))
  if (matches.length === 0) return null
  // An unverified address proves nothing, and a second empty profile would be worse.
  if (!emailVerified)
    fail("INVALID", "Verify your email, then sign in again to get your profile back.")
  if (matches.length > 1)
    fail("INVALID", "More than one profile uses this email. Get in touch and we'll sort it out.")

  const [old] = matches
  await ctx.db.patch(old._id, {
    tokenIdentifier: identity.tokenIdentifier,
    workosId: identity.subject,
    legacyTokenIdentifier: old.tokenIdentifier,
    legacyWorkosId: old.workosId,
  })
  return await ctx.db.get(old._id)
}
