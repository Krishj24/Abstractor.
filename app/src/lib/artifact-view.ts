import type { FunctionReturnType } from "convex/server"
import type { api } from "../../convex/_generated/api"
import { type Artifact as MockArtifact, categoryName, personByHandle } from "@/mock-data"

// The artifact shape the shared gallery components render, and the adapter that gets there
// from either a Convex artifact card or (until the remaining screens move over) a mock one.

/** What `api.artifacts.get` / `listByCreator` return for one artifact. */
export type ArtifactCardData = FunctionReturnType<typeof api.artifacts.listByCreator>[number]

/** Either source. Drop MockArtifact once src/mock-data.ts is gone (Phase 7). */
export type ArtifactLike = ArtifactCardData | MockArtifact

export type ArtifactView = {
  id: string
  title: string
  cover: ArtifactCardData["cover"]
  /** Uploaded cover image; null → generated cover art. */
  coverUrl: string | null
  status: "live" | "hidden"
  /** ms timestamp (Convex) or "YYYY-MM-DD" (mock); relativeDate accepts both. */
  postedAt: number | string
  categoryName: string
  creatorName: string
  creatorHandle: string
}

const isCard = (a: ArtifactLike): a is ArtifactCardData => "_id" in a

export function toArtifactView(a: ArtifactLike): ArtifactView {
  if (isCard(a)) {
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
    }
  }
  return {
    id: a.id,
    title: a.title,
    cover: a.cover,
    coverUrl: null,
    status: a.status,
    postedAt: a.postedAt,
    categoryName: categoryName(a.category),
    creatorName: personByHandle(a.creator)?.name ?? a.creator,
    creatorHandle: a.creator,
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
