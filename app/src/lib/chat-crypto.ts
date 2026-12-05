// End-to-end encryption for chat, using the browser's built-in Web Crypto.
//
//  • Each person has an ECDH P-256 key pair. The public key is shared via the server.
//  • The private key is wrapped (AES-GCM) with a key from the person's passphrase
//    (PBKDF2-SHA256) before it is stored on the server, so it can follow them to a new
//    device but the server can never read it.
//  • Two people derive the same AES-GCM key from (my private, their public) via ECDH + HKDF,
//    and seal each message with a fresh random IV.

const enc = new TextEncoder()
const dec = new TextDecoder()
const ITERATIONS = 600_000

export const toB64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
  let s = ""
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}
export const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

export type KeyRecord = {
  publicKey: string
  wrappedKey: string
  salt: string
  iv: string
  iterations: number
}

async function passphraseKey(pass: string, salt: Uint8Array, iterations: number) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"])
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

/** A brand-new key pair, wrapped with the passphrase, ready to store. */
export async function createKeys(pass: string): Promise<{ record: KeyRecord; privateKey: CryptoKey }> {
  const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"])
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey)
  const publicKey = toB64(await crypto.subtle.exportKey("raw", pair.publicKey))
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const wrapKey = await passphraseKey(pass, salt, ITERATIONS)
  const wrapped = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, wrapKey, pkcs8)
  // Keep a non-extractable copy for use on this device.
  const privateKey = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "ECDH", namedCurve: "P-256" }, false, [
    "deriveBits",
  ])
  return {
    record: { publicKey, wrappedKey: toB64(wrapped), salt: toB64(salt), iv: toB64(iv), iterations: ITERATIONS },
    privateKey,
  }
}

/** Unwrap my private key with the passphrase; throws if the passphrase is wrong. */
export async function unlockKeys(pass: string, rec: KeyRecord): Promise<CryptoKey> {
  const wrapKey = await passphraseKey(pass, fromB64(rec.salt), rec.iterations)
  const pkcs8 = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromB64(rec.iv) as BufferSource },
    wrapKey,
    fromB64(rec.wrappedKey) as BufferSource
  )
  return crypto.subtle.importKey("pkcs8", pkcs8, { name: "ECDH", namedCurve: "P-256" }, false, ["deriveBits"])
}

async function sharedKey(mine: CryptoKey, theirPub: string) {
  const pub = await crypto.subtle.importKey("raw", fromB64(theirPub) as BufferSource, { name: "ECDH", namedCurve: "P-256" }, false, [])
  const bits = await crypto.subtle.deriveBits({ name: "ECDH", public: pub }, mine, 256)
  const hk = await crypto.subtle.importKey("raw", bits, "HKDF", false, ["deriveKey"])
  return crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode("abstractor-chat-v1") },
    hk,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  )
}

/** What's inside a message. */
export type Payload = { note: string; artifactId?: string }

export async function encryptPayload(mine: CryptoKey, theirPub: string, payload: Payload) {
  const key = await sharedKey(mine, theirPub)
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, enc.encode(JSON.stringify(payload)))
  return { ciphertext: toB64(ct), iv: toB64(iv) }
}

/** The message's payload, or null if it can't be opened (e.g. keys were reset). */
export async function decryptPayload(
  mine: CryptoKey,
  otherPub: string,
  m: { ciphertext: string; iv: string }
): Promise<Payload | null> {
  try {
    const key = await sharedKey(mine, otherPub)
    const pt = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromB64(m.iv) as BufferSource },
      key,
      fromB64(m.ciphertext) as BufferSource
    )
    const p = JSON.parse(dec.decode(pt)) as Payload
    return typeof p.note === "string" ? p : null
  } catch {
    return null
  }
}

/** A short code both people can compare out loud to check no one swapped keys. */
export async function safetyCode(pubA: string, pubB: string) {
  const [x, y] = [pubA, pubB].sort()
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(`${x}|${y}`)))
  return Array.from(hash.slice(0, 10), (b) => b.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()
    .match(/.{1,4}/g)!
    .join(" ")
}

// ─── Remember the unlocked key on this device (non-extractable, in IndexedDB) ───

const DB = "abstractor-chat"
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore("keys")
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })

export async function saveLocal(profileId: string, privateKey: CryptoKey, publicKey: string) {
  try {
    const db = await open()
    await new Promise<void>((res, rej) => {
      const tx = db.transaction("keys", "readwrite")
      tx.objectStore("keys").put({ privateKey, publicKey }, profileId)
      tx.oncomplete = () => res()
      tx.onerror = () => rej(tx.error)
    })
  } catch {
    /* private mode: they'll just unlock again next visit */
  }
}

export async function loadLocal(profileId: string): Promise<{ privateKey: CryptoKey; publicKey: string } | null> {
  try {
    const db = await open()
    return await new Promise((res, rej) => {
      const r = db.transaction("keys").objectStore("keys").get(profileId)
      r.onsuccess = () => res((r.result as { privateKey: CryptoKey; publicKey: string } | undefined) ?? null)
      r.onerror = () => rej(r.error)
    })
  } catch {
    return null
  }
}

export async function clearLocal(profileId: string) {
  try {
    const db = await open()
    db.transaction("keys", "readwrite").objectStore("keys").delete(profileId)
  } catch {
    /* ignore */
  }
}
