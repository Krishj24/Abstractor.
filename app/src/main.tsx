import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { AuthKitProvider } from "@workos-inc/authkit-react"
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react"

import "./index.css"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { RETURN_TO_KEY } from "@/components/session"
import { useConvexAuthKit } from "@/hooks/use-convex-authkit"
import { installGlobalErrorToasts } from "@/lib/errors"
// Imported for its side effect: it must hear `beforeinstallprompt` before anything renders.
import "@/lib/install"
import { captureReferral } from "@/lib/referral"

// Installable app: the service worker (public/sw.js) only caches the app's own build files.
// Production only, so dev's hot reload never fights a cache.
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {
      /* not installable offline-first; the site still works */
    })
  })
}

// Before the router strips anything: note where this visitor came from (first touch only).
captureReferral()

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string, {
  // AuthKit has just refreshed the token when the page loads; don't refresh it again at once.
  initialAuthTokenReuse: true,
})
installGlobalErrorToasts()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthKitProvider
      clientId={import.meta.env.VITE_WORKOS_CLIENT_ID as string}
      // Off localhost, AuthKit keeps the refresh token in an httpOnly cookie on the auth
      // host, so a hardened production needs a WorkOS custom auth domain on this site's
      // domain (e.g. auth.example.com → VITE_WORKOS_API_HOSTNAME). On a domain we can't
      // add DNS under (abstrctor.com) set VITE_WORKOS_DEV_MODE=true instead: the
      // refresh token then lives in localStorage. Unset, AuthKit's default applies (devMode
      // on for localhost only).
      apiHostname={(import.meta.env.VITE_WORKOS_API_HOSTNAME as string | undefined) || undefined}
      devMode={import.meta.env.VITE_WORKOS_DEV_MODE === "true" ? true : undefined}
      redirectUri={`${window.location.origin}/callback`}
      onRedirectCallback={({ state }) => {
        // `state` is untrusted; only keep a same-origin path. /callback navigates there.
        const returnTo =
          typeof state?.returnTo === "string" ? state.returnTo : null
        if (!returnTo) return
        try {
          const url = new URL(returnTo, window.location.origin)
          if (url.origin === window.location.origin)
            sessionStorage.setItem(RETURN_TO_KEY, url.pathname + url.search)
        } catch {
          /* ignore malformed */
        }
      }}
    >
      <ConvexProviderWithAuth client={convex} useAuth={useConvexAuthKit}>
        {/* Opens dark for everyone; the lights toggle still remembers a person's own pick. */}
        <ThemeProvider defaultTheme="dark">
          <App />
        </ThemeProvider>
      </ConvexProviderWithAuth>
    </AuthKitProvider>
  </StrictMode>
)
