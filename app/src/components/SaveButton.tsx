import * as React from "react"
import { toast } from "sonner"
import { useMutation, useQuery } from "convex/react"
import { BookmarkIcon, CheckIcon, FolderPlusIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { folderClass, folderColors } from "@/components/Folder"
import { useSession } from "@/components/session"
import { run } from "@/lib/errors"
import { api } from "../../convex/_generated/api"

/** New folders made from the picker get a random colour (not white, which is "Saved"'s). */
const randomColor = () => {
  const palette = folderColors.filter((c) => c !== "white")
  return palette[Math.floor(Math.random() * palette.length)]
}

/** Save an artifact into one or more of your folders. */
export function SaveButton({
  artifact,
  variant = "pill",
  className,
}: {
  artifact: { id: string; title: string }
  variant?: "pill" | "icon"
  className?: string
}) {
  const { requireSignIn, viewer } = useSession()
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  // One shared subscription for every card's fill state; the folder lists load when the picker opens.
  const mySaves = useQuery(api.saves.mine, viewer ? {} : "skip")
  const folders = useQuery(api.folders.mine, viewer && open ? {} : "skip")
  const inFolderIds = useQuery(api.saves.forArtifact, viewer && open ? { artifactId: artifact.id } : "skip")
  const setFolders = useMutation(api.saves.setFolders).withOptimisticUpdate((store, args) => {
    const current = store.getQuery(api.saves.forArtifact, { artifactId: args.artifactId })
    if (current !== undefined)
      store.setQuery(api.saves.forArtifact, { artifactId: args.artifactId }, args.folderIds as typeof current)
  })
  const createFolderAndSave = useMutation(api.saves.createFolderAndSave)

  const savedCount = mySaves?.find((s) => s.artifactId === artifact.id)?.folderCount ?? 0
  const inFolders = new Set<string>(inFolderIds ?? [])
  const count = inFolderIds ? inFolders.size : savedCount
  const saved = count > 0

  const toggle = async (id: string, name: string) => {
    if (!inFolderIds) return
    const next = new Set(inFolders)
    const removing = next.has(id)
    if (removing) next.delete(id)
    else next.add(id)
    const ok = await run(() => setFolders({ artifactId: artifact.id, folderIds: [...next] }).then(() => true))
    if (ok) toast(removing ? `Removed from ${name}` : `Saved to ${name}`)
  }

  const createAndSave = async (name: string) => {
    const ok = await run(() =>
      createFolderAndSave({ artifactId: artifact.id, name, color: randomColor() }).then(() => true)
    )
    if (ok) {
      toast(`Saved to ${name.trim()}`)
      setQuery("")
    }
  }

  const trigger =
    variant === "icon" ? (
      <Button
        size="icon"
        variant="secondary"
        className={cn("rounded-full shadow-md", saved && "bg-primary text-primary-foreground hover:bg-primary/85", className)}
        aria-label={saved ? "Saved — change folders" : "Save"}
      >
        <BookmarkIcon className={cn(saved && "fill-current")} />
      </Button>
    ) : (
      <Button variant={saved ? "default" : "outline"} className={cn("rounded-full", className)}>
        <BookmarkIcon className={cn(saved && "fill-current")} />
        {saved ? `Saved · ${count} folder${count === 1 ? "" : "s"}` : "Save"}
      </Button>
    )

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) requireSignIn("save to your folders", () => setOpen(true))
        else setOpen(false)
      }}
    >
      <PopoverTrigger asChild>
        {trigger}
      </PopoverTrigger>
      <PopoverContent className="w-72 p-0" align="end">
        <Command>
          <CommandInput placeholder="Find or name a folder" value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>{folders === undefined ? "Loading folders…" : "No folder called that."}</CommandEmpty>
            <CommandGroup heading={`Save ${artifact.title} to…`}>
              {(folders ?? []).map((f) => (
                <CommandItem key={f._id} value={f.name} onSelect={() => void toggle(f._id, f.name)}>
                  <span className={cn("size-4 rounded-md ring-1 ring-border", folderClass[f.color].front)} />
                  {f.name}
                  {inFolders.has(f._id) && <CheckIcon className="ml-auto" />}
                </CommandItem>
              ))}
            </CommandGroup>
            {query.trim() && folders && !folders.some((f) => f.name.toLowerCase() === query.trim().toLowerCase()) && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    value={`new ${query}`}
                    onSelect={() => void createAndSave(query)}
                  >
                    <FolderPlusIcon />
                    New folder “{query}”
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
