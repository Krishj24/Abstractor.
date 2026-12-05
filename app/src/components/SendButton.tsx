import * as React from "react"
import { toast } from "sonner"
import { useMutation, useQuery } from "convex/react"
import { SendIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { PersonAvatar } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { cn } from "@/lib/utils"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

/** Send an artifact, with an optional note, to someone you're connected to. */
export function SendButton({ artifact }: { artifact: { id: string; title: string } }) {
  const { requireSignIn, viewer } = useSession()
  const [open, setOpen] = React.useState(false)
  const [to, setTo] = React.useState<string | null>(null)
  const [note, setNote] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const people = useQuery(api.follows.connections, viewer && open ? {} : "skip")
  const send = useMutation(api.messages.send)

  const submit = async () => {
    if (!to) return
    setBusy(true)
    const ok = await run(() =>
      send({ toHandle: to, note, artifactId: artifact.id as never }).then(() => true)
    )
    setBusy(false)
    if (ok) {
      toast(`Sent to @${to}`)
      setOpen(false)
      setNote("")
      setTo(null)
    }
  }

  return (
    <>
      <Button variant="outline" className="rounded-full" onClick={() => requireSignIn("send artifacts", () => setOpen(true))}>
        <SendIcon /> Send
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Send “{artifact.title}”</DialogTitle>
            <DialogDescription>Pick someone you're connected to and add a note if you like.</DialogDescription>
          </DialogHeader>
          {people === undefined ? null : people.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No connections yet. Follow someone and have them follow you back, then you can send things to each other.
            </p>
          ) : (
            <div className="max-h-56 space-y-1 overflow-y-auto">
              {people.map((p) => (
                <button
                  key={p._id}
                  type="button"
                  onClick={() => setTo(p.handle)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-muted",
                    to === p.handle && "bg-muted ring-1 ring-foreground/20"
                  )}
                >
                  <PersonAvatar person={p} className="size-8" />
                  <span className="text-sm">{p.name}</span>
                  <span className="ml-auto font-mono text-xs text-muted-foreground">@{p.handle}</span>
                </button>
              ))}
            </div>
          )}
          <Textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={500}
            placeholder="Add a note (optional)"
            rows={3}
          />
          <DialogFooter>
            <Button className="rounded-full" disabled={!to || busy} onClick={submit}>
              <SendIcon /> Send
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
