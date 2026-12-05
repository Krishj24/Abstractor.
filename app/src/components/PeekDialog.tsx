import * as React from "react"
import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { ExternalLinkIcon, PlayIcon, SparklesIcon, StarIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { ArtifactCover } from "@/components/ArtifactCover"
import { averageStars } from "@/lib/artifact-view"
import { api } from "../../convex/_generated/api"

export type Peek = FunctionReturnType<typeof api.peek.sneak>[number]

/**
 * A closer look at one artifact for someone who hasn't logged in or signed up yet: the cover,
 * the pitch, who made it, and a free go at the live thing itself, right here in the dialog. The
 * account comes after the taste: once they've tried it, signing in from here lands them straight
 * on the artifact's page, where saving, reviewing and drifting on are.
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
  const [trying, setTrying] = React.useState(false)
  // Each artifact starts on its cover; the live frame only loads on an explicit click.
  const peekId = peek?._id
  React.useEffect(() => setTrying(false), [peekId])

  const tryOut = useQuery(api.peek.tryOut, trying && peekId ? { id: peekId } : "skip")
  const rating = peek ? averageStars(peek) : null
  const to = peek ? `/a/${peek._id}` : "/feed"
  const live = trying && tryOut != null && tryOut.embeddable

  return (
    <Dialog open={peek !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent
        className={
          "max-h-[92svh] gap-0 overflow-y-auto p-0 " + (trying ? "sm:max-w-4xl" : "sm:max-w-md")
        }
      >
        {peek && (
          <>
            {live ? (
              // Someone else's page, running inside ours, in the same sandbox members get on the
              // artifact page: scripts, its own storage, forms, popups and dialogs, but no way to
              // send the whole tab elsewhere or start downloads.
              <iframe
                src={tryOut.url}
                title={peek.title}
                allowFullScreen
                sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-pointer-lock"
                referrerPolicy="strict-origin-when-cross-origin"
                // Capped by height so the sign-up prompt below stays in view on a short screen.
                className="h-[58svh] w-full bg-background md:aspect-[16/10] md:h-auto md:max-h-[52svh]"
              />
            ) : (
              <div className="relative">
                <ArtifactCover artifact={peek} aspect="wide" showMonogram={false} className="w-full" />
                {trying && tryOut === undefined && <Skeleton className="absolute inset-0 rounded-none" />}
              </div>
            )}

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

              {!trying && (
                <Button className="w-full rounded-full" size="lg" onClick={() => setTrying(true)}>
                  <PlayIcon /> Try it free
                </Button>
              )}

              {trying && tryOut === null && (
                <p className="text-sm text-muted-foreground">This one isn't available to try right now.</p>
              )}

              {/* A site that won't be framed still gets a free go: it opens in its own tab. */}
              {trying && tryOut && !tryOut.embeddable && (
                <div className="space-y-2">
                  <p className="text-sm text-muted-foreground">
                    This one doesn't allow itself to be shown inside other pages, so it opens in its own tab.
                  </p>
                  <Button className="rounded-full" asChild>
                    <a href={tryOut.url} target="_blank" rel="noreferrer">
                      Open {peek.title} <ExternalLinkIcon />
                    </a>
                  </Button>
                </div>
              )}

              {/* The nudge sits right under the thing, so it's there the moment they've had a play. */}
              <div className="rounded-xl border border-dashed p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <SparklesIcon className="size-4" />
                  {trying ? "Liked it? Keep going with a free account" : "Like what you see?"}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  Sign up in a few seconds to save it, leave a review, drift on to the next one and
                  come back to {peek.title} any time.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button className="rounded-full px-5" onClick={() => onSignUp(to)}>
                    Sign up free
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
