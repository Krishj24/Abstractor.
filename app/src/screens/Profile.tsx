import * as React from "react"
import { Link, useParams } from "react-router-dom"
import { ExternalLinkIcon, PlusIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ArtifactCard, FoundingBadge, Masonry, PersonAvatar, SectionHeading } from "@/components/gallery-bits"
import { Skeleton } from "@/components/ui/skeleton"
import { FollowButton } from "@/components/FollowButton"
import { ShareButton } from "@/components/ShareButton"
import { ShareCardButton } from "@/components/ShareCard"
import { creatorCardInput } from "@/lib/share-card-inputs"
import { FollowListDialog, type FollowTab } from "@/components/FollowListDialog"
import { useSession } from "@/components/session"
import { relativeDate } from "@/lib/gallery"
import { useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"
import { usePageMeta } from "@/lib/page-meta"

const LINK_LABELS = [
  ["github", "GitHub"],
  ["x", "X"],
  ["site", "Site"],
] as const

export default function Profile() {
  const { handle = "" } = useParams()
  const { me } = useSession()
  const person = useQuery(api.profiles.getByHandle, { handle })
  const mine = useQuery(api.artifacts.listByCreator, { handle })
  const ranks = useQuery(api.boards.creatorRank, { handle })
  const social = useQuery(api.follows.status, { handle })
  const [listTab, setListTab] = React.useState<FollowTab | null>(null)
  usePageMeta(
    person
      ? {
          title: `${person.name} (@${person.handle})`,
          description: person.bio || `Things ${person.name} built, on Abstrctor.`,
          path: `/u/${encodeURIComponent(person.handle)}`,
        }
      : { title: person === null ? "Profile not found" : undefined, noindex: person === null }
  )

  if (person === undefined) {
    return (
      <div className="mx-auto max-w-[1400px] space-y-12">
        <div className="flex items-center gap-6">
          <Skeleton className="size-24 rounded-full" />
          <div className="space-y-2">
            <Skeleton className="h-9 w-56" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      </div>
    )
  }

  if (person === null) {
    return (
      <Empty className="min-h-[60vh] border">
        <EmptyHeader>
          <EmptyTitle>No one here by that name.</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }

  const isMe = me === person.handle
  const links = LINK_LABELS.flatMap(([key, label]) => (person.links[key] ? [{ label, url: person.links[key] }] : []))
  // Creators-board rank (this week); nothing shows while unranked.
  const overall = ranks?.overall ?? null
  const best = ranks?.best ?? null

  return (
    <div className="mx-auto max-w-[1400px] space-y-12">
      <section className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex items-center gap-6">
          <PersonAvatar person={person} className="size-24 text-xl" />
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{person.name}</h1>
            {person.founding && person.status === "active" && <FoundingBadge />}
            <p className="font-mono text-xs text-muted-foreground">
              @{person.handle} · joined {relativeDate(person.joinedAt)}
            </p>
            <p className="max-w-md text-muted-foreground">{person.bio}</p>
            {social && (
              <p className="flex gap-3 font-mono text-xs text-muted-foreground">
                <button type="button" className="hover:text-foreground hover:underline" onClick={() => setListTab("followers")}>
                  <span className="font-semibold text-foreground">{social.followers}</span> follower{social.followers === 1 ? "" : "s"}
                </button>
                <span aria-hidden>·</span>
                <button type="button" className="hover:text-foreground hover:underline" onClick={() => setListTab("following")}>
                  <span className="font-semibold text-foreground">{social.followingCount}</span> following
                </button>
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              {!isMe && person.status === "active" && <FollowButton handle={person.handle} name={person.name} />}
              {person.status === "active" && (
                <ShareButton
                  path={`/u/${person.handle}`}
                  title={`${person.name} on Abstrctor`}
                  text={
                    isMe
                      ? overall
                        ? `I'm #${overall} on the Abstrctor creators chart. Here's what I've built:`
                        : "Here's what I've built, on Abstrctor:"
                      : `${person.name} builds fun things. See them on Abstrctor:`
                  }
                />
              )}
              {person.status === "active" && (
                <ShareCardButton
                  input={() =>
                    creatorCardInput(
                      person,
                      (mine ?? []).filter((x) => x.status === "live"),
                      ranks,
                      social?.followers
                    )
                  }
                  path={`/u/${person.handle}`}
                  filename={`abstrctor-${person.handle}`}
                  label={isMe ? "Share my card" : "Card"}
                />
              )}
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              {links.map((l) => (
                <Button key={l.label} variant="outline" size="sm" className="rounded-full" asChild>
                  <a href={l.url} target="_blank" rel="noreferrer">
                    {l.label} <ExternalLinkIcon />
                  </a>
                </Button>
              ))}
              {person.status === "banned" && <Badge variant="destructive">Banned</Badge>}
            </div>
          </div>
        </div>

        {(overall !== null || best !== null) && (
          <div className="flex gap-10">
            {overall !== null && (
              <div>
                <p className="font-mono text-[0.7rem] tracking-widest text-muted-foreground uppercase">Creators · this week</p>
                <p className="text-6xl font-semibold tracking-tight tabular-nums">#{overall}</p>
                <p className="font-mono text-xs text-muted-foreground">overall</p>
              </div>
            )}
            {best !== null && (
              <div>
                <p className="font-mono text-[0.7rem] tracking-widest text-muted-foreground uppercase">Strongest in</p>
                <p className="text-6xl font-semibold tracking-tight tabular-nums">#{best.rank}</p>
                <p className="font-mono text-xs text-muted-foreground">{best.categoryName}</p>
              </div>
            )}
          </div>
        )}
      </section>

      <FollowListDialog
        handle={person.handle}
        name={person.name}
        tab={listTab}
        onTabChange={setListTab}
        onClose={() => setListTab(null)}
      />

      <section className="space-y-6">
        <SectionHeading
          index="01"
          title={mine === undefined ? "Artifacts" : `${mine.length} artifact${mine.length === 1 ? "" : "s"}`}
        >
          {isMe && (
            <Button className="rounded-full" asChild>
              <Link to="/submit">
                <PlusIcon /> Post another
              </Link>
            </Button>
          )}
        </SectionHeading>
        {mine === undefined ? (
          <Masonry>
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="aspect-[4/5] rounded-3xl" />
            ))}
          </Masonry>
        ) : mine.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyTitle>Nothing on the wall yet.</EmptyTitle>
              <EmptyDescription>
                {isMe ? "Post your first artifact and it goes live straight away." : `${person.name} hasn't posted anything.`}
              </EmptyDescription>
            </EmptyHeader>
            {isMe && (
              <EmptyContent>
                <Button className="rounded-full" asChild>
                  <Link to="/submit">Post an artifact</Link>
                </Button>
              </EmptyContent>
            )}
          </Empty>
        ) : (
          <Masonry>
            {mine.map((a) => (
              <ArtifactCard key={a._id} artifact={a} />
            ))}
          </Masonry>
        )}
      </section>
    </div>
  )
}
