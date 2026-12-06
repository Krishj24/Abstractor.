import * as React from "react"
import { toast } from "sonner"
import { useConvex, useQuery } from "convex/react"
import {
  CheckIcon,
  CopyIcon,
  MailIcon,
  SearchIcon,
  SendIcon,
  Share2Icon,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerDescription,
} from "@/components/ui/drawer"
import { Input } from "@/components/ui/input"
import { PersonAvatar } from "@/components/gallery-bits"
import { useChatKeys } from "@/components/chat-keys"
import { useSession } from "@/components/session"
import { seal } from "@/lib/chat-crypto"
import { cn } from "@/lib/utils"
import { toastError } from "@/lib/errors"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"

// Share sheet: your connections up top (tap to pick, then send privately), and ways to share
// the artifact outside the app below.

type Artifact = { id: string; title: string }

function externalLinks(url: string, title: string) {
  const text = `Check out “${title}” on Abstractor`
  const u = encodeURIComponent(url)
  const t = encodeURIComponent(text)
  return [
    {
      label: "WhatsApp",
      href: `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`,
      tone: "bg-[#25D366]",
      mark: "W",
    },
    {
      label: "Telegram",
      href: `https://t.me/share/url?url=${u}&text=${t}`,
      tone: "bg-[#27A7E7]",
      mark: "T",
    },
    {
      label: "X",
      href: `https://twitter.com/intent/tweet?text=${t}&url=${u}`,
      tone: "bg-black",
      mark: "X",
    },
    {
      label: "LinkedIn",
      href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}`,
      tone: "bg-[#0A66C2]",
      mark: "in",
    },
  ]
}

export function SendButton({ artifact }: { artifact: Artifact }) {
  const { requireSignIn } = useSession()
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button
        variant="outline"
        className="rounded-full"
        onClick={() => requireSignIn("share artifacts", () => setOpen(true))}
      >
        <SendIcon /> Send
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="mx-auto max-w-lg">
          <DrawerHeader>
            <DrawerTitle>Send “{artifact.title}”</DrawerTitle>
            <DrawerDescription className="sr-only">
              Send this artifact to people or share it outside Abstractor
            </DrawerDescription>
          </DrawerHeader>
          {open && (
            <ShareBody artifact={artifact} onDone={() => setOpen(false)} />
          )}
        </DrawerContent>
      </Drawer>
    </>
  )
}

function ShareBody({
  artifact,
  onDone,
}: {
  artifact: Artifact
  onDone: () => void
}) {
  const keys = useChatKeys()
  const convex = useConvex()
  const people = useQuery(api.follows.connections)
  const [q, setQ] = React.useState("")
  const [picked, setPicked] = React.useState<string[]>([])
  const [note, setNote] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const url = `${window.location.origin}/a/${artifact.id}`
  const shown = (people ?? []).filter((p) =>
    `${p.name} ${p.handle}`.toLowerCase().includes(q.trim().toLowerCase())
  )

  const toggle = (handle: string) =>
    setPicked((cur) =>
      cur.includes(handle) ? cur.filter((h) => h !== handle) : [...cur, handle]
    )

  const sendAll = async () => {
    if (!keys || picked.length === 0) return
    setBusy(true)
    try {
      for (const handle of picked) {
        // Sealed separately for each person, on this device.
        const devices = await convex.query(api.chat.devicesFor, { handle })
        if (!devices || devices.theirs.length === 0)
          throw new Error("no devices")
        const sealed = await seal(keys, [...devices.mine, ...devices.theirs], {
          note: note.trim(),
          artifactId: artifact.id,
        })
        await convex.mutation(api.messages.send, {
          toHandle: handle,
          ...sealed,
          artifactId: artifact.id as Id<"artifacts">,
        })
      }
      toast(
        picked.length === 1
          ? `Sent to @${picked[0]}`
          : `Sent to ${picked.length} people`
      )
      onDone()
    } catch (err) {
      toastError(err)
    } finally {
      setBusy(false)
    }
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      toast("Link copied")
    } catch {
      toast.error("Couldn't copy the link.")
    }
  }
  const canNativeShare =
    typeof navigator !== "undefined" && "share" in navigator
  const nativeShare = () =>
    void navigator
      .share({
        title: artifact.title,
        text: `Check out “${artifact.title}” on Abstractor`,
        url,
      })
      .catch(() => {})

  return (
    <div className="flex min-h-0 flex-col gap-4 px-4 pb-5">
      <div className="relative">
        <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search"
          className="h-11 rounded-2xl bg-muted pl-9"
        />
      </div>

      <div className="max-h-[36vh] min-h-24 overflow-y-auto">
        {people === undefined ? null : people.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No connections yet. Follow someone and have them follow you back to
            send things privately.
          </p>
        ) : shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            No one by that name.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-x-2 gap-y-4">
            {shown.map((p) => {
              const on = picked.includes(p.handle)
              return (
                <button
                  key={p._id}
                  type="button"
                  disabled={!p.canChat}
                  onClick={() => toggle(p.handle)}
                  className={cn(
                    "flex flex-col items-center gap-1 rounded-2xl p-1 text-center",
                    !p.canChat && "opacity-40"
                  )}
                >
                  <span className="relative">
                    <PersonAvatar person={p} className="size-16" />
                    {on && (
                      <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground ring-2 ring-popover">
                        <CheckIcon className="size-3" />
                      </span>
                    )}
                  </span>
                  <span className="w-full truncate text-xs font-medium">
                    {p.handle}
                  </span>
                  <span className="w-full truncate text-[0.7rem] text-muted-foreground">
                    {p.canChat ? p.name : "not on chat yet"}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {picked.length > 0 && (
        <div className="space-y-2">
          <Input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Write a message…"
            className="h-11 rounded-2xl"
          />
          <Button
            className="w-full rounded-full"
            disabled={busy || !keys}
            onClick={() => void sendAll()}
          >
            <SendIcon />{" "}
            {picked.length === 1 ? "Send" : `Send to ${picked.length} people`}
          </Button>
          <p className="text-center text-[0.7rem] text-muted-foreground">
            End-to-end encrypted
          </p>
        </div>
      )}

      <div className="border-t pt-4">
        <p className="mb-3 text-xs font-medium text-muted-foreground">
          Share outside Abstractor
        </p>
        <div className="flex gap-4 overflow-x-auto pb-1">
          {externalLinks(url, artifact.title).map((l) => (
            <a
              key={l.label}
              href={l.href}
              target="_blank"
              rel="noreferrer"
              className="flex w-16 shrink-0 flex-col items-center gap-1.5"
            >
              <span
                className={cn(
                  "flex size-14 items-center justify-center rounded-2xl text-lg font-bold text-white",
                  l.tone
                )}
              >
                {l.mark}
              </span>
              <span className="text-xs">{l.label}</span>
            </a>
          ))}
          <a
            href={`mailto:?subject=${encodeURIComponent(artifact.title)}&body=${encodeURIComponent(url)}`}
            className="flex w-16 shrink-0 flex-col items-center gap-1.5"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-muted">
              <MailIcon />
            </span>
            <span className="text-xs">Email</span>
          </a>
          <button
            type="button"
            onClick={() => void copy()}
            className="flex w-16 shrink-0 flex-col items-center gap-1.5"
          >
            <span className="flex size-14 items-center justify-center rounded-2xl bg-muted">
              <CopyIcon />
            </span>
            <span className="text-xs">Copy link</span>
          </button>
          {canNativeShare && (
            <button
              type="button"
              onClick={nativeShare}
              className="flex w-16 shrink-0 flex-col items-center gap-1.5"
            >
              <span className="flex size-14 items-center justify-center rounded-2xl bg-muted">
                <Share2Icon />
              </span>
              <span className="text-xs">More</span>
            </button>
          )}
        </div>
        <p className="mt-2 text-[0.7rem] text-muted-foreground">
          Outside links aren't encrypted, and people need an Abstractor account
          to open them. “More” includes Instagram on phones.
        </p>
      </div>
    </div>
  )
}
