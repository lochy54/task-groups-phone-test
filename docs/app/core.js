// The phone's copy of the list, with what's still on its way shown as done.
// The computer decides: see Phone.js in the plugin. No I/O here.

export const running = list => list.tasks.find(t => t.since) || null

export function apply(list, c) {
  const task = list.tasks.find(t => t.id === c.task), now = running(list)
  const stop = (t, at) => { t.ms += Math.max(0, at - t.since); delete t.since }
  if (c.do === "add") {
    const g = list.groups.find(g => g.id === c.group)
    const type = g?.project && list.types[g.project]?.find(t => t.id === c.type)
    list.tasks.push({ id: c.id, title: c.title, group: c.group || "", ms: 0, ...(type ? { look: type.look } : {}), ...(g?.project ? { logs: true } : {}) })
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
  } else if (c.do === "status" && list.choose?.task === c.task) delete list.choose
}

// Rows in the order of the groups, subtasks under their task.
export function rows(list, group, words = "") {
  const plain = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  const fits = t => !words || plain(`${t.title} ${t.key || ""}`).includes(plain(words))
  const mine = list.tasks.filter(t => t.group === group && !t.since), ids = new Set(mine.map(t => t.id))
  return mine.filter(t => !ids.has(t.under)).flatMap(t => [{ t, sub: false }, ...mine.filter(s => s.under === t.id).map(s => ({ t: s, sub: true }))]).filter(r => fits(r.t))
}

export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), two = n => String(n).padStart(2, "0")
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}
export function short(ms) {
  const m = Math.floor(ms / 60000)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}
