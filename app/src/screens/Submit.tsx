import * as React from "react"
import { useNavigate, useParams } from "react-router-dom"
import confetti from "canvas-confetti"
import { toast } from "sonner"
import { CheckCircle2Icon, ExternalLinkIcon, ImageIcon, LoaderIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { ArtifactCover } from "@/components/ArtifactCover"
import { WallLabel } from "@/components/gallery-bits"
import { type Artifact, type CategoryId, artifactById, categories, CURRENT_USER_HANDLE, TODAY } from "@/mock-data"

type Check = "idle" | "checking" | "embeds" | "blocked"

export default function Submit() {
  const { id } = useParams()
  const editing = id ? artifactById(id) : undefined
  const navigate = useNavigate()

  const [url, setUrl] = React.useState(editing?.url ?? "")
  const [title, setTitle] = React.useState(editing?.title ?? "")
  const [pitch, setPitch] = React.useState(editing?.pitch ?? "")
  const [category, setCategory] = React.useState<CategoryId | "">(editing?.category ?? "")
  const [check, setCheck] = React.useState<Check>(editing ? (editing.embeddable ? "embeds" : "blocked") : "idle")
  const [hasCover, setHasCover] = React.useState(Boolean(editing))

  const runCheck = () => {
    if (!url) return
    setCheck("checking")
    setTimeout(() => setCheck(url.includes("rentorbuy") || url.includes("github.com") ? "blocked" : "embeds"), 900)
  }

  const preview: Artifact = {
    ...(editing ?? artifactById("geocmx")!),
    id: editing?.id ?? "preview",
    title: title || "Your artifact",
    category: (category || "toys") as CategoryId,
    creator: CURRENT_USER_HANDLE,
    postedAt: editing?.postedAt ?? TODAY,
    cover: editing?.cover ?? { hues: [200, 280], shape: hasCover ? "ring" : "grid", aspect: "tall" },
    status: "live",
  }

  const ready = url && title && pitch && category && hasCover && check !== "checking"

  return (
    <div className="mx-auto grid max-w-5xl gap-12 md:grid-cols-[1fr_300px]">
      <div className="space-y-8">
        <div className="space-y-2">
          <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
            {editing ? "Edit artifact" : "Post an artifact"}
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">
            {editing ? `Editing ${editing.title}` : "Hang something on the wall."}
          </h1>
          <p className="text-muted-foreground">
            Abstractor doesn't host anything — point it at where your thing already lives. It goes live the moment you save.
          </p>
        </div>

        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="url">Live link</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  setCheck("idle")
                }}
                onBlur={runCheck}
                placeholder="https://your-thing.vercel.app"
              />
              <Button variant="outline" onClick={runCheck} disabled={!url}>
                Check
              </Button>
            </div>
            <FieldDescription>A deployed site, a CodePen, a Claude artifact, a Hugging Face space — anything with a URL.</FieldDescription>
          </Field>

          {check === "checking" && (
            <Alert>
              <LoaderIcon className="animate-spin" />
              <AlertTitle>Checking whether it can be shown inside Abstractor…</AlertTitle>
            </Alert>
          )}
          {check === "embeds" && (
            <Alert>
              <CheckCircle2Icon />
              <AlertTitle>It embeds.</AlertTitle>
              <AlertDescription>People can use it right on its Abstractor page.</AlertDescription>
            </Alert>
          )}
          {check === "blocked" && (
            <Alert>
              <ExternalLinkIcon />
              <AlertTitle>This site blocks embedding.</AlertTitle>
              <AlertDescription>
                That's fine — its page will show a big "Open ↗" button instead of the live frame.
              </AlertDescription>
            </Alert>
          )}

          <Field>
            <FieldLabel htmlFor="title">Title</FieldLabel>
            <Input id="title" value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} placeholder="GeoCmx" />
          </Field>

          <Field>
            <FieldLabel htmlFor="pitch">One-line pitch</FieldLabel>
            <Textarea
              id="pitch"
              value={pitch}
              maxLength={140}
              onChange={(e) => setPitch(e.target.value)}
              placeholder="What is it, in one breath?"
            />
            <FieldDescription>{140 - pitch.length} characters left.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Category</FieldLabel>
            <Select value={category} onValueChange={(v) => setCategory(v as CategoryId)}>
              <SelectTrigger>
                <SelectValue placeholder="Pick exactly one" />
              </SelectTrigger>
              <SelectContent>
                {categories.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>One category per artifact — it's what decides which board it climbs.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Cover image</FieldLabel>
            <Card className="border-dashed py-6">
              <CardContent className="flex flex-col items-center gap-3 text-center">
                <ImageIcon className="size-6 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {hasCover ? "cover.png — looks good." : "A screenshot or poster. This is what people see in the gallery."}
                </p>
                <Button variant="outline" size="sm" className="rounded-full" onClick={() => setHasCover(true)}>
                  {hasCover ? "Replace" : "Choose an image"}
                </Button>
              </CardContent>
            </Card>
          </Field>
        </FieldGroup>

        <div className="flex gap-3">
          <Button
            className="rounded-full px-6"
            disabled={!ready}
            onClick={() => {
              if (!editing) confetti({ particleCount: 140, spread: 80, origin: { y: 0.7 } })
              toast(editing ? "Changes saved" : "It's live", {
                description: editing ? undefined : "Your artifact is on the wall and in the Rising pool.",
              })
              navigate(editing ? `/a/${editing.id}` : `/u/${CURRENT_USER_HANDLE}`)
            }}
          >
            {editing ? "Save changes" : "Post it — goes live now"}
          </Button>
          <Button variant="ghost" className="rounded-full" onClick={() => navigate(-1)}>
            Cancel
          </Button>
        </div>
      </div>

      <aside className="space-y-3 md:sticky md:top-24 md:self-start">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">How it'll hang</p>
        <div className="overflow-hidden rounded-2xl">
          <ArtifactCover artifact={preview} className={hasCover ? "" : "opacity-40"} />
        </div>
        <WallLabel artifact={preview} />
        {pitch && <p className="text-sm text-muted-foreground">{pitch}</p>}
      </aside>
    </div>
  )
}
