import { httpRouter } from "convex/server"
import { internal } from "./_generated/api"
import { env, httpAction } from "./_generated/server"

// Public HTTP routes for distribution:
//   /share/a/<id>, /share/u/<handle>  Link-preview pages for crawlers (X, WhatsApp, Discord,
//                                     Slack, Reddit…). app/vercel.json rewrites crawler requests
//                                     for /a/<id> and /u/<handle> here; people get the app.
//   /badge/a/<id>.svg                 A rank badge creators can put in a README or on their site.

const site = () => (env.SITE_URL ?? "https://abstrctor.com").replace(/\/+$/, "")

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

/** The last path segment after `prefix`, decoded; "" when missing or malformed. */
function tail(req: Request, prefix: string) {
  const path = new URL(req.url).pathname
  const raw = path.startsWith(prefix) ? path.slice(prefix.length).split("/")[0] : ""
  try {
    return decodeURIComponent(raw)
  } catch {
    return ""
  }
}

function previewPage(p: { title: string; description: string; url: string; image: string; large: boolean }) {
  const t = esc(p.title)
  const d = esc(p.description)
  const u = esc(p.url)
  const i = esc(p.image)
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<title>${t}</title>
<meta name="description" content="${d}">
<link rel="canonical" href="${u}">
<meta property="og:site_name" content="Abstrctor.">
<meta property="og:type" content="website">
<meta property="og:title" content="${t}">
<meta property="og:description" content="${d}">
<meta property="og:url" content="${u}">
<meta property="og:image" content="${i}">
<meta name="twitter:card" content="${p.large ? "summary_large_image" : "summary"}">
<meta name="twitter:title" content="${t}">
<meta name="twitter:description" content="${d}">
<meta name="twitter:image" content="${i}">
<meta http-equiv="refresh" content="0;url=${u}">
</head><body><a href="${u}">${t}</a></body></html>`
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  })
}

const http = httpRouter()

http.route({
  pathPrefix: "/share/a/",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const id = tail(req, "/share/a/")
    const a = id ? await ctx.runQuery(internal.share.artifact, { id }) : null
    if (!a)
      return previewPage({
        title: "Abstrctor.",
        description: "A gallery of things developers and vibe coders built.",
        url: `${site()}/`,
        image: `${site()}/og-image.png`,
        large: true,
      })
    const rank = a.weeklyRank ? `#${a.weeklyRank} in ${a.categoryName} this week · ` : ""
    return previewPage({
      title: `${a.title} — by ${a.creatorName} on Abstrctor`,
      description: `${rank}${a.pitch}`,
      url: `${site()}/a/${encodeURIComponent(id)}`,
      image: a.imageUrl ?? `${site()}/og-image.png`,
      large: true,
    })
  }),
})

http.route({
  pathPrefix: "/share/u/",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const handle = tail(req, "/share/u/")
    const p = handle ? await ctx.runQuery(internal.share.profile, { handle }) : null
    if (!p)
      return previewPage({
        title: "Abstrctor.",
        description: "A gallery of things developers and vibe coders built.",
        url: `${site()}/`,
        image: `${site()}/og-image.png`,
        large: true,
      })
    const things = `${p.artifactCount} ${p.artifactCount === 1 ? "thing" : "things"} built`
    return previewPage({
      title: `${p.name} (@${p.handle}) on Abstrctor`,
      description: p.bio ? `${p.bio} · ${things}` : things,
      url: `${site()}/u/${encodeURIComponent(p.handle)}`,
      image: p.avatarUrl ?? `${site()}/og-image.png`,
      large: false,
    })
  }),
})

// /sitemap.xml for search engines. app/vercel.json rewrites abstrctor.com/sitemap.xml here.
// Lists the public pages, every live artifact and its creator's profile.
const STATIC_PAGES = ["/", "/feed", "/boards", "/contact", "/privacy"]

http.route({
  path: "/sitemap.xml",
  method: "GET",
  handler: httpAction(async (ctx) => {
    const { artifacts, profiles } = await ctx.runQuery(internal.share.sitemap, {})
    const day = (ms: number) => new Date(ms).toISOString().slice(0, 10)
    const entry = (path: string, lastmod?: number) =>
      `<url><loc>${esc(site() + path)}</loc>${lastmod ? `<lastmod>${day(lastmod)}</lastmod>` : ""}</url>`
    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[
  ...STATIC_PAGES.map((p) => entry(p)),
  ...artifacts.map((a) => entry(`/a/${encodeURIComponent(a.id)}`, a.updatedAt)),
  ...profiles.map((p) => entry(`/u/${encodeURIComponent(p.handle)}`, p.updatedAt)),
].join("\n")}
</urlset>`
    return new Response(xml, {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    })
  }),
})

/** A flat two-part badge, shields-style. Widths are estimated from character counts. */
function badge(left: string, right: string) {
  const w = (s: string) => Math.round(s.length * 6.6 + 20)
  const lw = w(left)
  const rw = w(right)
  const total = lw + rw
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${total}" height="20" role="img" aria-label="${esc(`${left}: ${right}`)}">
<title>${esc(`${left}: ${right}`)}</title>
<clipPath id="r"><rect width="${total}" height="20" rx="4"/></clipPath>
<g clip-path="url(#r)">
<rect width="${lw}" height="20" fill="#4d0c1a"/>
<rect x="${lw}" width="${rw}" height="20" fill="#e8b04a"/>
</g>
<g font-family="Verdana,DejaVu Sans,sans-serif" font-size="11" text-anchor="middle">
<text x="${lw / 2}" y="14" fill="#fff">${esc(left)}</text>
<text x="${lw + rw / 2}" y="14" fill="#1b0a0e">${esc(right)}</text>
</g>
</svg>`
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  })
}

http.route({
  pathPrefix: "/badge/a/",
  method: "GET",
  handler: httpAction(async (ctx, req) => {
    const id = tail(req, "/badge/a/").replace(/\.svg$/, "")
    const a = id ? await ctx.runQuery(internal.share.artifact, { id }) : null
    if (!a) return badge("Abstrctor.", "gallery")
    return badge(
      "Abstrctor.",
      a.weeklyRank ? `#${a.weeklyRank} in ${a.categoryName} this week` : `try it live`
    )
  }),
})

export default http
