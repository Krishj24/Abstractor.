import * as React from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { useMutation, useQuery } from "convex/react"
import { FolderPlusIcon } from "lucide-react"
import { api } from "../../convex/_generated/api"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { type FolderColor, FolderArt, folderClass, folderColors } from "@/components/Folder"
import { HandNote, Headline } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { relativeDate } from "@/lib/gallery"
import { run } from "@/lib/errors"

export function ColorPicker({ value, onChange }: { value: FolderColor; onChange: (c: FolderColor) => void }) {
  return (
    <ToggleGroup type="single" value={value} onValueChange={(v) => v && onChange(v as FolderColor)} className="flex-wrap gap-2">
      {folderColors.map((c) => (
        <ToggleGroupItem
          key={c}
          value={c}
          aria-label={c}
          className={cn(
            "size-8 rounded-full p-0 ring-1 ring-border hover:opacity-80 data-[state=on]:bg-transparent data-[state=on]:ring-2 data-[state=on]:ring-foreground data-[state=on]:ring-offset-2 data-[state=on]:ring-offset-popover"
          )}
        >
          {/* colour lives on an inner dot so the toggle's own "on" background can't cover it */}
          <span className={cn("size-full rounded-full", folderClass[c].front)} />
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}

function NewFolderDialog() {
  const [open, setOpen] = React.useState(false)
  const [name, setName] = React.useState("")
  const [color, setColor] = React.useState<FolderColor>("violet")
  const [busy, setBusy] = React.useState(false)
  const create = useMutation(api.folders.create)
  const submit = async () => {
    setBusy(true)
    const id = await run(() => create({ name, color }))
    setBusy(false)
    if (!id) return
    setOpen(false)
    toast(`“${name.trim()}” created`)
    setName("")
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="group flex flex-col gap-3 text-left">
          <div className="flex aspect-[6/5] w-full flex-col items-center justify-center gap-2 rounded-3xl border-2 border-dashed border-foreground/15 text-muted-foreground transition-colors group-hover:border-foreground/40 group-hover:text-foreground">
            <FolderPlusIcon className="size-7" />
            <span className="text-sm">New folder</span>
          </div>
        </button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>New folder</DialogTitle>
          <DialogDescription>Only you can see your folders.</DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <FolderArt color={color} covers={[]} className="mx-auto w-40" />
          <Field>
            <FieldLabel htmlFor="folder-name">Name</FieldLabel>
            <Input id="folder-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Tools for the trip" />
          </Field>
          <Field>
            <FieldLabel>Colour</FieldLabel>
            <ColorPicker value={color} onChange={setColor} />
          </Field>
        </div>
        <DialogFooter>
          <Button
            className="rounded-full"
            disabled={!name.trim() || busy}
            onClick={() => void submit()}
          >
            Create folder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function Folders() {
  const { viewer, isLoading, signIn } = useSession()
  const folders = useQuery(api.folders.mine, viewer ? {} : "skip")

  if (!viewer && !isLoading) {
    return (
      <Empty className="min-h-[50vh]">
        <EmptyHeader>
          <EmptyTitle>Your folders live here.</EmptyTitle>
          <EmptyDescription>Sign in to save things you don't want to lose. Only you can see your folders.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button className="rounded-full" onClick={signIn}>
            Sign in
          </Button>
          <Button variant="outline" className="rounded-full" asChild>
            <Link to="/feed">Browse the gallery</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  }

  const total = new Set((folders ?? []).flatMap((f) => f.artifactIds)).size
  return (
    <div className="mx-auto max-w-6xl space-y-14">
      <div className="flex flex-wrap items-end justify-between gap-6">
        <div className="space-y-5">
          <Headline light="Your" bold="folders." />
          <p className="max-w-md text-muted-foreground">
            {total} things you didn't want to lose, sorted however you like. Only you can see these.
          </p>
        </div>
        <HandNote className="text-2xl">hit the bookmark on anything to drop it in here ↓</HandNote>
      </div>

      <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
        {folders == null
          ? Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="aspect-[6/5] rounded-3xl" />)
          : folders.map((f) => (
              <Link key={f._id} to={`/folders/${f._id}`} className="flex flex-col gap-3">
                <FolderArt color={f.color} covers={f.covers} />
                <div className="px-1">
                  <p className="text-lg font-semibold tracking-tight">{f.name}</p>
                  <p className="font-mono text-xs text-muted-foreground uppercase">
                    {f.count} saved · {relativeDate(f.updatedAt)}
                  </p>
                </div>
              </Link>
            ))}
        {folders != null && <NewFolderDialog />}
      </div>
    </div>
  )
}
