import type { FunctionReturnType } from "convex/server"
import { LockIcon, StarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { ArtifactCover } from "@/components/ArtifactCover"
import { averageStars } from "@/lib/artifact-view"
import type { api } from "../../convex/_generated/api"

export type Peek = FunctionReturnType<typeof api.peek.sneak>[number]

/**
 * A closer look at one artifact for someone who hasn't logged in or signed up yet: the cover,
 * the pitch, who made it. The live thing itself is the members' part, and signing in from here
 * lands them straight on it.
 */
export function PeekDialog({
  peek,
  onClose,
  onSignIn,
  onSignUp,
}: {
  peek: Peek | null
  onClose: () => void
  onSignIn: (returnTo: string) => void
  onSignUp: (returnTo: string) => void
}) {
  const rating = peek ? averageStars(peek) : null
  const to = peek ? `/a/${peek._id}` : "/feed"
  return (
    <Dialog open={peek !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md">
        {peek && (
          <>
            <ArtifactCover artifact={peek} aspect="wide" showMonogram={false} className="w-full" />
            <div className="space-y-4 p-6">
              <div className="space-y-1.5">
                <p className="font-mono text-[0.7rem] tracking-[0.25em] text-muted-foreground uppercase">
                  {peek.category.name}
                  {peek.weeklyRank !== null && <span className="text-foreground"> · #{peek.weeklyRank} this week</span>}
                </p>
                <DialogTitle className="text-2xl leading-tight font-bold tracking-tight">
                  {peek.title}
                </DialogTitle>
                <DialogDescription className="text-base text-foreground/80">{peek.pitch}</DialogDescription>
              </div>
              <p className="flex items-center gap-3 text-sm text-muted-foreground">
                <span>by {peek.creatorName}</span>
                {rating !== null && (
                  <span className="flex items-center gap-1">
                    <StarIcon className="size-3.5 fill-current" />
                    {rating.toFixed(1)}
                    <span className="opacity-70">({peek.reviewCount})</span>
                  </span>
                )}
              </p>
              <div className="rounded-xl border border-dashed p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <LockIcon className="size-4" /> Trying it needs a free account
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Sign up in a few seconds and you'll land right on {peek.title}, ready to use.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button className="rounded-full px-5" onClick={() => onSignUp(to)}>
                    Sign up and try it
                  </Button>
                  <Button variant="outline" className="rounded-full px-5" onClick={() => onSignIn(to)}>
                    I have an account
                  </Button>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
