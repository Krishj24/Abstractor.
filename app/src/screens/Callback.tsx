import * as React from "react"
import { useNavigate } from "react-router-dom"
import { useAuth } from "@workos-inc/authkit-react"
import { RETURN_TO_KEY } from "@/components/session"

/** AuthKit redirects here after sign-in/up; AuthKitProvider exchanges the code, then we move on. */
export default function Callback() {
  const { isLoading } = useAuth()
  const navigate = useNavigate()

  React.useEffect(() => {
    if (isLoading) return
    const to = sessionStorage.getItem(RETURN_TO_KEY)
    sessionStorage.removeItem(RETURN_TO_KEY)
    navigate(
      to && to.startsWith("/") && !to.startsWith("//") && to !== "/callback"
        ? to
        : "/feed",
      { replace: true }
    )
  }, [isLoading, navigate])

  return (
    <div className="on-room flex h-svh items-center justify-center font-mono text-xs tracking-widest text-muted-foreground">
      SIGNING YOU IN…
    </div>
  )
}
