import * as React from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { ArrowDownIcon, ArrowUpIcon, EyeIcon, MoreHorizontalIcon, PlusIcon, ShieldAlertIcon } from "lucide-react"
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
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ArtifactCover } from "@/components/ArtifactCover"
import { PersonAvatar } from "@/components/gallery-bits"
import { relativeDate } from "@/lib/gallery"
import {
  artifactById,
  artifacts,
  AUTO_HIDE_REPORTS,
  categories as initialCategories,
  categoryName,
  people,
  personByHandle,
  reportReasons,
  reports as initialReports,
} from "@/mock-data"

function ReportsQueue() {
  const [reports, setReports] = React.useState(initialReports)
  const open = reports.filter((r) => r.status === "open")
  const grouped = Object.entries(
    open.reduce<Record<string, typeof open>>((acc, r) => {
      ;(acc[r.artifactId] ??= []).push(r)
      return acc
    }, {})
  ).sort((a, b) => b[1].length - a[1].length)

  const resolve = (artifactId: string, outcome: "dismissed" | "actioned", message: string) => {
    setReports((rs) => rs.map((r) => (r.artifactId === artifactId && r.status === "open" ? { ...r, status: outcome } : r)))
    toast(message)
  }

  if (grouped.length === 0)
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
      {grouped.map(([artifactId, rs]) => {
        const a = artifactById(artifactId)!
        const creator = personByHandle(a.creator)!
        const autoHidden = rs.length >= AUTO_HIDE_REPORTS
        return (
          <Card key={artifactId}>
            <CardContent className="flex flex-wrap items-start gap-5">
              <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-20 rounded-xl" />
              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Link to={`/a/${a.id}`} className="font-medium hover:underline">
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
                  by {creator.name} · {categoryName(a.category)}
                </p>
                <ul className="space-y-1 text-sm text-muted-foreground">
                  {rs.map((r) => (
                    <li key={r.id}>
                      <span className="text-foreground">{reportReasons.find((x) => x.id === r.reason)?.label}</span> —{" "}
                      {personByHandle(r.reporter)?.name}, {relativeDate(r.date)}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" className="rounded-full" onClick={() => resolve(artifactId, "dismissed", autoHidden ? `${a.title} restored — back on the walls` : "Reports dismissed — artifact stays live")}>
                  {autoHidden ? "Dismiss & restore" : "Dismiss"}
                </Button>
                <Button variant="destructive" className="rounded-full" onClick={() => resolve(artifactId, "actioned", `${a.title} hidden`)}>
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
                      onSelect={() => resolve(artifactId, "actioned", `${creator.name} banned — all their artifacts are hidden`)}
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

function HiddenArtifacts() {
  const hidden = artifacts.filter((a) => a.status === "hidden")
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
        {hidden.map((a) => (
          <TableRow key={a.id}>
            <TableCell>
              <Link to={`/a/${a.id}`} className="flex items-center gap-3">
                <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-10 rounded-lg" />
                {a.title}
              </Link>
            </TableCell>
            <TableCell>{personByHandle(a.creator)?.name}</TableCell>
            <TableCell className="text-muted-foreground">Auto-hidden after {AUTO_HIDE_REPORTS} reports</TableCell>
            <TableCell className="text-right">
              <Button variant="outline" size="sm" className="rounded-full" onClick={() => toast(`${a.title} restored`)}>
                <EyeIcon /> Restore
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function CategoriesEditor() {
  const [list, setList] = React.useState(initialCategories)
  const [draft, setDraft] = React.useState("")
  const move = (i: number, d: -1 | 1) =>
    setList((l) => {
      const out = [...l]
      ;[out[i], out[i + d]] = [out[i + d], out[i]]
      return out
    })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Categories</CardTitle>
        <CardDescription>
          Every artifact picks exactly one. Neighbours shape the feed's "in between" slice and where Drift wanders next.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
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
              <TableRow key={c.id}>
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
                <TableCell className="font-medium">{c.name}</TableCell>
                <TableCell>
                  <div className="flex flex-wrap gap-1">
                    {c.neighbours.map((n) => (
                      <Badge key={n} variant="secondary">
                        {categoryName(n)}
                      </Badge>
                    ))}
                  </div>
                </TableCell>
                <TableCell className="text-right font-mono">
                  {artifacts.filter((a) => a.category === c.id && a.status === "live").length}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        <div className="flex gap-2">
          <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="New category name" className="max-w-xs" />
          <Button
            variant="outline"
            disabled={!draft}
            onClick={() => {
              setList((l) => [...l, { id: draft.toLowerCase() as never, color: "white", name: draft, neighbours: [] }])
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
  return (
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
        {people.map((p) => (
          <TableRow key={p.handle}>
            <TableCell>
              <Link to={`/u/${p.handle}`} className="flex items-center gap-3">
                <PersonAvatar person={p} className="size-8" />
                <span>
                  <span className="block">{p.name}</span>
                  <span className="block font-mono text-xs text-muted-foreground">@{p.handle}</span>
                </span>
              </Link>
            </TableCell>
            <TableCell className="text-muted-foreground">{relativeDate(p.joined)}</TableCell>
            <TableCell className="text-right font-mono">{artifacts.filter((a) => a.creator === p.handle).length}</TableCell>
            <TableCell>
              {p.role === "owner" ? (
                <Badge>Owner</Badge>
              ) : p.status === "banned" ? (
                <Badge variant="destructive">Banned</Badge>
              ) : (
                <Badge variant="outline">Member</Badge>
              )}
            </TableCell>
            <TableCell className="text-right">
              {p.role !== "owner" && (
                <Button
                  variant={p.status === "banned" ? "outline" : "ghost"}
                  size="sm"
                  className="rounded-full"
                  onClick={() => toast(p.status === "banned" ? `${p.name} unbanned` : `${p.name} banned`)}
                >
                  {p.status === "banned" ? "Unban" : "Ban"}
                </Button>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

export default function Admin() {
  const openCount = new Set(initialReports.filter((r) => r.status === "open").map((r) => r.artifactId)).size
  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div className="space-y-2">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Admin · owner only</p>
        <h1 className="text-3xl font-semibold tracking-tight">Keeping the walls clean.</h1>
      </div>
      <Tabs defaultValue="reports" className="space-y-6">
        <TabsList className="rounded-full">
          <TabsTrigger value="reports" className="rounded-full px-4">
            Reports {openCount > 0 && <Badge variant="secondary">{openCount}</Badge>}
          </TabsTrigger>
          <TabsTrigger value="hidden" className="rounded-full px-4">Hidden</TabsTrigger>
          <TabsTrigger value="categories" className="rounded-full px-4">Categories</TabsTrigger>
          <TabsTrigger value="people" className="rounded-full px-4">People</TabsTrigger>
        </TabsList>
        <TabsContent value="reports" className="animate-in duration-500 fade-in slide-in-from-bottom-2">
          <ReportsQueue />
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
      </Tabs>
    </div>
  )
}
