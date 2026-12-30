// The sheet every form is in, and the fields Jira asks. What's being typed in
// stays where it is while the rest is drawn again around it.
import { labelOf, blank, fits } from "./core.js"
import { t } from "./texts.js"

export function el(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props)
  e.append(...kids)
  return e
}
export const button = (label, inside, onclick, cls = "") => el("button", { onclick, className: cls, type: "button", ariaLabel: label }, inside)

const marks = {
  bug: ["#f07178", "M6 1a3 3 0 0 1 3 3v4a3 3 0 0 1-6 0V4a3 3 0 0 1 3-3zM0 5h12v1.5H0z"], story: ["#8be98b", "M2 0h8v12L6 8.5 2 12z"],
  feature: ["#e8cc76", "M6 0l1.8 4 4.2.4-3.200 2.900 1 4.200L6 9.300l-3.800 2.200 1-4.200L0 4.400 4.200 4z"], improvement: ["#8be98b", "M6 0l5 6H8v6H4V6H1z"],
  task: ["#7aa2f7", "M0 0h12v12H0zM2 6l3 3 5-6-1.200-1L5 6.800 3.200 5z"], subtask: ["#7fdbda", "M0 0h8v2H2v6H0zM4 4h8v8H4z"], other: ["#b48ee6", "M6 0a6 6 0 1 1 0 12A6 6 0 0 1 6 0z"]
}
export function mark(look) {
  const [color, path] = marks[look] || marks.other, ns = "http://www.w3.org/2000/svg"
  const svg = document.createElementNS(ns, "svg"), p = document.createElementNS(ns, "path")
  svg.setAttribute("viewBox", "0 0 12 12"); svg.setAttribute("aria-hidden", "true")
  p.setAttribute("d", path); p.setAttribute("fill", color); p.setAttribute("fill-rule", "evenodd")
  svg.append(p)
  return svg
}

function keep(parent, nodes) {
  const want = new Set(nodes)
  for (const n of [...parent.childNodes]) if (!want.has(n)) n.remove()
  nodes.forEach((n, i) => { if (parent.childNodes[i] !== n) parent.insertBefore(n, parent.childNodes[i] || null) })
}

// ---- the sheet. paint() says what's in it now: { title, nodes, say, bad,
// buttons: [{ text, on, cls, off }] }.
let open = null
const $ = id => document.getElementById(id)
export function sheet(paint, closed = () => {}) {
  const s = {
    refresh() {
      if (open !== s) return
      const p = paint()
      $("sheet-title").textContent = p.title
      keep($("sheet-body"), p.nodes.filter(Boolean))
      $("sheet-say").textContent = p.say || ""
      $("sheet-say").className = p.bad ? "bad" : ""
      $("sheet-buttons").replaceChildren(...p.buttons.filter(Boolean).map(b => Object.assign(button(b.text, b.text, b.on, b.cls || ""), { disabled: !!b.off })))
    },
    shut() { if (open === s) $("sheet").close() },
    closed
  }
  if (open) { const was = open; open = null; was.closed() }
  open = s
  s.refresh()
  if (!$("sheet").open) $("sheet").showModal()
  $("sheet").scrollTop = 0
  return s
}
$("sheet").addEventListener("close", () => { const was = open; open = null; was?.closed() })
$("sheet").addEventListener("click", e => { if (e.target === $("sheet")) $("sheet").close() })
$("sheet-form").addEventListener("submit", e => { e.preventDefault(); $("sheet-buttons").querySelector(".main:not(:disabled)")?.click() })
export const sheetOpen = () => open !== null

export const label = text => el("p", {}, text)

export function chips(name, all, chosen, on) {
  return el("div", { className: "chips", role: "radiogroup", ariaLabel: name }, ...all.map(o => {
    const b = el("button", { type: "button", role: "radio", ariaChecked: String(o.id === chosen), onclick: () => on(o.id) }, o.name)
    if (o.look) b.prepend(mark(o.look))
    return b
  }))
}
// A few choices are all in view; many are a menu.
export function choices(name, all, chosen, on) {
  if (all.length <= 8) return chips(name, all, chosen, on)
  const s = el("select", { ariaLabel: name, onchange() { on(s.value) } }, ...all.map(o => el("option", { value: o.id, selected: o.id === chosen }, (o.sub ? "↳ " : "") + o.name)))
  return s
}
export function tick(text, on, onclick) {
  return el("button", { type: "button", role: "checkbox", ariaChecked: String(on), className: "tick", onclick }, el("span", { className: "box" }), text)
}

// ---- Jira's fields. value(id) and set(id, value) hold what's filled in;
// seek(id, text) asks the computer for the choices that match, and found() is
// what it said last. set() draws the sheet again.
export function fieldset({ value, set, seek, found, redraw }) {
  const made = new Map()

  function build(f) {
    const it = { names: new Map(), open: undefined, text: "", node: el("div", { className: "field" }), head: null, body: el("div"), input: null, timer: 0 }
    it.head = button(f.name, "", () => { it.open = !it.open; if (it.open && f.kind === "words") seek(f.id, it.text); redraw() }, "fhead")
    if (["number", "text", "date", "link", "long"].includes(f.kind)) {
      it.input = el(f.kind === "long" ? "textarea" : "input", { maxLength: 250, autocomplete: "off", ariaLabel: f.name, rows: 3 })
      if (f.kind === "date") it.input.type = "date"
      if (f.kind === "link") { it.input.type = "url"; it.input.placeholder = "https://" }
      if (f.kind === "number") it.input.inputMode = "decimal"
      it.input.oninput = () => set(f.id, it.input.value)
    } else {
      it.input = el("input", { type: "search", autocomplete: "off", placeholder: t(f.kind === "words" ? "field.words" : "field.search"), ariaLabel: `${t("find")}: ${f.name}` })
      it.input.oninput = () => {
        it.text = it.input.value.trim()
        redraw()
        clearTimeout(it.timer)
        if (it.f.more || f.kind === "words") it.timer = setTimeout(() => seek(f.id, it.text), 350)
      }
      it.input.onkeydown = e => {
        if (e.key !== "Enter") return
        e.preventDefault()
        it.body.querySelector(".chips button[aria-checked=false]")?.click()
      }
    }
    return it
  }

  function pick(it, f, id) {
    const v = value(f.id)
    if (f.kind === "one" || f.kind === "user") {
      set(f.id, v === id && !f.required ? "" : id)
      it.open = false
    } else {
      const all = f.kind === "words" ? String(v || "").split(/\s+/).filter(Boolean) : [v || []].flat()
      const next = all.includes(id) ? all.filter(x => x !== id) : [...all, id]
      set(f.id, f.kind === "words" ? next.join(" ") : next)
    }
    it.text = it.input.value = ""
    redraw()
  }

  function options(it, f) {
    const v = value(f.id), held = f.kind === "words" ? String(v || "").split(/\s+/).filter(Boolean) : [v ?? []].flat().filter(x => x !== "")
    const said = found(), fresh = said && said.field === f.id && said.text === it.text
    const all = fresh ? said.list : (f.options || []).filter(o => !it.text || fits(o[1], it.text))
    const big = f.kind === "words" || f.more || (f.options || []).length > 8
    const name = id => it.names.get(id) || id
    const chip = (id, on, text = name(id)) => el("button", { type: "button", role: "checkbox", ariaChecked: String(on), onclick: () => pick(it, f, id) }, text)
    const list = big ? [...held.map(id => chip(id, true)), ...all.filter(o => !held.includes(o[0])).slice(0, 12).map(o => chip(o[0], false))]
      : all.map(o => chip(o[0], held.includes(o[0])))
    const word = it.text.split(/\s+/).join("-")
    if (f.kind === "words" && word && !held.includes(word) && !all.some(o => o[0].toLowerCase() === word.toLowerCase())) list.push(chip(word, false, t("field.add", word)))
    const waits = it.text && !fresh && (f.more || f.kind === "words")
    return [big && it.input, el("div", { className: "chips" }, ...list), !list.length && label(t(waits ? "asking" : "field.none"))].filter(Boolean)
  }

  return {
    draw(fields, wrong) {
      return fields.map(f => {
        const key = f.id + "/" + f.kind, v = value(f.id)
        if (!made.has(key)) made.set(key, build(f))
        const it = made.get(key), typed = ["number", "text", "date", "link", "long"].includes(f.kind), bad = wrong.includes(f.id)
        it.f = f
        ;[...(f.options || []), ...(found()?.field === f.id ? found().list : [])].forEach(o => it.names.set(o[0], o[1]))
        if (it.open === undefined) it.open = f.required && blank(v) && !f.hidden
        if (bad) it.open = true
        const text = labelOf({ ...f, options: [...it.names] }, v)
        it.head.textContent = `${f.name}${f.required ? " *" : ""}${text ? ": " + (text.length > 40 ? text.slice(0, 39) + "…" : text) : f.hidden ? ": …" : ""}`
        it.head.ariaExpanded = String(it.open)
        it.node.className = "field" + (it.open ? " open" : "") + (bad ? " bad" : "") + (text ? " has" : "")
        if (typed && document.activeElement !== it.input && it.input.value !== String(v ?? "")) it.input.value = String(v ?? "")
        if (typed && f.hidden) it.input.placeholder = t("hidden")
        keep(it.body, !it.open ? [] : typed ? [it.input] : options(it, f))
        keep(it.node, [it.head, it.body])
        return it.node
      })
    },
    // To the first that isn't right.
    enter(id) { const it = [...made].find(([k]) => k.startsWith(id + "/"))?.[1]; if (it) { it.node.scrollIntoView({ block: "center" }); if (it.input?.isConnected) it.input.focus() } }
  }
}
