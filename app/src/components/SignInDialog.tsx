import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Separator } from "@/components/ui/separator"

/** Shown to signed-out visitors when they try to post, review or report. */
export function SignInDialog({
  open,
  onOpenChange,
  reason,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  reason: string
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Sign in to {reason}</DialogTitle>
          <DialogDescription>
            Browsing is free and open. Posting, reviewing and reporting need an account. Your taste so far comes with you.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <Button variant="outline" className="w-full rounded-full" onClick={() => onOpenChange(false)}>
            Continue with GitHub
          </Button>
          <Button variant="outline" className="w-full rounded-full" onClick={() => onOpenChange(false)}>
            Continue with Google
          </Button>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <Separator className="flex-1" /> or <Separator className="flex-1" />
          </div>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="signin-email">Email</FieldLabel>
              <Input id="signin-email" type="email" placeholder="you@studio.dev" />
            </Field>
          </FieldGroup>
        </div>
        <DialogFooter>
          <Button className="w-full rounded-full" onClick={() => onOpenChange(false)}>
            Send me a sign-in link
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
