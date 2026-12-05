import { flushSync } from "react-dom"
import { MoonIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useTheme } from "@/components/theme-provider"

/** Lights on / lights off. Opens dark; remembers a browser's own pick. With a mood set, it flips that mood's lightness. */
export function ThemeToggle({ className }: { className?: string }) {
  const { isDark, flipLights } = useTheme()
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={className ?? "rounded-full"}
          onClick={() => {
            const flip = () => flushSync(() => flipLights())
            // Cross-fade the whole page instead of snapping, where the browser supports it.
            const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
            if (document.startViewTransition && !reduce) document.startViewTransition(flip)
            else flip()
          }}
          aria-label={isDark ? "Lights on" : "Lights off"}
        >
          {isDark ? <SunIcon /> : <MoonIcon />}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{isDark ? "Lights on" : "Lights off"} · press D</TooltipContent>
    </Tooltip>
  )
}
