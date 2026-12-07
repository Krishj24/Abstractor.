import * as React from "react"
import {
  buildFromState,
  clearMood,
  flipState,
  loadMood,
  loadSaved,
  MOOD_KEY,
  paintMood,
  persistSaved,
  SAVED_KEY,
  saveMood,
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
  /** A visitor's own colours, or null for the stock archive look. */
  mood: MoodState | null
  setMood: (mood: MoodState | null) => void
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
  const [theme, setThemeState] = React.useState<Theme>(() => {
    const storedTheme = localStorage.getItem(storageKey)
    if (isTheme(storedTheme)) {
      return storedTheme
    }

    return defaultTheme
  })

  const [mood, setMoodState] = React.useState<MoodState | null>(loadMood)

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
      setThemeState(nextTheme)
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
    if (mood) {
      // Re-save so the copy index.html paints from matches the current colour rules.
      saveMood(mood)
      paintMood(buildFromState(mood))
      return
    }
    clearMood()
    applyTheme(theme)
  }, [mood, theme, applyTheme])

  React.useEffect(() => {
    if (mood || theme !== "system") {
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
  }, [mood, theme, applyTheme])

  const isDark = mood
    ? buildFromState(mood).dark
    : theme === "dark" || (theme === "system" && getSystemTheme() === "dark")

  const flipLights = React.useCallback(() => {
    if (mood) {
      setMood(flipState(mood))
      return
    }
    setThemeState((currentTheme) => {
      const nextTheme =
        currentTheme === "dark"
          ? "light"
          : currentTheme === "light"
            ? "dark"
            : getSystemTheme() === "dark"
              ? "light"
              : "dark"
      localStorage.setItem(storageKey, nextTheme)
      return nextTheme
    })
  }, [mood, setMood, storageKey])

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

      if (isTheme(event.newValue)) {
        setThemeState(event.newValue)
        return
      }

      setThemeState(defaultTheme)
    }

    window.addEventListener("storage", handleStorageChange)

    return () => {
      window.removeEventListener("storage", handleStorageChange)
    }
  }, [defaultTheme, storageKey])

  const value = React.useMemo(
    () => ({
      theme,
      setTheme,
      mood,
      setMood,
      saved,
      setSaved,
      isDark,
      flipLights,
    }),
    [theme, setTheme, mood, setMood, saved, setSaved, isDark, flipLights]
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
