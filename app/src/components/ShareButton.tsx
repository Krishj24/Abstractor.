import * as React from "react"
import { CheckIcon, Share2Icon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { shareUrl } from "@/lib/referral"

/**
 * Share a page outside Abstractor: the phone's share sheet where there is one, else copy a
 * line of text plus the link. The link carries ?ref=share so sign-ups from it are credited.
 */
export function ShareButton({ path, title, text }: { path: string; title: string; text: string }) {
  const [copied, setCopied] = React.useState(false)

  const share = async () => {
    const url = shareUrl(path)
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url })
        return
      } catch (err) {
        // Closing the sheet is not an error; anything else falls back to copying.
        if (err instanceof DOMException && err.name === "AbortError") return
      }
    }
    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setCopied(true)
      toast.success("Copied. Paste it anywhere.")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      toast.error("Couldn't copy. The link is " + url)
    }
  }

  return (
    <Button variant="outline" className="rounded-full" onClick={share}>
      {copied ? <CheckIcon /> : <Share2Icon />} Share
    </Button>
  )
}
