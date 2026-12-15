import * as React from "react"
import { BookmarkPlusIcon, PaletteIcon, RotateCcwIcon, XIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ColorPicker } from "@/components/ColorPicker"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useTheme } from "@/components/theme-provider"
import { cn } from "@/lib/utils"
import {
  buildTheme,
  contrast,
  inputsFromMood,
  parseHex,
  PRESETS,
  resolveInputs,
  roomTextFor,
  stockInputs,
  withoutSaved,
  withSaved,
  type MoodState,
  type Inputs,
} from "@/lib/mood"

// ---------------------------------------------------------------- readouts

function Ratio({ label, ratio, min }: { label: string; ratio: number; min: number }) {
  const ok = ratio >= min
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 font-mono text-[11px]",
        ok ? "bg-muted text-muted-foreground" : "bg-destructive/15 text-destructive"
      )}
      title={ok ? "Reads fine" : `Aim for at least ${min}:1`}
    >
      {label} {ratio.toFixed(1)}:1 {ok ? "✓" : "· hard to read"}
    </span>
  )
}

const SURFACES: { key: keyof Inputs; label: string; hint: string }[] = [
  { key: "room", label: "Room", hint: "the frame around the board" },
  { key: "roomInk", label: "Room text", hint: "words on the room" },
  { key: "board", label: "Board", hint: "the big surface" },
  { key: "card", label: "Cards", hint: "tiles and panels" },
  { key: "ink", label: "Text", hint: "words and icons" },
  { key: "accent", label: "Accent", hint: "highlights" },
]

// ---------------------------------------------------------------- the panel

export function MoodPicker({ className }: { className?: string }) {
  const { mood, setMood, siteMood, shownMood, saved, setSaved, isDark } = useTheme()
  const [tab, setTab] = React.useState<"mood" | "custom">(mood?.mode ?? "mood")
  const [editing, setEditing] = React.useState<keyof Inputs>("board")
  const [name, setName] = React.useState("")

  // What's showing right now, as five colours (their mood, the default, or the stock look).
  const current = React.useMemo<Inputs>(
    () => (shownMood ? resolveInputs(shownMood) : stockInputs(isDark)),
    [shownMood, isDark]
  )

  const switchTab = (next: string) => {
    if (next !== "mood" && next !== "custom") return
    setTab(next)
    if (next === "custom") setMood({ mode: "custom", ...current })
    else if (mood) setMood({ mode: "mood", color: current.board })
  }

  const rgb = (hex: string) => parseHex(hex) ?? [0, 0, 0]
  const textOnBoard = contrast(rgb(current.ink), rgb(current.board))
  const textOnCard = contrast(rgb(current.ink), rgb(current.card))
  const accentOnBoard = contrast(rgb(current.accent), rgb(current.board))
  // Room text has no fixed value until someone picks one, so show what's actually on screen.
  const shown = { ...current, roomInk: roomTextFor(current) }
  const textOnRoom = contrast(rgb(shown.roomInk), rgb(current.room))

  const matchRoomText = () => {
    const next = { ...current }
    delete next.roomInk
    setMood({ mode: "custom", ...next })
  }

  // If hand-picked colours make the page unreadable, this panel must stay usable:
  // it falls back to a palette derived from the board alone, so you can always fix things.
  const panelStyle = React.useMemo(
    () =>
      mood?.mode === "custom" && (textOnCard < 4.5 || textOnBoard < 4.5)
        ? (buildTheme(inputsFromMood(current.board)).vars as React.CSSProperties)
        : undefined,
    [mood, textOnCard, textOnBoard, current.board]
  )

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={className ?? "rounded-full"}
          aria-label="Colour the room"
          title="Colour the room"
        >
          <PaletteIcon />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" style={panelStyle} className="max-h-(--radix-popover-content-available-height) w-[19.5rem] max-w-[92vw] gap-3 overflow-y-auto rounded-2xl p-3.5">
        <div className="flex items-center justify-between">
          <p className="font-heading text-base font-semibold">Colour the room</p>
          {mood && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 rounded-full px-2 text-xs text-muted-foreground"
              onClick={() => {
                setMood(null)
                setTab("mood")
              }}
            >
              <RotateCcwIcon className="size-3" /> {siteMood ? "Default" : "Archive"}
            </Button>
          )}
        </div>

        <Tabs value={tab} onValueChange={switchTab} className="gap-3">
          <TabsList className="w-full">
            <TabsTrigger value="mood">One colour</TabsTrigger>
            <TabsTrigger value="custom">Fine-tune</TabsTrigger>
          </TabsList>

          <TabsContent value="mood" className="flex flex-col gap-3">
            <div className="grid grid-cols-8 gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  type="button"
                  title={p.name}
                  aria-label={p.name}
                  onClick={() => setMood({ mode: "mood", color: p.color })}
                  className={cn(
                    "aspect-square rounded-full ring-1 ring-foreground/20 transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    mood?.mode === "mood" && mood.color.toUpperCase() === p.color && "ring-2 ring-foreground"
                  )}
                  style={{ background: p.color }}
                />
              ))}
            </div>
            <ColorPicker
              value={current.board}
              onChange={(hex) => setMood({ mode: "mood", color: hex })}
            />
            <div className="flex flex-wrap gap-1.5">
              <Ratio label="Text" ratio={textOnBoard} min={4.5} />
            </div>
            <p className="text-xs text-muted-foreground">
              Pick one colour. The text, cards and borders follow it and stay readable.
            </p>
          </TabsContent>

          <TabsContent value="custom" className="flex flex-col gap-3">
            <div className="flex flex-col gap-0.5">
              {SURFACES.map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => setEditing(s.key)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                    editing === s.key && "bg-accent"
                  )}
                >
                  <span className="size-5 shrink-0 rounded-full ring-1 ring-foreground/20" style={{ background: shown[s.key] }} />
                  <span className="shrink-0 font-medium">{s.label}</span>
                  <span className="truncate text-xs text-muted-foreground">{s.hint}</span>
                  <span className="ml-auto font-mono text-[11px] text-muted-foreground">{current[s.key] ?? "auto"}</span>
                </button>
              ))}
            </div>
            <ColorPicker
              value={shown[editing]}
              onChange={(hex) => setMood({ mode: "custom", ...current, [editing]: hex })}
            />
            {editing === "roomInk" && (
              <p className="text-xs text-muted-foreground">
                Shows on the front page, Drift and sign-in.{" "}
                {current.roomInk ? (
                  <button type="button" onClick={matchRoomText} className="rounded underline underline-offset-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                    Back to auto
                  </button>
                ) : (
                  "It picks itself until you choose one."
                )}
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              <Ratio label="Text on board" ratio={textOnBoard} min={4.5} />
              <Ratio label="Text on cards" ratio={textOnCard} min={4.5} />
              <Ratio label="Accent" ratio={accentOnBoard} min={3} />
              <Ratio label="Room text" ratio={textOnRoom} min={4.5} />
            </div>
            <p className="text-xs text-muted-foreground">
              Every surface is yours. We only warn when something gets hard to read.
            </p>
          </TabsContent>
        </Tabs>

        <div className="flex flex-col gap-2 border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">Your moods</p>
          {saved.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {saved.map((m) => {
                const c = resolveInputs(m.state)
                const active = !!mood && JSON.stringify(mood) === JSON.stringify(m.state)
                return (
                  <span
                    key={m.id}
                    className={cn("inline-flex items-center rounded-full bg-muted text-xs", active && "ring-2 ring-foreground")}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setMood(m.state as MoodState)
                        setTab(m.state.mode)
                      }}
                      className="flex items-center gap-1.5 rounded-full py-1 pr-1.5 pl-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <span
                        className="grid size-4 place-items-center rounded-full ring-1 ring-foreground/25"
                        style={{ background: c.board }}
                      >
                        <span className="size-1.5 rounded-full" style={{ background: c.ink }} />
                      </span>
                      {m.name}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${m.name}`}
                      onClick={() => setSaved(withoutSaved(saved, m.id))}
                      className="mr-1 rounded-full p-0.5 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <XIcon className="size-3" />
                    </button>
                  </span>
                )
              })}
            </div>
          )}
          <form
            className="flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault()
              if (!mood || !name.trim()) return
              setSaved(withSaved(saved, name, mood))
              setName("")
            }}
          >
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!mood}
              maxLength={24}
              placeholder={mood ? "Name this mood" : "Change a colour to save it"}
              aria-label="Name for this mood"
              className="h-8"
            />
            <Button type="submit" size="sm" className="h-8 rounded-full" disabled={!mood || !name.trim()}>
              <BookmarkPlusIcon /> Save
            </Button>
          </form>
        </div>
      </PopoverContent>
    </Popover>
  )
}
