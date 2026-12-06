import * as React from "react"
import { Link } from "react-router-dom"
import { useMutation, useQuery } from "convex/react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { PersonAvatar } from "@/components/gallery-bits"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

export type FollowTab = "followers" | "following"

type Row = NonNullable<typeof api.follows.followers._returnType>[number]

function PersonRow({ p, onNavigate }: { p: Row; onNavigate: () => void }) {
  const follow = useMutation(api.follows.follow)
  const unfollow = useMutation(api.follows.unfollow)
  const [busy, setBusy] = React.useState(false)
  const toggle = async () => {
    setBusy(true)
    await run(() => (p.iFollow ? unfollow({ handle: p.handle }) : follow({ handle: p.handle })))
    setBusy(false)
  }
  return (
    <li className="flex items-center gap-3 py-2">
      <Link to={`/u/${p.handle}`} onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-3">
        <PersonAvatar person={p} className="size-10" />
        <span className="min-w-0">
          <span className="block truncate text-sm font-medium">{p.name}</span>
          <span className="block truncate font-mono text-xs text-muted-foreground">@{p.handle}</span>
        </span>
      </Link>
      {!p.isMe && (
        <Button
          size="sm"
          variant={p.iFollow ? "outline" : "default"}
          className="rounded-full"
          disabled={busy}
          onClick={() => void toggle()}
        >
          {p.iFollow ? "Following" : p.followsMe ? "Follow back" : "Follow"}
        </Button>
      )}
    </li>
  )
}

function List({ handle, tab, onNavigate }: { handle: string; tab: FollowTab; onNavigate: () => void }) {
  const followers = useQuery(api.follows.followers, tab === "followers" ? { handle } : "skip")
  const following = useQuery(api.follows.following, tab === "following" ? { handle } : "skip")
  const rows = tab === "followers" ? followers : following
  if (rows === undefined)
    return (
      <div className="space-y-3 py-2">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-10 rounded-xl" />
        ))}
      </div>
    )
  if (rows.length === 0)
    return (
      <p className="py-10 text-center text-sm text-muted-foreground">
        {tab === "followers" ? "No followers yet." : "Not following anyone yet."}
      </p>
    )
  return (
    <ul className="divide-y">
      {rows.map((p) => (
        <PersonRow key={p._id} p={p} onNavigate={onNavigate} />
      ))}
    </ul>
  )
}

/** Who follows a person, and who they follow, with follow / unfollow right in the list. */
export function FollowListDialog({
  handle,
  name,
  tab,
  onTabChange,
  onClose,
}: {
  handle: string
  name: string
  /** null = closed. */
  tab: FollowTab | null
  onTabChange: (t: FollowTab) => void
  onClose: () => void
}) {
  return (
    <Dialog open={tab !== null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription className="font-mono">@{handle}</DialogDescription>
        </DialogHeader>
        {tab && (
          <>
            <Tabs value={tab} onValueChange={(t) => onTabChange(t as FollowTab)}>
              <TabsList className="w-full">
                <TabsTrigger value="followers">Followers</TabsTrigger>
                <TabsTrigger value="following">Following</TabsTrigger>
              </TabsList>
            </Tabs>
            <div className="max-h-[50vh] min-h-32 overflow-y-auto">
              <List handle={handle} tab={tab} onNavigate={onClose} />
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
