import * as React from "react"
import { useAuth } from "@workos-inc/authkit-react"
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react"
import { toast } from "sonner"
import { api } from "../../convex/_generated/api"
import { SignInDialog } from "@/components/SignInDialog"
import { getDeviceId } from "@/lib/device"
import { getReferral } from "@/lib/referral"
import { toastError } from "@/lib/errors"

// Who is using the app: the WorkOS session (auth) + their Convex profile (role, status).

export type Viewer = NonNullable<typeof api.profiles.me._returnType>
export type ViewAs = "owner" | "member" | "signed-out"

/** sessionStorage key for "where to go after the AuthKit redirect". */
export const RETURN_TO_KEY = "abstractor:returnTo"

type SessionState = {
  /** True while auth or the profile is still loading. */
  isLoading: boolean
  /** The signed-in person's profile, or null when signed out (or still loading). */
  viewer: Viewer | null
  /** Derived role view; "signed-out" while loading too. */
  viewAs: ViewAs
  /** The signed-in person's handle, or null. */
  me: string | null
  isOwner: boolean
  /** Run `action` if signed in (and not banned), otherwise ask them to sign in. */
  requireSignIn: (reason: string, action?: () => void) => void
  signIn: () => void
  signUp: () => void
  /** Same, but land on `path` afterwards instead of the current page. */
  signInTo: (path: string) => void
  signUpTo: (path: string) => void
  signOut: () => void
}

const SessionContext = React.createContext<SessionState | null>(null)

const currentPath = () => window.location.pathname + window.location.search

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const auth = useAuth()
  const { isLoading: convexAuthLoading, isAuthenticated } = useConvexAuth()
  const viewer = useQuery(api.profiles.me, isAuthenticated ? {} : "skip")
  const ensure = useAction(api.profiles.ensure)
  const claimDevice = useMutation(api.taste.claimDevice)
  const [prompt, setPrompt] = React.useState<string | null>(null)
  const ensured = React.useRef<string | null>(null)

  // Create/refresh the profile once per signed-in session.
  const userId = auth.user?.id ?? null
  React.useEffect(() => {
    if (!isAuthenticated || !userId || ensured.current === userId) return
    ensured.current = userId
    ensure({ ref: getReferral() })
      // Then fold this device's signed-out taste into the person's.
      .then(() => claimDevice({ deviceId: getDeviceId() }))
      .catch((err) => {
        ensured.current = null
        toastError(err)
      })
  }, [isAuthenticated, userId, ensure, claimDevice])

  const isLoading =
    auth.isLoading || convexAuthLoading || (isAuthenticated && !viewer)
  const signedIn = isAuthenticated && !!viewer

  const value = React.useMemo<SessionState>(() => {
    const v = signedIn ? viewer! : null
    const signInTo = (path: string) =>
      void auth.signIn({ state: { returnTo: path } }).catch(toastError)
    const signUpTo = (path: string) =>
      void auth.signUp({ state: { returnTo: path } }).catch(toastError)
    const signIn = () => signInTo(currentPath())
    const signUp = () => signUpTo(currentPath())
    return {
      isLoading,
      viewer: v,
      viewAs: v ? (v.role === "owner" ? "owner" : "member") : "signed-out",
      me: v?.handle ?? null,
      isOwner: v?.role === "owner" && v.status === "active",
      requireSignIn: (reason, action) => {
        if (!v) {
          if (isLoading && isAuthenticated) return // profile still arriving
          setPrompt(reason)
        } else if (v.status === "banned") {
          toast.error("Your account has been suspended.")
        } else {
          action?.()
        }
      },
      signIn,
      signUp,
      signInTo,
      signUpTo,
      signOut: () => auth.signOut({ returnTo: window.location.origin }),
    }
  }, [auth, viewer, signedIn, isLoading, isAuthenticated])

  return (
    <SessionContext.Provider value={value}>
      {children}
      <SignInDialog
        open={prompt !== null}
        onOpenChange={(o) => !o && setPrompt(null)}
        reason={prompt ?? ""}
        onSignIn={value.signIn}
        onSignUp={value.signUp}
      />
    </SessionContext.Provider>
  )
}

export function useSession() {
  const ctx = React.useContext(SessionContext)
  if (!ctx) throw new Error("useSession outside SessionProvider")
  return ctx
}
