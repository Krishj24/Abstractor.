import { v } from "convex/values"
import { internal } from "./_generated/api"
import { action, env, type ActionCtx } from "./_generated/server"
import { fail } from "./lib/auth"

// Settings › Credentials. Email and password live in WorkOS, never in Convex; these actions
// call the WorkOS User Management API for the CALLER only (their WorkOS id comes from their
// profile, never from args).

const API = "https://api.workos.com/user_management"
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PASSWORD_MIN = 8
const PASSWORD_MAX = 128

type WorkosError = { code?: string; error?: string; message?: string; error_description?: string }

function apiKey() {
  const key = env.WORKOS_API_KEY
  if (!key)
    fail("INVALID", "Account changes aren't available right now. Try again later.")
  return key
}

async function workos(path: string, init: { method: string; body?: unknown }) {
  const res = await fetch(`${API}${path}`, {
    method: init.method,
    headers: {
      Authorization: `Bearer ${apiKey()}`,
      "Content-Type": "application/json",
    },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  })
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>
  return { ok: res.ok, status: res.status, data }
}

/** A sentence for a WorkOS error response; never the raw payload. */
function workosMessage(data: WorkosError, fallback: string) {
  const code = data.code ?? data.error
  if (code === "password_strength_error")
    return "That password is too weak. Try a longer one."
  if (code === "email_not_available" || code === "user_already_exists")
    return "That email is already in use."
  if (code === "invalid_code" || code === "email_change_code_invalid")
    return "That code didn't work. Check it, or send a new one."
  if (code === "email_change_code_expired" || code === "expired_code")
    return "That code has expired. Send a new one."
  return fallback
}

async function caller(ctx: ActionCtx) {
  // Throws UNAUTHENTICATED / NO_PROFILE / BANNED like every other write.
  return await ctx.runQuery(internal.profiles.requireMemberInternal, {})
}

/** Member: step 1 of an email change — WorkOS emails a one-time code to the NEW address. */
export const startEmailChange = action({
  args: { newEmail: v.string() },
  returns: v.null(),
  handler: async (ctx, { newEmail }) => {
    const me = await caller(ctx)
    const email = newEmail.trim().toLowerCase()
    if (!EMAIL_RE.test(email) || email.length > 254)
      fail("INVALID", "That doesn't look like an email address.")
    if (email === me.email) fail("INVALID", "That's already your email.")
    const res = await workos(
      `/users/${encodeURIComponent(me.workosId)}/email_change/send`,
      { method: "POST", body: { new_email: email } }
    )
    if (!res.ok) {
      console.warn(`WorkOS email_change/send failed: ${res.status}`, res.data.code)
      fail(
        "INVALID",
        workosMessage(res.data, "Couldn't send a confirmation code. Try again.")
      )
    }
    return null
  },
})

/** Member: step 2 — confirm the code; WorkOS switches the email, and the profile follows. */
export const confirmEmailChange = action({
  args: { code: v.string() },
  returns: v.object({ email: v.string() }),
  handler: async (ctx, { code }) => {
    const me = await caller(ctx)
    const clean = code.trim()
    if (!clean || clean.length > 32) fail("INVALID", "Enter the code from the email.")
    const res = await workos(
      `/users/${encodeURIComponent(me.workosId)}/email_change/confirm`,
      { method: "POST", body: { code: clean } }
    )
    if (!res.ok) {
      console.warn(`WorkOS email_change/confirm failed: ${res.status}`, res.data.code)
      fail("INVALID", workosMessage(res.data, "That code didn't work. Try again."))
    }
    const user = res.data.user as { email?: string } | undefined
    const email = user?.email
    if (!email) fail("INVALID", "Couldn't confirm the change. Try again.")
    await ctx.runMutation(internal.profiles.setEmail, { profileId: me._id, email })
    return { email }
  },
})

/**
 * Member: change password. The current password is checked by authenticating against
 * WorkOS with it (grant_type=password); only then is the new one set.
 */
export const changePassword = action({
  args: { currentPassword: v.string(), newPassword: v.string() },
  returns: v.null(),
  handler: async (ctx, { currentPassword, newPassword }) => {
    const me = await caller(ctx)
    if (!currentPassword) fail("INVALID", "Enter your current password.")
    if (newPassword.length < PASSWORD_MIN)
      fail("INVALID", `Use at least ${PASSWORD_MIN} characters.`)
    if (newPassword.length > PASSWORD_MAX) fail("INVALID", "That password is too long.")
    if (newPassword === currentPassword)
      fail("INVALID", "The new password must be different.")

    // The sign-in email as WorkOS knows it right now.
    const u = await workos(`/users/${encodeURIComponent(me.workosId)}`, { method: "GET" })
    const email = (u.data as { email?: string }).email
    if (!u.ok || !email) fail("INVALID", "Couldn't reach the sign-in provider. Try again.")

    const auth = await workos(`/authenticate`, {
      method: "POST",
      body: {
        client_id: env.WORKOS_CLIENT_ID,
        client_secret: apiKey(),
        grant_type: "password",
        email,
        password: currentPassword,
      },
    })
    // A correct password can still stop at a follow-up step (email verification, MFA,
    // org selection): those responses carry a pending_authentication_token.
    const passwordOk = auth.ok || typeof auth.data.pending_authentication_token === "string"
    if (!passwordOk) {
      const code = (auth.data as WorkosError).code ?? (auth.data as WorkosError).error
      console.warn(`WorkOS password check failed: ${auth.status}`, code)
      fail(
        "INVALID",
        "Your current password isn't right. If you sign in with Google/GitHub or a magic code, you don't have a password here."
      )
    }

    const res = await workos(`/users/${encodeURIComponent(me.workosId)}`, {
      method: "PUT",
      body: { password: newPassword },
    })
    if (!res.ok) {
      console.warn(`WorkOS password update failed: ${res.status}`, res.data.code)
      fail("INVALID", workosMessage(res.data, "Couldn't change your password. Try again."))
    }
    return null
  },
})
