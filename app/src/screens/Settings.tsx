import * as React from "react"
import { Link } from "react-router-dom"
import { toast } from "sonner"
import { useAction, useMutation } from "convex/react"
import { DownloadIcon } from "lucide-react"
import { api } from "../../convex/_generated/api"
import type { Id } from "../../convex/_generated/dataModel"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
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
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { ChatBackupCard } from "@/components/ChatBackupCard"
import { PersonAvatar } from "@/components/gallery-bits"
import { type Viewer, useSession } from "@/components/session"
import { run } from "@/lib/errors"
import { useGuide } from "@/lib/guide"
import { useInstall } from "@/lib/install"

const AVATAR_MAX_BYTES = 2 * 1024 * 1024
const LINKS = [
  { key: "github", label: "GitHub", placeholder: "https://github.com/you" },
  { key: "x", label: "X", placeholder: "https://x.com/you" },
  { key: "site", label: "Site", placeholder: "https://you.dev" },
] as const

type Avatar =
  | { kind: "keep" }
  | { kind: "upload"; storageId: Id<"_storage">; preview: string }
  | { kind: "url"; url: string }
  | { kind: "none" }

function ProfileCard({ me }: { me: Viewer }) {
  const [name, setName] = React.useState(me.name)
  const [handle, setHandle] = React.useState(me.handle)
  const [bio, setBio] = React.useState(me.bio)
  const [links, setLinks] = React.useState({ github: me.links.github ?? "", x: me.links.x ?? "", site: me.links.site ?? "" })
  const [avatar, setAvatar] = React.useState<Avatar>({ kind: "keep" })
  const [avatarUrlDraft, setAvatarUrlDraft] = React.useState("")
  const [uploading, setUploading] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const fileRef = React.useRef<HTMLInputElement>(null)
  const generateUploadUrl = useMutation(api.artifacts.generateUploadUrl)
  const updateMine = useMutation(api.profiles.updateMine)
  const changeHandle = useMutation(api.profiles.changeHandle)

  const shownAvatarUrl =
    avatar.kind === "keep" ? me.avatarUrl : avatar.kind === "upload" ? avatar.preview : avatar.kind === "url" ? avatar.url : null

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (!file.type.startsWith("image/")) return void toast.error("The avatar must be an image.")
    if (file.size > AVATAR_MAX_BYTES) return void toast.error("Keep the avatar image under 2 MB.")
    setUploading(true)
    const storageId = await run(async () => {
      const url = await generateUploadUrl()
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": file.type }, body: file })
      if (!res.ok) throw new Error(`upload failed: ${res.status}`)
      const { storageId } = (await res.json()) as { storageId: Id<"_storage"> }
      return storageId
    })
    setUploading(false)
    if (storageId) setAvatar({ kind: "upload", storageId, preview: URL.createObjectURL(file) })
  }

  const save = async () => {
    setSaving(true)
    const nextHandle = handle.trim().replace(/^@/, "").toLowerCase()
    if (nextHandle !== me.handle) {
      const res = await run(() => changeHandle({ handle: nextHandle }))
      if (!res) return setSaving(false)
      setHandle(res.handle)
    }
    const ok = await run(() =>
      updateMine({
        name,
        bio,
        links: { github: links.github || undefined, x: links.x || undefined, site: links.site || undefined },
        ...(avatar.kind === "upload"
          ? { avatarStorageId: avatar.storageId }
          : avatar.kind === "url"
            ? { avatarUrl: avatar.url }
            : avatar.kind === "none"
              ? { avatarUrl: null }
              : {}),
      }).then(() => true)
    )
    setSaving(false)
    if (!ok) return
    setAvatar({ kind: "keep" })
    toast("Profile saved")
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Profile</CardTitle>
        <CardDescription>What people see on your creator page and next to your reviews.</CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <div className="flex flex-wrap items-center gap-4">
            <PersonAvatar person={{ name: name || me.name, hue: me.hue, avatarUrl: shownAvatarUrl }} className="size-16" />
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => void onFile(e.target.files?.[0])} />
            <Button variant="outline" size="sm" className="rounded-full" disabled={uploading} onClick={() => fileRef.current?.click()}>
              {uploading ? "Uploading…" : "Change avatar"}
            </Button>
            {shownAvatarUrl && (
              <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setAvatar({ kind: "none" })}>
                Remove
              </Button>
            )}
          </div>
          <Field>
            <FieldLabel htmlFor="avatar-url">…or an image link</FieldLabel>
            <Input
              id="avatar-url"
              value={avatarUrlDraft}
              placeholder="https://…/me.png"
              onChange={(e) => {
                setAvatarUrlDraft(e.target.value)
                const url = e.target.value.trim()
                setAvatar(url ? { kind: "url", url } : { kind: "keep" })
              }}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="name">Name</FieldLabel>
            <Input id="name" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="handle">Handle</FieldLabel>
            <Input
              id="handle"
              value={handle}
              maxLength={25}
              autoCapitalize="none"
              spellCheck={false}
              onChange={(e) => setHandle(e.target.value)}
            />
            <FieldDescription>
              Your @username and profile link (/u/{handle.trim().replace(/^@/, "").toLowerCase() || "…"}). Changing it breaks old links to your profile.
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="bio">One-line bio</FieldLabel>
            <Textarea id="bio" value={bio} maxLength={120} onChange={(e) => setBio(e.target.value)} />
          </Field>
          {LINKS.map((l) => (
            <Field key={l.key}>
              <FieldLabel htmlFor={`link-${l.key}`}>{l.label}</FieldLabel>
              <Input
                id={`link-${l.key}`}
                value={links[l.key]}
                placeholder={l.placeholder}
                maxLength={300}
                onChange={(e) => setLinks((s) => ({ ...s, [l.key]: e.target.value }))}
              />
            </Field>
          ))}
        </FieldGroup>
      </CardContent>
      <CardFooter className="justify-end">
        <Button className="rounded-full" disabled={saving || uploading} onClick={save}>
          Save profile
        </Button>
      </CardFooter>
    </Card>
  )
}

function EmailDialog() {
  const [open, setOpen] = React.useState(false)
  const [email, setEmail] = React.useState("")
  const [code, setCode] = React.useState("")
  const [sent, setSent] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const start = useAction(api.account.startEmailChange)
  const confirm = useAction(api.account.confirmEmailChange)

  const reset = (o: boolean) => {
    setOpen(o)
    if (!o) {
      setEmail("")
      setCode("")
      setSent(false)
    }
  }
  const send = async () => {
    setBusy(true)
    const ok = await run(() => start({ newEmail: email }).then(() => true))
    setBusy(false)
    if (!ok) return
    setSent(true)
    toast("Check your new inbox", { description: "Enter the code we sent to finish the change." })
  }
  const finish = async () => {
    setBusy(true)
    const res = await run(() => confirm({ code }))
    setBusy(false)
    if (!res) return
    reset(false)
    toast("Email changed", { description: `You'll sign in with ${res.email} from now on.` })
  }

  return (
    <Dialog open={open} onOpenChange={reset}>
      <DialogTrigger asChild>
        <Button variant="outline" className="rounded-full">
          Change email
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Change email</DialogTitle>
          <DialogDescription>We'll send a confirmation code to the new address. Nothing changes until you enter it.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="new-email">New email</FieldLabel>
            <Input id="new-email" type="email" placeholder="you@elsewhere.dev" value={email} disabled={sent} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          {sent && (
            <Field>
              <FieldLabel htmlFor="email-code">Confirmation code</FieldLabel>
              <Input id="email-code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
              <FieldDescription>
                Didn't get it?{" "}
                <button type="button" className="underline" disabled={busy} onClick={send}>
                  Send again
                </button>
              </FieldDescription>
            </Field>
          )}
        </FieldGroup>
        <DialogFooter>
          {sent ? (
            <Button className="rounded-full" disabled={busy || !code.trim()} onClick={finish}>
              Confirm change
            </Button>
          ) : (
            <Button className="rounded-full" disabled={busy || !email.trim()} onClick={send}>
              Send confirmation
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function PasswordDialog() {
  const [open, setOpen] = React.useState(false)
  const [current, setCurrent] = React.useState("")
  const [next, setNext] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const change = useAction(api.account.changePassword)
  const reset = (o: boolean) => {
    setOpen(o)
    if (!o) {
      setCurrent("")
      setNext("")
    }
  }
  const submit = async () => {
    setBusy(true)
    const ok = await run(() => change({ currentPassword: current, newPassword: next }).then(() => true))
    setBusy(false)
    if (!ok) return
    reset(false)
    toast("Password changed")
  }
  return (
    <Dialog open={open} onOpenChange={reset}>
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
            <Input id="pw-current" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </Field>
          <Field>
            <FieldLabel htmlFor="pw-new">New password</FieldLabel>
            <Input id="pw-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            <FieldDescription>At least 8 characters.</FieldDescription>
          </Field>
        </FieldGroup>
        <DialogFooter>
          <Button className="rounded-full" disabled={busy || !current || !next} onClick={submit}>
            Update password
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

/** Offer to install Abstractor as an app. Hidden when already installed or not installable here. */
function InstallCard() {
  const { canPrompt, install, standalone } = useInstall()
  const openGuide = useGuide()
  if (standalone) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle>Install the app</CardTitle>
        <CardDescription>
          Open Abstractor from your home screen or desktop, in its own window, on iPhone, iPad or Android.
        </CardDescription>
      </CardHeader>
      <CardFooter className="gap-2">
        {canPrompt && (
          <Button className="rounded-full" onClick={() => void install()}>
            <DownloadIcon /> Install Abstractor
          </Button>
        )}
        <Button variant={canPrompt ? "outline" : "default"} className="rounded-full" onClick={() => openGuide("phone")}>
          Step-by-step guide
        </Button>
      </CardFooter>
    </Card>
  )
}

export default function Settings() {
  const { viewer: me, isLoading, signIn } = useSession()

  if (!me && !isLoading) {
    return (
      <Empty className="min-h-[50vh]">
        <EmptyHeader>
          <EmptyTitle>Your account lives here.</EmptyTitle>
          <EmptyDescription>Sign in to edit your profile and credentials.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent className="flex-row justify-center">
          <Button className="rounded-full" onClick={signIn}>
            Sign in
          </Button>
          <Button variant="outline" className="rounded-full" asChild>
            <Link to="/feed">Browse the gallery</Link>
          </Button>
        </EmptyContent>
      </Empty>
    )
  }
  if (!me) {
    return (
      <div className="mx-auto max-w-2xl space-y-8">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-96 rounded-xl" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <div className="space-y-2">
        <p className="font-mono text-xs tracking-widest text-muted-foreground uppercase">Settings</p>
        <h1 className="text-3xl font-semibold tracking-tight">Your account</h1>
      </div>

      {me.status === "banned" && (
        <Alert variant="destructive">
          <AlertTitle>Your account has been suspended.</AlertTitle>
          <AlertDescription>You can still browse, but you can't post, review, report, save or change your account.</AlertDescription>
        </Alert>
      )}

      <ProfileCard key={me._id} me={me} />

      <Card>
        <CardHeader>
          <CardTitle>Credentials</CardTitle>
          <CardDescription>Our sign-in provider handles this. We never store it.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Email</p>
              <p className="font-mono text-xs text-muted-foreground">{me.email ?? "—"}</p>
            </div>
            <EmailDialog />
          </div>
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium">Password</p>
              <p className="font-mono text-xs text-muted-foreground">Only if you sign in with a password</p>
            </div>
            <PasswordDialog />
          </div>
        </CardContent>
      </Card>

      <ChatBackupCard />

      <InstallCard />
    </div>
  )
}
