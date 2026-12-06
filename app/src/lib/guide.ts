import * as React from "react"

// The app guide is a popup that opens over whatever page you're on. The popup itself lives in
// components/AppGuide.tsx; anything that wants to open it uses this hook.

export type GuideSlide = "start" | "welcome" | "drift" | "colour" | "keep" | "charts" | "post" | "share" | "people" | "phone"

export const GuideContext = React.createContext<((slide?: GuideSlide) => void) | null>(null)

// The front page opens the guide by itself on a first visit. Any opening counts as seen, so
// closing it early (or having found it in the footer first) means it never pops up again.
const SEEN_KEY = "abstractor:guide-seen"

export function hasSeenGuide() {
  try {
    return localStorage.getItem(SEEN_KEY) !== null
  } catch {
    return true // can't remember anything here, so don't pop up on every visit
  }
}

export function markGuideSeen() {
  try {
    localStorage.setItem(SEEN_KEY, "1")
  } catch {
    /* storage blocked: hasSeenGuide() already says yes */
  }
}

/** `openGuide()` starts at the beginning; `openGuide("phone")` jumps to a slide. */
export function useGuide() {
  const open = React.useContext(GuideContext)
  if (!open) throw new Error("useGuide must be used inside <GuideProvider>")
  return open
}
