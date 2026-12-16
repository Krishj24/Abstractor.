import * as React from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import confetti from "canvas-confetti"
import { toast } from "sonner"
import { useAction, useMutation, useQuery } from "convex/react"
import { CheckCircle2Icon, ExternalLinkIcon, ImageIcon, LoaderIcon, SparklesIcon } from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ArtifactCover } from "@/components/ArtifactCover"
import { EmbedFix, type BlockReason, type SiteHost } from "@/components/EmbedFix"
import { WallLabel } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { type ArtifactCardData, aspectFor, randomCover } from "@/lib/artifact-view"
import { prepareCover, uploadBlob } from "@/lib/cover-image"
import { run, toastError } from "@/lib/errors"
import { suggestCategory } from "@/lib/suggest-category"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"

type Check = "idle" | "checking" | "embeds" | "blocked"

const TITLE_MAX = 40
const PITCH_MAX = 140
const TRY_NOTE_MAX = 200
/** What is stored (after shrinking), and the biggest original picked. */
const COVER_MAX_BYTES = 5 * 1024 * 1024
const PICK_MAX_BYTES = 25 * 1024 * 1024

/** /submit (new) and /a/:id/edit (creator only). */
export default function Submit() {
  const { id } = useParams()
  const { isLoading, viewer, signIn } = useSession()
  const editing = useQuery(api.artifacts.get, id ? { id } : "skip")

  if (isLoading || (id && editing === undefined)) {
    return (
      <div className="mx-auto grid max-w-5xl gap-12 md:grid-cols-[1fr_300px]">
        <div className="space-y-6">
          <Skeleton className="h-10 w-2/3" />
          <Skeleton className="h-64 w-full" />
        </div>
        <Skeleton className="aspect-[4/5] rounded-2xl" />
      </div>
    )
  }
  if (!viewer) {
    return (
      <Empty className="min-h-[60vh] border">
        <EmptyHeader>
          <EmptyTitle>Sign in to post an artifact.</EmptyTitle>
          <EmptyDescription>Anyone can browse. To post, you'll need an account.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button className="rounded-full" onClick={signIn}>
            Sign in
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
  if (id && (!editing || !editing.canEdit)) {
    return (
      <Empty className="min-h-[60vh] border">
        <EmptyHeader>
          <EmptyTitle>You can't edit this artifact.</EmptyTitle>
          <EmptyDescription>It may have been deleted, or it belongs to someone else.</EmptyDescription>
        </EmptyHeader>
        <Button className="rounded-full" asChild>
          <Link to="/feed">Back to the gallery</Link>
        </Button>
      </Empty>
    )
  }
  return <SubmitForm key={id ?? "new"} editing={editing?.artifact} />
}

function SubmitForm({ editing }: { editing?: ArtifactCardData }) {
  const navigate = useNavigate()
  const { viewer } = useSession()
  const categories = useQuery(api.categories.list)
  const create = useMutation(api.artifacts.create)
  const update = useMutation(api.artifacts.update)
  const generateUploadUrl = useMutation(api.artifacts.generateUploadUrl)
  const previewEmbeddable = useAction(api.artifacts.previewEmbeddable)

  const [url, setUrl] = React.useState(editing?.url ?? "")
  const [title, setTitle] = React.useState(editing?.title ?? "")
  const [pitch, setPitch] = React.useState(editing?.pitch ?? "")
  const [pickedCategory, setPickedCategory] = React.useState<Id<"categories"> | "">(editing?.category._id ?? "")
  // Once the person picks a category themselves, we stop choosing for them.
  const [categoryTouched, setCategoryTouched] = React.useState(!!editing)
  const [check, setCheck] = React.useState<Check>(editing ? (editing.embeddable ? "embeds" : "blocked") : "idle")
  const [blockReason, setBlockReason] = React.useState<BlockReason | null>(editing?.blockReason ?? null)
  const [host, setHost] = React.useState<SiteHost | undefined>()
  const [launchMode, setLaunchMode] = React.useState<"embed" | "tab">(editing?.launchMode ?? "embed")
  const [tryNote, setTryNote] = React.useState(editing?.tryNote ?? "")
  const [cover, setCover] = React.useState(() => editing?.cover ?? randomCover())
  // undefined = keep the current upload; an id = new upload.
  const [coverStorageId, setCoverStorageId] = React.useState<Id<"_storage"> | undefined>()
  const [thumbStorageId, setThumbStorageId] = React.useState<Id<"_storage"> | undefined>()
  const [coverUrl, setCoverUrl] = React.useState<string | null>(editing?.coverUrl ?? null)
  const [uploading, setUploading] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [openedAt] = React.useState(() => Date.now())
  const fileRef = React.useRef<HTMLInputElement>(null)
  const checkedUrl = React.useRef(editing?.url ?? "")

  // `force`: check again even though this link was already checked (after fixing the headers).
  const runCheck = async (force = false) => {
    const target = url.trim()
    if (!target || (!force && target === checkedUrl.current)) return
    checkedUrl.current = target
    setCheck("checking")
    try {
      const probe = await previewEmbeddable({ url: target })
      if (checkedUrl.current !== target) return
      setCheck(probe?.embeddable ? "embeds" : "blocked")
      setBlockReason(probe?.reason ?? null)
      setHost(probe?.host)
    } catch (err) {
      checkedUrl.current = ""
      setCheck("idle")
      toastError(err)
    }
  }

  const onPickCover = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith("image/")) return toast.error("The cover must be an image.")
    if (file.size > PICK_MAX_BYTES) return toast.error("Pick an image under 25 MB.")
    setUploading(true)
    try {
      // Shrunk in the browser first: the original can be several MB, the gallery shows a few hundred px.
      const files = await prepareCover(file)
      if (files.cover.size > COVER_MAX_BYTES) throw new Error("Keep the cover image under 5 MB.")
      const [coverUpload, thumbUpload] = await Promise.all([generateUploadUrl(), generateUploadUrl()])
      const [coverId, thumbId] = await Promise.all([
        uploadBlob(coverUpload, files.cover),
        uploadBlob(thumbUpload, files.thumb),
      ])
      setCoverStorageId(coverId as Id<"_storage">)
      setThumbStorageId(thumbId as Id<"_storage">)
      setCoverUrl(URL.createObjectURL(files.cover))
      setCover((c) => ({ ...c, aspect: aspectFor(files.width, files.height) }))
    } catch (err) {
      toastError(err)
    } finally {
      setUploading(false)
    }
  }


  // A guess from the title and pitch. Clear matches are pre-selected; weaker ones are only offered.
  const suggestion = React.useMemo(
    () => (categories ? suggestCategory(title, pitch, categories) : null),
    [categories, title, pitch]
  )
  // Worked out on the fly, not stored: a clear match stands in until the person chooses.
  const autoPicked = !categoryTouched && suggestion?.confidence === "sure"
  const category: Id<"categories"> | "" = autoPicked ? (suggestion.category._id as Id<"categories">) : pickedCategory
  const categoryDoc = categories?.find((c) => c._id === category)
  const preview: ArtifactCardData = {
    _id: (editing?._id ?? "preview") as Id<"artifacts">,
    title: title || "Your artifact",
    pitch,
    url,
    locked: false,
    cover,
    coverUrl,
    thumbUrl: null,
    embeddable: check === "embeds" && launchMode === "embed",
    blockReason: blockReason ?? undefined,
    launchMode,
    tryNote: tryNote.trim() || undefined,
    status: "live",
    postedAt: editing?.postedAt ?? openedAt,
    reviewCount: 0,
    starSum: 0,
    category: categoryDoc ?? { _id: "" as Id<"categories">, name: "Pick a category", slug: "", color: "white" },
    creator: editing?.creator ?? {
      _id: viewer!._id,
      handle: viewer!.handle,
      name: viewer!.name,
      hue: viewer!.hue,
      avatarUrl: viewer!.avatarUrl,
      founding: viewer!.founding,
    },
  }

  const ready = url.trim() && title.trim() && pitch.trim() && category && !uploading && !saving && check !== "checking"

  const save = async () => {
    if (!category) return
    setSaving(true)
    const fields = { url, title, pitch, categoryId: category, cover, launchMode, tryNote }
    const savedId = await run(async () => {
      if (editing) {
        await update({ id: editing._id, ...fields, ...(coverStorageId ? { coverStorageId, thumbStorageId } : {}) })
        return editing._id
      }
      return await create({ ...fields, coverStorageId, thumbStorageId })
    })
    setSaving(false)
    if (!savedId) return
    if (!editing) confetti({ particleCount: 140, spread: 80, origin: { y: 0.7 } })
    toast(editing ? "Changes saved" : "It's live", {
      description: editing ? undefined : "Your artifact is on the wall and in the Rising pool.",
    })
    navigate(editing ? `/a/${editing._id}` : `/u/${viewer!.handle}`)
  }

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
            We don't host anything: just show us where your thing already lives. It goes live the moment you save.
          </p>
        </div>

        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="url">Live link</FieldLabel>
            <div className="flex gap-2">
              <Input
                id="url"
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value)
                  setCheck("idle")
                  checkedUrl.current = ""
                }}
                onBlur={() => void runCheck()}
                placeholder="https://your-thing.vercel.app"
              />
              <Button variant="outline" onClick={() => void runCheck(true)} disabled={!url.trim()}>
                Check
              </Button>
            </div>
            <FieldDescription>A deployed site, a CodePen, a Claude artifact, a Hugging Face space — anything with a URL.</FieldDescription>
          </Field>

          {check === "checking" && (
            <Alert>
              <LoaderIcon className="animate-spin" />
              <AlertTitle>Checking whether we can show it right here…</AlertTitle>
            </Alert>
          )}
          {check === "embeds" && (
            <Alert>
              <CheckCircle2Icon />
              <AlertTitle>It embeds.</AlertTitle>
              <AlertDescription>People can use it right on its Abstrctor page.</AlertDescription>
            </Alert>
          )}
          {check === "blocked" && (
            <div className="space-y-3">
              <Alert>
                <ExternalLinkIcon />
                <AlertTitle>For now, this one opens in its own tab.</AlertTitle>
                <AlertDescription>
                  That's fine — its page gets a launch card with an "Open ↗" button, and every open counts toward its rank. Or fix it below
                  and it'll run live.
                </AlertDescription>
              </Alert>
              <EmbedFix reason={blockReason} host={host} onRecheck={() => void runCheck(true)} />
            </div>
          )}

          <Field>
            <FieldLabel>How should people open it?</FieldLabel>
            <RadioGroup
              value={check === "embeds" ? launchMode : "tab"}
              onValueChange={(v) => setLaunchMode(v as "embed" | "tab")}
              className="gap-3"
            >
              <div className="flex items-start gap-3">
                <RadioGroupItem value="embed" id="mode-embed" disabled={check !== "embeds"} className="mt-0.5" />
                <Label htmlFor="mode-embed" className="flex-col items-start gap-0.5 font-normal">
                  <span className="font-medium">Run it inside Abstrctor</span>
                  <span className="text-muted-foreground">
                    {check === "embeds" ? "People use it right on its page." : "Available once the site allows embedding."}
                  </span>
                </Label>
              </div>
              <div className="flex items-start gap-3">
                <RadioGroupItem value="tab" id="mode-tab" disabled={check !== "embeds"} className="mt-0.5" />
                <Label htmlFor="mode-tab" className="flex-col items-start gap-0.5 font-normal">
                  <span className="font-medium">Open in its own tab</span>
                  <span className="text-muted-foreground">
                    Best for apps that need a login, the camera or microphone, or the whole screen.
                  </span>
                </Label>
              </div>
            </RadioGroup>
          </Field>

          <Field>
            <FieldLabel htmlFor="try-note">Try this first (optional)</FieldLabel>
            <Textarea
              id="try-note"
              value={tryNote}
              maxLength={TRY_NOTE_MAX}
              onChange={(e) => setTryNote(e.target.value)}
              placeholder="Click “Demo” in the top-right — or sign in as demo@… / password"
            />
            <FieldDescription>Shown on the launch card. Use a throwaway demo login, never a real password.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="title">Title</FieldLabel>
            <Input id="title" value={title} maxLength={TITLE_MAX} onChange={(e) => setTitle(e.target.value)} placeholder="GeoCmx" />
          </Field>

          <Field>
            <FieldLabel htmlFor="pitch">One-line pitch</FieldLabel>
            <Textarea
              id="pitch"
              value={pitch}
              maxLength={PITCH_MAX}
              onChange={(e) => setPitch(e.target.value)}
              placeholder="What is it, in one breath?"
            />
            <FieldDescription>{PITCH_MAX - pitch.length} characters left.</FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Category</FieldLabel>
            <Select
              value={category}
              onValueChange={(v) => {
                setPickedCategory(v as Id<"categories">)
                setCategoryTouched(true)
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder={categories === undefined ? "Loading…" : "Pick exactly one"} />
              </SelectTrigger>
              <SelectContent>
                {(categories ?? []).map((c) => (
                  <SelectItem key={c._id} value={c._id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {suggestion && suggestion.category._id !== category ? (
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <SparklesIcon className="size-4 shrink-0 text-glow" />
                <span>
                  Sounds like <span className="font-medium text-foreground">{suggestion.category.name}</span>.
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  onClick={() => {
                    setPickedCategory(suggestion.category._id as Id<"categories">)
                    setCategoryTouched(true)
                  }}
                >
                  Use it
                </Button>
              </div>
            ) : null}
            <FieldDescription>
              {categories?.length === 0
                ? "No categories yet. We're still setting them up."
                : autoPicked
                  ? "Picked from your title and pitch. Change it if it's off — it decides which board your artifact climbs."
                  : "One category per artifact — it's what decides which board it climbs. Nothing fits? “Something else” is there for that."}
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel>Cover image</FieldLabel>
            <Card className="border-dashed py-6">
              <CardContent className="flex flex-col items-center gap-3 text-center">
                <ImageIcon className="size-6 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  {coverUrl
                    ? "Your cover — looks good."
                    : "A screenshot or poster. This is what people see in the gallery. Skip it and we'll use the generated art."}
                </p>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    void onPickCover(e.target.files?.[0])
                    e.target.value = ""
                  }}
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="rounded-full"
                  disabled={uploading}
                  onClick={() => fileRef.current?.click()}
                >
                  {uploading ? <LoaderIcon className="animate-spin" /> : null}
                  {uploading ? "Uploading…" : coverUrl ? "Replace" : "Choose an image"}
                </Button>
              </CardContent>
            </Card>
          </Field>
        </FieldGroup>

        <div className="flex gap-3">
          <Button className="rounded-full px-6" disabled={!ready} onClick={() => void save()}>
            {saving ? <LoaderIcon className="animate-spin" /> : null}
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
          <ArtifactCover artifact={preview} />
        </div>
        <WallLabel artifact={preview} />
        {pitch && <p className="text-sm text-muted-foreground">{pitch}</p>}
      </aside>
    </div>
  )
}
