import { v, type Infer } from "convex/values"

// Shared enum validators used across the Convex functions.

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
/** What a private note to the owner is about (the Contact page). */
export const feedbackTopic = v.union(
  v.literal("feedback"),
  v.literal("idea"),
  v.literal("broken"),
  v.literal("hello")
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

/**
 * A person's colour mood (src/lib/mood.ts): either one colour everything derives from,
 * or hand-picked ones. Colours are "#RRGGBB"; setMoods checks the format.
 */
export const moodState = v.union(
  v.object({ mode: v.literal("mood"), color: v.string() }),
  v.object({
    mode: v.literal("custom"),
    room: v.string(),
    roomInk: v.optional(v.string()),
    board: v.string(),
    card: v.string(),
    ink: v.string(),
    accent: v.string(),
  })
)
export const savedMood = v.object({
  id: v.string(),
  name: v.string(),
  state: moodState,
})
/** What follows a member across devices: the mood in use, and their named moods. */
export const moods = v.object({
  active: v.union(moodState, v.null()),
  saved: v.array(savedMood),
})

/**
 * The look visitors get until they pick their own colours. "brand" is the default,
 * "profile" follows the owner's mood, "fixed" is one chosen in Admin, "archive" is the
 * original brown look.
 */
export const siteTheme = v.union(
  v.object({ source: v.literal("brand") }),
  v.object({ source: v.literal("profile") }),
  v.object({ source: v.literal("fixed"), name: v.string(), state: moodState }),
  v.object({ source: v.literal("archive") })
)

export const notificationKind = v.union(
  v.literal("follow"),
  v.literal("message"),
  v.literal("share")
)
export type NotificationKind = Infer<typeof notificationKind>
