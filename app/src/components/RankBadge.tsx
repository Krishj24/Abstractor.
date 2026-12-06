import * as React from "react"
import { CheckIcon, CopyIcon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"

/** The Convex HTTP origin (…convex.site) that serves badges, derived from the client URL. */
const httpOrigin = () =>
  (import.meta.env.VITE_CONVEX_URL as string).replace(/\.convex\.cloud\/?$/, ".convex.site")

/**
 * For an artifact's creator: a live rank badge for a README or site, and the Markdown to paste.
 * The badge (convex/http.ts) updates itself as the weekly chart changes and links back here.
 */
export function RankBadge({ artifactId }: { artifactId: string }) {
  const [copied, setCopied] = React.useState(false)
  const img = `${httpOrigin()}/badge/a/${artifactId}.svg`
  const link = `${window.location.origin}/a/${artifactId}?ref=badge`
  const markdown = `[![On Abstractor](${img})](${link})`

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown)
      setCopied(true)
      toast.success("Badge copied. Paste it into your README.")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Couldn't copy the badge.")
    }
  }

  return (
    <div className="space-y-2">
      <p className="font-mono text-xs text-muted-foreground uppercase">Live badge for a README</p>
      <img src={img} alt="Abstractor rank badge" className="h-5" />
      <Button variant="outline" size="sm" className="rounded-full" onClick={copy}>
        {copied ? <CheckIcon /> : <CopyIcon />} Copy Markdown
      </Button>
    </div>
  )
}
