import * as React from "react"
import { Navigate } from "react-router-dom"
import { useAuth } from "@workos-inc/authkit-react"
import { toastError } from "@/lib/errors"

/**
 * WorkOS's "sign-in endpoint": where it sends someone whose sign-in didn't start in this app
 * (a link in an email, a bookmarked sign-in page), so it can be started properly from here.
 */
export default function Login() {
  const { isLoading, user, signIn } = useAuth()
  const started = React.useRef(false)

  React.useEffect(() => {
    // `signIn` does nothing until AuthKit has finished loading.
    if (isLoading || user || started.current) return
    started.current = true
    void signIn({ state: { returnTo: "/feed" } }).catch(toastError)
  }, [isLoading, user, signIn])

  if (!isLoading && user) return <Navigate to="/feed" replace />

  return (
    <div className="on-room flex h-svh items-center justify-center font-mono text-xs tracking-widest text-muted-foreground">
      TAKING YOU TO SIGN IN…
    </div>
  )
}
