import { Link, useNavigate } from "react-router-dom"
import { useQuery } from "convex/react"
import { ExternalLinkIcon, MailIcon, MessageCircleIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { PersonAvatar } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { api } from "../../convex/_generated/api"

// How to reach the person who runs Abstractor. Public, because "I want to talk to someone"
// shouldn't need an account. Two doors: a private message in the app (no setup, needs a
// sign-in), and an email address if the owner has chosen to publish one (VITE_CONTACT_EMAIL).

const LINK_LABELS = [
  ["github", "GitHub"],
  ["x", "X"],
  ["site", "Site"],
] as const

// What people usually write about. Each one pre-fills the subject, so the owner can tell at a glance.
const TOPICS = [
  { label: "Feedback", subject: "Feedback on Abstractor" },
  { label: "Collaborate", subject: "Let's work together" },
  { label: "Get featured", subject: "Featuring my artifact on Abstractor" },
  { label: "Something's broken", subject: "Something's broken on Abstractor" },
  { label: "Just saying hi", subject: "Hello from a visitor" },
]

const CONTACT_EMAIL = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || ""

export default function Contact() {
  const owner = useQuery(api.profiles.owner)
  const { viewer, requireSignIn } = useSession()
  const navigate = useNavigate()
  const isOwner = !!owner && viewer?.handle === owner.handle
  const links = owner ? LINK_LABELS.flatMap(([key, label]) => (owner.links[key] ? [{ label, url: owner.links[key]! }] : [])) : []

  const mailto = (subject: string) =>
    `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`

  return (
    <div className="mx-auto max-w-2xl space-y-8 py-6">
      <div className="space-y-3">
        <p className="font-mono text-xs tracking-widest text-glow uppercase">Say hello</p>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Talk to the person behind this.</h1>
        <p className="leading-relaxed text-muted-foreground">
          Abstractor is run by one person, no team. If you want to talk about the gallery, an artifact, a
          collaboration, or something that's broken, you can reach me directly.
        </p>
      </div>

      {owner === undefined ? (
        <Skeleton className="h-28 w-full rounded-2xl" />
      ) : owner ? (
        <Card>
          <CardContent className="flex flex-wrap items-center gap-5">
            <PersonAvatar person={owner} className="size-16 text-lg" />
            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-lg font-semibold">{owner.name}</p>
              <p className="font-mono text-xs text-muted-foreground">@{owner.handle} · owner</p>
              {owner.bio && <p className="pt-1 text-sm leading-relaxed text-muted-foreground">{owner.bio}</p>}
            </div>
            {links.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {links.map((l) => (
                  <Button key={l.label} variant="outline" size="sm" className="rounded-full" asChild>
                    <a href={l.url} target="_blank" rel="noreferrer">
                      {l.label} <ExternalLinkIcon />
                    </a>
                  </Button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}

      {owner && !isOwner && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessageCircleIcon className="size-4" /> Message me here
            </CardTitle>
            <CardDescription>
              A private chat inside Abstractor. You'll need to be signed in so I know who I'm talking to.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="rounded-full"
              onClick={() => requireSignIn("message the owner", () => navigate(`/messages/${owner.handle}`))}
            >
              <MessageCircleIcon /> Start a chat
            </Button>
          </CardContent>
        </Card>
      )}

      {CONTACT_EMAIL && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MailIcon className="size-4" /> Prefer email?
            </CardTitle>
            <CardDescription>Pick what it's about and your mail app opens with the subject filled in.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            {TOPICS.map((t) => (
              <Button key={t.label} variant="outline" size="sm" className="rounded-full" asChild>
                <a href={mailto(t.subject)}>{t.label}</a>
              </Button>
            ))}
          </CardContent>
        </Card>
      )}

      <p className="text-sm leading-relaxed text-muted-foreground">
        One person, so replies can take a few days. If an artifact is spam, stolen or harmful, use the Report
        button on its page instead — that goes straight to my moderation queue.{" "}
        <Link to="/feed" className="underline underline-offset-4">
          Back to the gallery
        </Link>
      </p>
    </div>
  )
}
