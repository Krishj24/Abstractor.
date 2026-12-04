import * as React from "react"
import { useMutation } from "convex/react"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"
import { getDeviceId } from "@/lib/device"
import { run } from "@/lib/errors"

/**
 * Record a visit to `artifactId` while it's on screen, and report visible time spent when the
 * tab is hidden and when it goes away. `delayMs`: only count it after this long (Drift slides).
 * `reportBounce`: leaving quickly counts as a bounce (artifact page, not Drift skimming).
 */
export function useVisit(
  artifactId: Id<"artifacts"> | null | undefined,
  { delayMs = 0, reportBounce = false }: { delayMs?: number; reportBounce?: boolean } = {}
) {
  const record = useMutation(api.visits.record)
  const addTime = useMutation(api.visits.addTime)

  React.useEffect(() => {
    if (!artifactId) return
    const deviceId = getDeviceId()
    let visit: Promise<Id<"visits"> | null | undefined> | null = null
    let shownAt: number | null = document.visibilityState === "visible" ? Date.now() : null
    let pending = 0

    const take = () => {
      if (shownAt !== null) {
        pending += Date.now() - shownAt
        shownAt = Date.now()
      }
      const ms = pending
      pending = 0
      return ms
    }

    const flush = (done: boolean) => {
      const ms = take()
      if (!visit || (ms === 0 && !done)) return
      void visit.then((visitId) => {
        if (visitId) void run(() => addTime({ visitId, timeSpentMs: ms, done, deviceId }))
      })
    }

    const timer = window.setTimeout(() => {
      visit = run(() => record({ artifactId, deviceId }))
    }, delayMs)

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        flush(false)
        shownAt = null
      } else {
        shownAt = Date.now()
      }
    }
    document.addEventListener("visibilitychange", onVisibility)

    return () => {
      window.clearTimeout(timer)
      document.removeEventListener("visibilitychange", onVisibility)
      flush(reportBounce)
    }
  }, [artifactId, delayMs, reportBounce, record, addTime])
}
