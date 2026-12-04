import * as React from "react"
import { Link, NavLink, useNavigate } from "react-router-dom"
import { LogOutIcon, MenuIcon, PlusIcon, SearchIcon, SettingsIcon, ShieldIcon, UserIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Kbd } from "@/components/ui/kbd"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { cn } from "@/lib/utils"
import { ArtifactCover } from "@/components/ArtifactCover"
import { PersonAvatar } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { ThemeToggle } from "@/components/ThemeToggle"
import { liveArtifacts, people, personByHandle, reports } from "@/mock-data"

// Not a dashboard: a single "board" sitting on a paper-grey room, with a
// magazine-style top bar. No sidebar.

const nav = [
  { to: "/feed", label: "Gallery" },
  { to: "/drift", label: "Drift" },
  { to: "/boards", label: "Charts" },
  { to: "/folders", label: "My folders", needsAccount: true },
]

function Search({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate()
  const go = (to: string) => {
    onOpenChange(false)
    navigate(to)
  }
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput placeholder="Search artifacts or creators — try 'regex' or 'Mira'" />
      <CommandList>
        <CommandEmpty>Nothing by that name. Try drifting instead.</CommandEmpty>
        <CommandGroup heading="Artifacts">
          {liveArtifacts.map((a) => (
            <CommandItem key={a.id} value={`${a.title} ${a.pitch}`} onSelect={() => go(`/a/${a.id}`)}>
              <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-6 rounded-md" />
              {a.title}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandGroup heading="Creators">
          {people
            .filter((p) => p.status === "active")
            .map((p) => (
              <CommandItem key={p.handle} value={`${p.name} ${p.handle}`} onSelect={() => go(`/u/${p.handle}`)}>
                <PersonAvatar person={p} className="size-6" />
                {p.name}
                <span className="ml-auto font-mono text-xs text-muted-foreground">@{p.handle}</span>
              </CommandItem>
            ))}
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  )
}

function NavLinks({ onNavigate, className }: { onNavigate?: () => void; className?: string }) {
  const { me, requireSignIn } = useSession()
  const navigate = useNavigate()
  return (
    <nav className={cn("flex items-center", className)}>
      {nav.map((item, i) => (
        <React.Fragment key={item.to}>
          {i > 0 && <span className="hidden px-4 text-muted-foreground/40 md:inline">|</span>}
          <NavLink
            to={item.to}
            onClick={(e) => {
              if (item.needsAccount && !me) {
                e.preventDefault()
                requireSignIn("keep folders of saves", () => navigate(item.to))
              }
              onNavigate?.()
            }}
            className={({ isActive }) =>
              cn(
                "text-sm text-muted-foreground transition-colors hover:text-foreground",
                isActive && "font-semibold text-foreground"
              )
            }
          >
            {item.label}
          </NavLink>
        </React.Fragment>
      ))}
    </nav>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { viewAs, setViewAs, me, requireSignIn } = useSession()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const person = me ? personByHandle(me) : undefined
  const openReports = new Set(reports.filter((r) => r.status === "open").map((r) => r.artifactId)).size

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "/" && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        e.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  return (
    <div className="min-h-svh p-2 md:p-5">
      <div className="min-h-[calc(100svh-1rem)] rounded-[2rem] bg-board md:min-h-[calc(100svh-2.5rem)] md:rounded-[2.75rem]">
        <header className="sticky top-2 z-30 flex items-center gap-4 rounded-t-[2rem] bg-board/85 px-5 py-5 backdrop-blur md:top-5 md:rounded-t-[2.75rem] md:px-12 md:py-7">
          <Link to="/" className="text-lg font-bold tracking-tight">
            ABSTRACTOR<span className="text-glow">.</span>
          </Link>

          <NavLinks className="absolute left-1/2 hidden -translate-x-1/2 lg:flex" />

          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setSearchOpen(true)} aria-label="Search">
              <SearchIcon />
            </Button>
            <Button className="hidden rounded-full px-5 md:inline-flex" onClick={() => requireSignIn("post an artifact", () => navigate("/submit"))}>
              <PlusIcon /> Post yours
            </Button>
            {person ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative rounded-full" aria-label="Account">
                    <PersonAvatar person={person} className="size-9" />
                    {person.role === "owner" && openReports > 0 && (
                      <span className="absolute top-0 right-0 size-2.5 rounded-full bg-glow ring-2 ring-board" />
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52">
                  <DropdownMenuLabel>
                    <p>{person.name}</p>
                    <p className="font-mono text-xs font-normal text-muted-foreground">@{person.handle}</p>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => navigate(`/u/${person.handle}`)}>
                    <UserIcon /> My profile
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => navigate("/settings")}>
                    <SettingsIcon /> Settings
                  </DropdownMenuItem>
                  {person.role === "owner" && (
                    <DropdownMenuItem onSelect={() => navigate("/admin")}>
                      <ShieldIcon /> Admin
                      {openReports > 0 && <Badge className="ml-auto">{openReports}</Badge>}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => setViewAs("signed-out")}>
                    <LogOutIcon /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Button variant="ghost" className="hidden rounded-full sm:inline-flex" onClick={() => requireSignIn("join Abstractor")}>
                  Join
                </Button>
                <Button variant="outline" className="rounded-full" onClick={() => setViewAs("owner")}>
                  Log in
                </Button>
              </>
            )}
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full lg:hidden" aria-label="Menu">
                  <MenuIcon />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-64">
                <SheetHeader>
                  <SheetTitle>ABSTRACTOR.</SheetTitle>
                </SheetHeader>
                <NavLinks className="flex-col items-start gap-5 px-4 [&_a]:text-lg" onNavigate={() => setMenuOpen(false)} />
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="min-w-0 px-5 pt-4 pb-16 md:px-12">{children}</main>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t px-5 py-6 font-mono text-xs text-muted-foreground md:px-12">
          <span>
            ABSTRACTOR<span className="text-glow">.</span>
          </span>
          <span>© {new Date().getFullYear()} Krish</span>
        </footer>
      </div>

      {/* prototype-only switch */}
      <div className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-full border bg-card/90 py-1 pr-1 pl-3 shadow-lg backdrop-blur">
        <span className="font-mono text-[0.6rem] tracking-widest text-muted-foreground uppercase">View as</span>
        <ToggleGroup
          type="single"
          size="sm"
          value={viewAs}
          onValueChange={(v) => v && setViewAs(v as typeof viewAs)}
        >
          <ToggleGroupItem value="owner" className="rounded-full px-3 text-xs">
            Owner
          </ToggleGroupItem>
          <ToggleGroupItem value="signed-out" className="rounded-full px-3 text-xs">
            Signed out
          </ToggleGroupItem>
        </ToggleGroup>
        <Kbd className="hidden md:inline-flex">/</Kbd>
      </div>

      <Search open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  )
}
