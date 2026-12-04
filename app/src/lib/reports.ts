import type { FunctionArgs } from "convex/server"
import type { api } from "../../convex/_generated/api"

export type ReportReason = FunctionArgs<typeof api.reports.create>["reason"]

/** Report reasons, as shown in the report dialog and the admin queue. */
export const reportReasons: { id: ReportReason; label: string; hint: string }[] = [
  { id: "broken", label: "Broken or dead link", hint: "It doesn't load, or it's not what the card says." },
  { id: "spam", label: "Spam or self-promo junk", hint: "Ads, scams, referral bait." },
  { id: "harmful", label: "Harmful or offensive", hint: "Hateful, dangerous, or explicit content." },
  { id: "stolen", label: "Steals someone else's work", hint: "Someone else built this." },
]

/** Distinct reporters that auto-hide an artifact (mirrors convex/reports.ts). */
export const AUTO_HIDE_REPORTS = 5

export const reportReasonLabel = (id: ReportReason) => reportReasons.find((r) => r.id === id)?.label ?? id
