import { connect, toSeed } from "./link.js"
import { apply, running, rows, fits, clock, short } from "./core.js"
import { talker, newId } from "./talk.js"
import { el, button, mark, sheetOpen } from "./sheet.js"
import { forms } from "./forms.js"
import { t, speak, pick } from "./texts.js"

const $ = id => document.getElementById(id)
speak(navigator.language)
document.documentElement.lang = pick(navigator.language)
document.querySelectorAll("[data-t]").forEach(e => { e.textContent = t(e.dataset.t) })
$("comment").ariaLabel = t("comment"); $("find").ariaLabel = $("find").placeholder = t("find")

const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("tgp." + k)) } catch { return null } },
  set(k, v) { try { localStorage.setItem("tgp." + k, JSON.stringify(v)) } catch {} },
  forget() { ["seed", "state", "rest", "outbox"].forEach(k => { try { localStorage.removeItem("tgp." + k) } catch {} }) }
}
// An iPhone gives a page added to Home a storage of its own, so there the key
// stays in the address, which is what the icon opens. Elsewhere it's taken out.
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
if (!apple) document.head.append(Object.assign(document.createElement("link"), { rel: "manifest", href: "manifest.webmanifest" }))

let link = null, seed = "", state = null, rest = null, outbox = [], view = null, tab = "open", picked = ""
let here = 0, asked = 0, relays = 0, answered = null, opened = 0, shown, toastTimer, sure = 0, quiet = false, said = 0

function begin() {
  const scanned = location.hash.slice(1), known = store.get("seed")
  if (toSeed(scanned) && scanned !== known) { store.forget(); store.set("seed", scanned) }
  seed = toSeed(scanned) ? scanned : known || ""
  if (scanned && !apple) history.replaceState(null, "", location.pathname)
  if (apple && !scanned && seed) history.replaceState(null, "", "#" + seed)
  link?.close()
  link = null; here = asked = relays = 0; answered = null; opened = Date.now(); shown = undefined
  state = store.get("state"); rest = store.get("rest"); outbox = store.get("outbox") || []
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
  if (!kept && m.answer) { if (talk.heard(m.answer)) sheets.heard(m.answer) ; return status() }
  if (kept && Array.isArray(m.notes) && (!rest || m.n > rest.n)) store.set("rest", rest = m)
  else if (kept && Array.isArray(m.tasks) && (!state || m.n > state.n)) store.set("state", state = m)
  else return
  // Confirmed once both have it: the list says which of the rest goes with it.
  if (state && whole()) {
    const known = new Map(state.seen), done = outbox.filter(o => known.has(o.c.id)).map(o => known.get(o.c.id))
    outbox = outbox.filter(o => !known.has(o.c.id))
    store.set("outbox", outbox)
    const told = ["late", "more", "taken", "bad", "gone"].find(h => done.includes(h))
    if (told) toast(t(told === "more" ? "more.how" : told))
  }
  draw()
}

const whole = () => !state.rest || (rest && rest.n >= state.rest)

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
  said = Date.now()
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
// A relay may drop one, so it's asked again sooner while there's no answer.
setInterval(() => { if (asked > here && Date.now() - asked < 15000 && Date.now() - said > 2000) ask() }, 500)
setInterval(() => {
  const now = view && running(view), el = document.querySelector(".clock")
  if (now && el) el.textContent = clock(now.ms + Date.now() - now.since)
  status()
  const was = talk.silent()
  talk.tick()
  if (was !== quiet) { quiet = was; sheets.hushed() }
}, 1000)
document.addEventListener("visibilitychange", () => { if (!document.hidden && link) { opened = Date.now(); link.wake(); ask() } })
addEventListener("online", () => link?.wake())
addEventListener("hashchange", begin)

// Each command names the one before it, so that they're carried out in order.
function act(c) {
  c = { id: newId(), at: Date.now(), after: outbox.at(-1)?.c.id, ...c }
  const event = link.seal(c.id, c)
  outbox.push({ c, event })
  store.set("outbox", outbox)
  link.send(event)
  ask()
  draw()
}

// ---- drawing

const empty = (title, about) => el("div", { className: "empty" }, el("b", {}, title), about)
const hour = ms => new Date(ms).toLocaleString(navigator.language, { hour: "2-digit", minute: "2-digit", ...(new Date(ms).toDateString() === new Date().toDateString() ? {} : { day: "numeric", month: "short" }) })
const colored = (e, color) => { if (/^#[0-9a-f]{6}$/i.test(color)) e.style.color = color; return e }
const nameOf = task => task.title || task.key || t("new.task")

const talk = talker({ send: m => { if (link?.up()) link.send(link.seal("", m, false)) } })
const sheets = forms({ talk, act, toast, nameOf, short, view: () => view })

function toggle(id) { picked = picked === id ? "" : id; draw() }
// A line of actions under what was tapped.
const acts = list => el("div", { className: "acts" }, ...list.filter(Boolean).map(([key, on]) => typeof on === "string" ? el("a", { href: on, target: "_blank", rel: "noopener noreferrer" }, t(key)) : button(t(key), t(key), on, key === "do.delete" ? "danger" : "")))
const issue = key => key && /^[a-z0-9][a-z0-9-]*\.atlassian\.net$/.test(view.site || "") && /^[A-Z][A-Z0-9_]*-\d+$/.test(key) ? ["do.open", `https://${view.site}/browse/${key}`] : null

function actions(task, done) {
  const own = !task.key
  return acts([
    task.make === "stuck" && ["do.fix", () => sheets.fix(task)],
    done && !task.closing && ["do.reopen", () => act({ do: "todo", task: task.id })],
    !done && task.logs && ["do.comment", () => sheets.comment(task)],
    own ? ["do.rename", () => sheets.rename(task, task.title)] : ["do.edit", () => sheets.edit(task.id, task.title)],
    !own && ["do.status", () => sheets.status(task)],
    !done && !task.under && !task.of && ["do.sub", () => sheets.add(task.id)],
    own && !done && ["do.move", () => sheets.move(task)],
    task.make === "wait" && ["do.keep", () => act({ do: "keep", task: task.id })],
    issue(task.key),
    ["do.delete", () => own ? sheets.remove(task.id, nameOf(task), task.kids || 0) : sheets.removeInJira(task.id, nameOf(task))]
  ])
}

function row({ t: task, sub }, sent, done) {
  const facts = [task.title ? task.key || (task.logs ? "" : t("own")) : "", task.step || (task.doing ? t("doing") : ""), task.of, task.ms >= 60000 ? short(task.ms) : ""].filter(Boolean)
  const info = el("small", {}, ...(task.look ? [mark(task.look)] : []), facts.join(" · "))
  const c = sent.get(task.id)
  const say = c ? ["start", "stop", "add", "done", "status"].includes(c.do) ? t("sent." + (c.do === "done" ? "status" : c.do), hour(c.at)) : t("sent.wait") : task.make ? t("make." + task.make) : task.trouble ? t("trouble") : ""
  if (say) info.append(el("span", { className: "wait" }, (facts.length ? " · " : "") + say))
  const on = picked === task.id, box = el("span", { className: "box" + (done ? " full" : "") })
  return [el("div", { className: "item" + (sub ? " sub" : "") + (on ? " on" : "") },
    task.closing ? el("span", { className: "gap" }) : button(`${t(done ? "do.reopen" : "done")}: ${nameOf(task)}`, box, () => act({ do: done ? "todo" : "done", task: task.id })),
    el("button", { type: "button", className: "what", ariaExpanded: String(on), onclick: () => toggle(task.id) }, el("p", {}, nameOf(task)), info),
    task.closing || done ? "" : button(`${t("start")}: ${nameOf(task)}`, el("span", { className: "play" }), () => act({ do: "start", task: task.id }))), ...(on ? [actions(task, done)] : [])]
}
function heading(g, count) {
  if (!g.id) return [colored(el("h2", { className: "g" }, el("span", {}, g.name), el("span", {}, String(count))), "")]
  const on = picked === g.id
  return [el("h2", { className: "g" + (on ? " on" : "") }, colored(el("button", { type: "button", ariaExpanded: String(on), onclick: () => toggle(g.id) }, el("span", {}, g.name), el("span", {}, String(count))), g.color)),
    ...(on ? [acts([["do.add", () => sheets.add(g.id)], g.key ? ["do.edit", () => sheets.edit(g.id, g.name === g.key ? "" : g.name)] : ["do.rename", () => sheets.rename(g, g.name)], issue(g.key),
      ["do.delete", () => g.key ? sheets.removeInJira(g.id, g.name) : sheets.remove(g.id, g.name, g.size)]])] : [])]
}
function noteRow(n, sent) {
  const on = picked === n.id
  return [el("div", { className: "item note-row" + (on ? " on" : "") }, el("button", { type: "button", className: "what", ariaExpanded: String(on), onclick: () => toggle(n.id) }, el("p", {}, n.text), el("small", {}, hour(n.at), ...(sent.has(n.id) ? [el("span", { className: "wait" }, " · " + t("sent.wait"))] : [])))),
    ...(on ? [acts([["do.edit", () => sheets.note(n)], ["do.copy", () => navigator.clipboard?.writeText(n.text).then(() => toast(t("copied")), () => {})], ["do.delete", () => sheets.remove(n.id, n.text, 0)]])] : [])]
}

function draw() {
  const main = $("main"), linked = !!link && !!state
  $("footer").hidden = $("tabs").hidden = !linked
  $("home").hidden = !linked || installed() || !!store.get("home")
  $("find").hidden = !linked || state.tasks.length + (rest?.done.length || 0) + (rest?.notes.length || 0) < 12
  view = null
  if (!link) return main.replaceChildren(empty(t("link.title"), t("link.about")))
  if (!state) return main.replaceChildren(empty(t("first.title"), t("first.about")))
  // What the computer said, with what it hasn't got yet on top.
  view = structuredClone(state)
  view.rest = structuredClone(rest || { done: [], notes: [], moreDone: 0, moreNotes: 0 })
  const known = new Set(state.seen.map(s => s[0])), spare = structuredClone(state)
  outbox.forEach(o => apply(known.has(o.c.id) ? spare : view, view.rest, o.c))
  $("add").textContent = t(tab === "notes" ? "add.note" : "add")
  $("add-group").hidden = tab === "notes"
  $("tabs").replaceChildren(...["open", "done", "notes"].map(k => el("button", { type: "button", ariaPressed: String(k === tab), onclick: () => { tab = k; picked = ""; draw(); scrollTo(0, 0) } }, t("tab." + k))))
  const sent = new Map(outbox.map(o => [o.c.task || o.c.id, o.c])), parts = [], now = running(view), words = $("find").hidden ? "" : $("find").value.trim()
  if (shown === "off" || shown === "offline") parts.push(el("p", { className: "note" }, t("note", hour(state.at))))
  else if (view.bad) parts.push(el("p", { className: "note" }, t(["setup", "refused"].includes(view.bad) ? "jira." + view.bad : ["auth", "site"].includes(view.bad) ? "why." + view.bad : "jira.other")))
  if (now) parts.push(el("section", { className: "run" },
    el("small", {}, [now.title ? now.key : "", t(sent.has(now.id) ? "pending" : "running")].filter(Boolean).join(" · ")), el("p", {}, nameOf(now)),
    el("div", { className: "clock" }, clock(now.ms + Date.now() - now.since)), ...(now.comment ? [el("small", { className: "said" }, now.comment)] : []),
    el("div", { className: "row" }, button(t("stop"), t("stop"), () => askStop(now), "main"), button(t("done"), t("done"), () => act({ do: "done", task: now.id })), el("button", { type: "button", className: "dots", ariaLabel: t("do.more"), ariaExpanded: String(picked === now.id), onclick: () => toggle(now.id) }, "⋯")),
    ...(picked === now.id ? [actions(now, false)] : [])))
  const asks = view.choose && view.tasks.find(x => x.id === view.choose.task)
  if (asks) parts.push(el("section", { className: "home choose" }, el("b", {}, t("choose")), el("p", {}, [asks.key, asks.title].filter(Boolean).join(" ")),
    el("div", { className: "chips" }, ...view.choose.options.map(o => button(o.name, o.name, () => act({ do: "status", task: asks.id, option: o.id }))))))
  // Looking for something looks everywhere.
  const groups = [...view.groups, { id: "", name: t("none"), color: "" }]
  let any = 0
  if (tab === "open" || words) for (const g of groups) {
    const list = rows(view, g.id, words)
    if (!list.length && (words || !g.id)) continue
    any += list.length + 1
    parts.push(...heading(g, list.length), ...list.flatMap(r => row(r, sent)))
  }
  if (tab === "done" || words) {
    const found = view.rest.done.filter(d => fits(`${d.title} ${d.key || ""}`, words))
    if (words && found.length) parts.push(el("h2", { className: "g" }, t("tab.done")))
    any += found.length
    parts.push(...found.flatMap(d => row({ t: { ...d, of: d.of || view.groups.find(g => g.id === d.group)?.name || "" }, sub: false }, sent, true)))
    if (!words && view.rest.moreDone) parts.push(el("p", { className: "empty" }, t("more", view.rest.moreDone)))
  }
  if (tab === "notes" || words) {
    const found = view.rest.notes.filter(n => fits(n.text, words))
    if (words && found.length) parts.push(el("h2", { className: "g" }, t("tab.notes")))
    any += found.length
    parts.push(...found.flatMap(n => noteRow(n, sent)))
    if (!words && view.rest.moreNotes) parts.push(el("p", { className: "empty" }, t("more", view.rest.moreNotes)))
  }
  if (!any && words) parts.push(empty(t("nothing"), ""))
  else if (!any && tab === "notes") parts.push(empty(t("note.empty"), t("note.about")))
  else if (!any && tab === "done") parts.push(empty(t("done.empty"), ""))
  else if (!any && !now) parts.push(empty(t("empty.title"), t("empty.about")))
  if (view.more && tab === "open") parts.push(el("p", { className: "empty" }, t("more", view.more)))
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
$("add").onclick = () => tab === "notes" ? sheets.note() : sheets.add(view.groups.some(g => g.id === picked) ? picked : view.groups[0]?.id || "")
$("add-group").onclick = () => sheets.group()

// Time stops when Stop is pressed, not when the comment is written.
function askStop(task) {
  const at = Date.now(), d = $("stop")
  if (!task.logs) return act({ do: "stop", task: task.id })
  $("stop-what").textContent = t("stop.about", task.key || nameOf(task), short(at - task.since))
  $("comment").value = task.comment || ""
  d.returnValue = "cancel"
  d.onclose = () => { if (["skip", "save"].includes(d.returnValue)) act({ do: "stop", task: task.id, at, comment: d.returnValue === "save" ? $("comment").value.trim() : "" }) }
  d.showModal()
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
