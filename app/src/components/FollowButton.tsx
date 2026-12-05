import { Link } from "react-router-dom"
import { useMutation, useQuery } from "convex/react"
import { CheckIcon, MessageCircleIcon, UserPlusIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { useSession } from "@/components/session"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

/** Follow / Following / Connect-back, plus a Message button once you're connected. */
export function FollowButton({ handle, name }: { handle: string; name: string }) {
  const { requireSignIn, viewer } = useSession()
  const status = useQuery(api.follows.status, viewer ? { handle } : "skip")
  const follow = useMutation(api.follows.follow)
  const unfollow = useMutation(api.follows.unfollow)

  if (!status) return null
  const label = status.following ? (status.connected ? "Connected" : "Following") : status.followedBy ? "Connect" : "Follow"

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant={status.following ? "outline" : "default"}
        className="rounded-full"
        onClick={() =>
          requireSignIn("follow people", async () => {
            if (status.following) {
              await run(() => unfollow({ handle }))
            } else {
              const ok = await run(() => follow({ handle }).then(() => true))
              if (ok) toast(status.followedBy ? `You're now connected with ${name}` : `Following ${name}`)
            }
          })
        }
      >
        {status.connected ? <CheckIcon /> : !status.following && <UserPlusIcon />}
        {label}
      </Button>
      {status.connected && (
        <Button variant="outline" className="rounded-full" asChild>
          <Link to={`/messages/${handle}`}>
            <MessageCircleIcon /> Message
          </Link>
        </Button>
      )}
    </div>
  )
}
