import * as React from "react"
import { Link } from "react-router-dom"
import { useMutation, useQuery } from "convex/react"
import { BellIcon, SendIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Skeleton } from "@/components/ui/skeleton"
import { PersonAvatar } from "@/components/gallery-bits"
import { cn } from "@/lib/utils"
import { api } from "../../convex/_generated/api"

// The two icons in the header for signed-in members: a paper plane that opens chat, and a bell
// for follows, messages and shared artifacts.

/** If a count query ever fails, only that icon's badge goes; the header and page carry on. */
class Boundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function Badge({ n }: { n: number }) {
  if (n <= 0) return null
  return (
    <span className="absolute -top-0.5 -right-0.5 flex min-w-4 items-center justify-center rounded-full bg-glow px-1 font-mono text-[0.6rem] leading-4 font-semibold text-glow-foreground ring-2 ring-board">
      {n > 9 ? "9+" : n}
    </span>
  )
}

function MessagesBadge() {
  return <Badge n={useQuery(api.messages.unreadCount) ?? 0} />
}

function BellBadge() {
  const n = useQuery(api.notifications.unreadCount) ?? 0
  return <Badge n={n > 99 ? 99 : n} />
}

function timeAgo(ms: number) {
  const s = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (s < 60) return "just now"
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" })
}

type Item = NonNullable<typeof api.notifications.list._returnType>[number]

function describe(n: Item) {
  switch (n.kind) {
    case "follow":
      return { to: `/u/${n.actor.handle}`, text: "started following you" }
    case "share":
      return {
        to: `/messages/${n.actor.handle}`,
        text: n.artifact ? (
          <>
            shared <span className="font-medium">“{n.artifact.title}”</span> with you
          </>
        ) : (
          "shared an artifact with you"
        ),
      }
    case "message":
      return {
        to: `/messages/${n.actor.handle}`,
        text: n.count > 1 ? `sent you ${n.count} messages` : "sent you a message",
      }
  }
}

function NotificationList({ onNavigate }: { onNavigate: () => void }) {
  const items = useQuery(api.notifications.list)
  if (items === undefined)
    return (
      <div className="space-y-2 p-3">
        {Array.from({ length: 3 }).map((_, i) => (
          <Skeleton key={i} className="h-12 rounded-xl" />
        ))}
      </div>
    )
  if (items.length === 0)
    return <p className="px-4 py-10 text-center text-sm text-muted-foreground">Nothing yet. Follows, messages and shares land here.</p>
  return (
    <ul className="max-h-[60vh] overflow-y-auto p-1">
      {items.map((n) => {
        const d = describe(n)
        return (
          <li key={n._id}>
            <Link to={d.to} onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-3 py-2.5 hover:bg-muted">
              <PersonAvatar person={n.actor} className="size-9" />
              <p className="min-w-0 flex-1 text-sm">
                <span className="font-semibold">{n.actor.name}</span> {d.text}
                <span className="block font-mono text-[0.65rem] text-muted-foreground">{timeAgo(n.at)}</span>
              </p>
              {!n.read && <span aria-label="New" className="size-2 shrink-0 rounded-full bg-glow" />}
            </Link>
          </li>
        )
      })}
    </ul>
  )
}

function Bell() {
  const [open, setOpen] = React.useState(false)
  const markAllRead = useMutation(api.notifications.markAllRead)
  const unread = useQuery(api.notifications.unreadCount) ?? 0
  // The list stays marked as new while it's open; it's marked read as soon as it's put away
  // (or you tap through), so the badge clears after you've seen it.
  const onOpenChange = (o: boolean) => {
    setOpen(o)
    if (!o && unread > 0) void markAllRead()
  }
  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative rounded-full" aria-label="Notifications">
          <BellIcon />
          <Boundary>
            <BellBadge />
          </Boundary>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[22rem] max-w-[calc(100vw-2rem)] gap-0 p-0">
        <p className="border-b px-4 py-3 text-sm font-semibold">Notifications</p>
        <NotificationList onNavigate={() => onOpenChange(false)} />
      </PopoverContent>
    </Popover>
  )
}

export function HeaderSocial({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button variant="ghost" size="icon" className="relative rounded-full" asChild>
        <Link to="/messages" aria-label="Messages">
          <SendIcon />
          <Boundary>
            <MessagesBadge />
          </Boundary>
        </Link>
      </Button>
      <Bell />
    </div>
  )
}
