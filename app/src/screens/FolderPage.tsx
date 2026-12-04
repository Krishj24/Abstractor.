import * as React from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
import { useMutation, useQuery } from "convex/react"
import { ArrowLeftIcon, MoreHorizontalIcon, WindIcon } from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { type FolderColor, FolderArt } from "@/components/Folder"
import { ArtifactCard, HandNote, Masonry } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { ColorPicker } from "@/screens/Folders"
import { relativeDate } from "@/lib/gallery"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

export default function FolderPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const { me, viewer, isLoading, signIn } = useSession()
  const data = useQuery(api.folders.get, viewer ? { id } : "skip")
  const rename = useMutation(api.folders.rename)
  const recolor = useMutation(api.folders.recolor)
  const remove = useMutation(api.folders.remove)
  const [pendingColor, setPendingColor] = React.useState<FolderColor | null>(null)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [renameOpen, setRenameOpen] = React.useState(false)
  const [newName, setNewName] = React.useState("")
  const [busy, setBusy] = React.useState(false)

  if (!viewer && !isLoading) {
    return (
      <Empty className="min-h-[50vh]">
        <EmptyHeader>
          <EmptyTitle>Folders are private.</EmptyTitle>
          <EmptyDescription>Sign in to see your folders.</EmptyDescription>
        </EmptyHeader>
        <Button className="rounded-full" onClick={signIn}>
          Sign in
        </Button>
      </Empty>
    )
  }

  if (data === undefined || (!viewer && isLoading)) {
    return (
      <div className="mx-auto flex max-w-[1500px] flex-col items-center gap-4 pt-16">
        <Skeleton className="aspect-[6/5] w-24 rounded-3xl" />
        <Skeleton className="h-12 w-64" />
        <Skeleton className="h-4 w-80" />
      </div>
    )
  }

  if (!data) {
    return (
      <Empty className="min-h-[50vh]">
        <EmptyHeader>
          <EmptyTitle>That folder's gone.</EmptyTitle>
        </EmptyHeader>
        <Button className="rounded-full" asChild>
          <Link to="/folders">Back to your folders</Link>
        </Button>
      </Empty>
    )
  }

  const { folder, artifacts: items } = data
  const color = pendingColor ?? folder.color
  const changeColor = async (c: FolderColor) => {
    setPendingColor(c)
    await run(() => recolor({ id: folder._id, color: c }))
    setPendingColor(null)
  }
  const submitRename = async () => {
    setBusy(true)
    const ok = await run(() => rename({ id: folder._id, name: newName }).then(() => true))
    setBusy(false)
    if (ok) setRenameOpen(false)
  }

  return (
    <div className="mx-auto max-w-[1500px] space-y-12">
      {/* Cosmos-style: back on the left, everything else tucked into "…" on the right */}
      <div className="flex items-center justify-between">
        <Button variant="secondary" size="icon" className="rounded-full" asChild>
          <Link to="/folders" aria-label="All folders">
            <ArrowLeftIcon />
          </Link>
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="secondary" size="icon" className="rounded-full" aria-label="Folder options">
              <MoreHorizontalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onSelect={() => {
                setNewName(folder.name)
                setRenameOpen(true)
              }}
              disabled={folder.isDefault}
            >
              Rename
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Colour</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="p-3">
                <ColorPicker value={color} onChange={(c) => void changeColor(c)} />
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" disabled={folder.isDefault} onSelect={() => setDeleteOpen(true)}>
              Delete folder
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <header className="flex flex-col items-center gap-4 text-center">
        <FolderArt color={color} covers={items} className="w-24" />
        <h1 className="text-4xl font-bold tracking-tight md:text-6xl">{folder.name}</h1>
        <p className="text-sm text-muted-foreground">
          {items.length} saved · by @{me ?? "you"} · updated {relativeDate(folder.updatedAt)} · only you can see it
        </p>
        {items.length > 0 && (
          <Button size="lg" className="mt-2 rounded-full px-6" onClick={() => navigate(`/drift?from=${items[0]._id}`)}>
            <WindIcon /> Drift from here
          </Button>
        )}
        {folder.isDefault && (
          <HandNote>saves land here when you don't pick a folder — it can't be deleted</HandNote>
        )}
      </header>

      {items.length === 0 ? (
        <Empty className="min-h-[40vh] rounded-3xl border-2 border-dashed">
          <EmptyHeader>
            <EmptyTitle>Empty, for now.</EmptyTitle>
            <EmptyDescription>
              Go wander. When something's worth keeping, hit its bookmark and pick “{folder.name}”.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent className="flex-row justify-center">
            <Button className="rounded-full" asChild>
              <Link to="/drift">
                <WindIcon /> Start drifting
              </Link>
            </Button>
            <Button variant="outline" className="rounded-full" asChild>
              <Link to="/feed">Browse the gallery</Link>
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <Masonry>
          {items.map((a) => (
            <ArtifactCard key={a._id} artifact={a} />
          ))}
        </Masonry>
      )}

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Rename folder</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void submitRename()
            }}
          >
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="Folder name" autoFocus />
            <DialogFooter className="mt-4">
              <Button type="submit" className="rounded-full" disabled={!newName.trim() || busy}>
                Rename
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{folder.name}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The folder goes away. The {items.length} artifacts in it stay in the gallery, and anything saved only here moves
              to “Saved”.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                const ok = await run(() => remove({ id: folder._id }).then(() => true))
                if (!ok) return
                toast(`“${folder.name}” deleted`)
                navigate("/folders")
              }}
            >
              Delete folder
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
