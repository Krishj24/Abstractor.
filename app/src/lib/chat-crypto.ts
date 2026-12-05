// End-to-end encryption for chat, using the browser's built-in Web Crypto. No passwords:
//
//  • Each browser makes its own ECDH P-256 key pair the first time it opens the app. The
//    private key is non-extractable and lives only in that browser's IndexedDB.
//  • A message is sealed once with a random AES-GCM key. That key is then wrapped separately
//    for every device of the sender and of the recipient (ECDH + HKDF → AES-GCM).
//  • The server only ever holds public keys, wrapped keys and ciphertext.
//
// A new device can read messages sent after it first opened the app, not older ones.

const enc = new TextEncoder()
const dec = new TextDecoder()
const CURVE = { name: "ECDH", namedCurve: "P-256" } as const

export const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ""
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}
export const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const buf = (s: string) => fromB64(s) as BufferSource

export type DeviceKeys = { deviceId: string; privateKey: CryptoKey; publicKey: string }
export type Target = { deviceId: string; publicKey: string }
export type Payload = { note: string; artifactId?: string }
export type Sealed = {
  senderPub: string
  iv: string
  ciphertext: string
  envelope: { iv: string; key: string } | null
}

export async function createDeviceKeys(): Promise<DeviceKeys> {
  const pair = await crypto.subtle.generateKey(CURVE, false, ["deriveBits"])
  const publicKey = toB64(await crypto.subtle.exportKey("raw", pair.publicKey))
  const deviceId = toB64(crypto.getRandomValues(new Uint8Array(12))).replace(/\+/g, "-").replace(/\//g, "_")
  return { deviceId, privateKey: pair.privateKey, publicKey }
}

async function wrapKey(mine: CryptoKey, theirPub: string) {
  const pub = await crypto.subtle.importKey("raw", buf(theirPub), CURVE, false, [])
  const bits = await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, mine, 256)
  const hk = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"])
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode("abstractor-chat-v2") },
    hk,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

/** Seal a payload for every target device (the sender's own devices included). */
export async function seal(me: DeviceKeys, targets: Target[], payload: Payload) {
  const content = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, true, ["encrypt"])
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, content, enc.encode(JSON.stringify(payload)))
  const raw = await crypto.subtle.exportKey("raw", content)
  const envelopes = await Promise.all(
    targets.map(async (t) => {
      const eiv = crypto.getRandomValues(new Uint8Array(12))
      const key = await crypto.subtle.encrypt({ name: "AES-GCM", iv: eiv }, await wrapKey(me.privateKey, t.publicKey), raw)
      return { deviceId: t.deviceId, iv: toB64(eiv), key: toB64(key) }
    })
  )
  return { senderPub: me.publicKey, iv: toB64(iv), ciphertext: toB64(ciphertext), envelopes }
}

/** The payload, or null if this device can't open it (sent before it was set up, or damaged). */
export async function open(me: DeviceKeys, m: Sealed): Promise<Payload | null> {
  if (!m.envelope) return null
  try {
    const raw = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: buf(m.envelope.iv) },
      await wrapKey(me.privateKey, m.senderPub),
      buf(m.envelope.key)
    )
    const content = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"])
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf(m.iv) }, content, buf(m.ciphertext))
    const p = JSON.parse(dec.decode(pt)) as Payload
    return typeof p.note === "string" ? p : null
  } catch {
    return null
  }
}

// ─── Keep this browser's key (non-extractable) in IndexedDB ───

const openDb = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("abstractor-chat-v2", 1)
    r.onupgradeneeded = () => r.result.createObjectStore("keys")
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })

export async function saveLocal(profileId: string, keys: DeviceKeys) {
  try {
    const db = await openDb()
    await new Promise<void>((res, rej) => {
      const tx = db.transaction("keys", "readwrite")
      tx.objectStore("keys").put(keys, profileId)
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
  } catch {
    /* private mode: the key lives for this tab only */
  }
}

export async function loadLocal(profileId: string): Promise<DeviceKeys | null> {
  try {
    const db = await openDb()
    return await new Promise((res, rej) => {
      const r = db.transaction("keys").objectStore("keys").get(profileId)
      r.onsuccess = () => res((r.result as DeviceKeys | undefined) ?? null)
      r.onerror = () => rej(r.error)
    })
  } catch {
    return null
  }
}
