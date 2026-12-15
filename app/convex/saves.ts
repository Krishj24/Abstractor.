import { v } from "convex/values"
import type { Id } from "./_generated/dataModel"
import { mutation, query, type MutationCtx } from "./_generated/server"
import { fail, getViewer, requireMember } from "./lib/auth"
import { keepFirstDate } from "./lib/firstDates"
import {
  FOLDERS_MAX,
  cleanFolderName,
  ensureDefaultFolder,
  listOwnFolders,
  requireOwnFolder,
  requireSaveableArtifact,
} from "./lib/folders"
import { folderColor } from "./lib/validators"

// Saves: an artifact in one or more of the caller's own folders (one row per folder).
// Scoring (Phase 5) counts a save like a return visit once per (ownerId, artifactId),
// using the first day it was saved (lib/firstDates.ts), and ignores saves by the artifact's own creator.

/** How many saved artifacts `mine` reports (bookmark fill state across the gallery). */
const MINE_MAX = 2000

/** Signed-in: which of my folders hold this artifact. [] when signed out or unknown id. */
export const forArtifact = query({
  args: { artifactId: v.string() },
  returns: v.array(v.id("folders")),
  handler: async (ctx, { artifactId }) => {
    const viewer = await getViewer(ctx)
    const id = ctx.db.normalizeId("artifacts", artifactId)
    if (!viewer || !id) return []
    const saves = await ctx.db
      .query("saves")
      .withIndex("by_ownerId_and_artifactId", (q) =>
        q.eq("ownerId", viewer._id).eq("artifactId", id)
      )
      .take(FOLDERS_MAX)
    return saves.map((s) => s.folderId)
  },
})

/** Signed-in: every artifact I've saved and in how many folders (one subscription for all cards). */
export const mine = query({
  args: {},
  returns: v.array(
    v.object({ artifactId: v.id("artifacts"), folderCount: v.number() })
  ),
  handler: async (ctx) => {
    const viewer = await getViewer(ctx)
    if (!viewer) return []
    const saves = await ctx.db
      .query("saves")
      .withIndex("by_ownerId_and_artifactId", (q) => q.eq("ownerId", viewer._id))
      .take(MINE_MAX)
    const counts = new Map<Id<"artifacts">, number>()
    for (const s of saves) counts.set(s.artifactId, (counts.get(s.artifactId) ?? 0) + 1)
    return [...counts].map(([artifactId, folderCount]) => ({ artifactId, folderCount }))
  },
})

async function insertSave(
  ctx: MutationCtx,
  ownerId: Id<"profiles">,
  folderId: Id<"folders">,
  artifactId: Id<"artifacts">,
  now: number
) {
  await ctx.db.insert("saves", { folderId, artifactId, ownerId, savedAt: now })
  await ctx.db.patch(folderId, { updatedAt: now })
}

/**
 * Member: put an artifact in exactly these of my folders (tick/untick).
 * An empty list on an unsaved artifact saves it to "Saved"; on a saved one it unsaves it.
 * Adding needs a live artifact; removing always works.
 */
export const setFolders = mutation({
  args: { artifactId: v.string(), folderIds: v.array(v.string()) },
  returns: v.array(v.id("folders")),
  handler: async (ctx, args) => {
    const viewer = await requireMember(ctx)
    if (args.folderIds.length > FOLDERS_MAX) fail("INVALID", "Too many folders.")
    const artifactId = ctx.db.normalizeId("artifacts", args.artifactId)
    if (!artifactId) fail("NOT_FOUND", "That artifact no longer exists.")

    const current = await ctx.db
      .query("saves")
      .withIndex("by_ownerId_and_artifactId", (q) =>
        q.eq("ownerId", viewer._id).eq("artifactId", artifactId)
      )
      .take(FOLDERS_MAX + 1)

    // Every folder id comes from the client: check each is the caller's own.
    const wanted = new Set<Id<"folders">>()
    for (const raw of args.folderIds) {
      const f = await requireOwnFolder(ctx, viewer._id, raw)
      wanted.add(f._id)
    }
    if (wanted.size === 0 && current.length === 0)
      wanted.add((await ensureDefaultFolder(ctx, viewer._id))._id)

    const have = new Set(current.map((s) => s.folderId))
    const toAdd = [...wanted].filter((id) => !have.has(id))
    if (toAdd.length > 0) await requireSaveableArtifact(ctx, artifactId)

    const now = Date.now()
    for (const s of current) {
      if (!wanted.has(s.folderId)) {
        await keepFirstDate(ctx, "save", viewer._id, artifactId, s.savedAt)
        await ctx.db.delete(s._id)
        await ctx.db.patch(s.folderId, { updatedAt: now })
      }
    }
    for (const folderId of toAdd)
      await insertSave(ctx, viewer._id, folderId, artifactId, now)
    return [...wanted]
  },
})

/** Member: make a new folder and save the artifact into it (keeps its other folders). */
export const createFolderAndSave = mutation({
  args: { artifactId: v.string(), name: v.string(), color: folderColor },
  returns: v.id("folders"),
  handler: async (ctx, { artifactId, name, color }) => {
    const viewer = await requireMember(ctx)
    const a = await requireSaveableArtifact(ctx, artifactId)
    await ensureDefaultFolder(ctx, viewer._id)
    const clean = await cleanFolderName(ctx, viewer._id, name)
    if ((await listOwnFolders(ctx, viewer._id)).length >= FOLDERS_MAX)
      fail("INVALID", `You can have up to ${FOLDERS_MAX} folders.`)
    const now = Date.now()
    const folderId = await ctx.db.insert("folders", {
      ownerId: viewer._id,
      name: clean,
      color,
      isDefault: false,
      updatedAt: now,
    })
    await insertSave(ctx, viewer._id, folderId, a._id, now)
    return folderId
  },
})
