import type { Infer } from "convex/values"
import type { moodState } from "./validators"

/**
 * The gallery's own colours, shown to everyone unless Admin or the visitor picks others.
 * index.html holds a computed copy for the very first paint: regenerate it if these change.
 */
export const BRAND_THEME = {
  mode: "custom",
  room: "#366791",
  board: "#4C0000",
  card: "#06071C",
  ink: "#F8E7C6",
  accent: "#8EC9E3",
} as const

const HEX_RE = /^#[0-9A-Fa-f]{6}$/

/** Every colour in a mood is "#RRGGBB". */
export function validColours(s: Infer<typeof moodState>): boolean {
  const colours = s.mode === "mood" ? [s.color] : [s.room, s.board, s.card, s.ink, s.accent, s.roomInk ?? s.ink]
  return colours.every((c) => HEX_RE.test(c))
}
