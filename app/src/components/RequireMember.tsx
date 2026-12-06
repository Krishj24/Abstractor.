import * as React from "react"
import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Headline } from "@/components/gallery-bits"
import { ThemeToggle } from "@/components/ThemeToggle"
import { useSession } from "@/components/session"

// The gallery itself (feed, Drift, artifact pages, profiles, boards) is public. Wrap a screen in
// this when it needs an account: posting, folders, settings, admin. It renders the screen only
// for a signed-in, active member; signed-out visitors get a short sign-in prompt in its place
// (sign-in sends them back to the same path). This is the UI half; every Convex write checks
// the same thing server-side (convex/lib/auth.ts › requireMember), so skipping the UI gets nothing.

function GateFrame({ children, inline }: { children: React.ReactNode; inline?: boolean }) {
  // Inline: inside the app frame (which already has the top bar). Otherwise a full page of its own.
  if (inline)
    return <div className="flex min-h-[60svh] flex-col items-center justify-center px-6 py-16 text-center">{children}</div>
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

/** `inline` when it sits inside the app frame (the shell already supplies the top bar). */
export function RequireMember({
  children,
  inline,
  reason = "Posting, saving and reviewing need an account. Browsing never does.",
}: {
  children: React.ReactNode
  inline?: boolean
  /** What to tell a signed-out visitor about why this page needs an account. */
  reason?: string
}) {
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
      <GateFrame inline={inline}>
        <Headline light="Log in" bold="to continue." className="md:text-7xl" />
        <p className="mt-4 max-w-sm text-sm text-balance text-muted-foreground md:text-base">
          {reason}
        </p>
        <div className="mt-8 flex items-center gap-3">
          <Button className="rounded-full px-5" onClick={signUp}>
            Join
          </Button>
          <Button variant="outline" className="rounded-full px-5" onClick={signIn}>
            Log in
          </Button>
        </div>
      </GateFrame>
    )

  if (viewer.status === "banned")
    return (
      <GateFrame inline={inline}>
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
