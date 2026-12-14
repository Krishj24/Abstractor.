import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc } from "./_generated/dataModel"
import {
  action,
  env,
  internalMutation,
  internalQuery,
  mutation,
  query,
  type MutationCtx,
} from "./_generated/server"
import { fail, getViewer, requireMember } from "./lib/auth"
import { ensureDefaultFolder } from "./lib/folders"
import { claimLegacyProfile } from "./lib/relink"
import { links, moods, profileStatus, role } from "./lib/validators"

const viewerValidator = v.object({
  _id: v.id("profiles"),
  _creationTime: v.number(),
  handle: v.string(),
  name: v.string(),
  email: v.union(v.string(), v.null()),
  avatarUrl: v.union(v.string(), v.null()),
  hue: v.number(),
  bio: v.string(),
  links,
  role,
  status: profileStatus,
  moods: v.union(moods, v.null()),
})

function toViewer(p: Doc<"profiles">) {
  return {
    _id: p._id,
    _creationTime: p._creationTime,
    handle: p.handle,
    name: p.name,
    email: p.email ?? null,
    avatarUrl: p.avatarUrl ?? null,
    hue: p.hue,
    bio: p.bio,
    links: p.links,
    role: p.role,
    status: p.status,
    moods: p.moods ?? null,
  }
}

/** The caller's own profile (includes their email), or null when signed out / not provisioned yet. */
export const me = query({
  args: {},
  returns: v.union(viewerValidator, v.null()),
  handler: async (ctx) => {
    const viewer = await getViewer(ctx)
    return viewer ? toViewer(viewer) : null
  },
})

/** Public: a person's profile by handle. Public fields only (never email or auth ids). */
export const getByHandle = query({
  args: { handle: v.string() },
  returns: v.union(
    v.object({
      _id: v.id("profiles"),
      handle: v.string(),
      name: v.string(),
      avatarUrl: v.union(v.string(), v.null()),
      hue: v.number(),
      bio: v.string(),
      links,
      role,
      status: profileStatus,
      joinedAt: v.number(),
    }),
    v.null()
  ),
  handler: async (ctx, { handle }) => {
    const p = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (!p) return null
    return {
      _id: p._id,
      handle: p.handle,
      name: p.name,
      avatarUrl: p.avatarUrl ?? null,
      hue: p.hue,
      bio: p.bio,
      links: p.links,
      role: p.role,
      status: p.status,
      joinedAt: p._creationTime,
    }
  },
})

/**
 * Public: the gallery owner's public profile, for the Contact page. Public fields only
 * (never the email). Null until an owner has signed in once.
 */
export const owner = query({
  args: {},
  returns: v.union(
    v.object({
      handle: v.string(),
      name: v.string(),
      avatarUrl: v.union(v.string(), v.null()),
      hue: v.number(),
      bio: v.string(),
      links,
    }),
    v.null()
  ),
  handler: async (ctx) => {
    const p = await ctx.db
      .query("profiles")
      .withIndex("by_role", (q) => q.eq("role", "owner"))
      .first()
    if (!p || p.status !== "active") return null
    return {
      handle: p.handle,
      name: p.name,
      avatarUrl: p.avatarUrl ?? null,
      hue: p.hue,
      bio: p.bio,
      links: p.links,
    }
  },
})

/** A source tag as the client sends it: short, lowercase, URL-safe; anything else is dropped. */
const cleanRef = (raw: string | undefined) => {
  const s = raw?.trim().toLowerCase().slice(0, 32)
  return s && /^[a-z0-9_-]+$/.test(s) ? s : undefined
}

type WorkosUser = {
  email: string | null
  emailVerified: boolean
  firstName: string | null
  lastName: string | null
  profilePictureUrl: string | null
}

/**
 * Create or refresh the caller's profile. The client calls this once after sign-in.
 * Name/email/picture come from the WorkOS API (trusted, server-side) when WORKOS_API_KEY
 * is set, falling back to whatever claims the access token carries.
 */
export const ensure = action({
  args: { ref: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, { ref }) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) fail("UNAUTHENTICATED", "Sign in to do that.")

    let user: WorkosUser | null = null
    if (env.WORKOS_API_KEY) {
      try {
        const res = await fetch(
          `https://api.workos.com/user_management/users/${encodeURIComponent(identity.subject)}`,
          { headers: { Authorization: `Bearer ${env.WORKOS_API_KEY}` } }
        )
        if (res.ok) {
          const u = (await res.json()) as {
            email?: string
            email_verified?: boolean
            first_name?: string | null
            last_name?: string | null
            profile_picture_url?: string | null
          }
          user = {
            email: u.email ?? null,
            emailVerified: u.email_verified === true,
            firstName: u.first_name ?? null,
            lastName: u.last_name ?? null,
            profilePictureUrl: u.profile_picture_url ?? null,
          }
        } else {
          console.warn(`WorkOS user lookup failed: ${res.status}`)
        }
      } catch (e) {
        console.warn("WorkOS user lookup failed", e)
      }
    }
    // Without the lookup we can't tell a returning member from a new one, so no new profile
    // is made when the lookup should have worked.
    const mayCreate =
      !!user || (!env.WORKOS_API_KEY && !env.LEGACY_WORKOS_CLIENT_ID)
    if (!user) {
      user = {
        email: identity.email ?? null,
        emailVerified: identity.emailVerified === true,
        firstName: identity.givenName ?? null,
        lastName: identity.familyName ?? null,
        profilePictureUrl: identity.pictureUrl ?? null,
      }
    }

    const fullName = [user.firstName, user.lastName]
      .filter(Boolean)
      .join(" ")
      .trim()
    await ctx.runMutation(internal.profiles.upsertViewer, {
      name: fullName || identity.name || identity.nickname || null,
      email: user.email,
      emailVerified: user.emailVerified,
      avatarUrl: user.profilePictureUrl,
      ref: cleanRef(ref),
      mayCreate,
    })
    return null
  },
})

const RESERVED_HANDLES = new Set([
  "admin",
  "owner",
  "settings",
  "submit",
  "feed",
  "drift",
  "boards",
  "folders",
  "callback",
  "login",
  "api",
  "me",
  "new",
  "edit",
  "messages",
])

function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24)
    .replace(/-+$/g, "")
}

async function uniqueHandle(ctx: MutationCtx, base: string) {
  let root = slugify(base)
  if (root.length < 2 || RESERVED_HANDLES.has(root))
    root = root ? `${root}-studio` : "maker"
  for (let n = 1; n < 1000; n++) {
    const candidate = n === 1 ? root : `${root}-${n}`
    const taken = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", candidate))
      .unique()
    if (!taken) return candidate
  }
  return `${root}-${Date.now().toString(36)}`
}

function hueFor(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h % 360
}

/** Called only by `ensure`; identity comes from ctx.auth, never from args. */
export const upsertViewer = internalMutation({
  args: {
    name: v.union(v.string(), v.null()),
    email: v.union(v.string(), v.null()),
    emailVerified: v.boolean(),
    avatarUrl: v.union(v.string(), v.null()),
    /** First-touch source, recorded on a new profile only. */
    ref: v.optional(v.string()),
    /** False when WorkOS couldn't be asked who this is. */
    mayCreate: v.boolean(),
  },
  returns: v.id("profiles"),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) fail("UNAUTHENTICATED", "Sign in to do that.")

    const ownerEmail = env.OWNER_EMAIL?.trim().toLowerCase()
    const email = args.email?.trim().toLowerCase() ?? null
    const isOwnerEmail =
      !!ownerEmail && !!email && args.emailVerified && email === ownerEmail

    const existing =
      (await getViewer(ctx)) ??
      (await claimLegacyProfile(ctx, identity, email, args.emailVerified))
    if (existing) {
      // Name, avatar and bio are the person's own to edit in Settings; only keep email in
      // sync, fill a missing avatar, and promote to owner (never auto-demote).
      const patch: Partial<Doc<"profiles">> = {}
      if (email && email !== existing.email) patch.email = email
      if (!existing.avatarUrl && args.avatarUrl)
        patch.avatarUrl = args.avatarUrl
      if (isOwnerEmail && existing.role !== "owner") patch.role = "owner"
      if (Object.keys(patch).length > 0) await ctx.db.patch(existing._id, patch)
      // Everyone has a "Saved" folder (also created lazily by folder/save writes).
      await ensureDefaultFolder(ctx, existing._id)
      return existing._id
    }

    if (!args.mayCreate)
      fail("INVALID", "We couldn't finish signing you in. Reload the page to try again.")

    const name = args.name?.trim() || email?.split("@")[0] || "New maker"
    const handle = await uniqueHandle(
      ctx,
      args.name?.trim() || email?.split("@")[0] || "maker"
    )
    const profileId = await ctx.db.insert("profiles", {
      tokenIdentifier: identity.tokenIdentifier,
      workosId: identity.subject,
      handle,
      name,
      email: email ?? undefined,
      avatarUrl: args.avatarUrl ?? undefined,
      hue: hueFor(handle),
      bio: "",
      links: {},
      role: isOwnerEmail ? "owner" : "member",
      status: "active",
      ...(args.ref ? { ref: args.ref } : {}),
    })
    await ensureDefaultFolder(ctx, profileId)
    return profileId
  },
})

// ─── Settings: edit my own profile ─────────────────────────────────────────

const NAME_MAX = 40
const BIO_MAX = 120
const LINK_MAX = 300
const AVATAR_MAX_BYTES = 2 * 1024 * 1024

function cleanLink(raw: string | undefined, label: string) {
  const s = raw?.trim()
  if (!s) return undefined
  if (s.length > LINK_MAX) fail("INVALID", `That ${label} link is too long.`)
  let u: URL
  try {
    u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
  } catch {
    fail("INVALID", `That ${label} link doesn't look like a web address.`)
  }
  if (u.protocol !== "http:" && u.protocol !== "https:")
    fail("INVALID", `The ${label} link must start with http:// or https://.`)
  if (!u.hostname.includes("."))
    fail("INVALID", `That ${label} link doesn't look like a web address.`)
  return u.toString()
}

/**
 * Member: edit my own name, bio, links and avatar. Avatar is either an uploaded file
 * (`avatarStorageId`, from artifacts.generateUploadUrl), an image URL (`avatarUrl`), or
 * `avatarUrl: null` to go back to the generated avatar. Omit both to leave it alone.
 */
export const updateMine = mutation({
  args: {
    name: v.string(),
    bio: v.string(),
    links: v.object({
      github: v.optional(v.string()),
      x: v.optional(v.string()),
      site: v.optional(v.string()),
    }),
    avatarUrl: v.optional(v.union(v.string(), v.null())),
    avatarStorageId: v.optional(v.id("_storage")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const viewer = await requireMember(ctx)
    const name = args.name.trim().replace(/\s+/g, " ")
    if (!name) fail("INVALID", "Add your name.")
    if (name.length > NAME_MAX)
      fail("INVALID", `Keep your name to ${NAME_MAX} characters or fewer.`)
    const bio = args.bio.trim().replace(/\s+/g, " ")
    if (bio.length > BIO_MAX)
      fail("INVALID", `Keep your bio to ${BIO_MAX} characters or fewer.`)
    const links = {
      github: cleanLink(args.links.github, "GitHub"),
      x: cleanLink(args.links.x, "X"),
      site: cleanLink(args.links.site, "site"),
    }

    const patch: Partial<Doc<"profiles">> = { name, bio, links }
    let dropOld = false
    if (args.avatarStorageId) {
      const file = await ctx.db.system.get(args.avatarStorageId)
      if (!file) fail("INVALID", "The avatar upload didn't finish. Try again.")
      if (!file.contentType?.startsWith("image/"))
        fail("INVALID", "The avatar must be an image.")
      if (file.size > AVATAR_MAX_BYTES)
        fail("INVALID", "Keep the avatar image under 2 MB.")
      const url = await ctx.storage.getUrl(args.avatarStorageId)
      if (!url) fail("INVALID", "The avatar upload didn't finish. Try again.")
      patch.avatarUrl = url
      patch.avatarStorageId = args.avatarStorageId
      dropOld = viewer.avatarStorageId !== args.avatarStorageId
    } else if (args.avatarUrl !== undefined) {
      patch.avatarUrl =
        args.avatarUrl === null ? undefined : cleanLink(args.avatarUrl, "avatar")
      patch.avatarStorageId = undefined
      dropOld = true
    }
    if (dropOld && viewer.avatarStorageId)
      await ctx.storage.delete(viewer.avatarStorageId)
    await ctx.db.patch(viewer._id, patch)
    return null
  },
})

const HEX_RE = /^#[0-9A-Fa-f]{6}$/
const MOODS_MAX = 12
const MOOD_NAME_MAX = 24

/**
 * Member: remember my colour moods (the one in use + the named ones) so they follow me to
 * other devices. `null` forgets them all. Colours must be "#RRGGBB"; at most 12 named moods.
 */
export const setMoods = mutation({
  args: { moods: v.union(moods, v.null()) },
  returns: v.null(),
  handler: async (ctx, { moods: next }) => {
    const viewer = await requireMember(ctx)
    if (next === null) {
      await ctx.db.patch(viewer._id, { moods: undefined })
      return null
    }
    const colours = (s: (typeof next.saved)[number]["state"] | null) =>
      s === null ? [] : s.mode === "mood" ? [s.color] : [s.room, s.board, s.card, s.ink, s.accent, s.roomInk ?? s.ink]
    const all = [next.active, ...next.saved.map((m) => m.state)].flatMap(colours)
    if (!all.every((c) => HEX_RE.test(c))) fail("INVALID", "Those colours aren't valid.")
    if (next.saved.length > MOODS_MAX)
      fail("INVALID", `Keep it to ${MOODS_MAX} saved moods or fewer.`)
    const ids = new Set<string>()
    const saved = next.saved.map((m) => {
      const name = m.name.trim().replace(/\s+/g, " ")
      if (!name || name.length > MOOD_NAME_MAX)
        fail("INVALID", `Name each mood in ${MOOD_NAME_MAX} characters or fewer.`)
      const id = name.toLowerCase()
      if (ids.has(id)) fail("INVALID", "Two moods have the same name.")
      ids.add(id)
      return { id, name, state: m.state }
    })
    await ctx.db.patch(viewer._id, { moods: { active: next.active, saved } })
    return null
  },
})

const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{0,22}[a-z0-9])$/

/**
 * Member: change my handle (the @username in /u/:handle). Handles are only stored on the
 * profile and always joined at read time, so nothing else needs rewriting; old profile
 * links stop working though.
 */
export const changeHandle = mutation({
  args: { handle: v.string() },
  returns: v.object({ handle: v.string() }),
  handler: async (ctx, args) => {
    const viewer = await requireMember(ctx)
    const handle = args.handle.trim().replace(/^@/, "").toLowerCase()
    if (handle === viewer.handle) return { handle }
    if (!HANDLE_RE.test(handle))
      fail(
        "INVALID",
        "Use 2–24 letters, numbers or hyphens, starting and ending with a letter or number."
      )
    if (RESERVED_HANDLES.has(handle))
      fail("INVALID", "That handle is reserved. Pick another.")
    const taken = await ctx.db
      .query("profiles")
      .withIndex("by_handle", (q) => q.eq("handle", handle))
      .unique()
    if (taken) fail("INVALID", "That handle is already taken.")
    await ctx.db.patch(viewer._id, { handle })
    return { handle }
  },
})

/** Internal: keep the profile's email in step after a confirmed WorkOS email change. */
export const setEmail = internalMutation({
  args: { profileId: v.id("profiles"), email: v.string() },
  returns: v.null(),
  handler: async (ctx, { profileId, email }) => {
    await ctx.db.patch(profileId, { email: email.trim().toLowerCase() })
    return null
  },
})

/** Internal: the calling member's profile (for actions). Throws like requireMember. */
export const requireMemberInternal = internalQuery({
  args: {},
  returns: v.object({
    _id: v.id("profiles"),
    workosId: v.string(),
    email: v.union(v.string(), v.null()),
  }),
  handler: async (ctx) => {
    const p = await requireMember(ctx)
    return { _id: p._id, workosId: p.workosId, email: p.email ?? null }
  },
})
