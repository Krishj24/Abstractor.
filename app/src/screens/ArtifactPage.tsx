import * as React from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import {
  EyeOffIcon,
  ExternalLinkIcon,
  FlagIcon,
  MaximizeIcon,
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
import { ArtifactCard, PersonAvatar, SectionHeading, Stars } from "@/components/gallery-bits"
import { SaveButton } from "@/components/SaveButton"
import { useSession } from "@/components/session"
import { Skeleton } from "@/components/ui/skeleton"
import { relativeDate } from "@/lib/gallery"
import { type ArtifactCardData, averageStars, MIN_REVIEWS_FOR_RATING } from "@/lib/artifact-view"
import { run, toastError } from "@/lib/errors"
import { useVisit } from "@/lib/visits"
import { personByHandle, reportReasons, reviewsFor } from "@/mock-data"
import { useMutation, useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"

function LiveFrame({ artifact: a }: { artifact: ArtifactCardData }) {
  const [live, setLive] = React.useState(false)
  const frameRef = React.useRef<HTMLIFrameElement>(null)

  return (
    <div className="overflow-hidden rounded-3xl border bg-card shadow-2xl">
      <div className="flex items-center gap-2 border-b px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-muted" />
        <span className="size-2.5 rounded-full bg-muted" />
        <span className="size-2.5 rounded-full bg-muted" />
        <span className="ml-3 truncate font-mono text-xs text-muted-foreground">{a.url}</span>
        <div className="ml-auto flex items-center gap-1">
          <Button variant="ghost" size="icon-sm" asChild>
            <a href={a.url} target="_blank" rel="noreferrer" aria-label="Open in a new tab">
              <ExternalLinkIcon />
            </a>
          </Button>
          {a.embeddable && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Full screen"
              onClick={() => {
                if (!live) setLive(true)
                else frameRef.current?.requestFullscreen().catch(toastError)
              }}
            >
              <MaximizeIcon />
            </Button>
          )}
        </div>
      </div>

      {a.embeddable ? (
        live ? (
          <iframe ref={frameRef} src={a.url} title={a.title} allowFullScreen className="aspect-[16/10] w-full bg-background" />
        ) : (
          <div className="relative">
            <ArtifactCover artifact={a} aspect="fill" className="aspect-[16/10] w-full" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/30">
              <Button size="lg" className="rounded-full px-6" onClick={() => setLive(true)}>
                <PlayIcon /> Use it here
              </Button>
              <p className="font-mono text-xs text-foreground/80">Runs live in this frame</p>
            </div>
          </div>
        )
      ) : (
        <div className="relative">
          <ArtifactCover artifact={a} aspect="fill" className="aspect-[16/10] w-full opacity-60" />
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-background/50 px-6 text-center">
            <p className="max-w-sm text-sm text-muted-foreground">
              This site doesn't allow itself to be shown inside other pages, so it opens in its own tab.
            </p>
            <Button size="lg" className="rounded-full px-6" asChild>
              <a href={a.url} target="_blank" rel="noreferrer">
                Open {a.title} <ExternalLinkIcon />
              </a>
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function ReviewDialog({
  open,
  onOpenChange,
  title,
  initial,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  initial?: { stars: number; note: string }
}) {
  const [stars, setStars] = React.useState(String(initial?.stars ?? 5))
  const [note, setNote] = React.useState(initial?.note ?? "")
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
          <Button variant="ghost" className="rounded-full" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            className="rounded-full"
            onClick={() => {
              onOpenChange(false)
              toast("Review saved", { description: `${stars}★ — it counts toward this week's boards.` })
            }}
          >
            Save review
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function ReportDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [reason, setReason] = React.useState("broken")
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Report this artifact</DialogTitle>
          <DialogDescription>
            Reports go to the owner. Five reports from different people hide an artifact until it's reviewed.
          </DialogDescription>
        </DialogHeader>
        <RadioGroup value={reason} onValueChange={setReason} className="gap-3">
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
            onClick={() => {
              onOpenChange(false)
              toast("Report sent", { description: "Thanks — the owner will take a look." })
            }}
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
  // Count the visit and the time spent (creators' own visits are ignored server-side).
  useVisit(result?.artifact._id, { reportBounce: true })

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
  // Reviews arrive in Phase 5; until then the list is the (empty) mock one.
  const list = reviewsFor(a._id)
  const myReview = list.find((r) => r.author === me)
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
            This artifact was hidden after reports. Only its creator and the owner can see it.
          </AlertDescription>
        </Alert>
      )}

      <section className="space-y-5">
        <SectionHeading index="01" title="Try it">
          <div className="flex items-center gap-2">
            {a.status === "live" && <SaveButton artifact={{ id: a._id, title: a.title }} />}
            <Button variant="outline" className="rounded-full" onClick={() => navigate(`/drift?from=${a._id}`)}>
              <WindIcon /> Drift from here
            </Button>
          </div>
        </SectionHeading>
        <LiveFrame artifact={a} />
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
                <dd className="mt-1 text-lg text-foreground">—</dd>
              </div>
              <div>
                <dt className="text-muted-foreground uppercase">Came back</dt>
                <dd className="mt-1 text-lg text-foreground">—</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-muted-foreground uppercase">This week</dt>
                <dd className="mt-1 text-foreground">— in {a.category.name}</dd>
              </div>
            </dl>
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
              const author = personByHandle(rv.author)!
              return (
                <MagicCard
                  key={rv.id}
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
                    <p className="font-mono text-[0.7rem] text-muted-foreground/70 uppercase">{relativeDate(rv.date)}</p>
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
        key={myReview?.id ?? "new"}
        open={reviewOpen}
        onOpenChange={setReviewOpen}
        title={a.title}
        initial={myReview ? { stars: myReview.stars, note: myReview.note } : undefined}
      />
      <ReportDialog open={reportOpen} onOpenChange={setReportOpen} />
    </div>
  )
}
