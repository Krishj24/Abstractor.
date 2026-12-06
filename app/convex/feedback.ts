import { v } from "convex/values"
import { mutation } from "./_generated/server"
import { fail, requireMember } from "./lib/auth"
import { feedbackTopic } from "./lib/validators"

// A private note to the owner, from the Contact page. Members only (the same sign-in as
// everything else, so a note always has an author and a banned account can't send one).
// There is deliberately no query here: the only reader is the owner, through admin.ts.

export const MESSAGE_MAX = 2000
/** At most this many notes per person per window, so one account can't flood the inbox. */
const PER_WINDOW = 5
const WINDOW_MS = 60 * 60 * 1000

export const submit = mutation({
  args: { topic: feedbackTopic, message: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const me = await requireMember(ctx)
    const message = args.message.trim()
    if (!message) fail("INVALID", "Write a few words first.")
    if (message.length > MESSAGE_MAX) fail("INVALID", `Keep it under ${MESSAGE_MAX} characters.`)

    const recent = await ctx.db
      .query("feedback")
      .withIndex("by_authorId", (q) => q.eq("authorId", me._id))
      .order("desc")
      .take(PER_WINDOW)
    const now = Date.now()
    if (recent.length === PER_WINDOW && now - recent[PER_WINDOW - 1]._creationTime < WINDOW_MS)
      fail("INVALID", "That's a lot of notes in a short while. Try again a bit later.")

    await ctx.db.insert("feedback", { authorId: me._id, topic: args.topic, message, read: false })
    return null
  },
})
