import * as React from "react"
import { Link } from "react-router-dom"
import { TrophyIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SignInWall } from "@/components/SignInWall"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BorderBeam } from "@/components/ui/border-beam"
import { NumberTicker } from "@/components/ui/number-ticker"
import { ArtifactCover } from "@/components/ArtifactCover"
import { SwapFade } from "@/components/transitions"
import { Headline, Movement, PersonAvatar, SectionHeading } from "@/components/gallery-bits"
import { Skeleton } from "@/components/ui/skeleton"
import { useQuery } from "convex/react"
import type { FunctionReturnType } from "convex/server"
import { api } from "../../convex/_generated/api"
import { usePageMeta } from "@/lib/page-meta"

type Tab = "rising" | "weekly" | "monthly" | "creators"
type BoardRow = FunctionReturnType<typeof api.boards.get>["rows"][number]
type ArtifactRow = Extract<BoardRow, { artifact: unknown }>
type CreatorRow = Extract<BoardRow, { artifactCount: number }>
const QUIET_THRESHOLD = 3
const TOP_N = 10

const boardDescriptions: Record<Tab, string> = {
  rising: "Posted in the last 30 days, ranked by how fast their score is growing.",
  weekly: "Score earned in the last 7 days. Returning visitors count most.",
  monthly: "Score earned in the last 30 days. Old hits fall off.",
  creators: "The sum of each creator's artifact scores in the same window.",
}

function Spotlight({ row, tab }: { row: ArtifactRow; tab: Tab }) {
  const a = row.artifact
  const creator = a.creator
  return (
    <Link to={`/a/${a._id}`} className="group relative grid items-center gap-6 overflow-hidden rounded-3xl border bg-card p-4 md:grid-cols-[280px_1fr] md:p-6">
      <BorderBeam size={120} duration={9} borderWidth={2} colorFrom="var(--glow)" colorTo="var(--folder-pink)" />
      <ArtifactCover artifact={a} aspect="square" className="rounded-2xl transition-transform duration-700 group-hover:scale-[1.02]" />
      <div className="space-y-3">
        <p className="font-mono text-xs tracking-widest text-glow uppercase">
          Number one · {tab === "rising" ? "rising fastest" : tab === "weekly" ? "this week" : "this month"}
        </p>
        <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">{a.title}</h2>
        <p className="max-w-lg text-muted-foreground">{a.pitch}</p>
        <p className="font-mono text-xs text-muted-foreground uppercase">
          {a.category.name} — {creator.name} — score <NumberTicker value={row.score} className="text-muted-foreground" />
          {tab === "rising" && "% growth"}
        </p>
      </div>
    </Link>
  )
}

export default function Leaderboards() {
  usePageMeta({ title: "Leaderboards: what's rising this week", description: "Weekly, monthly and new-hit rankings of artifacts and their creators on Abstrctor, by visits and reviews.", path: "/boards" })
  const [tab, setTab] = React.useState<Tab>("weekly")
  const [category, setCategory] = React.useState<string>("all")
  const [showAll, setShowAll] = React.useState(false)
  const categories = useQuery(api.categories.list) ?? []
  const categoryName = (slug: string) => categories.find((c) => c.slug === slug)?.name ?? slug
  const result = useQuery(api.boards.get, {
    board: tab,
    categorySlug: category === "all" ? undefined : category,
  })

  const all = result?.rows ?? []
  const rows = tab === "creators" ? [] : all.filter((r): r is ArtifactRow => "artifact" in r)
  const creators = tab === "creators" ? all.filter((r): r is CreatorRow => "artifactCount" in r) : []
  const count = tab === "creators" ? creators.length : rows.length
  const quiet = result?.quiet ?? true

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <div className="space-y-2">
        <p className="font-mono text-xs tracking-widest text-muted-foreground">02<span className="text-muted-foreground/50">/03</span> · THE CHARTS</p>
        <Headline light="What people keep" bold="coming back to." />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
          <TabsList className="rounded-full">
            <TabsTrigger value="rising" className="rounded-full px-4">Rising</TabsTrigger>
            <TabsTrigger value="weekly" className="rounded-full px-4">Weekly</TabsTrigger>
            <TabsTrigger value="monthly" className="rounded-full px-4">Monthly</TabsTrigger>
            <TabsTrigger value="creators" className="rounded-full px-4">Creators</TabsTrigger>
          </TabsList>
        </Tabs>
        <Select value={category} onValueChange={setCategory}>
          <SelectTrigger className="w-60 rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Overall</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c._id} value={c.slug}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <SwapFade id={`${tab}-${category}-${showAll}`} className="space-y-10">
      <SectionHeading
        index={tab === "creators" ? "Creators" : tab[0].toUpperCase() + tab.slice(1)}
        title={category === "all" ? "Overall" : categoryName(category)}
        description={boardDescriptions[tab]}
      />

      {result === undefined ? (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : quiet ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TrophyIcon />
            </EmptyMedia>
            <EmptyTitle>Too quiet to chart.</EmptyTitle>
            <EmptyDescription>
              Only {count} {count === 1 ? "entry" : "entries"} in {category === "all" ? "this window" : categoryName(category)} so
              far — a chart needs at least {QUIET_THRESHOLD}. Here's what's in the running:
            </EmptyDescription>
          </EmptyHeader>
          <div className="flex flex-wrap justify-center gap-3">
            {rows.map((r) => (
              <Button key={r.artifact._id} variant="outline" className="rounded-full" asChild>
                <Link to={`/a/${r.artifact._id}`}>{r.artifact.title}</Link>
              </Button>
            ))}
            {creators.map((c) => (
              <Button key={c.creator._id} variant="outline" className="rounded-full" asChild>
                <Link to={`/u/${c.creator.handle}`}>{c.creator.name}</Link>
              </Button>
            ))}
          </div>
        </Empty>
      ) : tab === "creators" ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-20">Rank</TableHead>
              <TableHead>Creator</TableHead>
              <TableHead className="text-right">Artifacts</TableHead>
              <TableHead className="text-right">Score · 7d</TableHead>
              <TableHead className="w-20 text-right">Move</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {creators.map((c) => {
              const p = c.creator
              return (
                <TableRow key={p._id}>
                  <TableCell className="text-3xl font-semibold tracking-tight tabular-nums">{c.rank}</TableCell>
                  <TableCell>
                    <Link to={`/u/${p.handle}`} className="flex items-center gap-3">
                      <PersonAvatar person={p} className="size-10" />
                      <span>
                        <span className="block font-medium">{p.name}</span>
                        <span className="block font-mono text-xs text-muted-foreground">@{p.handle}</span>
                      </span>
                    </Link>
                  </TableCell>
                  <TableCell className="text-right font-mono">{c.artifactCount}</TableCell>
                  <TableCell className="text-right font-mono">
                    <NumberTicker value={c.score} className="text-foreground" />
                  </TableCell>
                  <TableCell className="text-right">
                    <Movement value={c.movement} />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      ) : (
        <div className="space-y-8">
          <Spotlight row={rows[0]} tab={tab} />
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-20">Rank</TableHead>
                <TableHead>Artifact</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="text-right">{tab === "rising" ? "Growth" : "Score"}</TableHead>
                <TableHead className="w-20 text-right">Move</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(showAll ? rows : rows.slice(0, TOP_N)).slice(1).map((r) => {
                const creator = r.artifact.creator
                return (
                  <TableRow key={r.artifact._id}>
                    <TableCell className="text-3xl font-semibold tracking-tight tabular-nums">{r.rank}</TableCell>
                    <TableCell>
                      <Link to={`/a/${r.artifact._id}`} className="flex items-center gap-4">
                        <ArtifactCover artifact={r.artifact} aspect="square" showMonogram={false} className="size-12 rounded-xl" />
                        <span>
                          <span className="block font-medium">{r.artifact.title}</span>
                          <span className="block text-xs text-muted-foreground">{creator.name}</span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs text-muted-foreground uppercase md:table-cell">
                      {r.artifact.category.name}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {tab === "rising" && "+"}
                      <NumberTicker value={r.score} className="text-foreground" />
                      {tab === "rising" && "%"}
                    </TableCell>
                    <TableCell className="text-right">
                      <Movement value={r.movement} />
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
          {rows.length > TOP_N && (
            <div className="flex justify-center">
              <Button variant="outline" className="rounded-full" onClick={() => setShowAll((s) => !s)}>
                {showAll ? `Back to the top ${TOP_N}` : `See the full chart (${rows.length})`}
              </Button>
            </div>
          )}
        </div>
      )}
      </SwapFade>
      {result?.more && (
        <SignInWall title="Join to see the full chart.">
          The top {TOP_N} is public. Join us to see every rank, and to review and save what's on it.
        </SignInWall>
      )}
    </div>
  )
}
