import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"

/** Shown to signed-out visitors when they try to post, save, review or report. Hands off to AuthKit. */
export function SignInDialog({
  open,
  onOpenChange,
  reason,
  onSignIn,
  onSignUp,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  reason: string
  onSignIn: () => void
  onSignUp: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Sign in to {reason}</DialogTitle>
          <DialogDescription>
            Browsing is free and open. Posting, reviewing and reporting need an
            account. Your taste so far comes with you.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Button
            variant="outline"
            className="w-full rounded-full"
            onClick={onSignIn}
          >
            Log in
          </Button>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <Separator className="flex-1" /> new here?{" "}
            <Separator className="flex-1" />
          </div>
        </div>
        <DialogFooter>
          <Button className="w-full rounded-full" onClick={onSignUp}>
            Create an account
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
