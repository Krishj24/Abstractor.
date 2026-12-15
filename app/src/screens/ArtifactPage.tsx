import * as React from "react"
import { createPortal } from "react-dom"
import { Link, useNavigate, useParams } from "react-router-dom"
import { cn } from "@/lib/utils"
import { toast } from "sonner"
import {
  EyeOffIcon,
  ExternalLinkIcon,
  FlagIcon,
  MaximizeIcon,
  MinimizeIcon,
  PencilIcon,
  PlayIcon,
  Trash2Icon,
  WindIcon,
} from "lucide-react"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { MagicCard } from "@/components/ui/magic-card"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field"
import { Label } from "@/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Separator } from "@/components/ui/separator"
import { Textarea } from "@/components/ui/textarea"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { ArtifactCover } from "@/components/ArtifactCover"
import { EmbedFix } from "@/components/EmbedFix"
import { ArtifactCard, PersonAvatar, SectionHeading, Stars } from "@/components/gallery-bits"
import { SaveButton } from "@/components/SaveButton"
import { ShareButton } from "@/components/ShareButton"
import { RankBadge } from "@/components/RankBadge"
import { ShareCardButton } from "@/components/ShareCard"
import { artifactCardInput } from "@/lib/share-card-inputs"
import { SendButton } from "@/components/SendButton"
import { SignInWall } from "@/components/SignInWall"
import { useSession } from "@/components/session"
import { Skeleton } from "@/components/ui/skeleton"
import { relativeDate } from "@/lib/gallery"
import { type ArtifactCardData, averageStars, MIN_REVIEWS_FOR_RATING } from "@/lib/artifact-view"
import { getDeviceId } from "@/lib/device"
import { run } from "@/lib/errors"
import { useVisit } from "@/lib/visits"
import { type ReportReason, reportReasons } from "@/lib/reports"
import { useMutation, useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"
import { usePageMeta } from "@/lib/page-meta"

// Phones get a tall frame (a portrait app is cut off in a 16:10 box); wider screens keep 16:10.
const FRAME_SIZE = "h-[72svh] min-h-[420px] w-full md:h-auto md:min-h-0 md:aspect-[16/10]"
const SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-modals allow-pointer-lock"

type FsElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }

function LiveFrame({ artifact: a, isMine }: { artifact: ArtifactCardData; isMine: boolean }) {
  const [live, setLive] = React.useState(false)
  const [rechecking, setRechecking] = React.useState(false)
  // Runs inside Abstrctor only if the site allows it AND its creator didn't pick "own tab".
  const inline = a.embeddable && a.launchMode !== "tab"
  const markOpened = useMutation(api.visits.markOpened)
  const recheck = useMutation(api.artifacts.recheck)
  // Launching counts the same whether it ran in the frame or in its own tab.
  const opened = () => void run(() => markOpened({ artifactId: a._id, deviceId: getDeviceId() }))
  const onRecheck = async () => {
    setRechecking(true)
    const ok = await run(() => recheck({ id: a._id }).then(() => true))
    // The check runs in the background; the card updates itself when it lands.
    if (ok) toast("Checking your site…", { description: "This page updates in a few seconds." })
    window.setTimeout(() => setRechecking(false), 6000)
  }
  // Native full screen (desktop, Android, iPad) is on the card itself, so the app keeps running.
  const [native, setNative] = React.useState(false)
  // iPhones can't full-screen a page element, so there we cover the screen instead.
  const [cover, setCover] = React.useState(false)
  const cardRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    const onChange = () => setNative(document.fullscreenElement === cardRef.current)
    document.addEventListener("fullscreenchange", onChange)
    return () => document.removeEventListener("fullscreenchange", onChange)
  }, [])

  React.useEffect(() => {
    if (!cover) return
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setCover(false)
    const prev = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener("keydown", onKey)
    }
  }, [cover])

  const toggleFull = async () => {
    setLive(true)
    opened()
    if (cover) return setCover(false)
    if (document.fullscreenElement) return void document.exitFullscreen().catch(() => {})
    const el = cardRef.current as FsElement | null
    const request = el?.requestFullscreen?.bind(el) ?? el?.webkitRequestFullscreen?.bind(el)
    if (!request) return setCover(true)
    try {
      await request()
    } catch {
      setCover(true)
    }
  }

  const iframe = (cls: string) => (
    // Someone else's page, running inside ours. Sandboxed so it can't send the whole tab
    // elsewhere (no allow-top-navigation), start downloads, or reach any other powers. It
    // keeps what a real app needs: scripts, its own storage, forms, popups, dialogs, and
    // pointer lock. allow-same-origin only gives the page ITS OWN origin's storage; it
    // is cross-origin to Abstrctor, and X-Frame-Options stops Abstrctor framing itself.
    <iframe
      src={a.url}
      title={a.title}
      allow="fullscreen"
      allowFullScreen
      sandbox={SANDBOX}
      referrerPolicy="strict-origin-when-cross-origin"
      className={cn("bg-background", cls)}
    />
  )

  const bar = (full: boolean) => (
    <div className="flex items-center gap-2 border-b px-4 py-2.5">
      <span className="size-2.5 rounded-full bg-muted" />
      <span className="size-2.5 rounded-full bg-muted" />
      <span className="size-2.5 rounded-full bg-muted" />
      <span className="ml-3 truncate font-mono text-xs text-muted-foreground">{a.url}</span>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="ghost" size="icon-sm" asChild>
          <a href={a.url} target="_blank" rel="noreferrer" aria-label="Open in a new tab" onClick={opened}>
            <ExternalLinkIcon />
          </a>
        </Button>
        {inline && (
          <Button variant="ghost" size="icon-sm" aria-label={full ? "Exit full screen" : "Full screen"} onClick={() => void toggleFull()}>
            {full ? <MinimizeIcon /> : <MaximizeIcon />}
          </Button>
        )}
      </div>
    </div>
  )

  // Signed out: the server withholds the link, so the way in is an account.
  if (a.locked)
    return (
      <div className="relative overflow-hidden rounded-3xl border bg-card shadow-2xl">
        <ArtifactCover artifact={a} aspect="fill" className="aspect-[16/10] w-full opacity-40 blur-[2px]" />
        <div className="absolute inset-0 flex items-center justify-center p-4">
          <SignInWall title={`Join to use ${a.title} live`} className="border-solid bg-background/90 backdrop-blur">
            Browsing is free. An account lets you open it, save it, and say what you think.
          </SignInWall>
        </div>
      </div>
    )

  const tabByChoice = a.embeddable && a.launchMode === "tab"
  return (
    <>
      <div
        ref={cardRef}
        className={cn(
          "overflow-hidden border bg-card",
          native ? "flex h-full w-full flex-col rounded-none border-0" : "rounded-3xl shadow-2xl"
        )}
      >
        {bar(native)}

        {inline ? (
          live && !cover ? (
            iframe(native ? "min-h-0 w-full flex-1" : FRAME_SIZE)
          ) : (
            <div className={cn("relative", native && "min-h-0 flex-1")}>
              <ArtifactCover artifact={a} aspect="fill" className={cn("w-full", native ? "h-full" : FRAME_SIZE)} />
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/30">
                <Button
                  size="lg"
                  className="rounded-full px-6"
                  onClick={() => {
                    setLive(true)
                    opened()
                  }}
                >
                  <PlayIcon /> Use it here
                </Button>
                <p className="font-mono text-xs text-foreground/80">Runs live in this frame</p>
              </div>
            </div>
          )
        ) : (
          <div className="relative">
            <ArtifactCover artifact={a} aspect="fill" className={cn("w-full opacity-40 blur-[2px]", FRAME_SIZE)} />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-background/60 p-6 text-center">
              <p className="max-w-sm text-sm text-muted-foreground">
                {tabByChoice
                  ? `${a.creator.name} runs this one in its own tab — it works best with the whole screen to itself.`
                  : "This site doesn't allow itself to be shown inside other pages, so it opens in its own tab."}
              </p>
              {a.tryNote && (
                <div className="max-w-sm rounded-xl border bg-card/90 px-4 py-3 text-left text-sm shadow-sm">
                  <p className="mb-1 font-mono text-[10px] tracking-widest text-muted-foreground uppercase">Try this first</p>
                  <p className="break-words whitespace-pre-wrap">{a.tryNote}</p>
                </div>
              )}
              <Button size="lg" className="rounded-full px-6" asChild>
                <a href={a.url} target="_blank" rel="noreferrer" onClick={opened}>
                  Open {a.title} <ExternalLinkIcon />
                </a>
              </Button>
              <p className="font-mono text-xs text-foreground/70">Opening counts toward its rank, same as using it here</p>
            </div>
          </div>
        )}
      </div>

      {isMine && !a.embeddable && a.launchMode !== "tab" && (
        <EmbedFix reason={a.blockReason} onRecheck={() => void onRecheck()} checking={rechecking} className="mt-4" />
      )}

      {cover &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex h-dvh flex-col bg-card">
            {bar(true)}
            {iframe("min-h-0 w-full flex-1")}
          </div>,
          document.body
        )}
    </>
  )
}

function ReviewDialog({
  open,
  onOpenChange,
  artifactId,
  title,
  initial,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  artifactId: Id<"artifacts">
  title: string
  initial?: { _id: Id<"reviews">; stars: number; note: string }
}) {
  const [stars, setStars] = React.useState(String(initial?.stars ?? 5))
  const [note, setNote] = React.useState(initial?.note ?? "")
  const [busy, setBusy] = React.useState(false)
  const upsert = useMutation(api.reviews.upsert)
  const removeReview = useMutation(api.reviews.remove)

  const onSave = async () => {
    setBusy(true)
    const done = await run(() => upsert({ artifactId, stars: Number(stars), note }))
    setBusy(false)
    if (done === undefined) return
    onOpenChange(false)
    toast("Review saved", { description: `${stars}★ — it counts toward this week's boards.` })
  }

  const onRemove = async () => {
    if (!initial) return
    setBusy(true)
    const done = await run(() => removeReview({ reviewId: initial._id }))
    setBusy(false)
    if (done === undefined) return
    onOpenChange(false)
    toast("Review removed")
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit your review" : `Review ${title}`}</DialogTitle>
          <DialogDescription>One review per artifact. You can change it any time.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <Field>
            <FieldLabel>Stars</FieldLabel>
            <ToggleGroup type="single" variant="outline" value={stars} onValueChange={(v) => v && setStars(v)}>
              {[1, 2, 3, 4, 5].map((n) => (
                <ToggleGroupItem key={n} value={String(n)} className="w-12 font-mono">
                  {n}★
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </Field>
          <Field>
            <FieldLabel htmlFor="note">A short note</FieldLabel>
            <Textarea
              id="note"
              maxLength={280}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What made you come back — or not?"
            />
            <FieldDescription>{280 - note.length} characters left. No threads, no replies — just your take.</FieldDescription>
          </Field>
        </div>
        <DialogFooter>
          {initial && (
            <Button variant="ghost" className="rounded-full text-muted-foreground sm:mr-auto" disabled={busy} onClick={() => void onRemove()}>
              Remove review
            </Button>
          )}
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button className="rounded-full" disabled={busy} onClick={() => void onSave()}>
            Save review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReportDialog({
  artifactId,
  open,
  onOpenChange,
}: {
  artifactId: Id<"artifacts">
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const [reason, setReason] = React.useState<ReportReason>("broken")
  const [busy, setBusy] = React.useState(false)
  const report = useMutation(api.reports.create)
  const send = async () => {
    setBusy(true)
    const ok = await run(() => report({ artifactId, reason }).then(() => true))
    setBusy(false)
    if (!ok) return
    onOpenChange(false)
    toast("Report sent", { description: "Thanks, we'll take a look." })
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Report this artifact</DialogTitle>
          <DialogDescription>
            Your report comes straight to us. Five reports from different people hide an artifact until we've reviewed it.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup value={reason} onValueChange={(r) => setReason(r as ReportReason)} className="gap-3">
          {reportReasons.map((r) => (
            <Label
              key={r.id}
              htmlFor={`r-${r.id}`}
              className="flex cursor-pointer items-start gap-3 rounded-xl border p-3 has-data-[state=checked]:border-foreground/40 has-data-[state=checked]:bg-muted/50"
            >
              <RadioGroupItem id={`r-${r.id}`} value={r.id} className="mt-0.5" />
              <span className="space-y-1">
                <span className="block text-sm font-medium">{r.label}</span>
                <span className="block text-xs font-normal text-muted-foreground">{r.hint}</span>
              </span>
            </Label>
          ))}
        </RadioGroup>
        <DialogFooter>
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            className="rounded-full"
            disabled={busy}
            onClick={send}
          >
            Send report
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function ArtifactPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const { me, requireSignIn } = useSession()
  const [reviewOpen, setReviewOpen] = React.useState(false)
  const [reportOpen, setReportOpen] = React.useState(false)
  const result = useQuery(api.artifacts.get, { id })
  const byCreator = useQuery(
    api.artifacts.listByCreator,
    result ? { handle: result.artifact.creator.handle } : "skip"
  )
  const removeArtifact = useMutation(api.artifacts.remove)
  const artifactId = result?.artifact._id
  const reviews = useQuery(api.reviews.forArtifact, artifactId ? { artifactId } : "skip")
  const myReview = useQuery(api.reviews.mine, artifactId && me ? { artifactId } : "skip") ?? null
  const stats = useQuery(api.boards.artifactStats, artifactId ? { artifactId } : "skip")
  // Count the visit and the time spent (creators' own visits are ignored server-side).
  useVisit(result?.artifact._id, { reportBounce: true })
  usePageMeta(
    result
      ? {
          title: `${result.artifact.title} by ${result.artifact.creator.name}`,
          description: result.artifact.pitch,
          path: `/a/${encodeURIComponent(id)}`,
        }
      : { title: result === null ? "Artifact not found" : undefined, noindex: result === null }
  )

  if (result === undefined) {
    return (
      <div className="mx-auto max-w-6xl space-y-12">
        <Skeleton className="aspect-[16/10] w-full rounded-3xl" />
        <div className="space-y-4">
          <Skeleton className="h-16 w-2/3" />
          <Skeleton className="h-6 w-1/2" />
        </div>
      </div>
    )
  }

  if (result === null) {
    return (
      <Empty className="min-h-[60vh] border">
        <EmptyHeader>
          <EmptyTitle>This artifact has left the gallery.</EmptyTitle>
          <EmptyDescription>It may have been deleted by its creator.</EmptyDescription>
        </EmptyHeader>
        <Button className="rounded-full" asChild>
          <Link to="/feed">Back to the gallery</Link>
        </Button>
      </Empty>
    )
  }

  const { artifact: a, canEdit, canDelete } = result
  const creator = a.creator
  const isMine = canEdit
  const list = reviews ?? []
  const avg = averageStars(a)
  const more = (byCreator ?? []).filter((x) => x.status === "live" && x._id !== a._id).slice(0, 4)

  const onDelete = async () => {
    const done = await run(() => removeArtifact({ id: a._id }))
    if (done === undefined) return
    toast(`${a.title} deleted`)
    navigate(`/u/${creator.handle}`)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-12">
      {a.status === "hidden" && (
        <Alert variant="destructive">
          <EyeOffIcon />
          <AlertTitle>Hidden</AlertTitle>
          <AlertDescription>
            {isMine
              ? "We hid yours after reports. Right now only you and we can see it."
              : "This artifact is hidden. Only you and its creator can see it."}
          </AlertDescription>
        </Alert>
      )}

      <section className="space-y-5">
        <SectionHeading index="01" title="Try it">
          <div className="flex items-center gap-2">
            {a.status === "live" && <SaveButton artifact={{ id: a._id, title: a.title }} />}
            {a.status === "live" && <SendButton artifact={{ id: a._id, title: a.title }} />}
            {a.status === "live" && (
              <ShareButton
                path={`/a/${a._id}`}
                title={a.title}
                text={
                  isMine
                    ? stats?.weeklyRank
                      ? `My ${a.title} is #${stats.weeklyRank} in ${a.category.name} on Abstrctor this week. Try it live:`
                      : `I put ${a.title} on Abstrctor. Try it live:`
                    : `${a.title} by ${a.creator.name}, on Abstrctor:`
                }
              />
            )}
            {a.status === "live" && (
              <ShareCardButton
                input={() => artifactCardInput(a, stats)}
                path={`/a/${a._id}`}
                filename={`abstrctor-${a.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`}
                label={isMine ? "Share my card" : "Card"}
              />
            )}
            <Button variant="outline" className="rounded-full" onClick={() => navigate(`/drift?from=${a._id}`)}>
              <WindIcon /> Drift from here
            </Button>
          </div>
        </SectionHeading>
        <LiveFrame artifact={a} isMine={isMine} />
      </section>

      <section className="grid gap-10 md:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <SectionHeading index="02" title="About" />
          <h1 className="text-5xl font-bold tracking-tight md:text-7xl">{a.title}</h1>
          <p className="max-w-2xl text-lg text-muted-foreground">{a.pitch}</p>
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <Badge variant="outline">{a.category.name}</Badge>
            <span className="font-mono text-xs text-muted-foreground">Posted {relativeDate(a.postedAt)}</span>
          </div>
          <div className="flex flex-wrap gap-2 pt-4">
            {isMine && (
              <Button variant="outline" className="rounded-full" asChild>
                <Link to={`/a/${a._id}/edit`}>
                  <PencilIcon /> Edit
                </Link>
              </Button>
            )}
            {canDelete && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="destructive" className="rounded-full">
                    <Trash2Icon /> Delete
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Delete {a.title}?</AlertDialogTitle>
                    <AlertDialogDescription>
                      It disappears from the gallery and every leaderboard, and its {a.reviewCount} reviews go with it.
                      This can't be undone.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Keep it</AlertDialogCancel>
                    <AlertDialogAction
                      variant="destructive"
                      onClick={() => void onDelete()}
                    >
                      Delete for good
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            {!isMine && (
              <Button variant="ghost" className="rounded-full text-muted-foreground" onClick={() => requireSignIn("report an artifact", () => setReportOpen(true))}>
                <FlagIcon /> Report
              </Button>
            )}
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Made by</CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <Link to={`/u/${creator.handle}`} className="flex items-center gap-3">
              <PersonAvatar person={creator} className="size-10" />
              <div>
                <p className="font-medium">{creator.name}</p>
                <p className="font-mono text-xs text-muted-foreground">@{creator.handle}</p>
              </div>
            </Link>
            <Separator />
            <dl className="grid grid-cols-2 gap-4 font-mono text-xs">
              <div>
                <dt className="text-muted-foreground uppercase">Visitors · 7d</dt>
                <dd className="mt-1 text-lg text-foreground">{stats ? stats.visitors.toLocaleString() : "—"}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground uppercase">Came back</dt>
                <dd className="mt-1 text-lg text-foreground">{stats ? stats.cameBack.toLocaleString() : "—"}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted-foreground uppercase">This week</dt>
                <dd className="mt-1 text-foreground">{stats?.weeklyRank ? `#${stats.weeklyRank}` : "—"} in {a.category.name}</dd>
              </div>
            </dl>
            {isMine && a.status === "live" && (
              <>
                <Separator />
                <RankBadge artifactId={a._id} />
              </>
            )}
          </CardContent>
        </Card>
      </section>

      <section className="space-y-6">
        <SectionHeading index="03" title="Reviews">
          {!isMine && (
            <Button className="rounded-full" onClick={() => requireSignIn("leave a review", () => setReviewOpen(true))}>
              {myReview ? "Edit your review" : "Leave a review"}
            </Button>
          )}
        </SectionHeading>

        <div className="flex items-baseline gap-4">
          {avg !== null ? (
            <>
              <span className="text-5xl font-semibold tracking-tight">{avg.toFixed(1)}</span>
              <Stars value={avg} className="text-lg" />
              <span className="font-mono text-xs text-muted-foreground">{a.reviewCount} reviews</span>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {a.reviewCount === 0 ? "No reviews yet." : `${a.reviewCount} review${a.reviewCount === 1 ? "" : "s"} so far.`}{" "}
              The average shows once {MIN_REVIEWS_FOR_RATING} people have reviewed it.
            </p>
          )}
        </div>

        {list.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {list.map((rv) => {
              const author = rv.reviewer
              return (
                <MagicCard
                  key={rv._id}
                  className="rounded-3xl"
                  gradientColor="var(--accent)"
                  gradientFrom="var(--glow)"
                  gradientTo="var(--folder-pink)"
                >
                  <div className="space-y-3 p-6">
                    <div className="flex items-center gap-3">
                      <PersonAvatar person={author} className="size-7" />
                      <Link to={`/u/${author.handle}`} className="text-sm font-medium">
                        {author.name}
                      </Link>
                      <Stars value={rv.stars} className="ml-auto text-sm" />
                    </div>
                    <p className="text-sm leading-relaxed text-muted-foreground">{rv.note}</p>
                    <p className="font-mono text-[0.7rem] text-muted-foreground/70 uppercase">{relativeDate(rv.updatedAt)}</p>
                  </div>
                </MagicCard>
              )
            })}
          </div>
        ) : (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>No written reviews to show</EmptyTitle>
              <EmptyDescription>Be the first to say what it's like to use.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        )}
      </section>

      {more.length > 0 && (
        <section className="space-y-6">
          <SectionHeading index="04" title={`More by ${creator.name}`} />
          <div className="grid grid-cols-2 gap-5 md:grid-cols-4">
            {more.map((x) => (
              <ArtifactCard key={x._id} artifact={{ ...x, cover: { ...x.cover, aspect: "square" } }} />
            ))}
          </div>
        </section>
      )}

      <ReviewDialog
        key={myReview ? `${myReview._id}-${myReview.updatedAt}` : "new"}
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        artifactId={a._id}
        title={a.title}
        initial={myReview ? { _id: myReview._id, stars: myReview.stars, note: myReview.note } : undefined}
      />
      <ReportDialog artifactId={a._id} open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  )
}
