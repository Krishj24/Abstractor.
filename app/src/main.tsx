import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { AuthKitProvider, useAuth } from "@workos-inc/authkit-react"
import { ConvexReactClient } from "convex/react"
import { ConvexProviderWithAuthKit } from "@convex-dev/workos"

import "./index.css"
import App from "./App.tsx"
import { ThemeProvider } from "@/components/theme-provider.tsx"
import { RETURN_TO_KEY } from "@/components/session"
import { installGlobalErrorToasts } from "@/lib/errors"

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string)
installGlobalErrorToasts()

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthKitProvider
      clientId={import.meta.env.VITE_WORKOS_CLIENT_ID as string}
      // Off localhost, AuthKit keeps the refresh token in an httpOnly cookie on the auth
      // host, so production needs a WorkOS custom auth domain on this site's domain
      // (e.g. auth.example.com). devMode is left to AuthKit's default: on for localhost only.
      apiHostname={(import.meta.env.VITE_WORKOS_API_HOSTNAME as string | undefined) || undefined}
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
      <ConvexProviderWithAuthKit client={convex} useAuth={useAuth}>
        <ThemeProvider>
          <App />
        </ThemeProvider>
      </ConvexProviderWithAuthKit>
    </AuthKitProvider>
  </StrictMode>
)
