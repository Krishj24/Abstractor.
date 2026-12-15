import * as React from "react"
import { Input } from "@/components/ui/input"
import { hsvToRgb, normaliseHex, parseHex, rgbToHsv, toHex } from "@/lib/mood"

// ---------------------------------------------------------------- the spectrum

type Hsv = [number, number, number]

/** Pointer-drag on an element, reported as 0..1 fractions of its box. */
function useDrag(onMove: (x: number, y: number) => void) {
  const move = (e: React.PointerEvent<HTMLElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    onMove(
      Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)),
      Math.min(1, Math.max(0, (e.clientY - box.top) / box.height))
    )
  }
  return {
    onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
      e.currentTarget.setPointerCapture(e.pointerId)
      move(e)
    },
    onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) move(e)
    },
  }
}

/** The full spectrum: a hue strip, a saturation/brightness square, and a hex box. */
export function ColorPicker({ value, onChange }: { value: string; onChange: (hex: string) => void }) {
  const [hsv, setHsv] = React.useState<Hsv>(() => rgbToHsv(parseHex(value) ?? [0, 0, 0]))
  const [draft, setDraft] = React.useState(value)

  // Follow outside changes (a preset, another tab) but keep the hue when the colour is grey.
  const [seen, setSeen] = React.useState(value)
  if (value !== seen) {
    setSeen(value)
    const rgb = parseHex(value)
    if (rgb) {
      const hex = toHex(rgb)
      setHsv((prev) => {
        if (toHex(hsvToRgb(...prev)) === hex) return prev
        const [h, s, v] = rgbToHsv(rgb)
        return [s < 0.01 || v < 0.01 ? prev[0] : h, s, v]
      })
      // Don't rewrite what someone is in the middle of typing.
      setDraft((d) => (normaliseHex(d) === hex ? d : hex))
    }
  }

  const emit = (next: Hsv) => {
    setHsv(next)
    const hex = toHex(hsvToRgb(...next))
    setDraft(hex)
    onChange(hex)
  }

  const [h, s, v] = hsv
  const square = useDrag((x, y) => emit([h, x, 1 - y]))
  const strip = useDrag((x) => emit([x * 360, s, v]))
  const nudge = (dh: number, ds: number, dv: number) => emit([(h + dh + 360) % 360, Math.min(1, Math.max(0, s + ds)), Math.min(1, Math.max(0, v + dv))])

  return (
    <div className="flex flex-col gap-3">
      <div
        {...square}
        role="slider"
        tabIndex={0}
        aria-label="Saturation and brightness"
        aria-valuetext={`${Math.round(s * 100)}% saturation, ${Math.round(v * 100)}% brightness`}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.02
          if (e.key === "ArrowLeft") nudge(0, -step, 0)
          else if (e.key === "ArrowRight") nudge(0, step, 0)
          else if (e.key === "ArrowUp") nudge(0, 0, step)
          else if (e.key === "ArrowDown") nudge(0, 0, -step)
          else return
          e.preventDefault()
        }}
        className="relative h-36 w-full cursor-crosshair touch-none rounded-xl ring-1 ring-foreground/15 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{
          background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${h} 100% 50%))`,
        }}
      >
        <span
          className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
          style={{ left: `${s * 100}%`, top: `${(1 - v) * 100}%`, background: toHex(hsvToRgb(h, s, v)) }}
        />
      </div>

      <div
        {...strip}
        role="slider"
        tabIndex={0}
        aria-label="Hue"
        aria-valuemin={0}
        aria-valuemax={360}
        aria-valuenow={Math.round(h)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 15 : 3
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") nudge(-step, 0, 0)
          else if (e.key === "ArrowRight" || e.key === "ArrowUp") nudge(step, 0, 0)
          else return
          e.preventDefault()
        }}
        className="relative h-3.5 w-full cursor-pointer touch-none rounded-full ring-1 ring-foreground/15 outline-none focus-visible:ring-2 focus-visible:ring-ring"
        style={{ background: "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)" }}
      >
        <span
          className="pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgb(0_0_0/0.4)]"
          style={{ left: `${(h / 360) * 100}%`, background: `hsl(${h} 100% 50%)` }}
        />
      </div>

      <div className="flex items-center gap-2">
        <span className="size-8 shrink-0 rounded-lg ring-1 ring-foreground/15" style={{ background: toHex(hsvToRgb(h, s, v)) }} />
        <Input
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            // Only a complete 6-digit hex counts, so "#1D1" mid-typing doesn't jump to "#11DD11".
            const hex = /^#?[0-9a-f]{6}$/i.test(e.target.value.trim()) ? normaliseHex(e.target.value) : null
            if (hex) {
              setHsv(rgbToHsv(parseHex(hex)!))
              onChange(hex)
            }
          }}
          onBlur={() => setDraft(toHex(hsvToRgb(...hsv)))}
          spellCheck={false}
          maxLength={7}
          aria-label="Hex colour"
          className="h-8 font-mono uppercase"
        />
      </div>
    </div>
  )
}
