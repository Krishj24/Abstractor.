import type { ArtifactCardData } from "@/lib/artifact-view"
import { averageStars } from "@/lib/artifact-view"
import type { CardInput } from "@/lib/share-card"

const host = () => window.location.host

const num = (n: number | undefined) => (n === undefined ? "—" : n.toLocaleString())

/** The card for one artifact. `stats` may still be loading; the card shows a dash until it isn't. */
export function artifactCardInput(
  a: ArtifactCardData,
  stats: { visitors: number; cameBack: number; weeklyRank: number | null } | null | undefined
): CardInput {
  const avg = averageStars(a)
  const rank = stats?.weeklyRank ?? null
  return {
    kind: "artifact",
    kicker: a.category.name,
    title: a.title,
    subtitle: a.pitch,
    byline: `by ${a.creator.name} · @${a.creator.handle}`,
    sticker: rank ? { big: `#${rank}`, small: `in ${a.category.name} this week` } : { big: "LIVE", small: "try it now" },
    stats: [
      { label: "Visitors · 7d", value: num(stats?.visitors) },
      { label: "Came back", value: num(stats?.cameBack) },
      { label: "Rating", value: avg === null ? "—" : `${avg.toFixed(1)}/5` },
    ],
    footer: host(),
    image: {
      url: a.coverUrl,
      hues: [a.cover.hues[0], a.cover.hues[1]],
      mono: a.cover.hues[0] === 0 && a.cover.hues[1] === 0,
      initials: a.title.slice(0, 2),
      round: false,
    },
  }
}

/** The card for a creator: rank, what they've built, who follows them. */
export function creatorCardInput(
  p: { name: string; handle: string; bio: string; hue: number; avatarUrl: string | null },
  live: ArtifactCardData[],
  ranks: { overall: number | null; best: { rank: number; categoryName: string } | null } | null | undefined,
  followers: number | undefined
): CardInput {
  const overall = ranks?.overall ?? null
  const best = ranks?.best ?? null
  return {
    kind: "creator",
    kicker: `@${p.handle} · creator`,
    title: p.name,
    subtitle: p.bio,
    byline: "",
    sticker: overall ? { big: `#${overall}`, small: "creators this week" } : { big: String(live.length), small: live.length === 1 ? "thing built" : "things built" },
    list: live.slice(0, 5).map((x) => x.title),
    listLabel: "On the wall",
    stats: [
      { label: "Artifacts", value: String(live.length) },
      { label: "Followers", value: num(followers) },
      { label: "Strongest in", value: best ? `#${best.rank} ${best.categoryName}` : "—" },
    ],
    footer: `${host()}/u/${p.handle}`,
    image: {
      url: p.avatarUrl,
      hues: [p.hue, p.hue + 40],
      mono: false,
      initials: p.name
        .split(" ")
        .map((w) => w[0])
        .join(""),
      round: true,
    },
  }
}
