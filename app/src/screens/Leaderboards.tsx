import * as React from "react"
import { Link } from "react-router-dom"
import { TrophyIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { BorderBeam } from "@/components/ui/border-beam"
import { NumberTicker } from "@/components/ui/number-ticker"
import { ArtifactCover } from "@/components/ArtifactCover"
import { SwapFade } from "@/components/transitions"
import { Headline, Movement, PersonAvatar, SectionHeading } from "@/components/gallery-bits"
import { type BoardRow, board, creatorBoard } from "@/lib/gallery"
import {
  type BoardWindow,
  type CategoryId,
  boardDescriptions,
  categories,
  categoryName,
  personByHandle,
} from "@/mock-data"

type Tab = BoardWindow | "creators"
const QUIET_THRESHOLD = 3
const TOP_N = 10

function Spotlight({ row, tab }: { row: BoardRow; tab: Tab }) {
  const a = row.artifact
  const creator = personByHandle(a.creator)!
  return (
    <Link to={`/a/${a.id}`} className="group relative grid items-center gap-6 overflow-hidden rounded-3xl border bg-card p-4 md:grid-cols-[280px_1fr] md:p-6">
      <BorderBeam size={120} duration={9} borderWidth={2} colorFrom="var(--glow)" colorTo="var(--folder-pink)" />
      <ArtifactCover artifact={a} aspect="square" className="rounded-2xl transition-transform duration-700 group-hover:scale-[1.02]" />
      <div className="space-y-3">
        <p className="font-mono text-xs tracking-widest text-glow uppercase">
          Number one · {tab === "rising" ? "rising fastest" : tab === "weekly" ? "this week" : "this month"}
        </p>
        <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">{a.title}</h2>
        <p className="max-w-lg text-muted-foreground">{a.pitch}</p>
        <p className="font-mono text-xs text-muted-foreground uppercase">
          {categoryName(a.category)} — {creator.name} — score <NumberTicker value={row.score} className="text-muted-foreground" />
          {tab === "rising" && "% growth"}
        </p>
      </div>
    </Link>
  )
}

export default function Leaderboards({ variant = "default" }: { variant?: "default" | "long" | "quiet" }) {
  const [tab, setTab] = React.useState<Tab>(variant === "quiet" ? "rising" : "weekly")
  const [category, setCategory] = React.useState<CategoryId | "all">(variant === "quiet" ? "office" : "all")
  const [showAll, setShowAll] = React.useState(variant === "long")

  const rows = tab === "creators" ? [] : board(tab, category)
  const creators = tab === "creators" ? creatorBoard(category) : []
  const count = tab === "creators" ? creators.length : rows.length
  const quiet = count < QUIET_THRESHOLD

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
        <Select value={category} onValueChange={(v) => setCategory(v as CategoryId | "all")}>
          <SelectTrigger className="w-60 rounded-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Overall</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c.id} value={c.id}>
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

      {quiet ? (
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
              <Button key={r.artifact.id} variant="outline" className="rounded-full" asChild>
                <Link to={`/a/${r.artifact.id}`}>{r.artifact.title}</Link>
              </Button>
            ))}
            {creators.map((c) => (
              <Button key={c.handle} variant="outline" className="rounded-full" asChild>
                <Link to={`/u/${c.handle}`}>{personByHandle(c.handle)?.name}</Link>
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
              const p = personByHandle(c.handle)!
              return (
                <TableRow key={c.handle}>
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
                  <TableCell className="text-right font-mono">{c.artifacts}</TableCell>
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
                const creator = personByHandle(r.artifact.creator)!
                return (
                  <TableRow key={r.artifact.id}>
                    <TableCell className="text-3xl font-semibold tracking-tight tabular-nums">{r.rank}</TableCell>
                    <TableCell>
                      <Link to={`/a/${r.artifact.id}`} className="flex items-center gap-4">
                        <ArtifactCover artifact={r.artifact} aspect="square" showMonogram={false} className="size-12 rounded-xl" />
                        <span>
                          <span className="block font-medium">{r.artifact.title}</span>
                          <span className="block text-xs text-muted-foreground">{creator.name}</span>
                        </span>
                      </Link>
                    </TableCell>
                    <TableCell className="hidden font-mono text-xs text-muted-foreground uppercase md:table-cell">
                      {categoryName(r.artifact.category)}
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
    </div>
  )
}
