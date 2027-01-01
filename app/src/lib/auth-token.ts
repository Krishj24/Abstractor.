import { LoginRequiredError } from "@workos-inc/authkit-react"

// Hands Convex its access token. Convex reads `null` as "signed out" and stays that way until
// the page reloads, so null is only returned when WorkOS says the session is over. Anything else
// (wifi not back yet after sleep, a timeout, WorkOS rate limiting) leaves the session intact and
// is retried. This is why we don't use ConvexProviderWithAuthKit from @convex-dev/workos: it
// returns null on any error, and ignores Convex's request for a fresh token.

type GetAccessToken = (options?: { forceRefresh?: boolean }) => Promise<string>

const FIRST_RETRY_MS = 500
const MAX_RETRY_MS = 10_000

/** Wait `ms`, or less if the browser comes back online first. */
function pause(ms: number) {
  return new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer)
      window.removeEventListener("online", done)
      resolve()
    }
    const timer = setTimeout(done, ms)
    window.addEventListener("online", done)
  })
}

export async function fetchConvexToken(
  getAccessToken: GetAccessToken,
  forceRefresh: boolean
): Promise<string | null> {
  // No retry limit: signing out, or a dead session, ends this with LoginRequiredError.
  for (let wait = FIRST_RETRY_MS; ; wait = Math.min(wait * 2, MAX_RETRY_MS)) {
    try {
      return await getAccessToken({ forceRefresh })
    } catch (err) {
      if (err instanceof LoginRequiredError) return null
      await pause(wait)
    }
  }
}
