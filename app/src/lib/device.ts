// A random id for this browser, so a signed-out visitor's taste and visits build per device.
// Sent as `deviceId` to public functions; the server ignores it when someone is signed in.

const KEY = "abstractor:deviceId"
let memo: string | null = null

function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID()
  return Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join("")
}

const VALID = /^[A-Za-z0-9_-]{16,64}$/

export function getDeviceId(): string {
  if (memo) return memo
  try {
    const stored = localStorage.getItem(KEY)
    if (stored && VALID.test(stored)) return (memo = stored)
    memo = newId()
    localStorage.setItem(KEY, memo)
  } catch {
    // Storage blocked (private mode etc.): an id for this tab only.
    memo ??= newId()
  }
  return memo
}
