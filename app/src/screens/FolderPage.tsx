import * as React from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { toast } from "sonner"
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
import { FolderArt } from "@/components/Folder"
import { ArtifactCard, HandNote, Masonry } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { ColorPicker } from "@/screens/Folders"
import { relativeDate } from "@/lib/gallery"
import { type FolderColor, artifactById, myFolders } from "@/mock-data"

export default function FolderPage() {
  const { id = "" } = useParams()
  const navigate = useNavigate()
  const { me } = useSession()
  const folder = myFolders.find((f) => f.id === id)
  const [color, setColor] = React.useState<FolderColor>(folder?.color ?? "white")
  const [deleteOpen, setDeleteOpen] = React.useState(false)

  if (!folder) {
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

  const items = folder.artifactIds.map((x) => artifactById(x)!).filter(Boolean)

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
            <DropdownMenuItem onSelect={() => toast("Rename is inline in the real build")} disabled={folder.isDefault}>
              Rename
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>Colour</DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="p-3">
                <ColorPicker value={color} onChange={setColor} />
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
          {items.length} saved · by @{me ?? "you"} · updated {relativeDate(folder.updated)} · only you can see it
        </p>
        {items.length > 0 && (
          <Button size="lg" className="mt-2 rounded-full px-6" onClick={() => navigate(`/drift?from=${items[0].id}`)}>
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
            <ArtifactCard key={a.id} artifact={a} />
          ))}
        </Masonry>
      )}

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
              onClick={() => {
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
