import { v } from "convex/values"
import type { Doc } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"
import { getActiveMember } from "./auth"

// Who is browsing, for visits and taste: the signed-in, active member ("p:<id>"). The gallery
// is members-only, so there is no anonymous visitor any more. Device ids used to key signed-out
// visitors ("d:<deviceId>"), but anyone can invent a device id, which let a script mint
// unlimited "visitors" and inflate the leaderboards; they're now ignored.

/**
 * Optional device id arg, kept so older clients and call sites keep type-checking. It is
 * ignored: it never identifies a visitor.
 */
export const deviceIdArg = v.optional(v.string())

const DEVICE_ID = /^[A-Za-z0-9_-]{16,64}$/

export const isDeviceId = (s: string | undefined): s is string =>
  typeof s === "string" && DEVICE_ID.test(s)

export const profileKey = (id: Doc<"profiles">["_id"]) => `p:${id}`
export const deviceKey = (deviceId: string) => `d:${deviceId}`

/** True for a member's visitor key; false for a legacy anonymous device key. */
export const isMemberKey = (key: string) => key.startsWith("p:")

export type Visitor = { key: string; viewer: Doc<"profiles"> }

/** The signed-in active member as a visitor, or null for anyone else. */
export async function getVisitor(
  ctx: QueryCtx | MutationCtx,
  // Accepted for call-site compatibility, deliberately ignored (see the note at the top).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  _deviceId?: string
): Promise<Visitor | null> {
  const viewer = await getActiveMember(ctx)
  return viewer ? { key: profileKey(viewer._id), viewer } : null
}

/** Today as a UTC "YYYY-MM-DD" day string. */
export const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
