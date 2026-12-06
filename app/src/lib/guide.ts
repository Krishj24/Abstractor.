import * as React from "react"

// The app guide is a popup that opens over whatever page you're on. The popup itself lives in
// components/AppGuide.tsx; anything that wants to open it uses this hook.

export type GuideSlide = "start" | "drift" | "colour" | "keep" | "charts" | "post" | "share" | "people" | "phone"

export const GuideContext = React.createContext<((slide?: GuideSlide) => void) | null>(null)

/** `openGuide()` starts at the beginning; `openGuide("phone")` jumps to a slide. */
export function useGuide() {
  const open = React.useContext(GuideContext)
  if (!open) throw new Error("useGuide must be used inside <GuideProvider>")
  return open
}
