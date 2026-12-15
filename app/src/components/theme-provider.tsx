import * as React from "react"
import {
  buildFromState,
  clearMood,
  flipState,
  loadMood,
  loadSaved,
  loadSiteMood,
  MOOD_KEY,
  paintMood,
  persistSaved,
  SAVED_KEY,
  saveMood,
  saveSiteMood,
  type MoodState,
  type SavedMood,
} from "@/lib/mood"

type Theme = "dark" | "light" | "system"
type ResolvedTheme = "dark" | "light"

type ThemeProviderProps = {
  children: React.ReactNode
  defaultTheme?: Theme
  storageKey?: string
  disableTransitionOnChange?: boolean
}

type ThemeProviderState = {
  theme: Theme
  setTheme: (theme: Theme) => void
  /** A visitor's own colours, or null to take the gallery's default. */
  mood: MoodState | null
  setMood: (mood: MoodState | null) => void
  /** The gallery's default colours (null = the stock archive look). */
  siteMood: MoodState | null
  setSiteMood: (mood: MoodState | null) => void
  /** The colours actually on screen: their own, else the default. Null = stock. */
  shownMood: MoodState | null
  /** The person's named moods. */
  saved: SavedMood[]
  setSaved: (saved: SavedMood[]) => void
  /** What's on screen right now, mood or not. */
  isDark: boolean
  /** Lights on / off: flips the theme, or the lightness of the current mood. */
  flipLights: () => void
}

const COLOR_SCHEME_QUERY = "(prefers-color-scheme: dark)"
const THEME_VALUES: Theme[] = ["dark", "light", "system"]

const ThemeProviderContext = React.createContext<
  ThemeProviderState | undefined
>(undefined)

function isTheme(value: string | null): value is Theme {
  if (value === null) {
    return false
  }

  return THEME_VALUES.includes(value as Theme)
}

function getSystemTheme(): ResolvedTheme {
  if (window.matchMedia(COLOR_SCHEME_QUERY).matches) {
    return "dark"
  }

  return "light"
}

function disableTransitionsTemporarily() {
  const style = document.createElement("style")
  style.appendChild(
    document.createTextNode(
      "*,*::before,*::after{-webkit-transition:none!important;transition:none!important}"
    )
  )
  document.head.appendChild(style)

  return () => {
    window.getComputedStyle(document.body)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        style.remove()
      })
    })
  }
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  if (target.isContentEditable) {
    return true
  }

  const editableParent = target.closest(
    "input, textarea, select, [contenteditable='true']"
  )
  if (editableParent) {
    return true
  }

  return false
}

export function ThemeProvider({
  children,
  defaultTheme = "system",
  storageKey = "theme",
  disableTransitionOnChange = true,
  ...props
}: ThemeProviderProps) {
  /** The lights setting this browser chose itself, if it ever did. */
  const [picked, setPicked] = React.useState<Theme | null>(() => {
    const storedTheme = localStorage.getItem(storageKey)
    return isTheme(storedTheme) ? storedTheme : null
  })
  const theme = picked ?? defaultTheme

  const [mood, setMoodState] = React.useState<MoodState | null>(loadMood)

  const [siteMood, setSiteMood] = React.useState<MoodState | null>(loadSiteMood)

  // The default look keeps its colours, but follows this browser's lights pick if it made one.
  const shownMood = React.useMemo(() => {
    if (mood) return mood
    if (!siteMood) return null
    const wantsDark = picked === "dark" ? true : picked === "light" ? false : null
    return wantsDark === null || wantsDark === buildFromState(siteMood).dark ? siteMood : flipState(siteMood)
  }, [mood, siteMood, picked])

  const [saved, setSavedState] = React.useState<SavedMood[]>(loadSaved)
  const setSaved = React.useCallback((next: SavedMood[]) => {
    persistSaved(next)
    setSavedState(next)
  }, [])

  const setMood = React.useCallback((next: MoodState | null) => {
    saveMood(next)
    setMoodState(next)
  }, [])

  const setTheme = React.useCallback(
    (nextTheme: Theme) => {
      localStorage.setItem(storageKey, nextTheme)
      setPicked(nextTheme)
    },
    [storageKey]
  )

  const applyTheme = React.useCallback(
    (nextTheme: Theme) => {
      const root = document.documentElement
      const resolvedTheme =
        nextTheme === "system" ? getSystemTheme() : nextTheme
      const restoreTransitions = disableTransitionOnChange
        ? disableTransitionsTemporarily()
        : null

      root.classList.remove("light", "dark")
      root.classList.add(resolvedTheme)

      if (restoreTransitions) {
        restoreTransitions()
      }
    },
    [disableTransitionOnChange]
  )

  // A mood paints inline variables over whichever theme is active; no mood, the theme rules.
  React.useLayoutEffect(() => {
    const built = shownMood ? buildFromState(shownMood) : null
    // Re-save so the copies index.html paints from match the current colour rules.
    if (mood) saveMood(mood)
    saveSiteMood(siteMood, mood ? null : built)
    if (built) {
      paintMood(built)
      return
    }
    clearMood()
    applyTheme(theme)
  }, [mood, siteMood, shownMood, theme, applyTheme])

  React.useEffect(() => {
    if (shownMood || theme !== "system") {
      return undefined
    }

    const mediaQuery = window.matchMedia(COLOR_SCHEME_QUERY)
    const handleChange = () => {
      applyTheme("system")
    }

    mediaQuery.addEventListener("change", handleChange)

    return () => {
      mediaQuery.removeEventListener("change", handleChange)
    }
  }, [shownMood, theme, applyTheme])

  const isDark = shownMood
    ? buildFromState(shownMood).dark
    : theme === "dark" || (theme === "system" && getSystemTheme() === "dark")

  const flipLights = React.useCallback(() => {
    if (mood) {
      setMood(flipState(mood))
      return
    }
    setTheme(isDark ? "light" : "dark")
  }, [mood, setMood, isDark, setTheme])

  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) {
        return
      }

      if (event.metaKey || event.ctrlKey || event.altKey) {
        return
      }

      if (isEditableTarget(event.target)) {
        return
      }

      if (event.key.toLowerCase() !== "d") {
        return
      }

      flipLights()
    }

    window.addEventListener("keydown", handleKeyDown)

    return () => {
      window.removeEventListener("keydown", handleKeyDown)
    }
  }, [flipLights])

  React.useEffect(() => {
    const handleStorageChange = (event: StorageEvent) => {
      if (event.storageArea !== localStorage) {
        return
      }

      if (event.key === MOOD_KEY) {
        setMoodState(loadMood())
        return
      }

      if (event.key === SAVED_KEY) {
        setSavedState(loadSaved())
        return
      }

      if (event.key !== storageKey) {
        return
      }

      setPicked(isTheme(event.newValue) ? event.newValue : null)
    }

    window.addEventListener("storage", handleStorageChange)

    return () => {
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [storageKey])

  const value = React.useMemo(
    () => ({
      theme,
      setTheme,
      mood,
      setMood,
      siteMood,
      setSiteMood,
      shownMood,
      saved,
      setSaved,
      isDark,
      flipLights,
    }),
    [theme, setTheme, mood, setMood, siteMood, shownMood, saved, setSaved, isDark, flipLights]
  )

  return (
    <ThemeProviderContext.Provider {...props} value={value}>
      {children}
    </ThemeProviderContext.Provider>
  )
}

export const useTheme = () => {
  const context = React.useContext(ThemeProviderContext)

  if (context === undefined) {
    throw new Error("useTheme must be used within a ThemeProvider")
  }

  return context
}
