import * as React from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { useConvex, useMutation, usePaginatedQuery, useQuery } from "convex/react"
import { ArrowDownIcon, ArrowUpIcon, CheckIcon, EyeIcon, ImageDownIcon, LoaderIcon, MailOpenIcon, MoreHorizontalIcon, PlusIcon, ShieldAlertIcon, Trash2Icon } from "lucide-react"
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArtifactCover } from "@/components/ArtifactCover"
import { FoundingBadge, PersonAvatar } from "@/components/gallery-bits"
import { SiteThemePanel } from "@/components/SiteThemePanel"
import { useSession } from "@/components/session"
import { prepareCover, uploadBlob } from "@/lib/cover-image"
import { relativeDate } from "@/lib/gallery"
import { run } from "@/lib/errors"
import { AUTO_HIDE_REPORTS, reportReasonLabel } from "@/lib/reports"

// Owner only. Every query/mutation here is requireOwner on the server; the screen-level
// check below is just so non-owners see a clear "not allowed" instead of an error.

function Loading() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-28 rounded-xl" />
      <Skeleton className="h-28 rounded-xl" />
    </div>
  )
}

function ReportsQueue() {
  const queue = useQuery(api.admin.reportsQueue)
  const dismiss = useMutation(api.admin.dismissReports)
  const hide = useMutation(api.admin.hideArtifact)
  const banCreator = useMutation(api.admin.banCreator)

  const act = async (fn: () => Promise<unknown>, message: string) => {
    const ok = await run(() => fn().then(() => true))
    if (ok) toast(message)
  }

  if (queue === undefined) return <Loading />
  if (queue.length === 0)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Queue's clear.</EmptyTitle>
          <EmptyDescription>Nothing reported. Go drift.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )

  return (
    <div className="space-y-4">
      {queue.map(({ artifact: a, autoHidden, reports: rs }) => {
        const creator = a.creator
        return (
          <Card key={a._id}>
            <CardContent className="flex flex-wrap items-start gap-5">
              <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-20 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/a/${a._id}`} className="font-medium hover:underline">
                    {a.title}
                  </Link>
                  {autoHidden && (
                    <Badge variant="destructive">
                      <ShieldAlertIcon /> Auto-hidden · {rs.length} reports
                    </Badge>
                  )}
                  {!autoHidden && <Badge variant="outline">{rs.length} report{rs.length === 1 ? "" : "s"}</Badge>}
                </div>
                <p className="font-mono text-xs text-muted-foreground uppercase">
                  by {creator.name} · {a.category.name}
                </p>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {rs.map((r) => (
                    <li key={r._id}>
                      <span className="text-foreground">{reportReasonLabel(r.reason)}</span> —{" "}
                      {r.reporter?.name ?? "someone"}, {relativeDate(r.createdAt)}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  className="rounded-full"
                  onClick={() =>
                    act(
                      () => dismiss({ artifactId: a._id }),
                      autoHidden ? `${a.title} restored — back on the walls` : "Reports dismissed — artifact stays live"
                    )
                  }
                >
                  {autoHidden ? "Dismiss & restore" : "Dismiss"}
                </Button>
                <Button
                  variant="destructive"
                  className="rounded-full"
                  onClick={() => act(() => hide({ artifactId: a._id }), `${a.title} hidden`)}
                >
                  {autoHidden ? "Keep hidden" : "Hide artifact"}
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="rounded-full" aria-label="More">
                      <MoreHorizontalIcon />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem asChild>
                      <Link to={`/u/${creator.handle}`}>View creator</Link>
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onSelect={() =>
                        act(
                          () => banCreator({ artifactId: a._id }),
                          `${creator.name} banned — all their artifacts are hidden`
                        )
                      }
                    >
                      Ban {creator.name}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}

const WHY: Record<"reports" | "ban" | "owner", string> = {
  reports: `Auto-hidden after ${AUTO_HIDE_REPORTS} reports`,
  ban: "Creator is banned",
  owner: "Hidden by you",
}

const NOTE_TOPIC_LABEL = {
  feedback: "Feedback",
  idea: "An idea",
  broken: "Something's broken",
  hello: "Just saying hi",
} as const

/** Private notes people left on the Contact page. Nobody but the owner can read these. */
function Notes() {
  const notes = useQuery(api.admin.feedbackList)
  const setRead = useMutation(api.admin.setFeedbackRead)
  const remove = useMutation(api.admin.deleteFeedback)
  const [confirming, setConfirming] = React.useState<Id<"feedback"> | null>(null)

  if (notes === undefined) return <Loading />
  if (notes.length === 0)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>No notes yet.</EmptyTitle>
          <EmptyDescription>Anything people leave on the Contact page lands here, for your eyes only.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )

  return (
    <div className="space-y-4">
      {notes.map((n) => (
        <Card key={n._id} className={n.read ? "opacity-70" : undefined}>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              {n.author ? (
                <>
                  <PersonAvatar person={n.author} className="size-7" />
                  <Link to={`/u/${n.author.handle}`} className="text-sm font-medium hover:underline">
                    {n.author.name}
                  </Link>
                </>
              ) : (
                <span className="text-sm font-medium">Someone who has since left</span>
              )}
              <Badge variant="outline">{NOTE_TOPIC_LABEL[n.topic]}</Badge>
              {!n.read && <Badge>New</Badge>}
              <span className="ml-auto font-mono text-xs text-muted-foreground">{relativeDate(n.createdAt)}</span>
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{n.message}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={() => void run(() => setRead({ id: n._id, read: !n.read }))}
              >
                {n.read ? <MailOpenIcon /> : <CheckIcon />} {n.read ? "Mark unread" : "Mark read"}
              </Button>
              {n.author && (
                <Button variant="outline" size="sm" className="rounded-full" asChild>
                  <Link to={`/messages/${n.author.handle}`}>Reply in chat</Link>
                </Button>
              )}
              {confirming === n._id ? (
                <>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="rounded-full"
                    onClick={() => void run(() => remove({ id: n._id })).then(() => setConfirming(null))}
                  >
                    Delete for good
                  </Button>
                  <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setConfirming(null)}>
                    Keep it
                  </Button>
                </>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  className="rounded-full text-muted-foreground"
                  onClick={() => setConfirming(n._id)}
                >
                  <Trash2Icon /> Delete
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function HiddenArtifacts() {
  const hidden = useQuery(api.admin.hiddenArtifacts)
  const restore = useMutation(api.admin.restoreArtifact)
  if (hidden === undefined) return <Loading />
  if (hidden.length === 0)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Nothing hidden.</EmptyTitle>
          <EmptyDescription>Every artifact is on the walls.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Artifact</TableHead>
          <TableHead>Creator</TableHead>
          <TableHead>Why</TableHead>
          <TableHead className="text-right" />
        </TableRow>
      </TableHeader>
      <TableBody>
        {hidden.map(({ artifact: a, why, creatorBanned }) => (
          <TableRow key={a._id}>
            <TableCell>
              <Link to={`/a/${a._id}`} className="flex items-center gap-3">
                <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-10 rounded-lg" />
                {a.title}
              </Link>
            </TableCell>
            <TableCell>{a.creator.name}</TableCell>
            <TableCell className="text-muted-foreground">{creatorBanned && why !== "ban" ? `${WHY[why]} · creator banned` : WHY[why]}</TableCell>
            <TableCell className="text-right">
              <Button
                variant="outline"
                size="sm"
                className="rounded-full"
                onClick={async () => {
                  const ok = await run(() => restore({ artifactId: a._id }).then(() => true))
                  if (ok) toast(`${a.title} restored`)
                }}
              >
                <EyeIcon /> Restore
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function CategoryName({ id, name }: { id: Id<"categories">; name: string }) {
  const rename = useMutation(api.admin.renameCategory)
  const [editing, setEditing] = React.useState(false)
  const [draft, setDraft] = React.useState(name)
  const save = async () => {
    const next = draft.trim()
    if (!next || next === name) {
      setEditing(false)
      setDraft(name)
      return
    }
    const ok = await run(() => rename({ id, name: next }).then(() => true))
    if (ok) {
      setEditing(false)
      toast(`Renamed to “${next}”`)
    }
  }
  if (!editing)
    return (
      <button type="button" className="text-left hover:underline" title="Rename" onClick={() => setEditing(true)}>
        {name}
      </button>
    )
  return (
    <Input
      autoFocus
      value={draft}
      maxLength={40}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") void save()
        if (e.key === "Escape") {
          setEditing(false)
          setDraft(name)
        }
      }}
      className="h-8 max-w-48"
    />
  )
}

function CategoriesEditor() {
  const list = useQuery(api.admin.categories)
  const add = useMutation(api.admin.addCategory)
  const reorder = useMutation(api.admin.reorderCategories)
  const [draft, setDraft] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const move = (i: number, d: -1 | 1) => {
    if (!list) return
    const ids = list.map((c) => c._id)
    ;[ids[i], ids[i + d]] = [ids[i + d], ids[i]]
    void run(() => reorder({ ids }))
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>
          Every artifact picks exactly one. Neighbours shape the feed's "in between" slice and where Drift wanders next.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {list === undefined ? (
          <Loading />
        ) : list.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>No categories yet.</EmptyTitle>
              <EmptyDescription>Add the first one below.</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-24">Order</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Neighbours</TableHead>
                <TableHead className="text-right">Artifacts</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.map((c, i) => (
                <TableRow key={c._id}>
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon-xs" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Move up">
                        <ArrowUpIcon />
                      </Button>
                      <Button variant="ghost" size="icon-xs" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label="Move down">
                        <ArrowDownIcon />
                      </Button>
                    </div>
                  </TableCell>
                  <TableCell className="font-medium">
                    <CategoryName key={c.name} id={c._id} name={c.name} />
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {c.neighbours.map((n) => (
                        <Badge key={n._id} variant="secondary">
                          {n.name}
                        </Badge>
                      ))}
                    </div>
                  </TableCell>
                  <TableCell className="text-right font-mono">{c.liveCount}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        <div className="flex gap-2">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={40} placeholder="New category name" className="max-w-xs" />
          <Button
            variant="outline"
            disabled={!draft.trim() || busy}
            onClick={async () => {
              setBusy(true)
              const id = await run(() => add({ name: draft }))
              setBusy(false)
              if (!id) return
              toast(`“${draft.trim()}” added`)
              setDraft("")
            }}
          >
            <PlusIcon /> Add
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function PeopleTable() {
  const { viewer } = useSession()
  const [q, setQ] = React.useState("")
  const [debounced, setDebounced] = React.useState("")
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(q.trim()), 250)
    return () => window.clearTimeout(t)
  }, [q])
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.people,
    debounced ? { q: debounced } : {},
    { initialNumItems: 25 }
  )
  const ban = useMutation(api.admin.ban)
  const unban = useMutation(api.admin.unban)
  const setFounding = useMutation(api.admin.setFounding)
  const founding = useQuery(api.admin.foundingCount)

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search people by name" className="max-w-xs" />
        {founding && (
          <p className="font-mono text-xs text-muted-foreground">
            Founding Creators: <span className="font-semibold text-foreground">{founding.count}</span> / {founding.limit}
          </p>
        )}
      </div>
      {status === "LoadingFirstPage" ? (
        <Loading />
      ) : results.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyTitle>{debounced ? "Nobody by that name." : "Nobody here yet."}</EmptyTitle>
          </EmptyHeader>
        </Empty>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              <TableHead>Joined</TableHead>
              <TableHead className="text-right">Artifacts</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {results.map((p) => (
              <TableRow key={p._id}>
                <TableCell>
                  <Link to={`/u/${p.handle}`} className="flex items-center gap-3">
                    <PersonAvatar person={p} className="size-8" />
                    <span>
                      <span className="block">{p.name}</span>
                      <span className="block font-mono text-xs text-muted-foreground">@{p.handle}</span>
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="text-muted-foreground">{relativeDate(p.joinedAt)}</TableCell>
                <TableCell className="text-right font-mono">{p.artifactCount}</TableCell>
                <TableCell>
                  {p.role === "owner" ? (
                    <Badge>Admin</Badge>
                  ) : p.status === "banned" ? (
                    <Badge variant="destructive">Banned</Badge>
                  ) : (
                    <Badge variant="outline">Member</Badge>
                  )}
                  {p.founding && <FoundingBadge className="ml-1.5" />}
                </TableCell>
                <TableCell className="space-x-1 text-right">
                  {p.status === "active" && (p.founding || (founding && founding.count < founding.limit)) && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="rounded-full"
                      onClick={async () => {
                        const ok = await run(() =>
                          setFounding({ profileId: p._id, founding: !p.founding }).then(() => true)
                        )
                        if (ok) toast(p.founding ? `Took ${p.name}'s Founding Creator badge` : `${p.name} is a Founding Creator`)
                      }}
                    >
                      {p.founding ? "Remove founding" : "Make founding"}
                    </Button>
                  )}
                  {p.role !== "owner" && p._id !== viewer?._id && (
                    <Button
                      variant={p.status === "banned" ? "outline" : "ghost"}
                      size="sm"
                      className="rounded-full"
                      onClick={async () => {
                        const banned = p.status === "banned"
                        const ok = await run(() =>
                          (banned ? unban({ profileId: p._id }) : ban({ profileId: p._id })).then(() => true)
                        )
                        if (ok) toast(banned ? `${p.name} unbanned` : `${p.name} banned — all their artifacts are hidden`)
                      }}
                    >
                      {p.status === "banned" ? "Unban" : "Ban"}
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
      {status === "CanLoadMore" && (
        <div className="flex justify-center">
          <Button variant="outline" className="rounded-full" onClick={() => loadMore(25)}>
            Load more
          </Button>
        </div>
      )}
    </div>
  )
}

function Stat({ label, value, hint }: { label: string; value: React.ReactNode; hint?: string }) {
  return (
    <Card size="sm">
      <CardContent className="space-y-1">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">{label}</p>
        <p className="text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  )
}

const shortDay = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })

const signupConfig = { count: { label: "New members", color: "var(--chart-1)" } } satisfies ChartConfig
const activityConfig = { visitors: { label: "Members active", color: "var(--chart-1)" } } satisfies ChartConfig
const trafficConfig = {
  members: { label: "Members", color: "var(--chart-1)" },
  guests: { label: "Signed out", color: "var(--chart-3)" },
} satisfies ChartConfig

/** Everyone who opened the site (not just people who opened an artifact), members and not. */
function Traffic() {
  const t = useQuery(api.admin.traffic)
  if (t === undefined) return <Loading />
  const n = (v: number) => v.toLocaleString() + (t.capped && v >= 5000 ? "+" : "")
  const split = (w: { members: number; guests: number }) => `${n(w.members)} members · ${n(w.guests)} signed out`
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        <Stat label="Visitors today" value={n(t.today.visitors)} hint={split(t.today)} />
        <Stat label="Visitors, 7 days" value={n(t.last7.visitors)} hint={split(t.last7)} />
        <Stat label="Visitors, 30 days" value={n(t.last30.visitors)} hint={split(t.last30)} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>People who opened the site</CardTitle>
          <CardDescription>
            Per day, last 7 days (UTC). One browser counts once a day; a member on two browsers counts once.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ChartContainer config={trafficConfig} className="h-48 w-full">
            <BarChart data={t.days}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={shortDay} />
              <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => shortDay(String(p?.[0]?.payload?.day ?? ""))} />} />
              <Bar dataKey="members" stackId="v" fill="var(--color-members)" />
              <Bar dataKey="guests" stackId="v" fill="var(--color-guests)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ChartContainer>
          <p className="mt-2 text-xs text-muted-foreground">
            Counted from when this started recording. Browsers that clear their storage count again.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

/** The Monday "This week on Abstrctor" post: top 5, creators tagged, ready to paste. */
function ChartPostCard() {
  const top = useQuery(api.admin.weeklyChartPost)
  if (top === undefined) return null
  const origin = window.location.origin
  const text = [
    "This week on Abstrctor 🏆",
    "",
    ...top.map((t) => `${t.rank}. ${t.title} by ${t.xHandle ? `@${t.xHandle}` : t.creatorName}`),
    "",
    `Try them live: ${origin}/boards?ref=x-chart`,
  ].join("\n")

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success("Chart post copied.")
    } catch {
      toast.error("Couldn't copy.")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>This week's chart post</CardTitle>
        <CardDescription>The overall weekly top 5, creators tagged where they've added their X handle.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {top.length === 0 ? (
          <p className="text-sm text-muted-foreground">No chart yet: the board job hasn't ranked anything.</p>
        ) : (
          <>
            <pre className="rounded-2xl bg-muted p-4 font-mono text-xs whitespace-pre-wrap">{text}</pre>
            <Button variant="outline" className="rounded-full" onClick={copy}>
              Copy post
            </Button>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function Overview() {
  const stats = useQuery(api.admin.stats)
  if (stats === undefined) return <Loading />

  const { members, capped } = stats
  const n = (v: number) => v.toLocaleString() + (capped && v >= 5000 ? "+" : "")
  const quiet = stats.signups.every((d) => d.count === 0)

  return (
    <div className="space-y-8">
      <Traffic />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Accounts" value={n(members.total)} hint={`${members.active} active · ${members.banned} banned`} />
        <Stat label="Joined this week" value={n(members.last7)} hint={`${members.today} today · ${members.last30} in 30 days`} />
        <Stat label="Active this week" value={n(stats.activeVisitors7d)} hint="members who opened an artifact" />
        <Stat label="Open reports" value={stats.openReports} hint={stats.openReports ? "see the Reports tab" : "all clear"} />
        <Stat label="Artifacts live" value={n(stats.artifacts.live)} hint={`${stats.artifacts.hidden} hidden`} />
        <Stat label="Reviews" value={n(stats.reviews)} />
        <Stat label="Saves" value={n(stats.saves)} />
        <Stat label="Admins" value={members.owners} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>New accounts</CardTitle>
            <CardDescription>Per day, last 30 days (UTC)</CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={signupConfig} className="h-48 w-full">
              <BarChart data={stats.signups} margin={{ left: 0, right: 0 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24} tickFormatter={shortDay} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => shortDay(String(p?.[0]?.payload?.day ?? ""))} />} />
                <Bar dataKey="count" fill="var(--color-count)" radius={3} />
              </BarChart>
            </ChartContainer>
            {quiet && <p className="mt-2 text-xs text-muted-foreground">No sign-ups in the last 30 days.</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Members active</CardTitle>
            <CardDescription>
              Distinct members opening artifacts per day, last 7 days ·{" "}
              {stats.activity.reduce((sum, d) => sum + d.opens, 0)} opens
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ChartContainer config={activityConfig} className="h-48 w-full">
              <BarChart data={stats.activity}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} tickFormatter={shortDay} />
                <ChartTooltip content={<ChartTooltipContent labelFormatter={(_, p) => shortDay(String(p?.[0]?.payload?.day ?? ""))} />} />
                <Bar dataKey="visitors" fill="var(--color-visitors)" radius={3} />
              </BarChart>
            </ChartContainer>
          </CardContent>
        </Card>
      </div>

      <ChartPostCard />

      <Card>
        <CardHeader>
          <CardTitle>Where sign-ups came from</CardTitle>
          <CardDescription>
            Last 30 days, by first touch: a link's <span className="font-mono">?ref=</span> tag, else the referring site.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {stats.sources.length === 0 ? (
            <p className="text-sm text-muted-foreground">No sign-ups in the last 30 days.</p>
          ) : (
            <ul className="space-y-2">
              {stats.sources.map((s) => {
                const top = stats.sources[0].count
                return (
                  <li key={s.source} className="flex items-center gap-3 text-sm">
                    <span className="w-28 shrink-0 truncate font-mono">{s.source}</span>
                    <span className="h-2 rounded-full bg-[var(--chart-1)]" style={{ width: `${Math.max(4, (s.count / top) * 100)}%` }} />
                    <span className="ml-auto tabular-nums text-muted-foreground">{s.count}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Latest to join</CardTitle>
          <CardDescription>Everyone is in the People tab.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y">
            {stats.latest.map((p) => (
              <li key={p._id} className="flex items-center gap-3 py-2.5">
                <PersonAvatar person={p} className="size-8" />
                <Link to={`/u/${p.handle}`} className="min-w-0 flex-1 hover:underline">
                  <span className="block truncate">{p.name}</span>
                  <span className="block font-mono text-xs text-muted-foreground">@{p.handle}</span>
                </Link>
                <span className="text-sm text-muted-foreground">{relativeDate(p.joinedAt)}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      {capped && (
        <p className="text-xs text-muted-foreground">Counts stop at 5,000 per figure; anything marked + is higher.</p>
      )}
    </div>
  )
}

function CoversPanel() {
  const todo = useQuery(api.admin.coversToShrink)
  const convex = useConvex()
  const generateUploadUrl = useMutation(api.artifacts.generateUploadUrl)
  const attachThumb = useMutation(api.admin.attachThumb)
  const [busy, setBusy] = React.useState(false)
  const [progress, setProgress] = React.useState({ done: 0, failed: 0 })

  // Convex storage can't resize, so each cover is fetched, shrunk and re-uploaded right here in the
  // browser, then swapped in (the original file is deleted). Batch by batch until none are left.
  const shrinkAll = async () => {
    setBusy(true)
    setProgress({ done: 0, failed: 0 })
    let done = 0
    let failed = 0
    let firstError = ""
    const tried = new Set<string>()
    try {
      for (;;) {
        const { batch } = await convex.query(api.admin.coversToShrink, {})
        const fresh = batch.filter((b) => !tried.has(b._id))
        if (fresh.length === 0) break
        for (const item of fresh) {
          tried.add(item._id)
          try {
            const res = await fetch(item.coverUrl)
            if (!res.ok) throw new Error(`Couldn't download the cover (${res.status}).`)
            const original = await res.blob()
            const files = await prepareCover(original)
            const [thumbUrl, coverUrl] = await Promise.all([generateUploadUrl(), generateUploadUrl()])
            const thumbStorageId = (await uploadBlob(thumbUrl, files.thumb)) as Id<"_storage">
            // Keep the existing file when shrinking wouldn't make it smaller.
            const coverStorageId =
              files.cover === original ? undefined : ((await uploadBlob(coverUrl, files.cover)) as Id<"_storage">)
            await attachThumb({ id: item._id, thumbStorageId, coverStorageId })
            done++
          } catch (err) {
            failed++
            firstError ||= err instanceof Error ? err.message : "Something went wrong."
          }
          setProgress({ done, failed })
        }
      }
    } catch (err) {
      firstError ||= err instanceof Error ? err.message : "Something went wrong."
    } finally {
      setBusy(false)
    }
    if (failed || firstError) toast.error(`${failed} cover${failed === 1 ? "" : "s"} failed`, { description: firstError })
    else toast(`Shrank ${done} cover${done === 1 ? "" : "s"}`)
  }

  if (todo === undefined) return <Loading />
  if (todo.total === 0 && !busy)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyTitle>Every cover is small.</EmptyTitle>
          <EmptyDescription>New covers are shrunk when they're uploaded.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  return (
    <Card>
      <CardHeader>
        <CardTitle>Shrink full-size covers</CardTitle>
        <CardDescription>
          Covers uploaded before shrinking existed are the original files, up to 5 MB each, which is what makes the
          front page slow on a phone. This makes a small copy of each (and slims the cover itself). Keep this tab open
          until it finishes.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center gap-4">
        <Button className="rounded-full" disabled={busy} onClick={() => void shrinkAll()}>
          {busy ? <LoaderIcon className="animate-spin" /> : <ImageDownIcon />}
          {busy ? "Shrinking…" : `Shrink ${todo.total} cover${todo.total === 1 ? "" : "s"}`}
        </Button>
        {(busy || progress.done > 0 || progress.failed > 0) && (
          <p className="font-mono text-xs text-muted-foreground">
            {progress.done} done{progress.failed > 0 && ` · ${progress.failed} failed`}
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function AdminScreen() {
  const openCount = useQuery(api.admin.openReportCount) ?? 0
  const unreadNotes = useQuery(api.admin.feedbackUnreadCount) ?? 0
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="space-y-2">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Admin · private</p>
        <h1 className="text-3xl font-semibold tracking-tight">Keeping the walls clean.</h1>
      </div>
      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="rounded-full">
          <TabsTrigger value="overview" className="rounded-full px-4">Overview</TabsTrigger>
          <TabsTrigger value="reports" className="rounded-full px-4">
            Reports {openCount > 0 && <Badge variant="secondary">{openCount}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="notes" className="rounded-full px-4">
            Notes {unreadNotes > 0 && <Badge variant="secondary">{unreadNotes}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="hidden" className="rounded-full px-4">Hidden</TabsTrigger>
          <TabsTrigger value="categories" className="rounded-full px-4">Categories</TabsTrigger>
          <TabsTrigger value="people" className="rounded-full px-4">People</TabsTrigger>
          <TabsTrigger value="covers" className="rounded-full px-4">Covers</TabsTrigger>
          <TabsTrigger value="theme" className="rounded-full px-4">Theme</TabsTrigger>
        </TabsList>
        <TabsContent value="overview" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <Overview />
        </TabsContent>
        <TabsContent value="reports" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <ReportsQueue />
        </TabsContent>
        <TabsContent value="notes" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <Notes />
        </TabsContent>
        <TabsContent value="hidden" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <HiddenArtifacts />
        </TabsContent>
        <TabsContent value="categories" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <CategoriesEditor />
        </TabsContent>
        <TabsContent value="people" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <PeopleTable />
        </TabsContent>
        <TabsContent value="covers" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <CoversPanel />
        </TabsContent>
        <TabsContent value="theme" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <SiteThemePanel />
        </TabsContent>
      </Tabs>
    </div>
  )
}

export default function Admin() {
  const { isLoading, isOwner, viewer, signIn } = useSession()
  if (isLoading)
    return (
      <div className="mx-auto max-w-5xl">
        <Loading />
      </div>
    )
  if (!isOwner)
    return (
      <Empty className="min-h-[50vh]">
        <EmptyHeader>
          <EmptyTitle>This room is private.</EmptyTitle>
          <EmptyDescription>
            {viewer ? "You don't have access to it." : "Sign in to continue."}
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          {!viewer && (
            <Button className="rounded-full" onClick={signIn}>
              Sign in
            </Button>
          )}
          <Button variant="outline" className="rounded-full" asChild>
            <Link to="/feed">Back to the gallery</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  return <AdminScreen />
}
