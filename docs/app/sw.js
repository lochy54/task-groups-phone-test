// GitHub lets browsers keep a file for 10 minutes; "no-cache" asks each time
// whether it changed.
// The page opens with no connection too: the newest copy, or the last one kept.
const FILES = ["./", "app.js", "core.js", "talk.js", "sheet.js", "forms.js", "texts.js", "link.js", "nostr.js", "style.css", "manifest.webmanifest", "icon-192.png", "icon-180.png"]
addEventListener("install", e => { skipWaiting(); e.waitUntil(caches.open("tgp").then(c => c.addAll(FILES.map(f => new Request(f, { cache: "reload" }))))) })
addEventListener("activate", e => e.waitUntil(clients.claim()))
addEventListener("fetch", e => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return
  e.respondWith((async () => {
    const cache = await caches.open("tgp")
    try {
      const r = await fetch(e.request.url, { cache: "no-cache", signal: AbortSignal.timeout(4000) })
      if (r.ok) await cache.put(e.request, r.clone())
      return r
    } catch { return (await cache.match(e.request, { ignoreSearch: true })) || Response.error() }
  })())
})
