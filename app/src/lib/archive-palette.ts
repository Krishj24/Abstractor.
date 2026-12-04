// "The color archive" tones for generated art (covers, avatars).
// Mock data still stores a hue per artifact/person; that hue is snapped to the nearest
// archive tone, so every item keeps its own colour but stays inside the palette.
// Built around Potting Soil #462E24, Cerulean #A4BCD4, Sceptre Red #490B0C,
// Transparent Yellow #F3E5C2 and Java Brown #1D120E, plus a few muted siblings.

export type ArchiveTone = { mid: string; deep: string; light: string }

const tones: { hue: number; tone: ArchiveTone }[] = [
  { hue: 15, tone: { mid: "#8E2420", deep: "#490B0C", light: "#E8B4A8" } }, // sceptre red
  { hue: 45, tone: { mid: "#A9573A", deep: "#462E24", light: "#F0C9A8" } }, // rust / potting soil
  { hue: 80, tone: { mid: "#D9C188", deep: "#7A6436", light: "#F3E5C2" } }, // transparent yellow
  { hue: 120, tone: { mid: "#8E8F5C", deep: "#464628", light: "#DCDAB0" } }, // olive
  { hue: 165, tone: { mid: "#7E9A8C", deep: "#34463E", light: "#CFDDD3" } }, // sage
  { hue: 205, tone: { mid: "#A4BCD4", deep: "#3E5670", light: "#E4EDF5" } }, // cerulean
  { hue: 250, tone: { mid: "#5E7A96", deep: "#24324A", light: "#C9D6E4" } }, // slate
  { hue: 310, tone: { mid: "#7A4E66", deep: "#3A2232", light: "#E2C6D2" } }, // plum
]

/** Java Brown to cream, for items with no hue (mono covers). */
export const monoTone: ArchiveTone = { mid: "#6B5446", deep: "#1D120E", light: "#F3E5C2" }

export function archiveTone(hue: number): ArchiveTone {
  const h = ((hue % 360) + 360) % 360
  let best = tones[0]
  let bestDist = Infinity
  for (const t of tones) {
    const d = Math.min(Math.abs(h - t.hue), 360 - Math.abs(h - t.hue))
    if (d < bestDist) {
      bestDist = d
      best = t
    }
  }
  return best.tone
}
