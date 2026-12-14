import { defineApp } from "convex/server"
import { v } from "convex/values"

// Typed deployment env vars (read them via `env` from ./_generated/server).
const app = defineApp({
  env: {
    // WorkOS AuthKit client id: the JWT audience / issuer suffix.
    WORKOS_CLIENT_ID: v.string(),
    // Set only while moving WorkOS environments: the OLD client id. See lib/relink.ts.
    LEGACY_WORKOS_CLIENT_ID: v.optional(v.string()),
    // Server-side WorkOS key: used to read a signed-in user's verified email and name.
    WORKOS_API_KEY: v.optional(v.string()),
    // Whoever signs in with this (verified) email becomes the owner.
    OWNER_EMAIL: v.optional(v.string()),
    // The public site origin used in share links and previews. Defaults to abstrctor.com.
    SITE_URL: v.optional(v.string()),
  },
})

export default app
