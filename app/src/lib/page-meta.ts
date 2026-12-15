import { useEffect } from "react"
import { useLocation } from "react-router-dom"

// Per-page <title>, description and canonical link. The app is one HTML shell (index.html), so
// without this every page shares the same title in Google. Google runs the JavaScript and reads
// what this sets. Link-preview crawlers get their own pages from convex/http.ts instead.

const SITE = "https://abstrctor.com"
const DEFAULT_TITLE = "Abstrctor."
const DEFAULT_DESCRIPTION =
  "A gallery of things developers and vibe coders built. Drift through, try them live, see what's rising."

function setMeta(name: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!el) {
    el = document.createElement("meta")
    el.name = name
    document.head.appendChild(el)
  }
  el.content = content
}

function setCanonical(href: string) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!el) {
    el = document.createElement("link")
    el.rel = "canonical"
    document.head.appendChild(el)
  }
  el.href = href
}

/**
 * Set this page's title, description and canonical URL while it is shown.
 * `title` gets " · Abstrctor" added unless it already names the site. Pass `path` (e.g. "/feed")
 * for the canonical; leave it out on pages that should not have one (404s). Pass `noindex` for a
 * page Google should not keep, like a missing artifact.
 */
export function usePageMeta(opts: {
  title?: string
  description?: string
  path?: string
  noindex?: boolean
}) {
  const { title, description, path, noindex } = opts
  const { pathname } = useLocation()
  useEffect(() => {
    // A page still animating out (e.g. the landing zooming into the feed) must not overwrite the
    // page that replaced it.
    if (path && decodeURIComponent(pathname) !== decodeURIComponent(path)) return
    document.title = !title ? DEFAULT_TITLE : /abstrctor/i.test(title) ? title : `${title} · Abstrctor`
    setMeta("description", description || DEFAULT_DESCRIPTION)
    if (path) setCanonical(SITE + path)
    else document.head.querySelector('link[rel="canonical"]')?.remove()
    if (noindex) setMeta("robots", "noindex")
    else document.head.querySelector('meta[name="robots"]')?.remove()
  }, [title, description, path, noindex, pathname])
}
