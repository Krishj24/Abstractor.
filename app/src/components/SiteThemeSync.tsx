import * as React from "react"
import { useQuery } from "convex/react"
import { api } from "../../convex/_generated/api"
import { useTheme } from "@/components/theme-provider"

/** Brings the gallery's default look (set in Admin) to this browser, live. Renders nothing. */
export function SiteThemeSync() {
  const theme = useQuery(api.site.theme)
  const { setSiteMood } = useTheme()

  React.useEffect(() => {
    if (theme !== undefined) setSiteMood(theme)
  }, [theme, setSiteMood])

  return null
}
