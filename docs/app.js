import { connect, toSeed, toText } from "./link.js"
import { apply, running, clock, short } from "./core.js"

const $ = id => document.getElementById(id)
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("tg." + k)) } catch { return null } },
  set(k, v) { try { localStorage.setItem("tg." + k, JSON.stringify(v)) } catch {} }
}
// An iPhone gives a page added to Home a storage of its own, so there the key
// stays in the address, which is what the icon opens. Elsewhere it's taken out.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
if (!apple) document.head.append(Object.assign(document.createElement("link"), { rel: "manifest", href: "manifest.webmanifest" }))

let link = null, state = null, outbox = [], here = 0, asked = 0, toastTimer, relays = 0

function begin() {
  const scanned = location.hash.slice(1)
  if (toSeed(scanned) && scanned !== store.get("seed")) {
    store.set("seed", scanned); store.set("state", null); store.set("outbox", [])
  }
  if (scanned && !apple) history.replaceState(null, "", location.pathname)
  // Opened without the code, but known already: the Home icon needs it there.
  if (apple && !scanned && store.get("seed")) history.replaceState(null, "", "#" + store.get("seed"))
  link?.close()
  link = null; here = asked = relays = 0; answered = null; opened = Date.now()
  state = store.get("state"); outbox = store.get("outbox") || []
  const seed = toSeed(store.get("seed"))
  if (seed) {
    link = connect({ seed, side: "phone", waiting: () => outbox.map(o => o.event), got, changed })
    ask()
  }
  draw()
}

function got(m, kept, event) {
  const fresh = Date.now() / 1000 - event.created_at < 20
  if (fresh) here = Date.now()
  if (kept && Array.isArray(m.tasks) && (!state || m.n > state.n)) {
    state = m
    store.set("state", state)
    const known = new Map(m.acks)
    const done = outbox.filter(o => known.has(o.c.id))
    outbox = outbox.filter(o => !known.has(o.c.id))
    store.set("outbox", outbox)
    if (done.some(o => known.get(o.c.id) === "late")) toast("Sul computer era già partito un timer più recente: resta quello.")
    else if (done.some(o => known.get(o.c.id) === "gone")) toast("Quel task sul computer non c'è più.")
  }
  draw()
}

// Is the computer there? Asked when the page opens, and while it's in view.
function changed() {
  if (!link) return
  if (link.up() > relays) ask()
  relays = link.up()
  draw()
}
function ask() {
  if (!link || document.hidden || !link.up()) return
  if (!asked || here >= asked) asked = Date.now()
  link.send(link.seal("", { do: "hello" }, false))
}
setInterval(() => { ask(); draw() }, 20000)
setInterval(() => {
  const t = view && running(view), el = document.querySelector(".clock")
  if (t && el) el.textContent = clock(t.ms + Date.now() - t.since)
  status()
}, 1000)
document.addEventListener("visibilitychange", () => { if (!document.hidden && link) { opened = Date.now(); link.wake(); ask() } })
addEventListener("online", () => link?.wake())
addEventListener("hashchange", begin)

// Until an answer is late, what was true before still is.
let answered = null, opened = 0
function reachable() {
  if (link && !link.up()) { if (Date.now() - opened > 10000) answered = false }
  else if (asked && here >= asked) answered = true
  else if (asked && Date.now() - asked > 7000) answered = false
  return answered
}
let shown
function status() {
  const r = !navigator.onLine ? "offline" : reachable()
  if (r === shown) return
  shown = r
  $("status").className = r === true ? "on" : r === null ? "" : "off"
  $("status").textContent = !store.get("seed") ? "Non collegato" : r === true ? "Computer collegato" : r === null ? "Mi collego…" : r === "offline" ? "Telefono senza internet" : "Computer non raggiungibile"
  draw()
}

function act(c) {
  c = { id: toText(crypto.getRandomValues(new Uint8Array(9))), at: Date.now(), ...c }
  const event = link.seal(c.id, c)
  outbox.push({ c, event })
  store.set("outbox", outbox)
  link.send(event)
  ask()
  draw()
}

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...kids)
  return e
}
function button(label, inside, onclick, cls = "") {
  const b = el("button", { onclick, className: cls, type: "button" }, inside)
  b.setAttribute("aria-label", label)
  return b
}
const hour = ms => new Date(ms).toLocaleTimeString("it", { hour: "2-digit", minute: "2-digit" })

let view = null
function draw() {
  const main = $("main")
  $("footer").hidden = !state
  $("home").hidden = !state || installed() || !!store.get("home")
  if (!link) return main.replaceChildren(el("div", { className: "empty" }, el("b", {}, "Collega il computer"), "Inquadra con la fotocamera il codice QR che vedi sul computer."))
  if (!state) return main.replaceChildren(el("div", { className: "empty" }, el("b", {}, "Aspetto la lista…"), "Il computer deve essere acceso, almeno la prima volta."))
  // What the computer said, with what it hasn't got yet on top.
  view = structuredClone(state)
  outbox.forEach(o => apply(view, o.c))
  const waiting = new Map(outbox.map(o => [o.c.task || o.c.id, o.c])), parts = [], now = running(view)
  if (reachable() === false || !navigator.onLine) parts.push(el("p", { className: "note" }, `Lista delle ${hour(state.at)}. Quello che fai ora arriva al computer appena si ricollega, con l'orario giusto.`))
  if (now) parts.push(el("section", { className: "run" },
    el("small", {}, [now.key, waiting.has(now.id) ? "IN ATTESA DEL COMPUTER" : "IN CORSO"].filter(Boolean).join(" · ")), el("p", {}, now.title),
    el("div", { className: "clock" }, clock(now.ms + Date.now() - now.since)),
    el("div", { className: "row" }, button("Ferma", "Ferma", () => askStop(now), "main"), button("Completa", "Completa", () => act({ do: "done", task: now.id })))))
  for (const g of view.groups) {
    const tasks = view.tasks.filter(t => t.group === g.id && !t.done && t !== now)
    if (!tasks.length) continue
    const head = el("h2", { className: "g" }, el("span", {}, g.name), el("span", {}, String(tasks.length)))
    if (/^#[0-9a-f]{6}$/i.test(g.color)) head.style.color = g.color
    parts.push(head)
    for (const t of tasks) {
      const c = waiting.get(t.id), info = el("small", {}, [t.key || "Solo nel plugin", t.ms >= 60000 ? short(t.ms) : ""].filter(Boolean).join(" · "))
      if (c) info.append(el("span", { className: "wait" }, ` · ${{ start: "avviato", stop: "fermato", add: "aggiunto" }[c.do]} ${hour(c.at)}, in attesa`))
      parts.push(el("div", { className: "item" },
        button("Completa " + t.title, el("span", { className: "box" }), () => act({ do: "done", task: t.id })),
        el("div", {}, el("p", {}, t.title), info),
        button("Avvia " + t.title, el("span", { className: "play" }), () => act({ do: "start", task: t.id }))))
    }
  }
  if (!view.tasks.some(t => !t.done)) parts.push(el("div", { className: "empty" }, el("b", {}, "Tutto fatto"), "Aggiungi un task qui sotto."))
  if (!installed() && store.get("home")) parts.push(button("Aggiungi alla Home", "Aggiungi alla Home", addHome, "plain"))
  parts.push(button("Scollega questo telefono", "Scollega questo telefono", () => {
    ["seed", "state", "outbox"].forEach(k => localStorage.removeItem("tg." + k))
    history.replaceState(null, "", location.pathname)
    shown = undefined
    begin()
  }, "plain"))
  main.replaceChildren(...parts)
}

// Time stops when Stop is pressed, not when the comment is written.
function askStop(t) {
  const at = Date.now(), d = $("stop")
  $("stop-what").textContent = `${t.key || t.title} · ${short(at - t.since)}. Nella versione vera va su Jira con il tempo.`
  $("comment").value = ""
  d.returnValue = "cancel"
  d.onclose = () => { if (d.returnValue !== "cancel") act({ do: "stop", task: t.id, at, comment: d.returnValue === "save" ? $("comment").value.trim() : "" }) }
  d.showModal()
}

let group = ""
function chips() {
  $("groups").replaceChildren(...state.groups.map(g => {
    const b = el("button", { type: "button", onclick() { group = g.id; chips() } }, g.name)
    b.setAttribute("role", "radio")
    b.setAttribute("aria-checked", g.id === group)
    return b
  }))
}
$("add").onclick = () => {
  if (!state.groups.some(g => g.id === group)) group = state.groups[0].id
  $("title").value = ""
  chips()
  $("new").returnValue = ""
  $("new").showModal()
}
$("new-cancel").onclick = () => $("new").close("")
$("new").onclose = () => { const title = $("title").value.trim(); if ($("new").returnValue === "save" && title) act({ do: "add", title, group }) }

// ---- the Home icon. Android's browsers say when they can add it; an iPhone
// leaves it to the user, who's told how.
let offer = null, added = false
function installed() { return added || navigator.standalone === true || matchMedia("(display-mode: standalone)").matches }
addEventListener("beforeinstallprompt", e => { e.preventDefault(); offer = e })
addEventListener("appinstalled", () => { added = true; draw() })
async function addHome() {
  if (offer) {
    const o = offer
    offer = null  // it can be asked only once
    o.prompt()
    if ((await o.userChoice).outcome === "accepted") { added = true; draw() }
    return
  }
  const steps = apple
    ? ["Tocca Condividi, il quadrato con la freccia in su. Se non lo vedi, tocca prima i tre puntini.", "Scorri e tocca “Aggiungi alla schermata Home”.", "Tocca “Aggiungi”."]
    : ["Apri il menu del browser, di solito i tre puntini.", "Tocca “Aggiungi a schermata Home” o “Installa app”.", "Conferma."]
  $("how-steps").replaceChildren(...steps.map(t => el("li", {}, t)))
  $("how").showModal()
}
$("home-yes").onclick = addHome
$("home-no").onclick = () => { store.set("home", 1); draw() }

function toast(text) {
  $("toast").textContent = text
  $("toast").hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { $("toast").hidden = true }, 6000)
}

begin()
status()
// A new version of the page shows at once, unless something is being typed.
const workers = navigator.serviceWorker, had = !!workers?.controller
workers?.addEventListener("controllerchange", () => { if (had && !document.querySelector("dialog[open]")) location.reload() })
workers?.register("sw.js").then(r => document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}) })).catch(() => {})
