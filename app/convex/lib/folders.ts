import type { Doc, Id } from "../_generated/dataModel"
import type { MutationCtx, QueryCtx } from "../_generated/server"
import { fail } from "./auth"

// Shared rules for folders and saves. Folders are private: every id that arrives from the
// client is normalised and checked against the caller before it is used.

export const FOLDER_NAME_MAX = 40
export const FOLDERS_MAX = 50
export const DEFAULT_FOLDER_NAME = "Saved"

/** The caller's own folder, or NOT_FOUND (never reveals someone else's folder exists). */
export async function requireOwnFolder(
  ctx: QueryCtx | MutationCtx,
  ownerId: Id<"profiles">,
  rawId: string
): Promise<Doc<"folders">> {
  const id = ctx.db.normalizeId("folders", rawId)
  const folder = id ? await ctx.db.get(id) : null
  if (!folder || folder.ownerId !== ownerId)
    fail("NOT_FOUND", "That folder no longer exists.")
  return folder
}

export async function findDefaultFolder(
  ctx: QueryCtx | MutationCtx,
  ownerId: Id<"profiles">
) {
  return await ctx.db
    .query("folders")
    .withIndex("by_ownerId_and_isDefault", (q) =>
      q.eq("ownerId", ownerId).eq("isDefault", true)
    )
    .first()
}

/** Everyone has one "Saved" folder; created lazily the first time it's needed. */
export async function ensureDefaultFolder(
  ctx: MutationCtx,
  ownerId: Id<"profiles">
): Promise<Doc<"folders">> {
  const existing = await findDefaultFolder(ctx, ownerId)
  if (existing) return existing
  const id = await ctx.db.insert("folders", {
    ownerId,
    name: DEFAULT_FOLDER_NAME,
    color: "white",
    isDefault: true,
    updatedAt: Date.now(),
  })
  return (await ctx.db.get(id))!
}

export async function listOwnFolders(
  ctx: QueryCtx | MutationCtx,
  ownerId: Id<"profiles">
) {
  return await ctx.db
    .query("folders")
    .withIndex("by_ownerId_and_updatedAt", (q) => q.eq("ownerId", ownerId))
    .order("desc")
    .take(FOLDERS_MAX + 1)
}

/** Trimmed, non-empty, not too long, and not clashing with another of the owner's folders. */
export async function cleanFolderName(
  ctx: QueryCtx | MutationCtx,
  ownerId: Id<"profiles">,
  raw: string,
  exceptId?: Id<"folders">
) {
  const name = raw.trim().replace(/\s+/g, " ")
  if (!name) fail("INVALID", "Give the folder a name.")
  if (name.length > FOLDER_NAME_MAX)
    fail("INVALID", `Keep folder names to ${FOLDER_NAME_MAX} characters or fewer.`)
  const lower = name.toLowerCase()
  const clash = (await listOwnFolders(ctx, ownerId)).some(
    (f) => f._id !== exceptId && f.name.toLowerCase() === lower
  )
  if (clash || lower === DEFAULT_FOLDER_NAME.toLowerCase())
    fail("INVALID", `You already have a folder called “${name}”.`)
  return name
}

/** A live artifact from a client-supplied id (only live artifacts can be saved). */
export async function requireSaveableArtifact(ctx: MutationCtx, rawId: string) {
  const id = ctx.db.normalizeId("artifacts", rawId)
  const a = id ? await ctx.db.get(id) : null
  if (!a || a.status === "deleted")
    fail("NOT_FOUND", "That artifact no longer exists.")
  if (a.status !== "live") fail("INVALID", "Only live artifacts can be saved.")
  return a
}
