import * as React from "react"
import { useMutation, useQuery } from "convex/react"
import { LockIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useSession } from "@/components/session"
import { createKeys, loadLocal, saveLocal, unlockKeys } from "@/lib/chat-crypto"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

// "Is chat unlocked on this device?" in one place.
//   loading → needs-setup (no keys yet) | locked (keys exist, passphrase needed) | ready

type State =
  | { status: "loading" }
  | { status: "needs-setup" }
  | { status: "locked" }
  | { status: "ready"; privateKey: CryptoKey; publicKey: string }

type Ctx = {
  state: State
  setup: (pass: string) => Promise<boolean>
  unlock: (pass: string) => Promise<boolean>
}

const ChatKeysContext = React.createContext<Ctx | null>(null)

export function ChatKeysProvider({ children }: { children: React.ReactNode }) {
  const { viewer } = useSession()
  const record = useQuery(api.chat.myKey, viewer ? {} : "skip")
  const publish = useMutation(api.chat.publishKey)
  // What this device knows for (account, key): the remembered private key, or null if none.
  type Local = { id: string; pub: string; key: { privateKey: CryptoKey; publicKey: string } | null }
  const [local, setLocal] = React.useState<Local | null>(null)
  const id = viewer?._id
  const pub = record?.publicKey

  // Pick up a key remembered on this device, but only if it still matches the account's key.
  React.useEffect(() => {
    if (!id || !pub) return
    let live = true
    void loadLocal(id).then((found) => {
      if (live) setLocal({ id, pub, key: found && found.publicKey === pub ? found : null })
    })
    return () => {
      live = false
    }
  }, [id, pub])

  const checked = !!id && !!pub && local?.id === id && local.pub === pub
  const unlocked = checked ? local.key : null

  const state: State =
    !viewer || record === undefined || (record !== null && !checked)
      ? { status: "loading" }
      : record === null
        ? { status: "needs-setup" }
        : unlocked
          ? { status: "ready", ...unlocked }
          : { status: "locked" }

  const setup = async (pass: string) => {
    if (!id) return false
    const { record: rec, privateKey } = await createKeys(pass)
    const ok = await run(() => publish(rec).then(() => true))
    if (!ok) return false
    await saveLocal(id, privateKey, rec.publicKey)
    setLocal({ id, pub: rec.publicKey, key: { privateKey, publicKey: rec.publicKey } })
    return true
  }

  const unlock = async (pass: string) => {
    if (!id || !record) return false
    try {
      const privateKey = await unlockKeys(pass, record)
      await saveLocal(id, privateKey, record.publicKey)
      setLocal({ id, pub: record.publicKey, key: { privateKey, publicKey: record.publicKey } })
      return true
    } catch {
      return false
    }
  }

  return <ChatKeysContext.Provider value={{ state, setup, unlock }}>{children}</ChatKeysContext.Provider>
}

export function useChatKeys() {
  const ctx = React.useContext(ChatKeysContext)
  if (!ctx) throw new Error("useChatKeys outside ChatKeysProvider")
  return ctx
}

/** Shows set-up / unlock until chat is ready; renders children once it is. */
export function ChatGate({ children }: { children: (k: { privateKey: CryptoKey; publicKey: string }) => React.ReactNode }) {
  const { state, setup, unlock } = useChatKeys()
  const [pass, setPass] = React.useState("")
  const [again, setAgain] = React.useState("")
  const [bad, setBad] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [resetting, setResetting] = React.useState(false)

  if (state.status === "loading") return null
  if (state.status === "ready") return <>{children(state)}</>

  const creating = state.status === "needs-setup" || resetting
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setBad(false)
    const ok = creating ? await setup(pass) : await unlock(pass)
    setBusy(false)
    if (!ok && !creating) setBad(true)
  }

  return (
    <form onSubmit={submit} className="mx-auto max-w-sm space-y-4 rounded-3xl border p-6">
      <div className="flex items-center gap-2">
        <LockIcon className="size-4" />
        <h2 className="font-semibold">{creating ? "Set up private chat" : "Unlock your chats"}</h2>
      </div>
      <p className="text-sm text-muted-foreground">
        {creating
          ? "Messages are end-to-end encrypted: only you and the other person can read them, not even Abstractor. Pick a passphrase to protect your key. We can't recover it, so if you forget it you'll lose your old messages."
          : "Enter your chat passphrase to read your messages on this device."}
      </p>
      <Input
        type="password"
        autoComplete={creating ? "new-password" : "current-password"}
        value={pass}
        onChange={(e) => setPass(e.target.value)}
        placeholder="Chat passphrase"
      />
      {creating && (
        <Input
          type="password"
          autoComplete="new-password"
          value={again}
          onChange={(e) => setAgain(e.target.value)}
          placeholder="Type it again"
        />
      )}
      {bad && <p className="text-sm text-destructive">That's not the right passphrase.</p>}
      <Button
        type="submit"
        className="w-full rounded-full"
        disabled={busy || pass.length < (creating ? 8 : 1) || (creating && pass !== again)}
      >
        {creating ? "Turn on private chat" : "Unlock"}
      </Button>
      {creating && pass.length > 0 && pass.length < 8 && (
        <p className="text-xs text-muted-foreground">Use at least 8 characters.</p>
      )}
      {!creating && (
        <button type="button" className="text-xs text-muted-foreground underline" onClick={() => setResetting(true)}>
          Forgot it? Start over (old messages become unreadable)
        </button>
      )}
    </form>
  )
}
