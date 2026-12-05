import * as React from "react"
import { Link, useParams } from "react-router-dom"
import { useMutation, useQuery } from "convex/react"
import { ArrowLeftIcon, LockIcon, SendIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Textarea } from "@/components/ui/textarea"
import { Skeleton } from "@/components/ui/skeleton"
import { ArtifactCover } from "@/components/ArtifactCover"
import { ChatGate } from "@/components/chat-keys"
import { PersonAvatar } from "@/components/gallery-bits"
import { cn } from "@/lib/utils"
import { relativeDate } from "@/lib/gallery"
import { decryptPayload, encryptPayload, safetyCode, type Payload } from "@/lib/chat-crypto"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

type Keys = { privateKey: CryptoKey; publicKey: string }
type Sealed = { ciphertext: string; iv: string; senderPub: string; recipientPub: string; fromMe: boolean }

/** Decrypt one sealed message in the browser. `undefined` while working, `null` if unreadable. */
function useOpened(m: Sealed, keys: Keys) {
  const [out, setOut] = React.useState<Payload | null | undefined>(undefined)
  React.useEffect(() => {
    let live = true
    void decryptPayload(keys.privateKey, m.fromMe ? m.recipientPub : m.senderPub, m).then((p) => live && setOut(p))
    return () => {
      live = false
    }
  }, [keys.privateKey, m.ciphertext, m.iv, m.fromMe, m.senderPub, m.recipientPub]) // eslint-disable-line react-hooks/exhaustive-deps
  return out
}

function InboxRow({ c, keys, active }: { c: NonNullable<typeof api.messages.inbox._returnType>[number]; keys: Keys; active: boolean }) {
  const opened = useOpened({ ...c, fromMe: c.lastFromMe }, keys)
  const preview =
    opened === undefined ? "…" : opened === null ? "Can't be read on this device" : opened.note || "Shared an artifact"
  return (
    <Link
      to={`/messages/${c.person.handle}`}
      className={cn("flex items-center gap-3 rounded-2xl px-3 py-3 hover:bg-muted", active && "bg-muted")}
    >
      <PersonAvatar person={c.person} className="size-10" />
      <div className="min-w-0 flex-1">
        <p className={cn("truncate text-sm", c.unread && "font-semibold")}>{c.person.name}</p>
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
  const inbox = useQuery(api.messages.inbox)
  const people = useQuery(api.follows.connections)
  const known = new Set(inbox?.map((c) => c.person.handle))
  const fresh = people?.filter((p) => !known.has(p.handle)) ?? []

  if (inbox === undefined) return <Skeleton className="h-64 rounded-3xl" />
  return (
    <div className="space-y-1">
      {inbox.map((c) => (
        <InboxRow key={c.person.handle} c={c} keys={keys} active={active === c.person.handle} />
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
        <p className="px-3 py-6 text-sm text-muted-foreground">Nothing yet. Follow people and get followed back to start chatting.</p>
      )}
    </div>
  )
}

function SharedArtifact({ id }: { id: string }) {
  const res = useQuery(api.artifacts.get, { id })
  if (res === undefined) return <Skeleton className="h-16 w-64 rounded-2xl" />
  if (res === null || res.artifact.status !== "live")
    return <p className="text-xs text-muted-foreground italic">An artifact was shared here, but it's no longer available.</p>
  const a = res.artifact
  return (
    <Link to={`/a/${a._id}`} className="flex w-64 items-center gap-3 rounded-2xl border bg-card p-2 hover:bg-muted">
      <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-12 rounded-xl" />
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{a.title}</p>
        <p className="truncate text-xs text-muted-foreground">{a.category.name}</p>
      </div>
    </Link>
  )
}

function Bubble({ m, keys }: { m: NonNullable<typeof api.messages.thread._returnType>["messages"][number]; keys: Keys }) {
  const p = useOpened(m, keys)
  return (
    <div className={cn("flex flex-col gap-1", m.fromMe ? "items-end" : "items-start")}>
      {p === undefined ? null : p === null ? (
        <p className="rounded-2xl border border-dashed px-3.5 py-2 text-xs text-muted-foreground italic">
          This message can't be read (chat keys were reset).
        </p>
      ) : (
        <>
          {p.artifactId && <SharedArtifact id={p.artifactId} />}
          {p.note && (
            <p className={cn("max-w-[80%] rounded-2xl px-3.5 py-2 text-sm whitespace-pre-wrap", m.fromMe ? "bg-foreground text-background" : "bg-muted")}>
              {p.note}
            </p>
          )}
        </>
      )}
      <span className="font-mono text-[0.65rem] text-muted-foreground">{relativeDate(m.sentAt)}</span>
    </div>
  )
}

function Thread({ handle, keys }: { handle: string; keys: Keys }) {
  const thread = useQuery(api.messages.thread, { handle })
  const send = useMutation(api.messages.send)
  const markRead = useMutation(api.messages.markRead)
  const [note, setNote] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [code, setCode] = React.useState<string | null>(null)
  const endRef = React.useRef<HTMLDivElement>(null)
  const count = thread?.messages.length ?? 0
  const theirKey = thread?.theirKey ?? null

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" })
    if (count > 0) void markRead({ handle })
  }, [count, handle, markRead])

  React.useEffect(() => {
    if (theirKey) void safetyCode(keys.publicKey, theirKey).then(setCode)
  }, [keys.publicKey, theirKey])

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
    if (!note.trim() || !theirKey) return
    setBusy(true)
    const sealed = await encryptPayload(keys.privateKey, theirKey, { note: note.trim() })
    const ok = await run(() =>
      send({ toHandle: handle, ...sealed, senderPub: keys.publicKey, recipientPub: theirKey }).then(() => true)
    )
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
        <div className="min-w-0">
          <Link to={`/u/${thread.person.handle}`} className="text-sm font-semibold hover:underline">
            {thread.person.name}
          </Link>
          <p className="flex items-center gap-1 text-[0.7rem] text-muted-foreground">
            <LockIcon className="size-3" /> End-to-end encrypted
            {theirKey && code && <span className="font-mono"> · code {code}</span>}
          </p>
        </div>
      </div>
      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {thread.messages.length === 0 && (
          <p className="py-10 text-center text-sm text-muted-foreground">Say hi, or send them something from an artifact page.</p>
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
      ) : !theirKey ? (
        <p className="border-t p-4 text-center text-sm text-muted-foreground">
          {thread.person.name} hasn't turned on private chat yet. You can message once they do.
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
          <Button type="submit" size="icon" className="rounded-full" disabled={busy || !note.trim()} aria-label="Send">
            <SendIcon />
          </Button>
        </form>
      )}
    </div>
  )
}

export default function Messages() {
  const { handle } = useParams()
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-3xl font-semibold tracking-tight">Messages</h1>
      <ChatGate>
        {(keys) => (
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
                    <EmptyDescription>Notes and shared artifacts are end-to-end encrypted, only you and they can read them.</EmptyDescription>
                  </EmptyHeader>
                </Empty>
              )}
            </div>
          </div>
        )}
      </ChatGate>
    </div>
  )
}
