import * as React from "react"
import { CheckIcon, CopyIcon, DownloadIcon, ImageIcon, Share2Icon } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { THEMES, canvasToBlob, drawCard, type CardInput, type ThemeKey } from "@/lib/share-card"
import { shareUrl } from "@/lib/referral"
import { cn } from "@/lib/utils"

const THEME_KEYS = Object.keys(THEMES) as ThemeKey[]

/**
 * A "wrapped"-style picture of an artifact or a creator, made in the browser. Pick a colourway,
 * then share it straight to a story/chat (phones), save the PNG, or copy it. The link that goes
 * with it carries ?ref=card so sign-ups from the picture are credited.
 */
export function ShareCardButton({
  input,
  path,
  filename,
  label = "Share card",
}: {
  /** Built lazily so the page doesn't do the work until the dialog opens. */
  input: () => CardInput
  path: string
  filename: string
  label?: string
}) {
  const [open, setOpen] = React.useState(false)
  return (
    <>
      <Button variant="outline" className="rounded-full" onClick={() => setOpen(true)}>
        <ImageIcon /> {label}
      </Button>
      {open && <CardDialog input={input()} path={path} filename={filename} onClose={() => setOpen(false)} />}
    </>
  )
}

function CardDialog({
  input,
  path,
  filename,
  onClose,
}: {
  input: CardInput
  path: string
  filename: string
  onClose: () => void
}) {
  const [theme, setTheme] = React.useState<ThemeKey>("cream")
  const [blob, setBlob] = React.useState<Blob | null>(null)
  const [preview, setPreview] = React.useState<string | null>(null)
  const [failed, setFailed] = React.useState(false)
  const [copied, setCopied] = React.useState(false)
  // The input is rebuilt on every render of the button's parent; key the redraw on its content.
  const sig = JSON.stringify(input)

  React.useEffect(() => {
    let cancelled = false
    let url: string | null = null
    void (async () => {
      try {
        const canvas = await drawCard(JSON.parse(sig) as CardInput, theme)
        const b = await canvasToBlob(canvas)
        if (cancelled) return
        url = URL.createObjectURL(b)
        setBlob(b)
        setPreview(url)
        setFailed(false)
      } catch {
        if (!cancelled) setFailed(true)
      }
    })()
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [sig, theme])

  const file = () => (blob ? new File([blob], `${filename}.png`, { type: "image/png" }) : null)
  const canShareFile = () => {
    const f = file()
    return !!f && typeof navigator.canShare === "function" && navigator.canShare({ files: [f] })
  }

  const share = async () => {
    const f = file()
    if (!f) return
    try {
      await navigator.share({ files: [f], title: input.title, text: input.kicker, url: shareUrl(path, "card") })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === "AbortError")) toast.error("Couldn't open the share sheet. Save the image instead.")
    }
  }

  const download = () => {
    if (!blob) return
    const a = document.createElement("a")
    a.href = URL.createObjectURL(blob)
    a.download = `${filename}.png`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  const copyImage = async () => {
    if (!blob) return
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })])
      setCopied(true)
      toast.success("Image copied. Paste it into a post or a chat.")
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // No image clipboard (Firefox, some webviews): copy the link and say what to do.
      try {
        await navigator.clipboard.writeText(shareUrl(path, "card"))
        toast("Couldn't copy the picture, so the link is copied. Save the image to post it.")
      } catch {
        toast.error("Couldn't copy. Save the image instead.")
      }
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[94vh] gap-4 overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Your card</DialogTitle>
          <DialogDescription>A picture made for stories, posts and chats.</DialogDescription>
        </DialogHeader>

        <div className="flex justify-center">
          <div className="relative aspect-[9/16] w-full max-w-[250px] overflow-hidden rounded-2xl border bg-muted shadow-sm">
            {preview ? (
              <img src={preview} alt={`Share card for ${input.title}`} className="size-full object-cover" />
            ) : (
              <p className="absolute inset-0 grid place-items-center px-6 text-center font-mono text-xs text-muted-foreground">
                {failed ? "Couldn't draw the card. Try again." : "Drawing…"}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-center gap-2" role="radiogroup" aria-label="Colourway">
          {THEME_KEYS.map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={theme === k}
              aria-label={THEMES[k].label}
              title={THEMES[k].label}
              onClick={() => setTheme(k)}
              className={cn(
                "size-9 rounded-full border-2 transition-transform hover:scale-110",
                theme === k ? "border-foreground" : "border-transparent"
              )}
              style={{ background: `linear-gradient(135deg, ${THEMES[k].bg} 50%, ${THEMES[k].accent} 50%)`, boxShadow: "inset 0 0 0 1px rgb(0 0 0 / 0.15)" }}
            />
          ))}
        </div>

        <div className="flex flex-wrap justify-center gap-2">
          {blob && canShareFile() && (
            <Button className="rounded-full" onClick={() => void share()}>
              <Share2Icon /> Share
            </Button>
          )}
          <Button variant={blob && canShareFile() ? "outline" : "default"} className="rounded-full" disabled={!blob} onClick={download}>
            <DownloadIcon /> Save image
          </Button>
          <Button variant="outline" className="rounded-full" disabled={!blob} onClick={() => void copyImage()}>
            {copied ? <CheckIcon /> : <CopyIcon />} Copy
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
