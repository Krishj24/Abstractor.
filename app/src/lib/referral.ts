// Where a visitor first came from, so the owner can see which channel brings sign-ups.
// First touch wins: `?ref=x` on any link (share links add it), else the referring site's name.
// It is kept in localStorage until sign-in, when profiles.ensure stores it on a new profile only.

const KEY = "abstractor:ref"
const VALID = /^[a-z0-9_-]{1,32}$/

/** Known referring hosts, folded into a short source name. */
const HOSTS: [RegExp, string][] = [
  [/(^|\.)(x\.com|twitter\.com|t\.co)$/, "x"],
  [/(^|\.)reddit\.com$/, "reddit"],
  [/(^|\.)(instagram\.com|l\.instagram\.com)$/, "instagram"],
  [/(^|\.)(discord\.com|discordapp\.com)$/, "discord"],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, "whatsapp"],
  [/(^|\.)news\.ycombinator\.com$/, "hn"],
  [/(^|\.)producthunt\.com$/, "producthunt"],
  [/(^|\.)linkedin\.com$|(^|\.)lnkd\.in$/, "linkedin"],
  [/(^|\.)github\.com$/, "github"],
  [/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com)$/, "search"],
]

export const cleanRef = (raw: string | null | undefined) => {
  const s = (raw ?? "").trim().toLowerCase().slice(0, 32)
  return VALID.test(s) ? s : null
}

function fromReferrer(): string | null {
  try {
    if (!document.referrer) return null
    const host = new URL(document.referrer).hostname.toLowerCase()
    if (host === window.location.hostname) return null
    for (const [re, name] of HOSTS) if (re.test(host)) return name
    return cleanRef(host.replace(/^www\./, "").replace(/\./g, "-"))
  } catch {
    return null
  }
}

/** Call once at startup. Records the first source seen on this device. */
export function captureReferral() {
  try {
    if (localStorage.getItem(KEY)) return
    const ref = cleanRef(new URLSearchParams(window.location.search).get("ref")) ?? fromReferrer()
    if (ref) localStorage.setItem(KEY, ref)
  } catch {
    /* storage blocked: no attribution, nothing else breaks */
  }
}

/** The first source recorded on this device, if any. */
export function getReferral(): string | undefined {
  try {
    return cleanRef(localStorage.getItem(KEY)) ?? undefined
  } catch {
    return undefined
  }
}

/** A link to this page that credits `ref` (e.g. "share"), for share buttons. */
export function shareUrl(path: string, ref = "share") {
  const url = new URL(path, window.location.origin)
  url.searchParams.set("ref", ref)
  return url.toString()
}
