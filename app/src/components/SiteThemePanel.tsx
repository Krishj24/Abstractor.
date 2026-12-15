import * as React from "react"
import { toast } from "sonner"
import { useMutation, useQuery } from "convex/react"
import type { FunctionArgs } from "convex/server"
import { CheckIcon } from "lucide-react"
import { api } from "../../convex/_generated/api"
import { BRAND_THEME } from "../../convex/lib/colours"
import { ColorPicker } from "@/components/ColorPicker"
import { useSession } from "@/components/session"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"
import { run } from "@/lib/errors"
import { PRESETS, resolveInputs, stockInputs, type MoodState } from "@/lib/mood"
import { cn } from "@/lib/utils"

type SiteTheme = FunctionArgs<typeof api.site.setTheme>["theme"]

/** A tiny room with its board, card, text and accent, so a theme can be judged before picking it. */
function Swatch({ state }: { state: MoodState | null }) {
  const c = state ? resolveInputs(state) : stockInputs(true)
  return (
    <span className="block rounded-lg p-2 ring-1 ring-foreground/15" style={{ background: c.room }}>
      <span className="block rounded-md p-2" style={{ background: c.board }}>
        <span className="flex items-center justify-between rounded p-2" style={{ background: c.card }}>
          <span className="h-1.5 w-10 rounded-full" style={{ background: c.ink }} />
          <span className="size-2.5 rounded-full" style={{ background: c.accent }} />
        </span>
      </span>
    </span>
  )
}

function Choice({ label, hint, state, selected, onPick }: {
  label: string
  hint?: string
  state: MoodState | null
  selected: boolean
  onPick: () => void
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onPick}
      className={cn(
        "flex flex-col gap-2 rounded-xl p-2 text-left transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
        selected && "bg-accent ring-2 ring-foreground"
      )}
    >
      <Swatch state={state} />
      <span className="flex items-center gap-1.5 text-sm font-medium">
        {selected && <CheckIcon className="size-3.5" />}
        {label}
      </span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </button>
  )
}

/** Owner only: the colours everyone gets until they pick their own. */
export function SiteThemePanel() {
  const setting = useQuery(api.site.themeSetting)
  const setTheme = useMutation(api.site.setTheme)
  const { viewer } = useSession()
  const [colour, setColour] = React.useState<string>(BRAND_THEME.board)

  if (setting === undefined) return <Skeleton className="h-48 rounded-xl" />

  const apply = async (theme: SiteTheme, label: string) => {
    const ok = await run(() => setTheme({ theme }).then(() => true))
    if (ok) toast(`Default theme: ${label}`)
  }

  const fixed = setting.source === "fixed" ? setting : null
  const options = [
    ...(viewer?.moods?.saved ?? []).map((m) => ({ name: m.name, state: m.state, hint: "Your saved mood" })),
    ...PRESETS.map((p) => ({ name: p.name, state: { mode: "mood" as const, color: p.color }, hint: undefined })),
  ]
  const isFixed = (name: string, state: MoodState) =>
    !!fixed && fixed.name === name && JSON.stringify(resolveInputs(fixed.state)) === JSON.stringify(resolveInputs(state))
  const listed = options.some((o) => isFixed(o.name, o.state))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Default theme</CardTitle>
        <CardDescription>
          What everyone sees until they pick their own colours. Changes apply straight away. If you have a mood of
          your own on, you keep seeing that one.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          <Choice
            label="Brand colour"
            hint="The default"
            state={BRAND_THEME}
            selected={setting.source === "brand"}
            onPick={() => void apply({ source: "brand" }, "Brand colour")}
          />
          <Choice
            label="Follow my profile"
            hint="Changes whenever your mood does"
            state={viewer?.moods?.active ?? null}
            selected={setting.source === "profile"}
            onPick={() => void apply({ source: "profile" }, "follows your profile")}
          />
          <Choice
            label="Archive"
            hint="The old brown look"
            state={null}
            selected={setting.source === "archive"}
            onPick={() => void apply({ source: "archive" }, "Archive")}
          />
          {fixed && !listed && (
            <Choice label={fixed.name} state={fixed.state} selected onPick={() => {}} />
          )}
          {options.map((o) => (
            <Choice
              key={`${o.hint ?? "preset"}:${o.name}`}
              label={o.name}
              hint={o.hint}
              state={o.state}
              selected={isFixed(o.name, o.state)}
              onPick={() => void apply({ source: "fixed", name: o.name, state: o.state }, o.name)}
            />
          ))}
        </div>

        <div className="flex max-w-sm flex-col gap-3 border-t pt-4">
          <p className="text-sm font-medium">Or one colour of your choice</p>
          <ColorPicker value={colour} onChange={setColour} />
          <Swatch state={{ mode: "mood", color: colour }} />
          <Button
            className="self-start rounded-full"
            onClick={() => void apply({ source: "fixed", name: "Custom", state: { mode: "mood", color: colour } }, "Custom")}
          >
            Use this colour
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
