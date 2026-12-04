import { Link } from "react-router-dom"
import { ArrowUpRightIcon } from "lucide-react"
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"

// Prototype map: every screen, one click away.

const groups: { title: string; screens: { to: string; name: string; note: string }[] }[] = [
  {
    title: "Wander",
    screens: [
      { to: "/", name: "Landing", note: "The front door — an arc of covers slowly turning around the name." },
      { to: "/feed", name: "Gallery feed", note: "The heart of the app. Taste-shaped masonry; toggle 'Show why'." },
      { to: "/feed/newcomer", name: "Gallery — newcomer", note: "Even, shuffled mix before the feed knows you." },
      { to: "/drift", name: "Drift", note: "Full-screen slider. Arrow keys work. Category filter top right." },
      { to: "/drift?from=geocmx", name: "Drift from GeoCmx", note: "Starts close to Finance, then drifts outward." },
    ],
  },
  {
    title: "Artifacts & people",
    screens: [
      { to: "/a/geocmx", name: "Artifact — GeoCmx (yours)", note: "Its site blocks embedding, so it opens in a new tab. Owner sees Edit / Delete." },
      { to: "/a/rent-or-buy", name: "Artifact — blocks embedding", note: "Falls back to a big 'Open ↗'." },
      { to: "/a/meeting-cost", name: "Artifact — under 3 reviews", note: "Average rating hidden until 3 reviews." },
      { to: "/a/airdrop-claimer", name: "Artifact — hidden", note: "Auto-hidden after 5 reports." },
      { to: "/u/kj", name: "Creator profile — you", note: "Rank overall and in your strongest category." },
      { to: "/u/miraok", name: "Creator profile — someone else", note: "No follow button, by design." },
      { to: "/submit", name: "Post an artifact", note: "Link check, one category, goes live on save." },
      { to: "/a/geocmx/edit", name: "Edit an artifact", note: "Same form, prefilled." },
    ],
  },
  {
    title: "Your folders",
    screens: [
      { to: "/folders", name: "My folders", note: "Your saves, sorted into colourful folders. Private to you." },
      { to: "/folders/work-hacks", name: "Inside a folder", note: "Masonry of what you saved, colour picker, delete." },
      { to: "/folders/saved", name: "The default “Saved” folder", note: "Where saves land if you don't pick one. Can't be deleted." },
      { to: "/folders/gift-ideas", name: "Empty folder", note: "Nudges you back out to drift." },
    ],
  },
  {
    title: "Charts",
    screens: [
      { to: "/boards", name: "Leaderboards", note: "Rising · Weekly · Monthly · Creators, overall or per category." },
      { to: "/boards/long", name: "Leaderboards — full chart", note: "The long-list state: every entry." },
      { to: "/boards/quiet", name: "Leaderboards — too quiet", note: "Rising in Office tools: fewer than 3 entries." },
    ],
  },
  {
    title: "Account & owner",
    screens: [
      { to: "/settings", name: "Settings", note: "Profile and credentials." },
      { to: "/admin", name: "Admin", note: "Reports queue, hidden artifacts, categories, people." },
      { to: "/feed/empty", name: "Empty gallery", note: "Day zero, before anything is posted." },
    ],
  },
]

export default function Index() {
  return (
    <div className="mx-auto max-w-5xl space-y-12 px-6 py-16">
      <div className="space-y-3">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Abstractor · prototype</p>
        <h1 className="text-4xl font-semibold tracking-tight">Every screen, one click away.</h1>
        <p className="max-w-xl text-muted-foreground">
          Mock data, no backend. Use the "view as" pill in the bottom-left corner to see the app signed out, and the sun/moon button (or D) for dark mode — posting,
          reviewing and reporting will then ask you to sign in.
        </p>
      </div>
      {groups.map((g, gi) => (
        <section key={g.title} className="space-y-4">
          <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">
            {String(gi + 1).padStart(2, "0")} · {g.title}
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            {g.screens.map((s) => (
              <Link key={s.to} to={s.to} className="group">
                <Card className="h-full transition-colors group-hover:bg-accent">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      {s.name}
                      <ArrowUpRightIcon className="size-4 text-muted-foreground transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                    </CardTitle>
                    <CardDescription>{s.note}</CardDescription>
                  </CardHeader>
                </Card>
              </Link>
            ))}
          </div>
          {gi < groups.length - 1 && <Separator className="mt-8" />}
        </section>
      ))}
    </div>
  )
}
