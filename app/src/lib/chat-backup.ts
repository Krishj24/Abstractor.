import type { ConvexReactClient } from "convex/react"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"
import { createBackup, openContentKey, rewrapContentKey, unwrapBackup, type DeviceKeys } from "@/lib/chat-crypto"

// Turning chat backup on and restoring it, using the browser's key and the server's functions.

const BATCH = 100

/**
 * Make the recovery key, store it wrapped by `passphrase`, then re-wrap every message this
 * browser can already read for it, so the whole history can be restored later.
 * Returns how many messages were covered.
 */
export async function turnOnBackup(
  convex: ConvexReactClient,
  keys: DeviceKeys,
  passphrase: string,
  onProgress?: (done: number) => void
) {
  const backup = await createBackup(passphrase)
  await convex.mutation(api.chat.enableBackup, backup)
  const target = { deviceId: backup.deviceId, publicKey: backup.publicKey }

  const inbox = await convex.query(api.messages.inbox, { deviceId: keys.deviceId })
  let covered = 0
  for (const c of inbox) {
    const t = await convex.query(api.messages.thread, { handle: c.person.handle, deviceId: keys.deviceId, limit: 2000 })
    if (!t) continue
    const items: { messageId: Id<"chatMessages">; iv: string; key: string; fromPub: string }[] = []
    for (const m of t.messages) {
      const raw = await openContentKey(keys, m.sealed)
      if (raw) items.push({ messageId: m._id, ...(await rewrapContentKey(keys, raw, target)) })
    }
    for (let i = 0; i < items.length; i += BATCH) {
      await convex.mutation(api.messages.addRecoveryEnvelopes, { items: items.slice(i, i + BATCH) })
      covered += Math.min(BATCH, items.length - i)
      onProgress?.(covered)
    }
  }
  return covered
}

/** The recovery key as device keys, or null if the passphrase is wrong (or there's no backup). */
export async function openBackup(convex: ConvexReactClient, passphrase: string) {
  const b = await convex.query(api.chat.getBackup, {})
  return b ? await unwrapBackup(b, passphrase) : null
}
