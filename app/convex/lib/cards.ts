import { v } from "convex/values"
import type { Doc } from "../_generated/dataModel"
import type { QueryCtx } from "../_generated/server"
import { getActiveMember } from "./auth"
import { cover, folderColor } from "./validators"

// The one public read shape for an artifact (gallery cards, artifact page, feed, Drift, search).
// Anyone can see a card, but the live link is for members: for a signed-out visitor `url` is ""
// and `locked` is true, so the way in is behind an account and nothing leaks through the API.

export const artifactCard = v.object({
  _id: v.id("artifacts"),
  title: v.string(),
  pitch: v.string(),
  url: v.string(),
  /** True when `url` was withheld because the viewer isn't signed in. */
  locked: v.boolean(),
  cover,
  coverUrl: v.union(v.string(), v.null()),
  /** Small copy of the cover for tiny tiles; null when there isn't one (use coverUrl). */
  thumbUrl: v.union(v.string(), v.null()),
  embeddable: v.boolean(),
  blockReason: v.optional(
    v.union(v.literal("xfo"), v.literal("csp"), v.literal("unreachable"))
  ),
  launchMode: v.optional(v.union(v.literal("embed"), v.literal("tab"))),
  tryNote: v.optional(v.string()),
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
    founding: v.boolean(),
  }),
})

/** The public card shape, or null if its creator/category is gone or it's deleted. */
export async function toCard(ctx: QueryCtx, a: Doc<"artifacts">, canOpen?: boolean) {
  if (a.status === "deleted") return null
  const open = canOpen ?? (await getActiveMember(ctx)) !== null
  const [category, creator, coverUrl, thumbUrl] = await Promise.all([
    ctx.db.get(a.categoryId),
    ctx.db.get(a.creatorId),
    a.coverStorageId ? ctx.storage.getUrl(a.coverStorageId) : null,
    a.thumbStorageId ? ctx.storage.getUrl(a.thumbStorageId) : null,
  ])
  if (!category || !creator) return null
  return {
    _id: a._id,
    title: a.title,
    pitch: a.pitch,
    url: open ? a.url : "",
    locked: !open,
    cover: a.cover,
    coverUrl,
    thumbUrl,
    embeddable: a.embeddable,
    blockReason: a.blockReason,
    launchMode: a.launchMode,
    tryNote: a.tryNote,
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
      founding: creator.founding === true,
    },
  }
}

/** Cards for a list of artifacts, in order, dropping any that can't be shown. */
export async function toCards(ctx: QueryCtx, rows: Doc<"artifacts">[]) {
  const open = (await getActiveMember(ctx)) !== null
  const cards = await Promise.all(rows.map((a) => toCard(ctx, a, open)))
  return cards.filter((c) => c !== null)
}
