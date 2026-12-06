import * as React from "react"

// "Install Abstractor" (PWA). Chromium browsers fire `beforeinstallprompt` once, early, so it's
// captured at module load (main.tsx imports this) and held until something asks to show it.
// iOS Safari never fires it: there the way in is Share → Add to Home Screen.

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault()
    deferred = e as InstallPromptEvent
    emit()
  })
  window.addEventListener("appinstalled", () => {
    deferred = null
    emit()
  })
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => void listeners.delete(cb)
}

function isStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIos() {
  // iPadOS 13+ reports itself as a Mac; a Mac with a touch screen is an iPad.
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  )
}

function isAndroid() {
  return /Android/.test(navigator.userAgent)
}

export function useInstall() {
  const canPrompt = React.useSyncExternalStore(subscribe, () => deferred !== null, () => false)
  const install = React.useCallback(async () => {
    if (!deferred) return
    const e = deferred
    await e.prompt()
    await e.userChoice
    // A prompt can only be used once.
    deferred = null
    emit()
  }, [])
  return { canPrompt, install, standalone: isStandalone(), ios: isIos(), android: isAndroid() }
}
