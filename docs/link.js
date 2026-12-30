// The line between the computer and the phone: encrypted, signed messages left
// on several public Nostr relays at once. One relay that works is enough.
import { getPublicKey, finalizeEvent, verifyEvent, nip44, sha256 } from "./nostr.js"

export const RELAYS = ["wss://nos.lol", "wss://relay.primal.net", "wss://relay.snort.social", "wss://nostr.mom"]
const KEPT = 30078, PASSING = 20078  // application data: kept by relays, or only passed on
const WEEK = 7 * 86400

export const toText = b => btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
export function toSeed(text) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(text || "")) return null
  return Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0))
}
const keyOf = (seed, side) => sha256(new Uint8Array([...seed, ...new TextEncoder().encode(side)]))

// side: "pc" or "phone". waiting(): the events to leave on a relay each time it
// opens. got(message, kept, event) for each message from the other side.
export function connect({ seed, side, waiting, got, changed = () => {}, relays = RELAYS, Socket = WebSocket }) {
  const mine = keyOf(seed, side), other = getPublicKey(keyOf(seed, side === "pc" ? "phone" : "pc"))
  const secret = nip44.v2.utils.getConversationKey(mine, other), lines = new Map()
  let closed = false

  function seal(name, message, kept = true, at = Math.floor(Date.now() / 1000)) {
    const tags = kept ? [["d", name], ["expiration", String(at + (side === "pc" ? 4 * WEEK : WEEK))]] : []
    return finalizeEvent({ kind: kept ? KEPT : PASSING, created_at: at, tags, content: nip44.v2.encrypt(JSON.stringify(message), secret) }, mine)
  }
  function read(e) {
    try {
      if (e.pubkey !== other || !verifyEvent(e)) return
      got(JSON.parse(nip44.v2.decrypt(e.content, secret)), e.kind === KEPT, e)
    } catch { /* not ours */ }
  }
  function open(url, tries = 0) {
    if (closed) return
    const line = { up: false, seen: Date.now(), again: null, socket: null }
    lines.set(url, line)
    let over = false
    const lost = () => {
      if (over) return
      over = true
      clearTimeout(slow)
      line.up = false
      changed()
      if (!closed) line.again = setTimeout(() => open(url, line.was ? 0 : tries + 1), Math.min(60000, 1000 * 2 ** (line.was ? 0 : tries)))
    }
    line.drop = () => { try { line.socket.close() } catch {} ; lost() }
    const slow = setTimeout(line.drop, 10000)
    try { line.socket = new Socket(url) } catch { return lost() }
    line.socket.onopen = () => {
      clearTimeout(slow)
      line.up = line.was = true
      line.seen = Date.now()
      line.socket.send(JSON.stringify(["REQ", "all", { kinds: [KEPT, PASSING], authors: [other], since: Math.floor(Date.now() / 1000) - 4 * WEEK }]))
      waiting().forEach(e => line.socket.send(JSON.stringify(["EVENT", e])))
      changed()
    }
    line.socket.onmessage = m => {
      line.seen = Date.now()
      let j
      try { j = JSON.parse(m.data) } catch { return }
      if (j[0] === "EVENT" && j[1] === "all") read(j[2])
    }
    line.socket.onclose = line.socket.onerror = lost
  }
  // A computer that slept, or a network that changed, leaves lines that look
  // open and aren't: each is asked something, and dropped if it says nothing.
  const pulse = setInterval(check, 25000)
  function check() {
    for (const line of lines.values()) {
      if (!line.up) continue
      if (Date.now() - line.seen > 60000) { line.drop(); continue }
      try { line.socket.send(JSON.stringify(["REQ", "pulse", { kinds: [PASSING], authors: [other], limit: 1, since: Math.floor(Date.now() / 1000) + 3600 }])) } catch { line.drop() }
    }
  }
  relays.forEach(url => open(url))
  return {
    seal, check,
    send(event) { for (const l of lines.values()) if (l.up) try { l.socket.send(JSON.stringify(["EVENT", event])) } catch {} },
    up: () => [...lines.values()].filter(l => l.up).length,
    // Now, rather than when the next try is due.
    wake() { for (const [url, l] of lines) if (l.up) { if (Date.now() - l.seen > 30000) l.drop() } else if (l.again) { clearTimeout(l.again); l.again = null; open(url) } },
    close() { closed = true; clearInterval(pulse); for (const l of lines.values()) { clearTimeout(l.again); l.drop?.() } }
  }
}
