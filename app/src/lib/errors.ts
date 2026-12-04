import { ConvexError } from "convex/values"
import { toast } from "sonner"

const FALLBACK = "Something went wrong. Please try again."

/** A human sentence for any thrown value. Never a raw error object. */
export function errorMessage(err: unknown): string {
  if (err instanceof ConvexError) {
    const data: unknown = err.data
    if (typeof data === "string" && data) return data
    if (
      data &&
      typeof data === "object" &&
      "message" in data &&
      typeof data.message === "string"
    )
      return data.message
    return FALLBACK
  }
  return FALLBACK
}

/** Show any error as a Sonner toast. */
export function toastError(err: unknown) {
  if (!(err instanceof ConvexError)) console.error(err)
  toast.error(errorMessage(err))
}

/**
 * Run a mutation/action and surface failures as a toast. Returns undefined on failure.
 * `await run(() => saveThing({ ... }))`
 */
export async function run<T>(fn: () => Promise<T>): Promise<T | undefined> {
  try {
    return await fn()
  } catch (err) {
    toastError(err)
    return undefined
  }
}

let installed = false
/** Catch promise rejections nobody handled (e.g. a fire-and-forget mutation) and toast them. */
export function installGlobalErrorToasts() {
  if (installed || typeof window === "undefined") return
  installed = true
  window.addEventListener("unhandledrejection", (e) => {
    e.preventDefault()
    toastError(e.reason)
  })
}
