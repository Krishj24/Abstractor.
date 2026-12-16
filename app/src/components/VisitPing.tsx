import * as React from "react"
import { useConvexAuth, useMutation } from "convex/react"
import { api } from "../../convex/_generated/api"
import { getDeviceId } from "@/lib/device"

const KEY = "abstractor:lastHit"

/**
 * Tells the gallery this browser opened the site, so Admin can count visitors. Once a day per
 * browser, and once more if they sign in that day (so a member isn't counted as a passer-by).
 * Renders nothing; fails quietly.
 */
export function VisitPing() {
  const { isLoading, isAuthenticated } = useConvexAuth()
  const hit = useMutation(api.site.hit)

  React.useEffect(() => {
    if (isLoading) return
    const stamp = `${new Date().toISOString().slice(0, 10)}:${isAuthenticated ? "in" : "out"}`
    try {
      const last = localStorage.getItem(KEY) ?? ""
      // Already told us today, in this state (or signed in, which covers signed out).
      if (last === stamp || (last.endsWith(":in") && last.slice(0, 10) === stamp.slice(0, 10))) return
      localStorage.setItem(KEY, stamp)
    } catch {
      // Storage blocked: ping once per page load.
    }
    hit({ deviceId: getDeviceId() }).catch(() => {})
  }, [isLoading, isAuthenticated, hit])

  return null
}
