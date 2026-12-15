import * as React from "react"
import { Link, useNavigate } from "react-router-dom"
import { toast } from "sonner"
import { useMutation, useQuery } from "convex/react"
import { ExternalLinkIcon, LockIcon, MailIcon, MessageCircleIcon, NotebookPenIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { PersonAvatar } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { run } from "@/lib/errors"
import { cn } from "@/lib/utils"
import { api } from "../../convex/_generated/api"
import { usePageMeta } from "@/lib/page-meta"

// How to reach the person who runs Abstrctor. Public, because "I want to talk to someone"
// shouldn't need an account. Two doors: a private message in the app (no setup, needs a
// sign-in), and an email address if the owner has chosen to publish one (VITE_CONTACT_EMAIL).

const LINK_LABELS = [
  ["github", "GitHub"],
  ["x", "X"],
  ["site", "Site"],
] as const

// What people usually write about. Each one pre-fills the subject, so the owner can tell at a glance.
const TOPICS = [
  { label: "Feedback", subject: "Feedback on Abstrctor" },
  { label: "Collaborate", subject: "Let's work together" },
  { label: "Get featured", subject: "Featuring my artifact on Abstrctor" },
  { label: "Something's broken", subject: "Something's broken on Abstrctor" },
  { label: "Just saying hi", subject: "Hi Abstrctor" },
]

// What a private note is about. The owner sees it as a label in Admin.
const NOTE_TOPICS = [
  { value: "feedback", label: "Feedback" },
  { value: "idea", label: "An idea" },
  { value: "broken", label: "Something's broken" },
  { value: "hello", label: "Just saying hi" },
] as const
type NoteTopic = (typeof NOTE_TOPICS)[number]["value"]
const NOTE_MAX = 2000

/** A note only the owner can read: for anyone who'd rather not start a conversation. */
function LeaveANote() {
  const { viewer, requireSignIn } = useSession()
  const submit = useMutation(api.feedback.submit)
  const [topic, setTopic] = React.useState<NoteTopic>("feedback")
  const [message, setMessage] = React.useState("")
  const [sending, setSending] = React.useState(false)
  const [sent, setSent] = React.useState(false)

  const send = async () => {
    setSending(true)
    const ok = await run(() => submit({ topic, message }).then(() => true))
    setSending(false)
    if (ok) {
      setMessage("")
      setSent(true)
      toast("Note sent. Only we can see it.")
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <NotebookPenIcon className="size-4" /> Rather leave a note?
        </CardTitle>
        <CardDescription className="flex items-start gap-1.5">
          <LockIcon className="mt-0.5 size-3.5 shrink-0" />
          <span>
            No need to start a conversation. Only we can read this: it isn't shown to anyone else, and
            it doesn't appear anywhere on the site. It does come with your name, so we know it's from you.
          </span>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {sent ? (
          <div className="space-y-3">
            <p className="text-sm">Thanks, we've got it. We read every one.</p>
            <Button variant="outline" size="sm" className="rounded-full" onClick={() => setSent(false)}>
              Leave another
            </Button>
          </div>
        ) : !viewer ? (
          <Button className="rounded-full" onClick={() => requireSignIn("leave a note")}>
            Sign in to leave a note
          </Button>
        ) : (
          <>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="What is it about?">
              {NOTE_TOPICS.map((t) => (
                <Button
                  key={t.value}
                  type="button"
                  role="radio"
                  aria-checked={topic === t.value}
                  variant={topic === t.value ? "default" : "outline"}
                  size="sm"
                  className="rounded-full"
                  onClick={() => setTopic(t.value)}
                >
                  {t.label}
                </Button>
              ))}
            </div>
            <Textarea
              value={message}
              maxLength={NOTE_MAX}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="What's on your mind?"
              aria-label="Your note"
              className="min-h-28"
            />
            <div className="flex items-center justify-between gap-3">
              <span className={cn("font-mono text-xs text-muted-foreground", message.length > NOTE_MAX - 100 && "text-foreground")}>
                {NOTE_MAX - message.length} left
              </span>
              <Button className="rounded-full" disabled={!message.trim() || sending} onClick={() => void send()}>
                {sending ? "Sending…" : "Send note"}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

const CONTACT_EMAIL = (import.meta.env.VITE_CONTACT_EMAIL as string | undefined)?.trim() || ""

export default function Contact() {
  usePageMeta({ title: "Contact", description: "Get in touch with the Abstrctor team or leave a note.", path: "/contact" })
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
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Talk to us.</h1>
        <p className="leading-relaxed text-muted-foreground">
          Got something to say about the gallery, an artifact, a collaboration, or something that's broken?
          You can reach us directly.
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
              <p className="font-mono text-xs text-muted-foreground">@{owner.handle} · Abstrctor</p>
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
              <MessageCircleIcon className="size-4" /> Message us here
            </CardTitle>
            <CardDescription>
              A private chat inside Abstrctor. You'll need to be signed in so we know it's you.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              className="rounded-full"
              onClick={() => requireSignIn("message us", () => navigate(`/messages/${owner.handle}`))}
            >
              <MessageCircleIcon /> Start a chat
            </Button>
          </CardContent>
        </Card>
      )}

      <LeaveANote />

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
        We can take a few days to reply. If an artifact is spam, stolen or harmful, use the Report
        button on its page instead — that comes straight to us.{" "}
        <Link to="/feed" className="underline underline-offset-4">
          Back to the gallery
        </Link>
      </p>
    </div>
  )
}
