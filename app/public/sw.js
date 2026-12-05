// Abstractor service worker. Deliberately small and safe:
//  - it only ever touches same-origin GET requests, so Convex, WorkOS and every embedded
//    artifact (all cross-origin) go straight to the network and are never cached or read;
//  - it caches only the app's own build files (/assets/*, content-hashed and immutable);
//  - pages are never cached, so nothing signed-in is stored on the device. Offline, a
//    navigation falls back to a static "you're offline" page.
// Bump VERSION to drop old caches.

const VERSION = "v1"
const CACHE = `abstractor-static-${VERSION}`
const PRECACHE = ["/offline.html", "/icon-192.png", "/favicon.png"]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => k.startsWith("abstractor-") && k !== CACHE).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener("fetch", (event) => {
  const req = event.request
  if (req.method !== "GET") return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  // Page loads: always the network (fresh app, fresh auth); offline page if it's down.
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match("/offline.html")))
    return
  }

  // Built JS/CSS/fonts: hashed filenames never change, so cache-first is safe and fast.
  if (url.pathname.startsWith("/assets/")) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const hit = await cache.match(req)
        if (hit) return hit
        const res = await fetch(req)
        if (res.ok) cache.put(req, res.clone())
        return res
      })
    )
  }
})
