import { v, type Infer } from "convex/values"

// Shared enum validators. Values mirror src/mock-data.ts so screens need minimal change.

/** Palette shared by categories and folders. */
export const folderColor = v.union(
  v.literal("yellow"),
  v.literal("orange"),
  v.literal("red"),
  v.literal("pink"),
  v.literal("violet"),
  v.literal("blue"),
  v.literal("sky"),
  v.literal("teal"),
  v.literal("green"),
  v.literal("lime"),
  v.literal("white")
)
export type FolderColor = Infer<typeof folderColor>

export const role = v.union(v.literal("member"), v.literal("owner"))
export const profileStatus = v.union(v.literal("active"), v.literal("banned"))

export const artifactStatus = v.union(
  v.literal("live"),
  v.literal("hidden"),
  v.literal("deleted")
)

export const coverShape = v.union(
  v.literal("orb"),
  v.literal("grid"),
  v.literal("wave"),
  v.literal("stripe"),
  v.literal("ring")
)
export const coverAspect = v.union(
  v.literal("tall"),
  v.literal("square"),
  v.literal("wide")
)

/** Generated cover art (ArtifactCover); used when no image is uploaded, and as the image's frame/aspect. */
export const cover = v.object({
  hues: v.array(v.number()), // [h1, h2]
  shape: coverShape,
  aspect: coverAspect,
})

export const reportReason = v.union(
  v.literal("broken"),
  v.literal("spam"),
  v.literal("harmful"),
  v.literal("stolen")
)
export const reportStatus = v.union(
  v.literal("open"),
  v.literal("dismissed"),
  v.literal("actioned")
)

export const board = v.union(
  v.literal("rising"),
  v.literal("weekly"),
  v.literal("monthly"),
  v.literal("creators")
)

export const links = v.object({
  github: v.optional(v.string()),
  x: v.optional(v.string()),
  site: v.optional(v.string()),
})
