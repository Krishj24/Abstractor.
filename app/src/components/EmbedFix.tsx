import * as React from "react"
import { toast } from "sonner"
import { CheckIcon, CopyIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export type BlockReason = "xfo" | "csp" | "unreachable"
export type SiteHost = "vercel" | "netlify" | "cloudflare" | "github" | "other"

const HOSTS: { id: SiteHost; label: string }[] = [
  { id: "vercel", label: "Vercel" },
  { id: "netlify", label: "Netlify" },
  { id: "cloudflare", label: "Cloudflare Pages" },
  { id: "github", label: "GitHub Pages" },
  { id: "other", label: "Something else" },
]

/** What is wrong, in a sentence. */
export function blockSummary(reason: BlockReason | null | undefined) {
  if (reason === "xfo") return "Your site sends an X-Frame-Options header that forbids being shown inside other pages."
  if (reason === "csp") return "Your site's Content-Security-Policy (frame-ancestors) doesn't include Abstractor."
  if (reason === "unreachable") return "We couldn't reach your site to check. Is the link right, and is the site up?"
  return "This site doesn't allow itself to be shown inside other pages."
}

function snippet(host: SiteHost, origin: string): { file: string; code: string; note?: string } {
  const policy = `frame-ancestors 'self' ${origin}`
  switch (host) {
    case "vercel":
      return {
        file: "vercel.json",
        code: JSON.stringify(
          { headers: [{ source: "/(.*)", headers: [{ key: "Content-Security-Policy", value: policy }] }] },
          null,
          2
        ),
        note: "Also remove any X-Frame-Options header your framework or config adds.",
      }
    case "netlify":
    case "cloudflare":
      return {
        file: "_headers (in your publish folder)",
        code: `/*\n  Content-Security-Policy: ${policy}`,
        note: "Also remove any X-Frame-Options line.",
      }
    case "github":
      return {
        file: "",
        code: "",
        note: "GitHub Pages lets other sites frame your page and doesn't let you change headers. If it still won't embed, a script on your page may be breaking out of frames — or pick “Open in its own tab” below.",
      }
    default:
      return {
        file: "Your server's response headers",
        code: `Content-Security-Policy: ${policy}`,
        note: "Remove X-Frame-Options (or, if you must keep it, it can't be DENY or SAMEORIGIN). Then check again.",
      }
  }
}

/**
 * What to do when a site can't be framed: the exact header for the creator's host, plus a
 * re-check once they've added it. `host` is the detected host, if known.
 */
export function EmbedFix({
  reason,
  host,
  onRecheck,
  checking,
  className,
}: {
  reason: BlockReason | null | undefined
  host?: SiteHost
  onRecheck?: () => void
  checking?: boolean
  className?: string
}) {
  const [picked, setPicked] = React.useState<SiteHost | null>(null)
  const [copied, setCopied] = React.useState(false)
  const active = picked ?? host ?? "vercel"
  const origin = window.location.origin
  const s = snippet(active, origin)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(s.code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1500)
    } catch {
      toast.error("Couldn't copy — select the text and copy it.")
    }
  }

  return (
    <div className={cn("space-y-3 rounded-xl border bg-muted/30 p-4 text-sm", className)}>
      <p className="font-medium">{blockSummary(reason)}</p>
      {reason !== "unreachable" && (
        <>
          <p className="text-muted-foreground">
            To run live on Abstractor, let it frame your site. Pick where it's hosted:
          </p>
          <div className="flex flex-wrap gap-1.5">
            {HOSTS.map((h) => (
              <Button
                key={h.id}
                type="button"
                size="sm"
                variant={active === h.id ? "default" : "outline"}
                className="h-7 rounded-full px-3 text-xs"
                onClick={() => setPicked(h.id)}
              >
                {h.label}
                {host === h.id && picked === null ? " ✓" : ""}
              </Button>
            ))}
          </div>
          {s.code && (
            <div className="space-y-1.5">
              <p className="font-mono text-xs text-muted-foreground">{s.file}</p>
              <div className="relative">
                <pre className="overflow-x-auto rounded-lg border bg-background p-3 pr-11 font-mono text-xs leading-relaxed">
                  {s.code}
                </pre>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-1.5 right-1.5"
                  aria-label="Copy"
                  onClick={() => void copy()}
                >
                  {copied ? <CheckIcon /> : <CopyIcon />}
                </Button>
              </div>
            </div>
          )}
          {s.note && <p className="text-xs text-muted-foreground">{s.note}</p>}
        </>
      )}
      {onRecheck && (
        <Button type="button" size="sm" variant="outline" className="rounded-full" disabled={checking} onClick={onRecheck}>
          {checking ? "Checking…" : "I've changed it — check again"}
        </Button>
      )}
    </div>
  )
}
