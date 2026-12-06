import * as React from "react"
import { Link } from "react-router-dom"
import { CheckIcon, DownloadIcon, EllipsisVerticalIcon, PlusSquareIcon, ShareIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useInstall } from "@/lib/install"

// How to keep Abstractor on a phone's home screen. Public: it's useful before signing in, and
// it's what the Settings card and the footer point at.

type Device = "ios" | "android"

function Steps({ children }: { children: React.ReactNode }) {
  return <ol className="space-y-4">{children}</ol>
}

function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-4">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary font-mono text-xs font-semibold text-primary-foreground">
        {n}
      </span>
      <p className="pt-0.5 leading-relaxed [&_svg]:mx-0.5 [&_svg]:inline [&_svg]:size-4 [&_svg]:align-[-2px]">
        {children}
      </p>
    </li>
  )
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-6 text-sm leading-relaxed text-muted-foreground">{children}</p>
}

export default function Install() {
  const { canPrompt, install, standalone, ios, android } = useInstall()
  // Start on the tab that matches this device (iPhone/iPad, else Android on Android; iOS otherwise).
  const [device, setDevice] = React.useState<Device>(android && !ios ? "android" : "ios")

  return (
    <div className="mx-auto max-w-2xl space-y-8 py-6">
      <div className="space-y-3">
        <h1 className="text-3xl font-bold tracking-tight md:text-4xl">Keep Abstractor on your phone</h1>
        <p className="leading-relaxed text-muted-foreground">
          Abstractor works as a web app: no app store, no download. Add it to your home screen and it opens in its
          own full-screen window, with its own icon, like any other app.
        </p>
      </div>

      {standalone && (
        <Card>
          <CardContent className="flex items-center gap-3">
            <CheckIcon className="size-5 shrink-0" />
            <p>You’re already using Abstractor as an app on this device.</p>
          </CardContent>
        </Card>
      )}

      {canPrompt && !standalone && (
        <Card>
          <CardHeader>
            <CardTitle>This browser can install it for you</CardTitle>
            <CardDescription>One tap, no menus.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="rounded-full" onClick={() => void install()}>
              <DownloadIcon /> Install Abstractor
            </Button>
          </CardContent>
        </Card>
      )}

      <Tabs value={device} onValueChange={(d) => setDevice(d as Device)}>
        <TabsList className="w-full">
          <TabsTrigger value="ios">iPhone &amp; iPad</TabsTrigger>
          <TabsTrigger value="android">Android</TabsTrigger>
        </TabsList>

        <TabsContent value="ios" className="mt-6">
          <Steps>
            <Step n={1}>
              Open Abstractor in <strong>Safari</strong>. (Other iOS
              browsers can do this too from their Share menu, but Safari is the most reliable.)
            </Step>
            <Step n={2}>
              Tap the <strong>Share</strong> button <ShareIcon /> (a square with an arrow, at the bottom of the
              screen, or in the “…” menu on newer versions).
            </Step>
            <Step n={3}>
              Scroll down and tap <strong>Add to Home Screen</strong> <PlusSquareIcon />. Leave “Open as Web
              App” switched on if you see it.
            </Step>
            <Step n={4}>
              Tap <strong>Add</strong> in the top corner. The Abstractor icon appears on your home screen.
            </Step>
          </Steps>
          <Note>
            iPhone and iPad only: the home-screen app keeps its own storage, apart from Safari. You’ll sign in
            once there, and if you use chat, turn on{" "}
            <Link to="/settings#chat-backup" className="underline underline-offset-4">
              chat backup
            </Link>{" "}
            first so you can restore your history inside the app.
          </Note>
        </TabsContent>

        <TabsContent value="android" className="mt-6">
          <Steps>
            <Step n={1}>
              Open Abstractor in <strong>Chrome</strong>.
            </Step>
            <Step n={2}>
              Tap the <strong>menu</strong> <EllipsisVerticalIcon /> (three dots, top right).
            </Step>
            <Step n={3}>
              Tap <strong>Install app</strong> <DownloadIcon />. If you only see <strong>Add to Home screen</strong>,
              tap that, then choose <strong>Install</strong>.
            </Step>
            <Step n={4}>
              Confirm. Abstractor shows up in your app drawer and on your home screen.
            </Step>
          </Steps>
          <Note>
            Other browsers: in <strong>Samsung Internet</strong>, tap the menu, then <strong>Add page to</strong>,
            then <strong>Home screen</strong>. In <strong>Firefox</strong>, tap the menu, then{" "}
            <strong>Install</strong>.
          </Note>
        </TabsContent>
      </Tabs>

      <Card>
        <CardHeader>
          <CardTitle>Good to know</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm leading-relaxed text-muted-foreground">
          <p>It’s the same Abstractor: your account, saves, and messages are all there.</p>
          <p>Updates arrive by themselves. There’s nothing to update from a store.</p>
          <p>To remove it, press and hold the icon and delete it like any other app.</p>
        </CardContent>
      </Card>

      <Button variant="outline" className="rounded-full" asChild>
        <Link to="/feed">Back to the gallery</Link>
      </Button>
    </div>
  )
}
