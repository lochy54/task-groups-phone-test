import { connect, toSeed, toText } from "./link.js"
import { apply, running, rows, clock, short } from "./core.js"
import { t, speak, pick } from "./texts.js"

const $ = id => document.getElementById(id)
speak(navigator.language)
document.documentElement.lang = pick(navigator.language)
document.querySelectorAll("[data-t]").forEach(e => { e.textContent = t(e.dataset.t) })
$("comment").ariaLabel = t("comment"); $("title").ariaLabel = $("title").placeholder = t("new.name"); $("find").ariaLabel = $("find").placeholder = t("find")

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("tgp." + k)) } catch { return null } },
  set(k, v) { try { localStorage.setItem("tgp." + k, JSON.stringify(v)) } catch {} },
  forget() { ["seed", "state", "outbox"].forEach(k => { try { localStorage.removeItem("tgp." + k) } catch {} }) }
}
// An iPhone gives a page added to Home a storage of its own, so there the key
// stays in the address, which is what the icon opens. Elsewhere it's taken out.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
if (!apple) document.head.append(Object.assign(document.createElement("link"), { rel: "manifest", href: "manifest.webmanifest" }))

let link = null, seed = "", state = null, outbox = [], view = null
let here = 0, asked = 0, relays = 0, answered = null, opened = 0, shown, toastTimer, sure = 0

function begin() {
  const scanned = location.hash.slice(1), known = store.get("seed")
  if (toSeed(scanned) && scanned !== known) { store.forget(); store.set("seed", scanned) }
  seed = toSeed(scanned) ? scanned : known || ""
  if (scanned && !apple) history.replaceState(null, "", location.pathname)
  if (apple && !scanned && seed) history.replaceState(null, "", "#" + seed)
  link?.close()
  link = null; here = asked = relays = 0; answered = null; opened = Date.now(); shown = undefined
  state = store.get("state"); outbox = store.get("outbox") || []
  if (toSeed(seed)) link = connect({ seed: toSeed(seed), side: "phone", waiting: () => outbox.map(o => o.event), got, changed })
  status()
  draw()
}

function unlink() {
  store.forget()
  history.replaceState(null, "", location.pathname)
  begin()
}

function got(m, kept, event) {
  if (Date.now() / 1000 - event.created_at < 20) here = Date.now()
  if (kept && m.unlinked) return unlink()
  if (kept && Array.isArray(m.tasks) && (!state || m.n > state.n)) {
    state = m
    store.set("state", state)
    const known = new Map(m.seen), done = outbox.filter(o => known.has(o.c.id)).map(o => known.get(o.c.id))
    outbox = outbox.filter(o => !known.has(o.c.id))
    store.set("outbox", outbox)
    if (done.includes("late")) toast(t("late"))
    else if (done.includes("gone")) toast(t("gone"))
  }
  draw()
}

// ---- is the computer there? Asked when the page opens, and while it's in view.

function changed() {
  if (!link) return
  if (link.up() > relays) ask()
  relays = link.up()
  status()
}
function ask() {
  if (!link || document.hidden || !link.up()) return
  if (!asked || here >= asked) asked = Date.now()
  link.send(link.seal("", { do: "hello" }, false))
}
// Until an answer is late, what was true before still is.
function reachable() {
  if (link && !link.up()) { if (Date.now() - opened > 10000) answered = false }
  else if (asked && here >= asked) answered = true
  else if (asked && Date.now() - asked > 7000) answered = false
  return answered
}
function status() {
  const r = !link ? "unlinked" : !navigator.onLine ? "offline" : ({ true: "on", false: "off", null: "wait" })[reachable()]
  if (r === shown) return
  shown = r
  $("status").className = r === "on" ? "on" : r === "wait" ? "" : "off"
  $("status").textContent = t(r)
  draw()
}
setInterval(ask, 20000)
setInterval(() => {
  const now = view && running(view), el = document.querySelector(".clock")
  if (now && el) el.textContent = clock(now.ms + Date.now() - now.since)
  status()
}, 1000)
document.addEventListener("visibilitychange", () => { if (!document.hidden && link) { opened = Date.now(); link.wake(); ask() } })
addEventListener("online", () => link?.wake())
addEventListener("hashchange", begin)

// Each command names the one before it, so that they're carried out in order.
function act(c) {
  c = { id: "p" + toText(crypto.getRandomValues(new Uint8Array(12))), at: Date.now(), after: outbox.at(-1)?.c.id, ...c }
  const event = link.seal(c.id, c)
  outbox.push({ c, event })
  store.set("outbox", outbox)
  link.send(event)
  ask()
  draw()
}

// ---- drawing

function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...kids)
  return e
}
function button(label, inside, onclick, cls = "") { return el("button", { onclick, className: cls, type: "button", ariaLabel: label }, inside) }
const empty = (title, about) => el("div", { className: "empty" }, el("b", {}, title), about)
const hour = ms => new Date(ms).toLocaleString(navigator.language, { hour: "2-digit", minute: "2-digit", ...(new Date(ms).toDateString() === new Date().toDateString() ? {} : { day: "numeric", month: "short" }) })
const colored = (e, color) => { if (/^#[0-9a-f]{6}$/i.test(color)) e.style.color = color; return e }

const marks = {
  bug: ["#f07178", "M6 1a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V4a3 3 0 0 1 3-3zM0 5h12v1.5H0z"], story: ["#8be98b", "M2 0h8v12L6 8.5 2 12z"],
  feature: ["#e8cc76", "M6 0l1.8 4 4.2.4-3.200 2.900 1 4.200L6 9.300l-3.800 2.200 1-4.200L0 4.400 4.200 4z"], improvement: ["#8be98b", "M6 0l5 6H8v6H4V6H1z"],
  task: ["#7aa2f7", "M0 0h12v12H0zM2 6l3 3 5-6-1.200-1L5 6.800 3.200 5z"], subtask: ["#7fdbda", "M0 0h8v2H2v6H0zM4 4h8v8H4z"], other: ["#b48ee6", "M6 0a6 6 0 1 1 0 12A6 6 0 0 1 6 0z"]
}
function mark(look) {
  const [color, path] = marks[look] || marks.other, ns = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path")
  svg.setAttribute("viewBox", "0 0 12 12"); svg.setAttribute("aria-hidden", "true")
  p.setAttribute("d", path); p.setAttribute("fill", color); p.setAttribute("fill-rule", "evenodd")
  svg.append(p)
  return svg
}
const nameOf = task => task.title || task.key || t("new.task")

function row({ t: task, sub }, sent) {
  const facts = [task.title ? task.key || (task.logs ? "" : t("own")) : "", task.of, task.ms >= 60000 ? short(task.ms) : ""].filter(Boolean)
  const info = el("small", {}, ...(task.look ? [mark(task.look)] : []), facts.join(" · "))
  const c = sent.get(task.id)
  const say = c ? t("sent." + (c.do === "done" ? "status" : c.do), hour(c.at)) : task.make ? t("make." + task.make) : task.trouble ? t("trouble") : ""
  if (say) info.append(el("span", { className: "wait" }, (facts.length ? " · " : "") + say))
  return el("div", { className: "item" + (sub ? " sub" : "") },
    task.closing ? el("span") : button(`${t("done")}: ${nameOf(task)}`, el("span", { className: "box" }), () => act({ do: "done", task: task.id })),
    el("div", {}, el("p", {}, nameOf(task)), info),
    task.closing ? "" : button(`${t("start")}: ${nameOf(task)}`, el("span", { className: "play" }), () => act({ do: "start", task: task.id })))
}

function draw() {
  const main = $("main")
  $("footer").hidden = !link || !state
  $("home").hidden = !link || !state || installed() || !!store.get("home")
  $("find").hidden = !link || !state || state.tasks.length < 12
  view = null
  if (!link) return main.replaceChildren(empty(t("link.title"), t("link.about")))
  if (!state) return main.replaceChildren(empty(t("first.title"), t("first.about")))
  // What the computer said, with what it hasn't got yet on top.
  view = structuredClone(state)
  outbox.forEach(o => apply(view, o.c))
  const sent = new Map(outbox.map(o => [o.c.task || o.c.id, o.c])), parts = [], now = running(view), words = $("find").hidden ? "" : $("find").value.trim()
  if (shown === "off" || shown === "offline") parts.push(el("p", { className: "note" }, t("note", hour(state.at))))
  if (now) parts.push(el("section", { className: "run" },
    el("small", {}, [now.title ? now.key : "", t(sent.has(now.id) ? "pending" : "running")].filter(Boolean).join(" · ")), el("p", {}, nameOf(now)),
    el("div", { className: "clock" }, clock(now.ms + Date.now() - now.since)),
    el("div", { className: "row" }, button(t("stop"), t("stop"), () => askStop(now), "main"), button(t("done"), t("done"), () => act({ do: "done", task: now.id })))))
  const asks = view.choose && view.tasks.find(x => x.id === view.choose.task)
  if (asks) parts.push(el("section", { className: "home choose" }, el("b", {}, t("choose")), el("p", {}, [asks.key, asks.title].filter(Boolean).join(" ")),
    el("div", { className: "chips" }, ...view.choose.options.map(o => button(o.name, o.name, () => act({ do: "status", task: asks.id, option: o.id }))))))
  let any = 0
  for (const g of [...view.groups, { id: "", name: t("none"), color: "" }]) {
    const list = rows(view, g.id, words)
    if (!list.length) continue
    any += list.length
    parts.push(colored(el("h2", { className: "g" }, el("span", {}, g.name), el("span", {}, String(list.length))), g.color), ...list.map(r => row(r, sent)))
  }
  if (!any && words) parts.push(empty(t("nothing"), ""))
  else if (!any && !now) parts.push(empty(t("empty.title"), t("empty.about")))
  if (view.more) parts.push(el("p", { className: "empty" }, t("more", view.more)))
  if (!installed() && store.get("home")) parts.push(button(t("home.title"), t("home.title"), addHome, "plain"))
  const ready = Date.now() - sure < 5000, label = ready ? t("unlink.sure", outbox.length ? t("unlink.lost") : "") : t("unlink")
  parts.push(button(label, label, () => {
    if (ready) return unlink()
    sure = Date.now()
    setTimeout(draw, 5100)
    draw()
  }, "plain"))
  main.replaceChildren(...parts)
}
$("find").oninput = draw

// Time stops when Stop is pressed, not when the comment is written.
function askStop(task) {
  const at = Date.now(), d = $("stop")
  if (!task.logs) return act({ do: "stop", task: task.id })
  $("stop-what").textContent = t("stop.about", task.key || nameOf(task), short(at - task.since))
  $("comment").value = ""
  d.returnValue = "cancel"
  d.onclose = () => { if (["skip", "save"].includes(d.returnValue)) act({ do: "stop", task: task.id, at, comment: d.returnValue === "save" ? $("comment").value.trim() : "" }) }
  d.showModal()
}

// ---- a new task

let group = null, type = ""
// A few choices are all in view; many are a menu.
function choices(box, label, all, chosen, on) {
  if (all.length > 8) {
    const s = el("select", { ariaLabel: label, onchange() { on(s.value) } }, ...all.map(o => el("option", { value: o.id, selected: o.id === chosen }, o.name)))
    return box.replaceChildren(s)
  }
  const chips = el("div", { className: "chips", role: "radiogroup", ariaLabel: label }, ...all.map(o => {
    const b = el("button", { type: "button", role: "radio", ariaChecked: String(o.id === chosen), onclick: () => on(o.id) }, o.name)
    if (o.look) b.prepend(mark(o.look))
    return b
  }))
  box.replaceChildren(chips)
}
function drawNew() {
  const all = [...state.groups, { id: "", name: t("none") }]
  if (!all.some(g => g.id === group)) group = all[0].id
  choices($("groups"), t("new.group"), all, group, id => { group = id; drawNew() })
  const project = all.find(g => g.id === group).project, types = state.types[project] || []
  $("kind").hidden = !project
  if (!types.some(x => x.id === type)) type = types[0]?.id || ""
  choices($("types"), t("new.type"), types, type, id => { type = id; drawNew() })
}
$("add").onclick = () => {
  $("title").value = ""
  drawNew()
  $("new").returnValue = ""
  $("new").showModal()
}
$("new-cancel").onclick = () => $("new").close("")
$("new").onclose = () => {
  const title = $("title").value.trim(), project = state?.groups.find(g => g.id === group)?.project
  if ($("new").returnValue === "save" && title && link) act({ do: "add", title, group, ...(project && type ? { type } : {}) })
}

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
  $("how-steps").replaceChildren(...[1, 2, 3].map(n => el("li", {}, t((apple ? "apple." : "menu.") + n))))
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
// A new version of the page shows at once, unless something is being typed.
const workers = navigator.serviceWorker, had = !!workers?.controller
workers?.addEventListener("controllerchange", () => { if (had && !document.querySelector("dialog[open]")) location.reload() })
workers?.register("sw.js").then(r => document.addEventListener("visibilitychange", () => { if (!document.hidden) r.update().catch(() => {}) })).catch(() => {})
