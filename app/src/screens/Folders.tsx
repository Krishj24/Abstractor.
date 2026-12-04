import * as React from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { FolderPlusIcon } from "lucide-react"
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
import { Field, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { FolderArt, folderClass } from "@/components/Folder"
import { HandNote, Headline } from "@/components/gallery-bits"
import { relativeDate } from "@/lib/gallery"
import { type FolderColor, artifactById, folderColors, myFolders } from "@/mock-data"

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
            disabled={!name}
            onClick={() => {
              setOpen(false)
              toast(`“${name}” created`)
              setName("")
            }}
          >
            Create folder
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export default function Folders() {
  const total = new Set(myFolders.flatMap((f) => f.artifactIds)).size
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
        {myFolders.map((f) => {
          const covers = f.artifactIds.map((id) => artifactById(id)!).filter(Boolean)
          return (
            <Link key={f.id} to={`/folders/${f.id}`} className="flex flex-col gap-3">
              <FolderArt color={f.color} covers={covers} />
              <div className="px-1">
                <p className="text-lg font-semibold tracking-tight">{f.name}</p>
                <p className="font-mono text-xs text-muted-foreground uppercase">
                  {f.artifactIds.length} saved · {relativeDate(f.updated)}
                </p>
              </div>
            </Link>
          )
        })}
        <NewFolderDialog />
      </div>
    </div>
  )
}
