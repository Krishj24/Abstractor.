import * as React from "react"
import { SignInDialog } from "@/components/SignInDialog"
import { CURRENT_USER_HANDLE } from "@/mock-data"

// Prototype-only: who are we looking at the app as? The real app reads this from auth.

export type ViewAs = "owner" | "signed-out"

type SessionState = {
  viewAs: ViewAs
  setViewAs: (v: ViewAs) => void
  me: string | null
  /** Run `action` if signed in, otherwise ask them to sign in. */
  requireSignIn: (reason: string, action?: () => void) => void
}

const SessionContext = React.createContext<SessionState | null>(null)

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const [viewAs, setViewAs] = React.useState<ViewAs>("owner")
  const [prompt, setPrompt] = React.useState<string | null>(null)

  const value = React.useMemo<SessionState>(
    () => ({
      viewAs,
      setViewAs,
      me: viewAs === "signed-out" ? null : CURRENT_USER_HANDLE,
      requireSignIn: (reason, action) => {
        if (viewAs === "signed-out") setPrompt(reason)
        else action?.()
      },
    }),
    [viewAs]
  )

  return (
    <SessionContext.Provider value={value}>
      {children}
      <SignInDialog open={prompt !== null} onOpenChange={(o) => !o && setPrompt(null)} reason={prompt ?? ""} />
    </SessionContext.Provider>
  )
}

export function useSession() {
  const ctx = React.useContext(SessionContext)
  if (!ctx) throw new Error("useSession outside SessionProvider")
  return ctx
}
