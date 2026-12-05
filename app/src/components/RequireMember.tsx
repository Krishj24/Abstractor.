import * as React from "react"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Headline } from "@/components/gallery-bits"
import { ThemeToggle } from "@/components/ThemeToggle"
import { useSession } from "@/components/session"

// The gallery is members-only. Wrap any screen that shows gallery content in this: it
// renders the screen only for a signed-in, active member. Signed-out visitors get a sign-in
// page right where they are (so a shared /a/:id link works once they log in: sign-in sends
// them back to the same path). This is the UI half; the Convex reads enforce the same rule
// on the server (convex/lib/auth.ts › getActiveMember), so skipping the UI gets nothing.

function GateFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex h-svh min-h-[560px] flex-col items-center justify-center bg-background px-6 text-center">
      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-6 py-5 md:px-10">
        <Link to="/" className="text-lg font-bold tracking-tight">
          ABSTRACTOR<span className="text-glow">.</span>
        </Link>
        <ThemeToggle />
      </header>
      {children}
    </div>
  )
}

export function RequireMember({ children }: { children: React.ReactNode }) {
  const { isLoading, viewer, signIn, signUp, signOut } = useSession()

  if (isLoading)
    return (
      <div
        aria-busy
        className="flex h-svh items-center justify-center bg-background font-mono text-xs tracking-widest text-muted-foreground"
      >
        ONE MOMENT…
      </div>
    )

  if (!viewer)
    return (
      <GateFrame>
        <p className="mb-4 font-mono text-[0.7rem] tracking-[0.3em] text-muted-foreground uppercase">
          Members only
        </p>
        <Headline light="Step" bold="inside." className="md:text-8xl" />
        <p className="mt-4 max-w-sm text-sm text-balance text-muted-foreground md:text-base">
          Log in, or make a free account, to wander the gallery and try what people built.
        </p>
        <div className="mt-8 flex items-center gap-3">
          <Button className="rounded-full px-5" onClick={signIn}>
            Log in
          </Button>
          <Button variant="outline" className="rounded-full px-5" onClick={signUp}>
            Create an account
          </Button>
        </div>
      </GateFrame>
    )

  if (viewer.status === "banned")
    return (
      <GateFrame>
        <Headline light="Account" bold="suspended." className="md:text-7xl" />
        <p className="mt-4 max-w-sm text-sm text-balance text-muted-foreground md:text-base">
          This account can't use the gallery right now.
        </p>
        <Button variant="outline" className="mt-8 rounded-full px-5" onClick={signOut}>
          Sign out
        </Button>
      </GateFrame>
    )

  return <>{children}</>
}
