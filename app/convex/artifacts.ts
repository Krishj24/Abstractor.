import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  action,
  internalAction,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
  type QueryCtx,
} from "./_generated/server"
import { fail, getViewer, requireMember } from "./lib/auth"
import { cover, folderColor } from "./lib/validators"

// Artifacts: one public read shape (`artifactCard`), visibility rules, and the creator's writes.
// Visibility: live → everyone; hidden → its creator and the owner; deleted → nobody.

export const TITLE_MAX = 40
export const PITCH_MAX = 140
const URL_MAX = 2048
const COVER_MAX_BYTES = 5 * 1024 * 1024

const artifactCard = v.object({
  _id: v.id("artifacts"),
  title: v.string(),
  pitch: v.string(),
  url: v.string(),
  cover,
  coverUrl: v.union(v.string(), v.null()),
  embeddable: v.boolean(),
  status: v.union(v.literal("live"), v.literal("hidden")),
  postedAt: v.number(),
  reviewCount: v.number(),
  starSum: v.number(),
  category: v.object({
    _id: v.id("categories"),
    name: v.string(),
    slug: v.string(),
    color: folderColor,
  }),
  creator: v.object({
    _id: v.id("profiles"),
    handle: v.string(),
    name: v.string(),
    hue: v.number(),
    avatarUrl: v.union(v.string(), v.null()),
  }),
})

const isActiveOwner = (p: Doc<"profiles"> | null) =>
  p?.role === "owner" && p.status === "active"

function canSee(a: Doc<"artifacts">, viewer: Doc<"profiles"> | null) {
  if (a.status === "live") return true
  if (a.status === "hidden")
    return viewer?._id === a.creatorId || isActiveOwner(viewer)
  return false
}

/** The public card shape, or null if its creator/category is gone or it's deleted. */
async function toCard(ctx: QueryCtx, a: Doc<"artifacts">) {
  if (a.status === "deleted") return null
  const [category, creator, coverUrl] = await Promise.all([
    ctx.db.get(a.categoryId),
    ctx.db.get(a.creatorId),
    a.coverStorageId ? ctx.storage.getUrl(a.coverStorageId) : null,
  ])
  if (!category || !creator) return null
  return {
    _id: a._id,
    title: a.title,
    pitch: a.pitch,
    url: a.url,
    cover: a.cover,
    coverUrl,
    embeddable: a.embeddable,
    status: a.status,
    postedAt: a.postedAt,
    reviewCount: a.reviewCount,
    starSum: a.starSum,
    category: {
      _id: category._id,
      name: category.name,
      slug: category.slug,
      color: category.color,
    },
    creator: {
      _id: creator._id,
      handle: creator.handle,
      name: creator.name,
      hue: creator.hue,
      avatarUrl: creator.avatarUrl ?? null,
    },
  }
}

/** Public: one artifact (respecting visibility) plus what the viewer may do with it. */
export const get = query({
  args: { id: v.string() },
  returns: v.union(
    v.object({
      artifact: artifactCard,
      canEdit: v.boolean(),
      canDelete: v.boolean(),
    }),
    v.null()
  ),
  handler: async (ctx, { id }) => {
    // Route params are arbitrary strings; a malformed id is simply "not found".
    const artifactId = ctx.db.normalizeId("artifacts", id)
    if (!artifactId) return null
    const a = await ctx.db.get(artifactId)
    if (!a) return null
    const viewer = await getViewer(ctx)
    if (!canSee(a, viewer)) return null
    const card = await toCard(ctx, a)
    if (!card) return null
    const active = viewer?.status === "active"
    const isCreator = active && viewer?._id === a.creatorId
    return {
      artifact: card,
      canEdit: isCreator,
      canDelete: isCreator || isActiveOwner(viewer),
    }
  },
})

/** Public: a creator's artifacts, newest first. Hidden ones only for the creator and the owner. */
export const listByCreator = query({
  args: { handle: v.string() },
  returns: v.array(artifactCard),
  handler: async (ctx, { handle }) => {
    const creator = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!creator) return []
    const viewer = await getViewer(ctx)
    const statuses: ("live" | "hidden")[] =
      viewer?._id === creator._id || isActiveOwner(viewer)
        ? ["live", "hidden"]
        : ["live"]
    const rows = (
      await Promise.all(
        statuses.map((status) =>
          ctx.db
            .query("artifacts")
            .withIndex("by_creatorId_and_status", (q) =>
              q.eq("creatorId", creator._id).eq("status", status)
            )
            .take(200)
        )
      )
    ).flat()
    rows.sort((a, b) => b.postedAt - a.postedAt)
    const cards = await Promise.all(rows.map((a) => toCard(ctx, a)))
    return cards.filter((c) => c !== null)
  },
})

// ─── Writes ────────────────────────────────────────────────────────────────

function cleanUrl(raw: string) {
  const s = raw.trim()
  let u: URL
  try {
    u = new URL(s)
  } catch {
    fail("INVALID", "That link doesn't look like a web address.")
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    fail("INVALID", "The link must start with http:// or https://.")
  if (s.length > URL_MAX) fail("INVALID", "That link is too long.")
  return u.toString()
}

function cleanText(raw: string, label: string, max: number) {
  const s = raw.trim()
  if (!s) fail("INVALID", `Add a ${label}.`)
  if (s.length > max)
    fail("INVALID", `Keep the ${label} to ${max} characters or fewer.`)
  return s
}

function checkCover(c: Doc<"artifacts">["cover"]) {
  if (c.hues.length !== 2 || c.hues.some((h) => !Number.isFinite(h)))
    fail("INVALID", "Invalid cover.")
}

async function checkCategory(ctx: MutationCtx, id: Id<"categories">) {
  if (!(await ctx.db.get(id))) fail("INVALID", "Pick a category.")
}

async function checkUpload(ctx: MutationCtx, id: Id<"_storage">) {
  const file = await ctx.db.system.get(id)
  if (!file) fail("INVALID", "The cover upload didn't finish. Try again.")
  if (!file.contentType?.startsWith("image/"))
    fail("INVALID", "The cover must be an image.")
  if (file.size > COVER_MAX_BYTES)
    fail("INVALID", "Keep the cover image under 5 MB.")
}

/** A member caller plus a not-deleted artifact (callers check who may change it). */
async function requireArtifact(ctx: MutationCtx, id: Id<"artifacts">) {
  const viewer = await requireMember(ctx)
  const a = await ctx.db.get(id)
  if (!a || a.status === "deleted")
    fail("NOT_FOUND", "That artifact no longer exists.")
  return { viewer, a }
}

/** Member: a signed upload URL for a cover image. */
export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    await requireMember(ctx)
    return await ctx.storage.generateUploadUrl()
  },
})

/** Member: post an artifact. It goes live immediately; embeddability is checked in the background. */
export const create = mutation({
  args: {
    url: v.string(),
    title: v.string(),
    pitch: v.string(),
    categoryId: v.id("categories"),
    cover,
    coverStorageId: v.optional(v.id("_storage")),
  },
  returns: v.id("artifacts"),
  handler: async (ctx, args) => {
    const viewer = await requireMember(ctx)
    const url = cleanUrl(args.url)
    const title = cleanText(args.title, "title", TITLE_MAX)
    const pitch = cleanText(args.pitch, "pitch", PITCH_MAX)
    await checkCategory(ctx, args.categoryId)
    checkCover(args.cover)
    if (args.coverStorageId) await checkUpload(ctx, args.coverStorageId)

    const now = Date.now()
    const id = await ctx.db.insert("artifacts", {
      creatorId: viewer._id,
      url,
      title,
      pitch,
      categoryId: args.categoryId,
      coverStorageId: args.coverStorageId,
      cover: args.cover,
      // "Open ↗" until the check says it can be framed: always works, never a blank frame.
      embeddable: false,
      status: "live",
      autoHidden: false,
      postedAt: now,
      updatedAt: now,
      reviewCount: 0,
      starSum: 0,
      openReportCount: 0,
    })
    await ctx.scheduler.runAfter(0, internal.artifacts.checkEmbeddable, {
      id,
      url,
    })
    return id
  },
})

/** Creator only: edit. `coverStorageId: null` drops the upload (back to the generated cover). */
export const update = mutation({
  args: {
    id: v.id("artifacts"),
    url: v.string(),
    title: v.string(),
    pitch: v.string(),
    categoryId: v.id("categories"),
    cover,
    coverStorageId: v.optional(v.union(v.id("_storage"), v.null())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { viewer, a } = await requireArtifact(ctx, args.id)
    if (a.creatorId !== viewer._id)
      fail("FORBIDDEN", "Only its creator can edit this artifact.")
    const url = cleanUrl(args.url)
    const title = cleanText(args.title, "title", TITLE_MAX)
    const pitch = cleanText(args.pitch, "pitch", PITCH_MAX)
    await checkCategory(ctx, args.categoryId)
    checkCover(args.cover)

    const patch: Partial<Doc<"artifacts">> = {
      url,
      title,
      pitch,
      categoryId: args.categoryId,
      cover: args.cover,
      updatedAt: Date.now(),
    }
    if (
      args.coverStorageId !== undefined &&
      args.coverStorageId !== (a.coverStorageId ?? null)
    ) {
      if (args.coverStorageId) await checkUpload(ctx, args.coverStorageId)
      if (a.coverStorageId) await ctx.storage.delete(a.coverStorageId)
      patch.coverStorageId = args.coverStorageId ?? undefined
    }
    const urlChanged = url !== a.url
    if (urlChanged) patch.embeddable = false
    await ctx.db.patch(a._id, patch)
    if (urlChanged)
      await ctx.scheduler.runAfter(0, internal.artifacts.checkEmbeddable, {
        id: a._id,
        url,
      })
    return null
  },
})

/** Creator or owner: delete (soft). It leaves every board, and its reviews go with it. */
export const remove = mutation({
  args: { id: v.id("artifacts") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const { viewer, a } = await requireArtifact(ctx, id)
    if (a.creatorId !== viewer._id && viewer.role !== "owner")
      fail("FORBIDDEN", "Only its creator can delete this artifact.")
    if (a.coverStorageId) await ctx.storage.delete(a.coverStorageId)
    const now = Date.now()
    await ctx.db.patch(a._id, {
      status: "deleted",
      deletedAt: now,
      updatedAt: now,
      coverStorageId: undefined,
      reviewCount: 0,
      starSum: 0,
    })
    await ctx.scheduler.runAfter(0, internal.artifacts.deleteReviews, {
      artifactId: a._id,
    })
    return null
  },
})

/** Deletes a deleted artifact's reviews in batches. */
export const deleteReviews = internalMutation({
  args: { artifactId: v.id("artifacts") },
  returns: v.null(),
  handler: async (ctx, { artifactId }) => {
    const batch = await ctx.db
      .query("reviews")
      .withIndex("by_artifactId_and_updatedAt", (q) =>
        q.eq("artifactId", artifactId)
      )
      .take(200)
    await Promise.all(batch.map((r) => ctx.db.delete(r._id)))
    if (batch.length === 200)
      await ctx.scheduler.runAfter(0, internal.artifacts.deleteReviews, {
        artifactId,
      })
    return null
  },
})

// ─── Embeddability ─────────────────────────────────────────────────────────

/** Could a page on another origin frame a response with these headers? */
function framingAllowed(headers: Headers): boolean {
  // CSP frame-ancestors wins over X-Frame-Options when present (as in browsers).
  const csp = headers.get("content-security-policy")
  if (csp) {
    const ancestors = csp
      .split(",") // several policies may be joined with commas
      .flatMap((policy) => policy.split(";"))
      .map((d) => d.trim().toLowerCase().split(/\s+/))
      .filter((d) => d[0] === "frame-ancestors")
    if (ancestors.length > 0)
      return ancestors.every((d) =>
        d.slice(1).some((src) => src === "*" || src === "https:")
      )
  }
  const xfo = headers.get("x-frame-options")?.toLowerCase() ?? ""
  return !(xfo.includes("deny") || xfo.includes("sameorigin"))
}

/** true/false from the site's headers; null if the site couldn't be reached. */
async function probeEmbeddable(url: string): Promise<boolean | null> {
  for (const method of ["HEAD", "GET"] as const) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 5000)
    try {
      const res = await fetch(url, {
        method,
        redirect: "follow",
        signal: ctrl.signal,
        headers: { "user-agent": "AbstractorEmbedCheck/1.0" },
      })
      void res.body?.cancel().catch(() => {})
      // Some servers refuse HEAD; fall back to GET for those.
      if (method === "HEAD" && !res.ok) continue
      return framingAllowed(res.headers)
    } catch {
      // timeout / network error: try the next method
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}

/** Background: decide frame vs "Open ↗". Unreachable sites stay "Open ↗". */
export const checkEmbeddable = internalAction({
  args: { id: v.id("artifacts"), url: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, url }) => {
    const ok = await probeEmbeddable(url)
    await ctx.runMutation(internal.artifacts.setEmbeddable, {
      id,
      url,
      embeddable: ok === true,
    })
    return null
  },
})

/** Only applies if the URL hasn't changed since the check started. */
export const setEmbeddable = internalMutation({
  args: { id: v.id("artifacts"), url: v.string(), embeddable: v.boolean() },
  returns: v.null(),
  handler: async (ctx, { id, url, embeddable }) => {
    const a = await ctx.db.get(id)
    if (!a || a.url !== url || a.embeddable === embeddable) return null
    await ctx.db.patch(id, { embeddable })
    return null
  },
})

/** Signed-in: a preview of the check for the submit form. Saving runs the real one. */
export const previewEmbeddable = action({
  args: { url: v.string() },
  returns: v.union(v.boolean(), v.null()),
  handler: async (ctx, { url }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) fail("UNAUTHENTICATED", "Sign in to do that.")
    let u: URL
    try {
      u = new URL(url.trim())
    } catch {
      return null
    }
    if (u.protocol !== "http:" && u.protocol !== "https:") return null
    return await probeEmbeddable(u.toString())
  },
})
