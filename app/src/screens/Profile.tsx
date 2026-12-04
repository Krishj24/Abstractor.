import { Link, useParams } from "react-router-dom"
import { ExternalLinkIcon, PlusIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { ArtifactCard, Masonry, PersonAvatar, SectionHeading } from "@/components/gallery-bits"
import { useSession } from "@/components/session"
import { creatorRanks, relativeDate } from "@/lib/gallery"
import { artifacts, categoryName, personByHandle } from "@/mock-data"

export default function Profile() {
  const { handle = "" } = useParams()
  const { me } = useSession()
  const person = personByHandle(handle)

  if (!person) {
    return (
      <Empty className="min-h-[60vh] border">
        <EmptyHeader>
          <EmptyTitle>No one here by that name.</EmptyTitle>
        </EmptyHeader>
      </Empty>
    )
  }

  const isMe = me === person.handle
  const mine = artifacts.filter((a) => a.creator === person.handle && (a.status === "live" || isMe))
  const { overall, best } = creatorRanks(person.handle)

  return (
    <div className="mx-auto max-w-[1400px] space-y-12">
      <section className="flex flex-wrap items-end justify-between gap-8">
        <div className="flex items-center gap-6">
          <PersonAvatar person={person} className="size-24 text-xl" />
          <div className="space-y-2">
            <h1 className="text-3xl font-semibold tracking-tight md:text-4xl">{person.name}</h1>
            <p className="font-mono text-xs text-muted-foreground">
              @{person.handle} · joined {relativeDate(person.joined)}
            </p>
            <p className="max-w-md text-muted-foreground">{person.bio}</p>
            <div className="flex flex-wrap gap-2 pt-1">
              {person.links.map((l) => (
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

        <div className="flex gap-10">
          <div>
            <p className="font-mono text-[0.7rem] tracking-widest text-muted-foreground uppercase">Creators · this week</p>
            <p className="text-6xl font-semibold tracking-tight tabular-nums">{overall ? `#${overall}` : "—"}</p>
            <p className="font-mono text-xs text-muted-foreground">overall</p>
          </div>
          {best && (
            <div>
              <p className="font-mono text-[0.7rem] tracking-widest text-muted-foreground uppercase">Strongest in</p>
              <p className="text-6xl font-semibold tracking-tight text-glow tabular-nums">#{best.rank}</p>
              <p className="font-mono text-xs text-muted-foreground">{categoryName(best.category)}</p>
            </div>
          )}
        </div>
      </section>

      <section className="space-y-6">
        <SectionHeading index="01" title={`${mine.length} artifact${mine.length === 1 ? "" : "s"}`}>
          {isMe && (
            <Button className="rounded-full" asChild>
              <Link to="/submit">
                <PlusIcon /> Post another
              </Link>
            </Button>
          )}
        </SectionHeading>
        {mine.length === 0 ? (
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
              <ArtifactCard key={a.id} artifact={a} />
            ))}
          </Masonry>
        )}
      </section>
    </div>
  )
}
