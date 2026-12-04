import { v } from "convex/values"
import { internal } from "./_generated/api"
import type { Doc } from "./_generated/dataModel"
import {
  action,
  env,
  internalMutation,
  query,
  type MutationCtx,
} from "./_generated/server"
import { fail, getViewer } from "./lib/auth"
import { ensureDefaultFolder } from "./lib/folders"
import { links, profileStatus, role } from "./lib/validators"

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
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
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
  },
  returns: v.id("profiles"),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity()
    if (!identity) fail("UNAUTHENTICATED", "Sign in to do that.")

    const ownerEmail = env.OWNER_EMAIL?.trim().toLowerCase()
    const email = args.email?.trim().toLowerCase() ?? null
    const isOwnerEmail =
      !!ownerEmail && !!email && args.emailVerified && email === ownerEmail

    const existing = await getViewer(ctx)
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
    })
    await ensureDefaultFolder(ctx, profileId)
    return profileId
  },
})
