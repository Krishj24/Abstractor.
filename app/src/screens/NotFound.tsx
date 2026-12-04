import { Link } from "react-router-dom"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"

export default function NotFound() {
  return (
    <Empty className="min-h-[50vh]">
      <EmptyHeader>
        <EmptyTitle>Nothing here.</EmptyTitle>
        <EmptyDescription>That page doesn't exist, or the link is out of date.</EmptyDescription>
      </EmptyHeader>
      <EmptyContent className="flex-row justify-center">
        <Button className="rounded-full" asChild>
          <Link to="/feed">Browse the gallery</Link>
        </Button>
        <Button variant="outline" className="rounded-full" asChild>
          <Link to="/drift">Start drifting</Link>
        </Button>
      </EmptyContent>
    </Empty>
  )
}
