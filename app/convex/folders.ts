import { v } from "convex/values"
import type { Doc, Id } from "./_generated/dataModel"
import { mutation, query, type QueryCtx } from "./_generated/server"
import { artifactCard, canSee, toCard } from "./artifacts"
import { fail, getViewer, requireMember } from "./lib/auth"
import { keepFirstDate } from "./lib/firstDates"
import {
  FOLDERS_MAX,
  cleanFolderName,
  ensureDefaultFolder,
  listOwnFolders,
  requireOwnFolder,
} from "./lib/folders"
import { folderColor } from "./lib/validators"

// "My folders": private to their owner. Every function here works only on the caller's own
// folders; reads return null/[] when signed out, writes need an active (not banned) member.

/** How many saves per folder `mine` looks at (keeps the read bounded). */
const MINE_SCAN = 100
/** How many saves `get` shows for one folder. */
const FOLDER_PAGE = 500
const COVERS = 3

const folderSummary = v.object({
  _id: v.id("folders"),
  name: v.string(),
  color: folderColor,
  isDefault: v.boolean(),
  updatedAt: v.number(),
  count: v.number(),
  covers: v.array(artifactCard),
  artifactIds: v.array(v.id("artifacts")),
})

/** A folder's saves (newest first) whose artifacts the viewer can still see. */
async function visibleSaves(
  ctx: QueryCtx,
  folderId: Id<"folders">,
  viewer: Doc<"profiles">,
  limit: number
) {
  const saves = await ctx.db
    .query("saves")
    .withIndex("by_folderId_and_savedAt", (q) => q.eq("folderId", folderId))
    .order("desc")
    .take(limit)
  const artifacts = await Promise.all(saves.map((s) => ctx.db.get(s.artifactId)))
  return artifacts.filter(
    (a): a is Doc<"artifacts"> => a !== null && canSee(a, viewer)
  )
}

/** Signed-in: my folders ("Saved" first, then most recently changed), with counts and covers. */
export const mine = query({
  args: {},
  returns: v.union(v.array(folderSummary), v.null()),
  handler: async (ctx) => {
    const viewer = await getViewer(ctx)
    if (!viewer) return null
    const folders = (await listOwnFolders(ctx, viewer._id)).slice(0, FOLDERS_MAX)
    folders.sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
    return await Promise.all(
      folders.map(async (f) => {
        const items = await visibleSaves(ctx, f._id, viewer, MINE_SCAN)
        const covers = await Promise.all(
          items.slice(0, COVERS).map((a) => toCard(ctx, a))
        )
        return {
          _id: f._id,
          name: f.name,
          color: f.color,
          isDefault: f.isDefault,
          updatedAt: f.updatedAt,
          count: items.length,
          covers: covers.filter((c) => c !== null),
          artifactIds: items.map((a) => a._id),
        }
      })
    )
  },
})

/** Signed-in: one of my folders and its saved artifacts (newest save first). Null if not mine. */
export const get = query({
  args: { id: v.string() },
  returns: v.union(
    v.object({
      folder: v.object({
        _id: v.id("folders"),
        name: v.string(),
        color: folderColor,
        isDefault: v.boolean(),
        updatedAt: v.number(),
      }),
      artifacts: v.array(artifactCard),
    }),
    v.null()
  ),
  handler: async (ctx, { id }) => {
    const viewer = await getViewer(ctx)
    if (!viewer) return null
    const folderId = ctx.db.normalizeId("folders", id)
    const f = folderId ? await ctx.db.get(folderId) : null
    if (!f || f.ownerId !== viewer._id) return null
    const items = await visibleSaves(ctx, f._id, viewer, FOLDER_PAGE)
    const cards = await Promise.all(items.map((a) => toCard(ctx, a)))
    return {
      folder: {
        _id: f._id,
        name: f.name,
        color: f.color,
        isDefault: f.isDefault,
        updatedAt: f.updatedAt,
      },
      artifacts: cards.filter((c) => c !== null),
    }
  },
})

/** Member: make a new folder. */
export const create = mutation({
  args: { name: v.string(), color: folderColor },
  returns: v.id("folders"),
  handler: async (ctx, { name, color }) => {
    const viewer = await requireMember(ctx)
    await ensureDefaultFolder(ctx, viewer._id)
    const clean = await cleanFolderName(ctx, viewer._id, name)
    if ((await listOwnFolders(ctx, viewer._id)).length >= FOLDERS_MAX)
      fail("INVALID", `You can have up to ${FOLDERS_MAX} folders.`)
    return await ctx.db.insert("folders", {
      ownerId: viewer._id,
      name: clean,
      color,
      isDefault: false,
      updatedAt: Date.now(),
    })
  },
})

/** Member, own folder: rename. "Saved" can't be renamed. */
export const rename = mutation({
  args: { id: v.string(), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, name }) => {
    const viewer = await requireMember(ctx)
    const f = await requireOwnFolder(ctx, viewer._id, id)
    if (f.isDefault) fail("INVALID", "“Saved” can't be renamed.")
    const clean = await cleanFolderName(ctx, viewer._id, name, f._id)
    if (clean !== f.name)
      await ctx.db.patch(f._id, { name: clean, updatedAt: Date.now() })
    return null
  },
})

/** Member, own folder: change its colour (allowed for "Saved" too). */
export const recolor = mutation({
  args: { id: v.string(), color: folderColor },
  returns: v.null(),
  handler: async (ctx, { id, color }) => {
    const viewer = await requireMember(ctx)
    const f = await requireOwnFolder(ctx, viewer._id, id)
    if (color !== f.color) await ctx.db.patch(f._id, { color })
    return null
  },
})

/** Member, own folder: delete. "Saved" can't be deleted; anything saved only here moves to "Saved". */
export const remove = mutation({
  args: { id: v.string() },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const viewer = await requireMember(ctx)
    const f = await requireOwnFolder(ctx, viewer._id, id)
    if (f.isDefault) fail("INVALID", "“Saved” can't be deleted.")
    const saved = await ensureDefaultFolder(ctx, viewer._id)
    const saves = await ctx.db
      .query("saves")
      .withIndex("by_folderId_and_savedAt", (q) => q.eq("folderId", f._id))
      .collect()
    let moved = 0
    for (const s of saves) {
      const elsewhere = await ctx.db
        .query("saves")
        .withIndex("by_ownerId_and_artifactId", (q) =>
          q.eq("ownerId", viewer._id).eq("artifactId", s.artifactId)
        )
        .take(2)
      if (elsewhere.some((o) => o.folderId !== f._id)) {
        await keepFirstDate(ctx, "save", viewer._id, s.artifactId, s.savedAt)
        await ctx.db.delete(s._id)
      } else {
        // Keep savedAt: moving folders isn't a new save.
        await ctx.db.patch(s._id, { folderId: saved._id })
        moved++
      }
    }
    if (moved > 0) await ctx.db.patch(saved._id, { updatedAt: Date.now() })
    await ctx.db.delete(f._id)
    return null
  },
})
