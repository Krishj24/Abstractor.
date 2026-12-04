import { v } from "convex/values"
import type { Doc } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"
import { getViewer } from "./auth"

// Who is browsing, for visits and taste: the signed-in profile ("p:<id>") if there is one
// (any deviceId sent is then ignored), else the signed-out device ("d:<deviceId>").

/** Optional device id arg for public functions that read or write taste/visits. */
export const deviceIdArg = v.optional(v.string())

const DEVICE_ID = /^[A-Za-z0-9_-]{16,64}$/

export const isDeviceId = (s: string | undefined): s is string =>
  typeof s === "string" && DEVICE_ID.test(s)

export const profileKey = (id: Doc<"profiles">["_id"]) => `p:${id}`
export const deviceKey = (deviceId: string) => `d:${deviceId}`

export type Visitor = { key: string; viewer: Doc<"profiles"> | null }

/** The visitor key, or null when signed out without a valid device id. */
export async function getVisitor(
  ctx: QueryCtx | MutationCtx,
  deviceId: string | undefined
): Promise<Visitor | null> {
  const viewer = await getViewer(ctx)
  if (viewer) return { key: profileKey(viewer._id), viewer }
  if (isDeviceId(deviceId)) return { key: deviceKey(deviceId), viewer: null }
  return null
}

/** Today as a UTC "YYYY-MM-DD" day string. */
export const utcDay = (ms: number) => new Date(ms).toISOString().slice(0, 10)
