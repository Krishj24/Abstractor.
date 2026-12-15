import * as React from "react"
import { Link } from "react-router-dom"
import { usePageMeta } from "@/lib/page-meta"

// Plain-words privacy page. Public, and linked from the front door (Google's sign-in screen
// asks for it). It describes what the code does: update it when what we store changes.

const UPDATED = "14 December 2026"

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-xl font-bold tracking-tight">{title}</h2>
      <div className="space-y-2 leading-relaxed text-muted-foreground">{children}</div>
    </section>
  )
}

const list = "list-disc space-y-1 pl-5"

export default function Privacy() {
  usePageMeta({ title: "Privacy", description: "What Abstrctor collects, why, and how to remove it.", path: "/privacy" })
  return (
    <div className="mx-auto max-w-2xl space-y-8 py-6">
      <div className="space-y-3">
        <p className="font-mono text-xs tracking-widest text-glow uppercase">Privacy</p>
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">What we keep, and why.</h1>
        <p className="leading-relaxed text-muted-foreground">
          Abstrctor is a gallery run by Krish. This page says what it stores about you. Last
          updated {UPDATED}.
        </p>
      </div>

      <Section title="When you join">
        <p>
          You sign in through WorkOS, which handles sign-in for us. If you use Google, GitHub or
          another account to sign in, we receive your name, email address and profile picture from
          it, and nothing else from that account is stored. Passwords are held by WorkOS, not in our
          database.
        </p>
        <p>
          We also note where you first came from, such as the site or share link that brought you
          here.
        </p>
      </Section>

      <Section title="What you do here">
        <ul className={list}>
          <li>Your profile: name, handle, picture, bio, links and colour moods.</li>
          <li>What you post, review, save, report and who you follow.</li>
          <li>Notes you leave for us on the contact page.</li>
          <li>
            Which artifacts you open, on which days and for how long. This ranks the boards and
            picks what to show you next.
          </li>
        </ul>
      </Section>

      <Section title="Who can see it">
        <p>
          Your profile, posts and reviews are there for others to see. Other members can also see
          who you follow and who follows you. Your folders, saves and notes to us are not shown to
          other members. Whoever runs the gallery can see account details, notes and reports.
        </p>
        <p>
          Chat messages are encrypted in your browser before they're sent, so we can't read what you
          write. We can see who messaged whom and when, and if you share an artifact in a chat,
          which one.
        </p>
      </Section>

      <Section title="In your browser">
        <p>
          We keep things like your sign-in, theme, colours and chat keys in your browser's own
          storage. There are no advertising or third-party analytics trackers.
        </p>
      </Section>

      <Section title="Other services">
        <p>
          WorkOS runs sign-in, Convex stores the data and uploaded files, and Vercel serves the
          site. Like most hosts, they may log technical details such as IP addresses.
        </p>
        <p>
          Artifacts are other people's websites. Opening one, inside Abstrctor or in a new tab,
          connects you to that site, and its own privacy rules apply.
        </p>
      </Section>

      <Section title="Your choices">
        <p>
          You can change your profile and email in Settings. To get a copy of your data, or to have
          your account and data deleted,{" "}
          <Link to="/contact" className="text-foreground underline underline-offset-4">
            contact us
          </Link>
          . We don't sell your data.
        </p>
      </Section>
    </div>
  )
}
