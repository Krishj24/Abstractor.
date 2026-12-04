import { flushSync } from "react-dom"
import { MoonIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { useTheme } from "@/components/theme-provider"

/** Lights on / lights off. Remembered per browser; follows the system until you pick. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme()
  const isDark =
    theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches)
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={className ?? "rounded-full"}
          onClick={() => {
            const next = isDark ? "light" : "dark"
            const flip = () => {
              document.documentElement.classList.toggle("dark", next === "dark")
              flushSync(() => setTheme(next))
            }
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
