import type { FunctionReturnType } from "convex/server"
import type { api } from "../../convex/_generated/api"

// The artifact shape the shared gallery components render, and the adapter that gets there
// from a Convex artifact card.

/** What `api.artifacts.get` / `listByCreator` return for one artifact. */
export type ArtifactCardData = FunctionReturnType<typeof api.artifacts.listByCreator>[number]

/** What the shared gallery components accept: a Convex artifact card. */
export type ArtifactLike = ArtifactCardData

export type ArtifactView = {
  id: string
  title: string
  cover: ArtifactCardData["cover"]
  /** Uploaded cover image; null → generated cover art. */
  coverUrl: string | null
  status: "live" | "hidden"
  /** ms timestamp. */
  postedAt: number
  categoryName: string
  creatorName: string
  creatorHandle: string
  /** One of the hand-picked first creators (shows a small mark after their name). */
  creatorFounding: boolean
}

export function toArtifactView(a: ArtifactLike): ArtifactView {
  return {
    id: a._id,
    title: a.title,
    cover: a.cover,
    coverUrl: a.coverUrl,
    status: a.status,
    postedAt: a.postedAt,
    categoryName: a.category.name,
    creatorName: a.creator.name,
    creatorHandle: a.creator.handle,
    creatorFounding: a.creator.founding,
  }
}

/** Average stars, or null below the minimum number of reviews. */
export const MIN_REVIEWS_FOR_RATING = 3
export const averageStars = (a: { reviewCount: number; starSum: number }) =>
  a.reviewCount >= MIN_REVIEWS_FOR_RATING ? a.starSum / a.reviewCount : null

/** Generated cover art for a new artifact (the default when no image is uploaded). */
export function randomCover(): ArtifactCardData["cover"] {
  const shapes = ["orb", "grid", "wave", "stripe", "ring"] as const
  const h1 = Math.floor(Math.random() * 360)
  return {
    hues: [h1, (h1 + 40 + Math.floor(Math.random() * 120)) % 360],
    shape: shapes[Math.floor(Math.random() * shapes.length)],
    aspect: "tall",
  }
}

/** Cover aspect from an image's natural size. */
export function aspectFor(width: number, height: number): ArtifactCardData["cover"]["aspect"] {
  const r = height / width
  return r > 1.1 ? "tall" : r < 0.9 ? "wide" : "square"
}
