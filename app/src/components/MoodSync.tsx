import * as React from "react"
import { useMutation } from "convex/react"
import { api } from "../../convex/_generated/api"
import { useSession } from "@/components/session"
import { useTheme } from "@/components/theme-provider"
import { toastError } from "@/lib/errors"
import { canonMoods, mergeSaved, type Moods } from "@/lib/mood"

/**
 * Keeps a signed-in member's moods (the one in use + the named ones) on their profile, so
 * they follow them to other devices. Renders nothing.
 *
 * The browser stays the source of truth while you're picking colours (instant, works signed
 * out). On sign-in this account's saved moods are adopted, and anything only this browser
 * had is folded in. After that, edits are pushed after a short pause, and changes made on
 * another device arrive through the live profile query.
 */
export function MoodSync() {
  const { viewer } = useSession()
  const { mood, setMood, saved, setSaved } = useTheme()
  const push = useMutation(api.profiles.setMoods)

  const local = React.useMemo<Moods>(() => ({ active: mood, saved }), [mood, saved])
  const localKey = canonMoods(local)
  const latest = React.useRef(local)
  React.useEffect(() => {
    latest.current = local
  }, [local])

  const viewerId = viewer?._id ?? null
  const serverMoods = viewer?.moods ?? null
  const serverKey = canonMoods(serverMoods)
  /** The last value known to be on the server (or on its way there). */
  const serverSeen = React.useRef<string | null>(null)
  /** Which account we've already reconciled with this browser. */
  const hydrated = React.useRef<string | null>(null)

  // Server -> this browser.
  React.useEffect(() => {
    if (!viewerId) {
      hydrated.current = null
      return
    }
    if (hydrated.current !== viewerId) {
      hydrated.current = viewerId
      serverSeen.current = serverKey
      if (serverMoods) {
        // Use this account's look, but keep a mood only this browser has chosen or saved.
        if (serverMoods.active) setMood(serverMoods.active)
        setSaved(mergeSaved(serverMoods.saved, latest.current.saved))
      }
      return
    }
    if (serverKey === serverSeen.current) return // our own push coming back
    serverSeen.current = serverKey
    setMood(serverMoods?.active ?? null)
    setSaved(serverMoods?.saved ?? [])
  }, [viewerId, serverKey, serverMoods, setMood, setSaved])

  // This browser -> server, once the colours have stopped moving.
  React.useEffect(() => {
    if (!viewerId || hydrated.current !== viewerId) return
    const timer = window.setTimeout(() => {
      const key = canonMoods(latest.current)
      if (key === serverSeen.current) return
      const before = serverSeen.current
      serverSeen.current = key
      push({ moods: key === null ? null : latest.current }).catch((err) => {
        serverSeen.current = before // so the next change tries again
        toastError(err)
      })
    }, 700)
    return () => window.clearTimeout(timer)
  }, [localKey, viewerId, push])

  return null
}
