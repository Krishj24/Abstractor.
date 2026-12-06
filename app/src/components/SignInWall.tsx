import { LockIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useSession } from "@/components/session"
import { cn } from "@/lib/utils"

/**
 * The invitation shown where a signed-out visitor hits the edge of the free look: the live
 * artifact, the rest of the feed, the full chart. Sign-in returns them to the same page.
 */
export function SignInWall({
  title,
  children,
  className,
}: {
  title: string
  children?: React.ReactNode
  className?: string
}) {
  const { signIn, signUp, isLoading } = useSession()
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed bg-card/60 px-6 py-10 text-center",
        className
      )}
    >
      <LockIcon className="size-5 text-muted-foreground" />
      <p className="text-lg font-semibold tracking-tight text-balance">{title}</p>
      {children && <p className="max-w-sm text-sm text-balance text-muted-foreground">{children}</p>}
      <div className="mt-2 flex items-center gap-3">
        <Button className="rounded-full px-5" disabled={isLoading} onClick={signUp}>
          Join free
        </Button>
        <Button variant="outline" className="rounded-full px-5" disabled={isLoading} onClick={signIn}>
          Log in
        </Button>
      </div>
    </div>
  )
}
