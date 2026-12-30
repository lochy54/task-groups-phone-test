// The page opens with no connection too: the newest copy, or the last one kept.
const FILES = ["./", "app.js", "core.js", "link.js", "nostr.js", "style.css", "manifest.webmanifest", "icon-192.png", "icon-180.png"]
addEventListener("install", e => { skipWaiting(); e.waitUntil(caches.open("tg").then(c => c.addAll(FILES))) })
addEventListener("activate", e => e.waitUntil(clients.claim()))
addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return
  e.respondWith((async () => {
    const cache = await caches.open("tg")
    try {
      const r = await fetch(e.request, { signal: AbortSignal.timeout(4000) })
      if (r.ok) await cache.put(e.request, r.clone())
      return r
    } catch { return (await cache.match(e.request, { ignoreSearch: true })) || Response.error() }
  })())
})
