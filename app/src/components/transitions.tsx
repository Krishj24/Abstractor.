import * as React from "react"
import { useLocation, useOutlet } from "react-router-dom"
import { AnimatePresence, motion } from "motion/react"
import { AppShell } from "@/components/AppShell"

// One easing curve for the whole site: quick out of the gate, long soft landing.
export const EASE = [0.22, 1, 0.36, 1] as const

/** Full-screen pages (landing, Drift, the index) fade in and out as a whole. */
export function PageFade({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

/**
 * The front door. Leaving it feels like walking forward through the ring: the whole
 * page eases towards you, softens and dissolves, then the gallery rises into place.
 */
export function ZoomThrough({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      style={{ willChange: "transform, opacity, filter" }}
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1, transitionEnd: { transform: "none" } }}
      exit={{
        opacity: 0,
        scale: 1.14,
        filter: "blur(10px)",
        transition: { duration: 0.75, ease: [0.65, 0, 0.35, 1] },
      }}
      transition={{ duration: 0.6, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

/** The app frame arriving: rises a little and grows into place, slow and soft. */
function FrameRise({ children }: { children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 36, scale: 0.965 }}
      // transform is cleared afterwards so position: fixed children behave normally.
      animate={{ opacity: 1, y: 0, scale: 1, transitionEnd: { transform: "none" } }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.9, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}

/**
 * Pages inside the app frame: the top bar stays put and only the page underneath
 * changes — the old one lifts away, the new one settles in.
 */
export function ShellLayout() {
  const location = useLocation()
  const outlet = useOutlet()
  return (
    <FrameRise>
      <AppShell>
        <AnimatePresence mode="wait" initial={false} onExitComplete={() => window.scrollTo({ top: 0, behavior: "instant" })}>
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 14, filter: "blur(6px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)", transitionEnd: { filter: "none", transform: "none" } }}
            exit={{ opacity: 0, y: -8, filter: "blur(4px)" }}
            transition={{ duration: 0.38, ease: EASE }}
          >
            {outlet}
          </motion.div>
        </AnimatePresence>
      </AppShell>
    </FrameRise>
  )
}

/** Fade content in whenever `id` changes (tabs, filters) without remounting the page. */
export function SwapFade({ id, children, className }: { id: string; children: React.ReactNode; className?: string }) {
  return (
    <motion.div
      key={id}
      className={className}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0, transitionEnd: { transform: "none" } }}
      transition={{ duration: 0.4, ease: EASE }}
    >
      {children}
    </motion.div>
  )
}
