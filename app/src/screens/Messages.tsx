import * as React from "react"
import { Link, useParams } from "react-router-dom"
import { useMutation, useQuery } from "convex/react"
import { ArrowLeftIcon, SendIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { ArtifactCover } from "@/components/ArtifactCover"
import { PersonAvatar } from "@/components/gallery-bits"
import { cn } from "@/lib/utils"
import { relativeDate } from "@/lib/gallery"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

function Inbox({ active }: { active?: string }) {
  const inbox = useQuery(api.messages.inbox)
  const people = useQuery(api.follows.connections)
  const known = new Set(inbox?.map((c) => c.person.handle))
  const fresh = people?.filter((p) => !known.has(p.handle)) ?? []

  if (inbox === undefined) return <Skeleton className="h-64 rounded-3xl" />
  return (
    <div className="space-y-1">
      {inbox.map((c) => (
        <Link
          key={c.person.handle}
          to={`/messages/${c.person.handle}`}
          className={cn("flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-muted", active === c.person.handle && "bg-muted")}
        >
          <PersonAvatar person={c.person} className="size-10" />
          <div className="min-w-0 flex-1">
            <p className={cn("truncate text-sm", c.unread && "font-semibold")}>{c.person.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {c.lastFromMe ? "You: " : ""}
              {c.lastPreview}
            </p>
          </div>
          {c.unread && <span className="size-2.5 rounded-full bg-glow" />}
        </Link>
      ))}
      {fresh.length > 0 && (
        <>
          <p className="px-3 pt-4 pb-1 font-mono text-[0.7rem] tracking-widest text-muted-foreground uppercase">Start a chat</p>
          {fresh.map((p) => (
            <Link key={p._id} to={`/messages/${p.handle}`} className="flex items-center gap-3 rounded-2xl px-3 py-2 hover:bg-muted">
              <PersonAvatar person={p} className="size-8" />
              <span className="text-sm">{p.name}</span>
            </Link>
          ))}
        </>
      )}
      {inbox.length === 0 && fresh.length === 0 && (
        <p className="px-3 py-6 text-sm text-muted-foreground">
          Nothing yet. Follow people and get followed back to start chatting.
        </p>
      )}
    </div>
  )
}

function Thread({ handle }: { handle: string }) {
  const thread = useQuery(api.messages.thread, { handle })
  const send = useMutation(api.messages.send)
  const markRead = useMutation(api.messages.markRead)
  const [note, setNote] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const endRef = React.useRef<HTMLDivElement>(null)
  const count = thread?.messages.length ?? 0

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
    if (count > 0) void markRead({ handle })
  }, [count, handle, markRead])

  if (thread === undefined) return <Skeleton className="h-96 rounded-3xl" />
  if (thread === null)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>No one here by that name.</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )

  const submit = async () => {
    if (!note.trim()) return
    setBusy(true)
    const ok = await run(() => send({ toHandle: handle, note }).then(() => true))
    setBusy(false)
    if (ok) setNote("")
  }

  return (
    <div className="flex h-[70vh] flex-col rounded-3xl border">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Button variant="ghost" size="icon" className="rounded-full md:hidden" asChild>
          <Link to="/messages" aria-label="Back">
            <ArrowLeftIcon />
          </Link>
        </Button>
        <PersonAvatar person={thread.person} className="size-9" />
        <Link to={`/u/${thread.person.handle}`} className="text-sm font-semibold hover:underline">
          {thread.person.name}
        </Link>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {thread.messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">Say hi, or send them something from an artifact page.</p>
        )}
        {thread.messages.map((m) => (
          <div key={m._id} className={cn("flex flex-col gap-1", m.fromMe ? "items-end" : "items-start")}>
            {m.artifact && (
              <Link
                to={`/a/${m.artifact._id}`}
                className="flex w-64 items-center gap-3 rounded-2xl border bg-card p-2 hover:bg-muted"
              >
                <ArtifactCover artifact={m.artifact} aspect="square" showMonogram={false} className="size-12 rounded-xl" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{m.artifact.title}</p>
                  <p className="truncate text-xs text-muted-foreground">{m.artifact.category.name}</p>
                </div>
              </Link>
            )}
            {m.artifactGone && <p className="text-xs text-muted-foreground italic">An artifact was shared here, but it's no longer available.</p>}
            {m.note && (
              <p className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap", m.fromMe ? "bg-foreground text-background" : "bg-muted")}>
                {m.note}
              </p>
            )}
            <span className="font-mono text-[0.65rem] text-muted-foreground">{relativeDate(m.sentAt)}</span>
          </div>
        ))}
        <div ref={endRef} />
      </div>
      {thread.connected ? (
        <form
          className="flex items-end gap-2 border-t p-3"
          onSubmit={(e) => {
            e.preventDefault()
            void submit()
          }}
        >
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault()
                void submit()
              }
            }}
            maxLength={500}
            rows={1}
            placeholder="Write a note…"
            className="min-h-10 resize-none"
          />
          <Button type="submit" size="icon" className="rounded-full" disabled={busy || !note.trim()} aria-label="Send">
            <SendIcon />
          </Button>
        </form>
      ) : (
        <p className="border-t p-4 text-center text-sm text-muted-foreground">
          You're no longer connected. Follow each other again to keep chatting.
        </p>
      )}
    </div>
  )
}

export default function Messages() {
  const { handle } = useParams()
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Messages</h1>
      <div className="grid gap-6 md:grid-cols-[300px_1fr]">
        <div className={cn(handle && "hidden md:block")}>
          <Inbox active={handle} />
        </div>
        <div className={cn(!handle && "hidden md:block")}>
          {handle ? (
            <Thread key={handle} handle={handle} />
          ) : (
            <Empty className="border">
              <EmptyHeader>
                <EmptyTitle>Pick a chat</EmptyTitle>
                <EmptyDescription>Notes and shared artifacts from people you're connected to show up here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          )}
        </div>
      </div>
    </div>
  )
}
