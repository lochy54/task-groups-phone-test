// The phone's copy of the list, with what's still on its way shown as done.
// The computer decides: see Phone.js in the plugin. No I/O here.

export const running = list => list.tasks.find(t => t.since) || null
const at = (all, id) => all.find(x => x.id === id)

// Doing it again changes nothing: the list may have it already.
export function apply(list, rest, c) {
  const task = at(list.tasks, c.task), done = at(rest.done, c.task), group = at(list.groups, c.task), note = at(rest.notes, c.task), now = running(list)
  const stop = (t, when) => { t.ms += Math.max(0, when - t.since); delete t.since }
  const drop = keep => { list.tasks = list.tasks.filter(keep); rest.done = rest.done.filter(keep) }
  // Where it goes: a subtask holds none, so there it goes beside it.
  const put = (t, place) => {
    const into = at(list.tasks, place)
    t.group = into ? into.group : place || ""
    if (into) t.under = into.under || into.id
    else { delete t.under; delete t.of }
    return into
  }
  const waits = t => { t.make = "wait"; t.logs = true }

  if (c.do === "add") {
    if (at(list.tasks, c.id)) return
    const t = { id: c.id, title: c.title, group: "", ms: 0 }
    put(t, c.place)
    if (sends(list, c.place) || c.project) waits(t)
    if (t.make && c.type) t.look = c.type.look
    list.tasks.unshift(t)
  } else if (c.do === "note") { if (!at(rest.notes, c.id)) rest.notes.unshift({ id: c.id, text: c.text, at: c.at }) }
  else if (c.do === "group") { if (!at(list.groups, c.id)) list.groups.push({ id: c.id, name: c.title, color: "", size: 0 }) }
  else if (c.do === "rename") {
    if (note) note.text = c.text
    else if (group) group.name = c.text
    else if (task || done) (task || done).title = c.text
  } else if (c.do === "delete") {
    if (note) rest.notes = rest.notes.filter(n => n !== note)
    else if (group) { list.groups = list.groups.filter(g => g !== group); drop(t => t.group !== group.id) }
    else drop(t => t.id !== c.task && t.under !== c.task)
  } else if (c.do === "todo") {
    if (!done) return
    if (done.key) return void (done.closing = true)
    rest.done = rest.done.filter(t => t !== done)
    const { at: _, step: __, ...t } = done
    list.tasks.unshift(t)
  } else if (!task) return
  else if (c.do === "start") {
    if (now === task || (now && now.since > c.at)) return
    if (now) stop(now, c.at)
    task.since = c.at
  } else if (c.do === "stop") { if (task.since) stop(task, c.at) }
  else if (c.do === "done") {
    // Jira may still offer a choice, so one of its own stays until it says.
    if (task.key) { if (task.since) stop(task, c.at) ; task.closing = true }
    else list.tasks = list.tasks.filter(t => t !== task)
  } else if (c.do === "status") { if (list.choose?.task === c.task) delete list.choose }
  else if (c.do === "comment") task.comment = c.comment
  else if (c.do === "move") {
    put(task, c.place)
    delete task.make
    list.tasks.forEach(t => { if (t.under === task.id) t.group = task.group })
    task.logs = !!at(list.groups, task.group)?.project
    if (c.jira) waits(task)
  } else if (c.do === "retry") task.make = "wait"
  else if (c.do === "keep") delete task.make
}

// What a new task there is made as in Jira, or null when it stays here.
export function sends(list, place) {
  const group = at(list.groups, place), it = group ? null : at(list.tasks, place)
  if (!list.jira) return null
  if (group) return group.project ? { project: group.project, kind: "task" } : null
  const task = it && (at(list.tasks, it.under) || it)
  if (!task || (!task.key && !task.make)) return null
  const project = task.key ? task.key.slice(0, task.key.lastIndexOf("-")) : at(list.groups, task.group)?.project || ""
  return { project, kind: "subtask" }
}

// Where one's own task can go: a group, a task that holds others, or neither.
export function places(list, id) {
  const task = at(list.tasks, id), out = []
  if (!task) return out
  const add = p => { if (p.id !== (task.under || task.group)) out.push(p) }
  for (const g of [...list.groups, { id: "", name: "" }]) {
    add({ id: g.id, name: g.name })
    if (!task.kids) list.tasks.filter(t => t.kids && t.group === g.id && !t.under && t.id !== id).forEach(t => add({ id: t.id, name: t.title || t.key, sub: true }))
  }
  return out
}

const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
export const fits = (text, words) => plain(words).split(/\s+/).every(w => plain(text).includes(w))

// Rows in the order of the groups, subtasks under their task.
export function rows(list, group, words = "") {
  const mine = list.tasks.filter(t => t.group === group && !t.since), ids = new Set(mine.map(t => t.id))
  return mine.filter(t => !ids.has(t.under)).flatMap(t => [{ t, sub: false }, ...mine.filter(s => s.under === t.id).map(s => ({ t: s, sub: true }))])
    .filter(r => fits(`${r.t.title} ${r.t.key || ""}`, words))
}

// ---- Jira's fields

export const blank = v => v === undefined || v === null || String(v).trim() === ""

// The ids of those that are missing, or that Jira wouldn't take.
export function wrong(fields, values) {
  return fields.filter(f => {
    const v = values[f.id], s = String(v ?? "").trim()
    if (blank(v)) return f.required && !f.hidden
    if (f.kind === "number") return !/^-?\d+([.,]\d+)?$/.test(s)
    if (f.kind === "date") return !/^\d{4}-\d{2}-\d{2}$/.test(s)
    if (f.kind === "link") return !/^https?:\/\/[^\s/]+\S*$/i.test(s) || s.length > 250
    return false
  }).map(f => f.id)
}
// What a field holds, in words.
export function labelOf(field, value) {
  if (blank(value)) return ""
  if (field.kind === "words") return String(value).trim().split(/\s+/).join(", ")
  return [value].flat().map(v => field.options?.find(o => o[0] === v)?.[1] ?? v).join(", ")
}

export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), two = n => String(n).padStart(2, "0")
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}
export function short(ms) {
  const m = Math.floor(ms / 60000)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}
