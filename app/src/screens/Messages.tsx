import * as React from "react"
import { Link, useParams } from "react-router-dom"
import { useConvex, useMutation, useQuery } from "convex/react"
import { ArrowLeftIcon, LockIcon, SendIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { ArtifactCover } from "@/components/ArtifactCover"
import { useChatKeys } from "@/components/chat-keys"
import { useSession } from "@/components/session"
import { PersonAvatar } from "@/components/gallery-bits"
import { cn } from "@/lib/utils"
import { relativeDate } from "@/lib/gallery"
import {
  open,
  seal,
  type DeviceKeys,
  type Payload,
  type Sealed,
} from "@/lib/chat-crypto"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

type Keys = DeviceKeys

/** Open one sealed message in the browser. `undefined` while working, `null` if unreadable. */
function useOpened(sealed: Sealed, keys: Keys) {
  const [out, setOut] = React.useState<Payload | null | undefined>(undefined)
  const { senderPub, iv, ciphertext, envelope } = sealed
  React.useEffect(() => {
    let live = true
    void open(keys, { senderPub, iv, ciphertext, envelope }).then(
      (p) => live && setOut(p)
    )
    return () => {
      live = false
    }
  }, [keys, senderPub, iv, ciphertext, envelope?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  return out
}

function InboxRow({
  c,
  keys,
  active,
}: {
  c: NonNullable<typeof api.messages.inbox._returnType>[number]
  keys: Keys
  active: boolean
}) {
  const opened = useOpened(c.sealed, keys)
  const preview =
    opened === undefined
      ? "…"
      : opened === null
        ? "Sent before this device was set up"
        : opened.note || "Shared an artifact"
  return (
    <Link
      to={`/messages/${c.person.handle}`}
      className={cn(
        "flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-muted",
        active && "bg-muted"
      )}
    >
      <PersonAvatar person={c.person} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm", c.unread && "font-semibold")}>
          {c.person.name}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {c.lastFromMe ? "You: " : ""}
          {preview}
        </p>
      </div>
      {c.unread && <span className="size-2.5 rounded-full bg-glow" />}
    </Link>
  )
}

function Inbox({ active, keys }: { active?: string; keys: Keys }) {
  const inbox = useQuery(api.messages.inbox, { deviceId: keys.deviceId })
  const { me } = useSession()
  // Everyone I follow or who follows me. Only mutual follows can chat; the rest are shown with
  // what's missing so it's clear how to get there.
  const following = useQuery(api.follows.following, me ? { handle: me } : "skip")
  const followers = useQuery(api.follows.followers, me ? { handle: me } : "skip")
  const known = new Set(inbox?.map((c) => c.person.handle))
  const byHandle = new Map<string, NonNullable<typeof following>[number]>()
  for (const p of [...(following ?? []), ...(followers ?? [])]) byHandle.set(p.handle, p)
  const fresh = [...byHandle.values()]
    .filter((p) => !known.has(p.handle))
    .sort((a, b) => Number(b.iFollow && b.followsMe) - Number(a.iFollow && a.followsMe) || a.name.localeCompare(b.name))

  if (inbox === undefined) return <Skeleton className="h-64 rounded-3xl" />
  return (
    <div className="space-y-1">
      {inbox.map((c) => (
        <InboxRow
          key={c.person.handle}
          c={c}
          keys={keys}
          active={active === c.person.handle}
        />
      ))}
      {fresh.length > 0 && (
        <>
          <p className="px-3 pt-4 pb-1 font-mono text-[0.7rem] tracking-widest text-muted-foreground uppercase">
            Start a chat
          </p>
          {fresh.map((p) => {
            const mutual = p.iFollow && p.followsMe
            return (
              <Link
                key={p._id}
                to={mutual ? `/messages/${p.handle}` : `/u/${p.handle}`}
                className="flex items-center gap-3 rounded-2xl px-3 py-2 hover:bg-muted"
              >
                <PersonAvatar person={p} className="size-8" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{p.name}</span>
                  {!mutual && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {p.followsMe ? "Follows you. Follow back to chat" : "Waiting for them to follow back"}
                    </span>
                  )}
                </span>
              </Link>
            )
          })}
        </>
      )}
      {inbox.length === 0 && fresh.length === 0 && (
        <p className="px-3 py-6 text-sm text-muted-foreground">
          Nothing yet. Follow people and get followed back to start chatting. Find them from a profile or the gallery.
        </p>
      )}
    </div>
  )
}

function SharedArtifact({ id }: { id: string }) {
  const res = useQuery(api.artifacts.get, { id })
  if (res === undefined) return <Skeleton className="h-16 w-64 rounded-2xl" />
  if (res === null || res.artifact.status !== "live")
    return (
      <p className="text-xs text-muted-foreground italic">
        An artifact was shared here, but it's no longer available.
      </p>
    )
  const a = res.artifact
  return (
    <Link
      to={`/a/${a._id}`}
      className="flex w-64 items-center gap-3 rounded-2xl border bg-card p-2 hover:bg-muted"
    >
      <ArtifactCover
        artifact={a}
        aspect="square"
        showMonogram={false}
        className="size-12 rounded-xl"
      />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{a.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          {a.category.name}
        </p>
      </div>
    </Link>
  )
}

function Bubble({
  m,
  keys,
}: {
  m: NonNullable<typeof api.messages.thread._returnType>["messages"][number]
  keys: Keys
}) {
  const p = useOpened(m.sealed, keys)
  return (
    <div
      className={cn(
        "flex flex-col gap-1",
        m.fromMe ? "items-end" : "items-start"
      )}
    >
      {p === undefined ? null : p === null ? (
        <p className="rounded-2xl border border-dashed px-3.5 py-2 text-xs text-muted-foreground italic">
          Sent before this device was set up, so it can't be opened here.{" "}
          <Link to="/settings#chat-backup" className="underline">
            Restore from backup
          </Link>
        </p>
      ) : (
        <>
          {p.artifactId && <SharedArtifact id={p.artifactId} />}
          {p.note && (
            <p
              className={cn(
                "max-w-[80%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap",
                m.fromMe ? "bg-foreground text-background" : "bg-muted"
              )}
            >
              {p.note}
            </p>
          )}
        </>
      )}
      <span className="font-mono text-[0.65rem] text-muted-foreground">
        {relativeDate(m.sentAt)}
      </span>
    </div>
  )
}

function Thread({ handle, keys }: { handle: string; keys: Keys }) {
  // The newest page of the chat; "Show earlier messages" widens it, so the whole history
  // stays reachable.
  const [limit, setLimit] = React.useState(100)
  const thread = useQuery(api.messages.thread, {
    handle,
    deviceId: keys.deviceId,
    limit,
  })
  const convex = useConvex()
  const send = useMutation(api.messages.send)
  const markRead = useMutation(api.messages.markRead)
  const [note, setNote] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const endRef = React.useRef<HTMLDivElement>(null)
  // Changes only when a message arrives at the end, not when earlier ones are loaded above.
  const lastId = thread?.messages.at(-1)?._id

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
    if (lastId) void markRead({ handle })
  }, [lastId, handle, markRead])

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
    try {
      const devices = await convex.query(api.chat.devicesFor, { handle })
      if (!devices || devices.theirs.length === 0) return
      const sealed = await seal(keys, [...devices.mine, ...devices.theirs], {
        note: note.trim(),
      })
      const ok = await run(() =>
        send({ toHandle: handle, ...sealed }).then(() => true)
      )
      if (ok) setNote("")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex h-[70vh] flex-col rounded-3xl border">
      <div className="flex items-center gap-3 border-b px-4 py-3">
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full md:hidden"
          asChild
        >
          <Link to="/messages" aria-label="Back">
            <ArrowLeftIcon />
          </Link>
        </Button>
        <PersonAvatar person={thread.person} className="size-9" />
        <div className="min-w-0">
          <Link
            to={`/u/${thread.person.handle}`}
            className="text-sm font-semibold hover:underline"
          >
            {thread.person.name}
          </Link>
          <p className="flex items-center gap-1 text-[0.7rem] text-muted-foreground">
            <LockIcon className="size-3" /> End-to-end encrypted
          </p>
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {thread.hasMore && (
          <div className="flex justify-center">
            <Button
              variant="ghost"
              size="sm"
              className="rounded-full"
              onClick={() => setLimit((l) => l + 100)}
            >
              Show earlier messages
            </Button>
          </div>
        )}
        {thread.messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">
            Say hi, or send them something from an artifact page.
          </p>
        )}
        {thread.messages.map((m) => (
          <Bubble key={m._id} m={m} keys={keys} />
        ))}
        <div ref={endRef} />
      </div>
      {!thread.connected ? (
        <p className="border-t p-4 text-center text-sm text-muted-foreground">
          You're not connected. Follow each other to chat.
        </p>
      ) : !thread.canReceive ? (
        <p className="border-t p-4 text-center text-sm text-muted-foreground">
          {thread.person.name} hasn't opened Abstractor since chat was added, so
          they can't receive messages yet.
        </p>
      ) : (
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
          <Button
            type="submit"
            size="icon"
            className="rounded-full"
            disabled={busy || !note.trim()}
            aria-label="Send"
          >
            <SendIcon />
          </Button>
        </form>
      )}
    </div>
  )
}

export default function Messages() {
  const { handle } = useParams()
  const keys = useChatKeys()
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Messages</h1>
      {!keys ? (
        <Skeleton className="h-64 rounded-3xl" />
      ) : (
        <div className="grid gap-6 md:grid-cols-[300px_1fr]">
          <div className={cn(handle && "hidden md:block")}>
            <Inbox active={handle} keys={keys} />
          </div>
          <div className={cn(!handle && "hidden md:block")}>
            {handle ? (
              <Thread key={handle} handle={handle} keys={keys} />
            ) : (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyTitle>Pick a chat</EmptyTitle>
                  <EmptyDescription>
                    Notes and shared artifacts are end-to-end encrypted: only
                    you and they can read them.
                  </EmptyDescription>
                </EmptyHeader>
              </Empty>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
