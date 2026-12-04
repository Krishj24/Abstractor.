import { archiveTone } from "@/lib/archive-palette"
import { Link } from "react-router-dom"
import { ArrowDownIcon, ArrowUpIcon, MinusIcon } from "lucide-react"
import { AnimatedShinyText } from "@/components/ui/animated-shiny-text"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { ArtifactCover } from "@/components/ArtifactCover"
import { SaveButton } from "@/components/SaveButton"
import { cn } from "@/lib/utils"
import { type FeedSlot, relativeDate } from "@/lib/gallery"
import { type ArtifactLike, toArtifactView } from "@/lib/artifact-view"
import {
  type FeedNote,
  artifactById,
  artifacts,
  categoryName,
  personByHandle,
  reviews,
} from "@/mock-data"

/** Editorial numbered heading: "01 · What's rising" */
export function SectionHeading({
  index,
  title,
  description,
  className,
  children,
}: {
  index: string
  title: string
  description?: string
  className?: string
  children?: React.ReactNode
}) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-4", className)}>
      <div className="space-y-1">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
          {index} · {title}
        </p>
        {description && <p className="max-w-xl text-sm text-muted-foreground">{description}</p>}
      </div>
      {children}
    </div>
  )
}

/** A hand-written note, scribbled next to things ("click one →"). */
export function HandNote({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-block -rotate-3 font-hand text-xl leading-none text-muted-foreground", className)}>
      {children}
    </span>
  )
}

/** Big mixed-weight headline: light italic lead, bold finish. */
export function Headline({ light, bold, className }: { light: string; bold: string; className?: string }) {
  return (
    <h1 className={cn("text-5xl leading-[0.95] tracking-tight md:text-7xl", className)}>
      <span className="block font-light italic">{light}</span>
      <span className="block font-bold">{bold}</span>
    </h1>
  )
}

/** Museum wall label: title, then a mono line of category / maker / date. */
export function WallLabel({ artifact, className }: { artifact: ArtifactLike; className?: string }) {
  const a = toArtifactView(artifact)
  return (
    <div className={cn("space-y-1", className)}>
      <p className="leading-tight font-medium">{a.title}</p>
      <p className="font-mono text-[0.7rem] leading-snug tracking-wide text-muted-foreground uppercase">
        {a.categoryName} — {a.creatorName} — {relativeDate(a.postedAt)}
      </p>
    </div>
  )
}

const slotLabel: Record<FeedSlot, string | null> = {
  taste: "your taste",
  between: "in between",
  wildcard: "wildcard",
  even: null,
}

export function ArtifactCard({
  artifact,
  slot,
  to,
  showSlot = false,
}: {
  artifact: ArtifactLike
  slot?: FeedSlot
  to?: string
  showSlot?: boolean
}) {
  const view = toArtifactView(artifact)
  return (
    <div className="group relative">
      <Link to={to ?? `/a/${view.id}`} className="block">
        <Card className="gap-0 overflow-hidden border-0 bg-transparent py-0 shadow-none ring-0">
          <div className="relative overflow-hidden rounded-3xl">
            <ArtifactCover
              artifact={artifact}
              className="transition-transform duration-700 ease-out group-hover:scale-[1.03]"
            />
            {showSlot && slot && slotLabel[slot] && (
              <Badge
                variant="secondary"
                className="absolute bottom-3 left-3 bg-card/85 font-hand text-base font-medium backdrop-blur"
              >
                {slotLabel[slot]}
              </Badge>
            )}
            {view.status === "hidden" && (
              <Badge variant="destructive" className="absolute top-3 left-3">
                Hidden
              </Badge>
            )}
          </div>
          <CardContent className="px-1 pt-3 pb-1">
            <WallLabel artifact={artifact} />
          </CardContent>
        </Card>
      </Link>
      {view.status === "live" && (
        <SaveButton
          artifact={view}
          variant="icon"
          className="absolute top-3 right-3 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100"
        />
      )}
    </div>
  )
}

/**
 * A collection shown as three covers side by side, then a title and one quiet
 * line under it (Cosmos-style). Lighter than FolderArt when there are many.
 */
export function CoverStrip({
  covers,
  title,
  meta,
  to,
  className,
}: {
  covers: ArtifactLike[]
  title: string
  meta: string
  to: string
  className?: string
}) {
  const three = covers.slice(0, 3)
  return (
    <Link to={to} className={cn("group block space-y-2.5", className)}>
      <div className="grid aspect-[2.4/1] grid-cols-3 gap-0.5 overflow-hidden rounded-3xl bg-muted">
        {three.map((a) => (
          <ArtifactCover
            key={toArtifactView(a).id}
            artifact={a}
            aspect="fill"
            showMonogram={false}
            className="size-full transition-transform duration-700 ease-out group-hover:scale-[1.04]"
          />
        ))}
        {Array.from({ length: 3 - three.length }).map((_, i) => (
          <div key={i} className="bg-muted" />
        ))}
      </div>
      <div className="px-1">
        <p className="leading-tight font-semibold">{title}</p>
        <p className="text-sm text-muted-foreground">{meta}</p>
      </div>
    </Link>
  )
}

/** A text-only tile on the wall: a review quote, a maker, or a room to drift. */
export function NoteTile({ note }: { note: FeedNote }) {
  const tile = "flex flex-col justify-between gap-6 rounded-3xl border p-6 transition-colors hover:bg-accent"

  if (note.kind === "review") {
    const rv = reviews.find((r) => r.id === note.reviewId)
    const a = rv && artifactById(rv.artifactId)
    const who = rv && personByHandle(rv.author)
    if (!rv || !a) return null
    return (
      <Link to={`/a/${a.id}`} className={cn(tile, "aspect-[4/5]")}>
        <Stars value={rv.stars} className="text-sm" />
        <p className="font-heading text-2xl leading-snug font-semibold tracking-tight">“{rv.note}”</p>
        <p className="font-mono text-[0.7rem] tracking-wide text-muted-foreground uppercase">
          {who?.name ?? rv.author} on {a.title}
        </p>
      </Link>
    )
  }

  if (note.kind === "creator") {
    const p = personByHandle(note.handle)
    if (!p) return null
    const made = artifacts.filter((a) => a.creator === p.handle && a.status === "live").length
    return (
      <Link to={`/u/${p.handle}`} className={cn(tile, "items-center text-center")}>
        <p className="font-mono text-[0.7rem] tracking-widest text-muted-foreground uppercase">A maker</p>
        <div className="flex flex-col items-center gap-3">
          <PersonAvatar person={p} className="size-14" />
          <p className="font-heading text-3xl font-bold tracking-tight">{p.name}</p>
          <p className="text-sm text-muted-foreground">{p.bio}</p>
        </div>
        <p className="font-mono text-[0.7rem] text-muted-foreground">
          {made} on the walls · joined {relativeDate(p.joined)}
        </p>
      </Link>
    )
  }

  const count = artifacts.filter((a) => a.category === note.category && a.status === "live").length
  return (
    <Link to={`/drift?cat=${note.category}`} className={cn(tile, "aspect-square bg-foreground text-background hover:bg-foreground/90")}>
      <p className="font-mono text-[0.7rem] tracking-widest uppercase opacity-60">A room</p>
      <p className="font-heading text-4xl leading-[0.95] font-bold tracking-tight">{categoryName(note.category)}</p>
      <p className="text-sm opacity-70">
        {count} things · drift this room →
      </p>
    </Link>
  )
}

export function Masonry({ children }: { children: React.ReactNode }) {
  return (
    <div className="columns-2 gap-5 md:columns-3 xl:columns-4 2xl:columns-5 [&>*]:mb-7 [&>*]:break-inside-avoid">
      {children}
    </div>
  )
}

/** Anyone with a name and an avatar tint: a mock Person or a Convex profile. */
type AvatarPerson = { name: string; hue: number; avatarUrl?: string | null }

export function PersonAvatar({ person, className }: { person: AvatarPerson; className?: string }) {
  return (
    <Avatar className={className}>
      {person.avatarUrl && <AvatarImage src={person.avatarUrl} alt="" />}
      <AvatarFallback
        className="font-mono text-xs"
        style={{ background: `linear-gradient(135deg, ${archiveTone(person.hue).mid}, ${archiveTone(person.hue + 40).deep})` }}
      >
        {person.name
          .split(" ")
          .map((w) => w[0])
          .join("")
          .slice(0, 2)}
      </AvatarFallback>
    </Avatar>
  )
}

/** Chart-style movement marker: ▲3 / ▼1 / — / NEW */
export function Movement({ value }: { value: number | null }) {
  if (value === null)
    return (
      <Badge variant="outline" className="border-glow/50 font-mono text-[0.65rem]">
        <AnimatedShinyText className="text-glow">NEW</AnimatedShinyText>
      </Badge>
    )
  if (value === 0)
    return (
      <span className="inline-flex items-center text-muted-foreground">
        <MinusIcon className="size-3.5" />
      </span>
    )
  const up = value > 0
  return (
    <span className={cn("inline-flex items-center gap-0.5 font-mono text-xs", up ? "text-rise" : "text-fall")}>
      {up ? <ArrowUpIcon className="size-3.5" /> : <ArrowDownIcon className="size-3.5" />}
      {Math.abs(value)}
    </span>
  )
}

export function Stars({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("font-mono tracking-tight text-glow", className)} aria-label={`${value} out of 5`}>
      {"★".repeat(Math.round(value))}
      <span className="text-muted-foreground/40">{"★".repeat(5 - Math.round(value))}</span>
    </span>
  )
}
