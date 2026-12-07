import * as React from "react"
import { Button } from "@/components/ui/button"
import { errorMessage, toastError } from "@/lib/errors"

/** Catches render errors (including failed Convex queries) and shows a friendly fallback + toast. */
export class ErrorBoundary extends React.Component<
  { children: React.ReactNode; resetKey?: string },
  { error: unknown | null }
> {
  state = { error: null as unknown | null }

  static getDerivedStateFromError(error: unknown) {
    return { error }
  }

  componentDidCatch(error: unknown) {
    console.error("[ErrorBoundary]", error)
    toastError(error)
  }

  componentDidUpdate(prev: { resetKey?: string }) {
    // Navigating elsewhere clears the error.
    if (this.state.error !== null && prev.resetKey !== this.props.resetKey)
      this.setState({ error: null })
  }

  render() {
    if (this.state.error === null) return this.props.children
    return (
      <div className="on-room flex min-h-[60svh] flex-col items-center justify-center gap-4 p-8 text-center">
        <p className="text-2xl font-semibold tracking-tight">
          That didn't load.
        </p>
        <p className="max-w-sm text-sm text-muted-foreground">
          {errorMessage(this.state.error)}
        </p>
        {this.state.error instanceof Error && (<p className="max-w-lg font-mono text-[0.7rem] break-words text-muted-foreground/70">{this.state.error.message.slice(0, 300)}</p>)}
        <div className="flex gap-2">
          <Button
            variant="outline"
            className="rounded-full"
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </Button>
          <Button
            className="rounded-full"
            onClick={() => (window.location.href = "/feed")}
          >
            Back to the gallery
          </Button>
        </div>
      </div>
    )
  }
}
