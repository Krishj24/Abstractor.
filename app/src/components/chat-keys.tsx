import * as React from "react"
import { useMutation } from "convex/react"
import { useSession } from "@/components/session"
import { createDeviceKeys, loadLocal, saveLocal, type DeviceKeys } from "@/lib/chat-crypto"
import { api } from "../../convex/_generated/api"

// Chat just works: the first time a signed-in person opens the app on a browser, it makes
// that browser's key and registers the public half. No setup, no passphrase.

type Ctx = {
  keys: DeviceKeys | null
  /** Make `keys` this browser's chat identity (used when restoring a backup). */
  adopt: (keys: DeviceKeys) => Promise<void>
}
const ChatKeysContext = React.createContext<Ctx>({ keys: null, adopt: async () => {} })

export function ChatKeysProvider({ children }: { children: React.ReactNode }) {
  const { viewer } = useSession()
  const register = useMutation(api.chat.registerDevice)
  const [mine, setMine] = React.useState<{ id: string; keys: DeviceKeys } | null>(null)
  const id = viewer?._id

  React.useEffect(() => {
    if (!id) return
    let live = true
    void (async () => {
      // Ask the browser to keep this key for good. Without it the browser may clear site storage
      // when it's short on space (or after a week unused on Safari), and older messages
      // could no longer be opened on this device.
      void navigator.storage?.persist?.().catch(() => {})
      let keys = await loadLocal(id)
      if (!keys) {
        keys = await createDeviceKeys()
        await saveLocal(id, keys)
      }
      try {
        await register({ deviceId: keys.deviceId, publicKey: keys.publicKey })
      } catch {
        return // not provisioned yet or offline; the next load retries
      }
      if (live) setMine({ id, keys })
    })()
    return () => {
      live = false
    }
  }, [id, register])

  const keys = mine && mine.id === id ? mine.keys : null
  const adopt = React.useCallback(
    async (next: DeviceKeys) => {
      if (!id) return
      await saveLocal(id, next)
      await register({ deviceId: next.deviceId, publicKey: next.publicKey })
      setMine({ id, keys: next })
    },
    [id, register]
  )
  const value = React.useMemo(() => ({ keys, adopt }), [keys, adopt])
  return <ChatKeysContext.Provider value={value}>{children}</ChatKeysContext.Provider>
}

/** This browser's chat keys, or null until they're ready (a moment after sign-in). */
export function useChatKeys() {
  return React.useContext(ChatKeysContext).keys
}

/** Swap this browser's chat identity (after restoring a backup). */
export function useAdoptChatKeys() {
  return React.useContext(ChatKeysContext).adopt
}
