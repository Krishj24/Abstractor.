import * as React from "react"
import { Link, NavLink, useNavigate } from "react-router-dom"
import { CircleHelpIcon, LogOutIcon, MenuIcon, PlusIcon, SearchIcon, SettingsIcon, ShieldIcon, UserIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Command,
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
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet"
import { cn } from "@/lib/utils"
import { useGuide } from "@/lib/guide"
import { ArtifactCover } from "@/components/ArtifactCover"
import { PersonAvatar } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { HeaderSocial } from "@/components/HeaderSocial"
import { MoodPicker } from "@/components/MoodPicker"
import { Mascot } from "@/components/Mascot"
import { ThemeToggle } from "@/components/ThemeToggle"
import { useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"

// Not a dashboard: a single "board" sitting on a paper-grey room, with a
// magazine-style top bar. No sidebar.

const nav = [
  { to: "/", label: "Wander in" },
  { to: "/feed", label: "Gallery" },
  { to: "/drift", label: "Drift" },
  { to: "/boards", label: "Charts" },
  { to: "/folders", label: "My folders", needsAccount: true },
  { to: "/messages", label: "Messages", needsAccount: true },
  { to: "/contact", label: "Contact" },
]

function Search({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const navigate = useNavigate()
  const [q, setQ] = React.useState("")
  const [debounced, setDebounced] = React.useState("")
  React.useEffect(() => {
    const t = window.setTimeout(() => setDebounced(q), 200)
    return () => window.clearTimeout(t)
  }, [q])
  const results = useQuery(api.search.search, open ? { q: debounced } : "skip")
  const go = (to: string) => {
    onOpenChange(false)
    navigate(to)
  }
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      {/* Results come from the server, so cmdk's own filtering is off. */}
      <Command shouldFilter={false}>
        <CommandInput value={q} onValueChange={setQ} placeholder="Search artifacts or creators — try 'regex' or 'Mira'" />
        <CommandList>
          {results && <CommandEmpty>Nothing by that name. Try drifting instead.</CommandEmpty>}
          {results && results.artifacts.length > 0 && (
            <CommandGroup heading="Artifacts">
              {results.artifacts.map((a) => (
                <CommandItem key={a._id} value={a._id} onSelect={() => go(`/a/${a._id}`)}>
                  <ArtifactCover artifact={a} aspect="square" showMonogram={false} className="size-6 rounded-md" />
                  {a.title}
                </CommandItem>
              ))}
            </CommandGroup>
          )}
          {results && results.creators.length > 0 && (
            <CommandGroup heading="Creators">
              {results.creators.map((p) => (
                <CommandItem key={p._id} value={p._id} onSelect={() => go(`/u/${p.handle}`)}>
                  <PersonAvatar person={p} className="size-6" />
                  {p.name}
                  <span className="ml-auto font-mono text-xs text-muted-foreground">@{p.handle}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          )}
        </CommandList>
      </Command>
    </CommandDialog>
  )
}

/** The little "new message" dot. Isolated so that if it ever fails, the rest of the page still loads. */
class DotBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function UnreadCount() {
  const unread = useQuery(api.messages.unreadCount) ?? 0
  return unread > 0 ? <span className="ml-1.5 inline-block size-2 rounded-full bg-glow align-middle" /> : null
}

function UnreadDot() {
  return (
    <DotBoundary>
      <UnreadCount />
    </DotBoundary>
  )
}

function NavLinks({ onNavigate, className, vertical }: { onNavigate?: () => void; className?: string; vertical?: boolean }) {
  const { me, requireSignIn } = useSession()
  const navigate = useNavigate()
  return (
    <nav className={cn("flex items-center", className)}>
      {nav.map((item, i) => (
        <React.Fragment key={item.to}>
          {i > 0 && !vertical && <span className="px-2.5 text-muted-foreground/40 2xl:px-4">|</span>}
          <NavLink
            to={item.to}
            end={item.to === "/"}
            onClick={(e) => {
              if (item.needsAccount && !me) {
                e.preventDefault()
                requireSignIn("keep folders of saves", () => navigate(item.to))
              }
              onNavigate?.()
            }}
            className={({ isActive }) =>
              cn(
                "text-sm whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground",
                isActive && "font-semibold text-foreground"
              )
            }
          >
            {item.label}
            {item.to === "/messages" && me && <UnreadDot />}
          </NavLink>
        </React.Fragment>
      ))}
    </nav>
  )
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { viewer, isOwner, signIn, signOut, requireSignIn } = useSession()
  const navigate = useNavigate()
  const openGuide = useGuide()
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [menuOpen, setMenuOpen] = React.useState(false)
  const person = viewer ?? undefined
  // Artifacts with open reports (owner only; the query itself requires the owner).
  const openReports = useQuery(api.admin.openReportCount, isOwner ? {} : "skip") ?? 0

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
      {/* Keeps the board's top curve on screen while scrolling: paints the room over the gap above the
          header and outside its two corners, so the page slides under the frame instead of past it.
          It sits 1px low to hide the hairline of content that otherwise shows along the top edge. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-2 top-0 z-30 h-10 overflow-hidden md:inset-x-5 md:h-16"
      >
        <div className="mt-[9px] h-16 rounded-t-[2rem] shadow-[0_0_0_3rem_var(--room)] md:mt-[21px] md:h-24 md:rounded-t-[2.75rem]" />
      </div>
      {/* The same again along the bottom, under the pinned footer. */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-2 bottom-0 z-30 h-10 overflow-hidden md:inset-x-5 md:h-16"
      >
        <div className="absolute inset-x-0 bottom-[9px] h-16 rounded-b-[2rem] shadow-[0_0_0_3rem_var(--room)] md:bottom-[21px] md:h-24 md:rounded-b-[2.75rem]" />
      </div>
      <div className="flex min-h-[calc(100svh-1rem)] flex-col rounded-[2rem] bg-board md:min-h-[calc(100svh-2.5rem)] md:rounded-[2.75rem]">
        <header className="sticky top-2 z-30 flex items-center gap-1 rounded-t-[2rem] bg-board/85 px-3 py-5 sm:gap-4 sm:px-5 backdrop-blur md:top-5 md:rounded-t-[2.75rem] md:px-12 md:py-7">
          <Link to="/" className="text-lg font-bold tracking-tight">
            ABSTRCTOR<span className="text-glow">.</span>
          </Link>

          <NavLinks className="hidden min-w-0 flex-1 justify-center xl:flex" />

          <div className="ml-auto flex items-center sm:gap-2">
            <MoodPicker />
            <ThemeToggle className="rounded-full max-sm:hidden" />
            <Button variant="ghost" size="icon" className="rounded-full" onClick={() => setSearchOpen(true)} aria-label="Search">
              <SearchIcon />
            </Button>
            {/* Labelled wherever the top bar has room for the word. */}
            <Button
              variant="ghost"
              size="icon"
              className="rounded-full lg:w-auto lg:px-3 xl:w-8 xl:px-0 2xl:w-auto 2xl:px-3"
              onClick={() => openGuide()}
              aria-label="App guide"
              title="App guide"
            >
              <CircleHelpIcon />
              <span className="hidden lg:inline xl:hidden 2xl:inline">Guide</span>
            </Button>
            {person && <HeaderSocial className="gap-0 max-sm:[&>a]:hidden sm:gap-2" />}
            <Button className="hidden rounded-full px-5 md:inline-flex" onClick={() => requireSignIn("post an artifact", () => navigate("/submit"))}>
              <PlusIcon /> Post yours
            </Button>
            {person ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="relative rounded-full" aria-label="Account">
                    <PersonAvatar person={person} className="size-9" />
                    {isOwner && openReports > 0 && (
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
                  <DropdownMenuItem onSelect={() => openGuide()}>
                    <CircleHelpIcon /> App guide
                  </DropdownMenuItem>
                  {isOwner && (
                    <DropdownMenuItem onSelect={() => navigate("/admin")}>
                      <ShieldIcon /> Admin
                      {openReports > 0 && <Badge className="ml-auto">{openReports}</Badge>}
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => signOut()}>
                    <LogOutIcon /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <>
                <Button variant="ghost" className="hidden rounded-full sm:inline-flex" onClick={() => requireSignIn("join Abstrctor")}>
                  Join
                </Button>
                <Button variant="outline" className="rounded-full" onClick={() => signIn()}>
                  Log in
                </Button>
              </>
            )}
            <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="rounded-full xl:hidden" aria-label="Menu">
                  <MenuIcon />
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-64">
                <SheetHeader>
                  <SheetTitle>ABSTRCTOR.</SheetTitle>
                </SheetHeader>
                <NavLinks vertical className="flex-col items-start gap-5 px-4 [&_a]:text-lg" onNavigate={() => setMenuOpen(false)} />
                <button
                  type="button"
                  className="flex items-center gap-2 px-4 text-lg text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setMenuOpen(false)
                    openGuide()
                  }}
                >
                  <CircleHelpIcon className="size-4" /> App guide
                </button>
                <div className="flex items-center gap-2 px-4 text-lg text-muted-foreground sm:hidden">
                  <ThemeToggle className="-ml-2 rounded-full" /> Lights
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </header>

        <main className="min-w-0 flex-1 px-5 pt-4 pb-16 md:px-12">{children}</main>

        {/* Pinned to the bottom of the screen, so the guide and contact links are always to hand. Kept slim
            on phones. */}
        <footer className="sticky bottom-2 z-30 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-b-[2rem] border-t bg-board/85 px-3 py-2 font-mono text-xs text-muted-foreground backdrop-blur sm:justify-between sm:px-5 sm:py-3 md:bottom-5 md:rounded-b-[2.75rem] md:px-12 md:py-4">
          <span className="max-sm:hidden">
            ABSTRCTOR<span className="text-glow">.</span>
          </span>
          <span className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 sm:gap-x-4">
            <button type="button" className="hover:text-foreground" onClick={() => openGuide()}>
              App guide
            </button>
            <button type="button" className="hover:text-foreground" onClick={() => openGuide("phone")}>
              Add to your phone
            </button>
            <Link to="/contact" className="hover:text-foreground">
              Contact
            </Link>
            <Link to="/privacy" className="hover:text-foreground">
              Privacy
            </Link>
            <span>© {new Date().getFullYear()} Krish</span>
          </span>
        </footer>
      </div>

      <Search open={searchOpen} onOpenChange={setSearchOpen} />
      <Mascot />
    </div>
  )
}
