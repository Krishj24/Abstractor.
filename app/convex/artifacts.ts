import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc, Id } from "./_generated/dataModel"
import {
  action,
  env,
  internalAction,
  internalMutation,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server"
import { fail, getActiveMember, requireMember } from "./lib/auth"
import { artifactCard, toCard, toCards } from "./lib/cards"
// Re-exported for modules that import the card builder from here (folders, saves).
export { artifactCard, toCard }
import { cover } from "./lib/validators"

// Artifacts: one public read shape (`artifactCard`), visibility rules, and the creator's writes.
// Visibility: live → anyone, signed in or not; hidden → its creator and the owner; deleted → nobody.

export const TITLE_MAX = 40
export const PITCH_MAX = 140
export const TRY_NOTE_MAX = 200
const URL_MAX = 2048

const launchMode = v.union(v.literal("embed"), v.literal("tab"))

/** Optional "try this first" text: blank means none. */
function cleanTryNote(raw: string | undefined) {
  const s = raw?.trim() ?? ""
  if (s.length > TRY_NOTE_MAX)
    fail("INVALID", `Keep the note to ${TRY_NOTE_MAX} characters or fewer.`)
  return s || undefined
}
const COVER_MAX_BYTES = 5 * 1024 * 1024

// Limits on members (not the owner), so one account can't flood the gallery or the storage.
const POSTS_PER_HOUR = 10
const POSTS_PER_DAY = 20
/** A post uses two (cover and thumbnail). */
const UPLOADS_PER_HOUR = 30
const HOUR_MS = 60 * 60 * 1000

export const isActiveOwner = (p: Doc<"profiles"> | null) =>
  p?.role === "owner" && p.status === "active"

export function canSee(a: Doc<"artifacts">, viewer: Doc<"profiles"> | null) {
  if (a.status === "live") return true
  if (a.status === "hidden")
    return viewer?._id === a.creatorId || isActiveOwner(viewer)
  return false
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
    const viewer = await getActiveMember(ctx)
    if (!canSee(a, viewer)) return null
    const card = await toCard(ctx, a)
    if (!card) return null
    const isCreator = viewer !== null && viewer._id === a.creatorId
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
    const viewer = await getActiveMember(ctx)
    const creator = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!creator) return []
    const statuses: ("live" | "hidden")[] =
      (viewer !== null && viewer._id === creator._id) || isActiveOwner(viewer)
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
    return await toCards(ctx, rows)
  },
})

// ─── Writes ────────────────────────────────────────────────────────────────

export function cleanUrl(raw: string) {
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

export function cleanText(raw: string, label: string, max: number) {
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

export async function checkUpload(
  ctx: MutationCtx,
  id: Id<"_storage">,
  maxBytes = COVER_MAX_BYTES
) {
  const file = await ctx.db.system.get(id)
  if (!file) fail("INVALID", "The cover upload didn't finish. Try again.")
  if (!file.contentType?.startsWith("image/"))
    fail("INVALID", "The cover must be an image.")
  if (file.size > maxBytes)
    fail("INVALID", "That cover image is too big.")
}

/** The ring thumbnail is a couple hundred px; anything near this size isn't one. */
export const THUMB_MAX_BYTES = 512 * 1024

/** A member caller plus a not-deleted artifact (callers check who may change it). */
async function requireArtifact(ctx: MutationCtx, id: Id<"artifacts">) {
  const viewer = await requireMember(ctx)
  const a = await ctx.db.get(id)
  if (!a || a.status === "deleted")
    fail("NOT_FOUND", "That artifact no longer exists.")
  return { viewer, a }
}

/** Deleted posts count too, or deleting and reposting would get round the limit. */
async function checkPostLimit(ctx: MutationCtx, creator: Doc<"profiles">) {
  if (isActiveOwner(creator)) return
  const now = Date.now()
  const times: number[] = []
  for (const status of ["live", "hidden", "deleted"] as const) {
    const rows = await ctx.db
      .query("artifacts")
      .withIndex("by_creatorId_and_status", (q) =>
        q.eq("creatorId", creator._id).eq("status", status)
      )
      .order("desc")
      .take(POSTS_PER_DAY)
    times.push(...rows.map((a) => a._creationTime))
  }
  const within = (ms: number) => times.filter((t) => now - t < ms).length
  if (within(24 * HOUR_MS) >= POSTS_PER_DAY)
    fail("INVALID", "Okay, show-off. More tomorrow.")
  if (within(HOUR_MS) >= POSTS_PER_HOUR)
    fail("INVALID", "You've posted a lot in the last hour. Try again a bit later.")
}

/** Member: a signed upload URL for a cover image. */
export const generateUploadUrl = mutation({
  args: {},
  returns: v.string(),
  handler: async (ctx) => {
    const viewer = await requireMember(ctx)
    if (!isActiveOwner(viewer)) {
      const grants = await ctx.db
        .query("uploadGrants")
        .withIndex("by_profileId", (q) => q.eq("profileId", viewer._id))
        .take(UPLOADS_PER_HOUR * 2)
      const now = Date.now()
      let recent = 0
      for (const g of grants) {
        if (now - g._creationTime < HOUR_MS) recent++
        else await ctx.db.delete(g._id)
      }
      if (recent >= UPLOADS_PER_HOUR)
        fail("INVALID", "That's a lot of uploads. Try again in an hour.")
      await ctx.db.insert("uploadGrants", { profileId: viewer._id })
    }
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
    thumbStorageId: v.optional(v.id("_storage")),
    launchMode: v.optional(launchMode),
    tryNote: v.optional(v.string()),
  },
  returns: v.id("artifacts"),
  handler: async (ctx, args) => {
    const viewer = await requireMember(ctx)
    await checkPostLimit(ctx, viewer)
    const url = cleanUrl(args.url)
    const title = cleanText(args.title, "title", TITLE_MAX)
    const pitch = cleanText(args.pitch, "pitch", PITCH_MAX)
    await checkCategory(ctx, args.categoryId)
    checkCover(args.cover)
    if (args.coverStorageId) await checkUpload(ctx, args.coverStorageId)
    if (args.thumbStorageId)
      await checkUpload(ctx, args.thumbStorageId, THUMB_MAX_BYTES)

    const now = Date.now()
    const id = await ctx.db.insert("artifacts", {
      creatorId: viewer._id,
      url,
      title,
      pitch,
      categoryId: args.categoryId,
      coverStorageId: args.coverStorageId,
      thumbStorageId: args.coverStorageId ? args.thumbStorageId : undefined,
      cover: args.cover,
      // "Open ↗" until the check says it can be framed: always works, never a blank frame.
      embeddable: false,
      launchMode: args.launchMode,
      tryNote: cleanTryNote(args.tryNote),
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
    /** Goes with `coverStorageId`: only read when the cover changes. */
    thumbStorageId: v.optional(v.id("_storage")),
    launchMode: v.optional(launchMode),
    tryNote: v.optional(v.string()),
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
      launchMode: args.launchMode,
      tryNote: cleanTryNote(args.tryNote),
      updatedAt: Date.now(),
    }
    if (
      args.coverStorageId !== undefined &&
      args.coverStorageId !== (a.coverStorageId ?? null)
    ) {
      if (args.coverStorageId) await checkUpload(ctx, args.coverStorageId)
      if (args.coverStorageId && args.thumbStorageId)
        await checkUpload(ctx, args.thumbStorageId, THUMB_MAX_BYTES)
      if (a.coverStorageId) await ctx.storage.delete(a.coverStorageId)
      if (a.thumbStorageId) await ctx.storage.delete(a.thumbStorageId)
      patch.coverStorageId = args.coverStorageId ?? undefined
      patch.thumbStorageId = args.coverStorageId
        ? args.thumbStorageId
        : undefined
    }
    const urlChanged = url !== a.url
    if (urlChanged) {
      patch.embeddable = false
      patch.blockReason = undefined
    }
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
    if (a.thumbStorageId) await ctx.storage.delete(a.thumbStorageId)
    const now = Date.now()
    await ctx.db.patch(a._id, {
      status: "deleted",
      deletedAt: now,
      updatedAt: now,
      coverStorageId: undefined,
      thumbStorageId: undefined,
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

export type BlockReason = "xfo" | "csp" | "unreachable"
export type SiteHost = "vercel" | "netlify" | "cloudflare" | "github" | "other"
export type Probe = {
  embeddable: boolean
  /** Why not, when `embeddable` is false. */
  reason: BlockReason | null
  /** Where the site seems to be hosted (from its response headers), for the fix guide. */
  host: SiteHost
}

/** Abstrctor's own origin: a site that names it in `frame-ancestors` has opted in. */
const ownOrigin = () =>
  new URL(env.SITE_URL ?? "https://abstrctor.com").origin.toLowerCase()

/** Does one `frame-ancestors` source list let Abstrctor frame the page? */
function ancestorsAllow(sources: string[], origin: string) {
  const host = new URL(origin).host
  return sources.some(
    (s) =>
      s === "*" ||
      s === "https:" ||
      s === origin ||
      s === host ||
      // https://*.example.com or *.example.com
      (s.includes("*.") && host.endsWith(s.slice(s.indexOf("*.") + 1)))
  )
}

/** Could Abstrctor frame a response with these headers? If not, which header says no. */
function framingVerdict(headers: Headers): { ok: true } | { ok: false; reason: BlockReason } {
  const origin = ownOrigin()
  // CSP frame-ancestors wins over X-Frame-Options when present (as in browsers).
  const csp = headers.get("content-security-policy")
  if (csp) {
    const ancestors = csp
      .split(",") // several policies may be joined with commas
      .flatMap((policy) => policy.split(";"))
      .map((d) => d.trim().toLowerCase().split(/\s+/))
      .filter((d) => d[0] === "frame-ancestors")
    if (ancestors.length > 0)
      return ancestors.every((d) => ancestorsAllow(d.slice(1), origin))
        ? { ok: true }
        : { ok: false, reason: "csp" }
  }
  const xfo = headers.get("x-frame-options")?.toLowerCase() ?? ""
  return xfo.includes("deny") || xfo.includes("sameorigin")
    ? { ok: false, reason: "xfo" }
    : { ok: true }
}

function hostOf(headers: Headers): SiteHost {
  const server = headers.get("server")?.toLowerCase() ?? ""
  if (headers.has("x-vercel-id") || server.includes("vercel")) return "vercel"
  if (headers.has("x-nf-request-id") || server.includes("netlify")) return "netlify"
  if (headers.has("x-github-request-id") || server.includes("github")) return "github"
  if (headers.has("cf-ray") || server.includes("cloudflare")) return "cloudflare"
  return "other"
}

/** What the site's headers say; `reason: "unreachable"` if it couldn't be reached. */
async function probeEmbeddable(url: string): Promise<Probe> {
  for (const method of ["HEAD", "GET"] as const) {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 5000)
    try {
      const res = await fetch(url, {
        method,
        redirect: "follow",
        signal: ctrl.signal,
        headers: { "user-agent": "AbstrctorEmbedCheck/1.0" },
      })
      void res.body?.cancel().catch(() => {})
      // Some servers refuse HEAD; fall back to GET for those.
      if (method === "HEAD" && !res.ok) continue
      const verdict = framingVerdict(res.headers)
      return {
        embeddable: verdict.ok,
        reason: verdict.ok ? null : verdict.reason,
        host: hostOf(res.headers),
      }
    } catch {
      // timeout / network error: try the next method
    } finally {
      clearTimeout(timer)
    }
  }
  return { embeddable: false, reason: "unreachable", host: "other" }
}

const blockReasonValidator = v.union(
  v.literal("xfo"),
  v.literal("csp"),
  v.literal("unreachable"),
  v.null()
)

/** Background: decide frame vs "Open ↗". Unreachable sites stay "Open ↗". */
export const checkEmbeddable = internalAction({
  args: { id: v.id("artifacts"), url: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, url }) => {
    const probe = await probeEmbeddable(url)
    await ctx.runMutation(internal.artifacts.setEmbeddable, {
      id,
      url,
      embeddable: probe.embeddable,
      blockReason: probe.reason,
    })
    return null
  },
})

/** Only applies if the URL hasn't changed since the check started. */
export const setEmbeddable = internalMutation({
  args: {
    id: v.id("artifacts"),
    url: v.string(),
    embeddable: v.boolean(),
    blockReason: blockReasonValidator,
  },
  returns: v.null(),
  handler: async (ctx, { id, url, embeddable, blockReason }) => {
    const a = await ctx.db.get(id)
    if (!a || a.url !== url) return null
    await ctx.db.patch(id, {
      embeddable,
      blockReason: blockReason ?? undefined,
      checkedAt: Date.now(),
    })
    return null
  },
})

/** Wait this long between a creator's re-checks (each one makes the server fetch their site). */
const RECHECK_COOLDOWN_MS = 15_000

/** Creator: run the embed check again, e.g. after adding the headers from the fix guide. */
export const recheck = mutation({
  args: { id: v.id("artifacts") },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const { viewer, a } = await requireArtifact(ctx, id)
    if (a.creatorId !== viewer._id)
      fail("FORBIDDEN", "Only its creator can re-check this artifact.")
    if (a.checkedAt && Date.now() - a.checkedAt < RECHECK_COOLDOWN_MS)
      fail("INVALID", "Give it a few seconds, then check again.")
    await ctx.db.patch(a._id, { checkedAt: Date.now() })
    await ctx.scheduler.runAfter(0, internal.artifacts.checkEmbeddable, {
      id: a._id,
      url: a.url,
    })
    return null
  },
})

/** Member: a preview of the check for the submit form. Saving runs the real one. */
export const previewEmbeddable = action({
  args: { url: v.string() },
  returns: v.union(
    v.object({
      embeddable: v.boolean(),
      reason: blockReasonValidator,
      host: v.union(
        v.literal("vercel"),
        v.literal("netlify"),
        v.literal("cloudflare"),
        v.literal("github"),
        v.literal("other")
      ),
    }),
    v.null()
  ),
  handler: async (ctx, { url }) => {
    // Same gate as posting (signed in, provisioned, not banned): only members can make
    // the server fetch a URL.
    await ctx.runQuery(internal.profiles.requireMemberInternal, {})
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
