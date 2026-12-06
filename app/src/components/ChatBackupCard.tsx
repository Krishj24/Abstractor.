import * as React from "react"
import { useConvex, useMutation, useQuery } from "convex/react"
import { toast } from "sonner"
import { LockKeyholeIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { useAdoptChatKeys, useChatKeys } from "@/components/chat-keys"
import { openBackup, turnOnBackup } from "@/lib/chat-backup"
import { errorMessage, run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

const MIN = 10

/**
 * Chat backup: a passphrase-protected recovery key, so your chat history survives a cleared
 * browser or a new device. The server only stores the wrapped key; we can't open it for you.
 */
export function ChatBackupCard() {
  const status = useQuery(api.chat.backupStatus)
  const keys = useChatKeys()
  const adopt = useAdoptChatKeys()
  const convex = useConvex()
  const remove = useMutation(api.chat.removeBackup)
  const [pass, setPass] = React.useState("")
  const [again, setAgain] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [progress, setProgress] = React.useState<number | null>(null)

  if (status === undefined)
    return <Skeleton className="h-40 rounded-xl" />

  const enable = async () => {
    if (!keys) return
    if (pass.length < MIN) return void toast.error(`Use at least ${MIN} characters.`)
    if (pass !== again) return void toast.error("The two passphrases don't match.")
    setBusy(true)
    setProgress(0)
    try {
      const n = await turnOnBackup(convex, keys, pass, setProgress)
      setPass("")
      setAgain("")
      toast(`Chat backup is on${n > 0 ? ` (${n} message${n === 1 ? "" : "s"} included)` : ""}`)
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const restore = async () => {
    setBusy(true)
    try {
      const restored = await openBackup(convex, pass)
      if (!restored) return void toast.error("That passphrase doesn't open the backup.")
      await adopt(restored)
      setPass("")
      toast("Chat history restored on this browser")
    } catch (err) {
      toast.error(errorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  const here = status.enabled && keys?.deviceId === status.deviceId

  return (
    <Card id="chat-backup">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <LockKeyholeIcon className="size-4" /> Chat backup
        </CardTitle>
        <CardDescription>
          Chats are end-to-end encrypted with a key that lives in this browser. If the browser clears it, older messages
          can't be opened. A backup keeps your history readable, protected by a passphrase only you know.
        </CardDescription>
      </CardHeader>

      {!status.enabled ? (
        <>
          <CardContent>
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="bk-pass">Backup passphrase</FieldLabel>
                <Input id="bk-pass" type="password" autoComplete="new-password" value={pass} onChange={(e) => setPass(e.target.value)} />
                <FieldDescription>
                  At least {MIN} characters. We can't reset it: if you forget it, the backup can't be opened.
                </FieldDescription>
              </Field>
              <Field>
                <FieldLabel htmlFor="bk-again">Type it again</FieldLabel>
                <Input id="bk-again" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
              </Field>
            </FieldGroup>
          </CardContent>
          <CardFooter className="gap-3">
            <Button className="rounded-full" disabled={busy || !keys || !pass || !again} onClick={() => void enable()}>
              {busy ? (progress ? `Backing up… ${progress}` : "Backing up…") : "Turn on backup"}
            </Button>
          </CardFooter>
        </>
      ) : here ? (
        <CardFooter className="flex-wrap justify-between gap-3">
          <p className="text-sm text-muted-foreground">On. This browser holds your recovery key, and new messages are covered.</p>
          <Button variant="outline" className="rounded-full" onClick={() => void run(() => remove())}>
            Turn off
          </Button>
        </CardFooter>
      ) : (
        <>
          <CardContent>
            <Field>
              <FieldLabel htmlFor="bk-restore">Restore history on a new or cleared browser</FieldLabel>
              <Input id="bk-restore" type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
              <FieldDescription>
                Backup is on and your history is covered. On a new browser, or one that cleared its key, enter your
                passphrase here to read everything, including messages from before it joined.
              </FieldDescription>
            </Field>
          </CardContent>
          <CardFooter className="flex-wrap justify-between gap-3">
            <Button className="rounded-full" disabled={busy || !pass} onClick={() => void restore()}>
              Restore history
            </Button>
            <Button variant="ghost" className="rounded-full" onClick={() => void run(() => remove())}>
              Turn off backup
            </Button>
          </CardFooter>
        </>
      )}
    </Card>
  )
}
