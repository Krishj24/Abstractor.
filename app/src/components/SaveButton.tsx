import * as React from "react"
import { toast } from "sonner"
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
import { folderClass } from "@/components/Folder"
import { useSession } from "@/components/session"
import { myFolders } from "@/mock-data"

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
  const { requireSignIn } = useSession()
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState("")
  const [inFolders, setInFolders] = React.useState(
    () => new Set(myFolders.filter((f) => f.artifactIds.includes(artifact.id)).map((f) => f.id))
  )
  const [extra, setExtra] = React.useState<{ id: string; name: string }[]>([])
  const saved = inFolders.size > 0

  const toggle = (id: string, name: string) => {
    setInFolders((s) => {
      const next = new Set(s)
      if (next.has(id)) {
        next.delete(id)
        toast(`Removed from ${name}`)
      } else {
        next.add(id)
        toast(`Saved to ${name}`)
      }
      return next
    })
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
        {saved ? `Saved · ${inFolders.size} folder${inFolders.size === 1 ? "" : "s"}` : "Save"}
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
            <CommandEmpty>No folder called that.</CommandEmpty>
            <CommandGroup heading={`Save ${artifact.title} to…`}>
              {[...myFolders, ...extra.map((e) => ({ ...e, color: "white" as const }))].map((f) => (
                <CommandItem key={f.id} value={f.name} onSelect={() => toggle(f.id, f.name)}>
                  <span className={cn("size-4 rounded-md ring-1 ring-border", folderClass[f.color].front)} />
                  {f.name}
                  {inFolders.has(f.id) && <CheckIcon className="ml-auto" />}
                </CommandItem>
              ))}
            </CommandGroup>
            {query && !myFolders.some((f) => f.name.toLowerCase() === query.toLowerCase()) && (
              <>
                <CommandSeparator />
                <CommandGroup>
                  <CommandItem
                    value={`new ${query}`}
                    onSelect={() => {
                      const id = `new-${Date.now()}`
                      setExtra((x) => [...x, { id, name: query }])
                      toggle(id, query)
                      setQuery("")
                    }}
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
