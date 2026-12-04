import * as React from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { PersonAvatar } from "@/components/gallery-bits"
import { CURRENT_USER_HANDLE, personByHandle } from "@/mock-data"

export default function Settings() {
  const me = personByHandle(CURRENT_USER_HANDLE)!
  const [emailOpen, setEmailOpen] = React.useState(false)
  const [pwOpen, setPwOpen] = React.useState(false)

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="space-y-2">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Settings</p>
        <h1 className="text-3xl font-semibold tracking-tight">Your account</h1>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>What people see on your creator page and next to your reviews.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="flex items-center gap-4">
              <PersonAvatar person={me} className="size-16" />
              <Button variant="outline" size="sm" className="rounded-full">
                Change avatar
              </Button>
            </div>
            <Field>
              <FieldLabel htmlFor="name">Name</FieldLabel>
              <Input id="name" defaultValue={me.name} />
            </Field>
            <Field>
              <FieldLabel htmlFor="handle">Handle</FieldLabel>
              <Input id="handle" defaultValue={me.handle} disabled />
              <FieldDescription>Handles can't change — links to your profile would break.</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="bio">One-line bio</FieldLabel>
              <Textarea id="bio" defaultValue={me.bio} maxLength={120} />
            </Field>
            {me.links.map((l) => (
              <Field key={l.label}>
                <FieldLabel htmlFor={`link-${l.label}`}>{l.label}</FieldLabel>
                <Input id={`link-${l.label}`} defaultValue={l.url} />
              </Field>
            ))}
          </FieldGroup>
        </CardContent>
        <CardFooter className="justify-end">
          <Button className="rounded-full" onClick={() => toast("Profile saved")}>
            Save profile
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Credentials</CardTitle>
          <CardDescription>Handled by the sign-in provider, never stored by Abstractor.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Email</p>
              <p className="font-mono text-xs text-muted-foreground">kj@studio.dev</p>
            </div>
            <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="rounded-full">
                  Change email
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                  <DialogTitle>Change email</DialogTitle>
                  <DialogDescription>We'll send a confirmation link to the new address. Nothing changes until you click it.</DialogDescription>
                </DialogHeader>
                <Field>
                  <FieldLabel htmlFor="new-email">New email</FieldLabel>
                  <Input id="new-email" type="email" placeholder="you@elsewhere.dev" />
                </Field>
                <DialogFooter>
                  <Button
                    className="rounded-full"
                    onClick={() => {
                      setEmailOpen(false)
                      toast("Check your new inbox", { description: "Confirm the link to finish the change." })
                    }}
                  >
                    Send confirmation
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Password</p>
              <p className="font-mono text-xs text-muted-foreground">Last changed 3 months ago</p>
            </div>
            <Dialog open={pwOpen} onOpenChange={setPwOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" className="rounded-full">
                  Change password
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-sm">
                <DialogHeader>
                  <DialogTitle>Change password</DialogTitle>
                  <DialogDescription>You'll need your current password.</DialogDescription>
                </DialogHeader>
                <FieldGroup>
                  <Field>
                    <FieldLabel htmlFor="pw-current">Current password</FieldLabel>
                    <Input id="pw-current" type="password" />
                  </Field>
                  <Field>
                    <FieldLabel htmlFor="pw-new">New password</FieldLabel>
                    <Input id="pw-new" type="password" />
                  </Field>
                </FieldGroup>
                <DialogFooter>
                  <Button
                    className="rounded-full"
                    onClick={() => {
                      setPwOpen(false)
                      toast("Password changed")
                    }}
                  >
                    Update password
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
