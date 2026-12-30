// What a command does to the list. The computer runs it for real; the phone
// runs it on its copy, to show what's still on its way. No I/O here.

export const running = state => state.tasks.find(t => t.since) || null

const stopAt = (task, at) => {
  task.ms += Math.max(0, at - task.since)
  task.since = 0
}

// Changes the state in place and says how it went: "ok", or "gone", "late",
// "idle" or "bad" when there was nothing to do.
export function apply(state, c) {
  if (!c || typeof c.id !== "string" || !Number.isFinite(c.at)) return "bad"
  const task = state.tasks.find(t => t.id === c.task), now = running(state)
  if (c.do === "add") {
    const title = String(c.title || "").replace(/\s+/g, " ").trim().slice(0, 255)
    if (!title || !state.groups.some(g => g.id === c.group)) return "bad"
    state.tasks.push({ id: c.id, title, group: c.group, key: "", ms: 0, since: 0, done: false })
    return "ok"
  }
  if (!["start", "stop", "done"].includes(c.do)) return "bad"
  if (!task || task.done) return "gone"
  if (c.do === "start") {
    if (now === task) return "idle"
    // Pressed before the timer that's on now was started: that one stays.
    if (now && now.since > c.at) return "late"
    if (now) stopAt(now, c.at)
    task.since = c.at
    return "ok"
  }
  if (c.do === "stop" && !task.since) return "idle"
  if (task.since) stopAt(task, c.at)
  if (c.comment) task.comment = String(c.comment).slice(0, 1000)
  if (c.do === "done") task.done = true
  return "ok"
}

// Runs a command once, however many times it arrives. false if it's known.
export function take(state, c, nowMs) {
  if (!c || typeof c.id !== "string" || state.acks.some(a => a[0] === c.id)) return false
  // A phone whose clock is ahead can't start a timer in the future.
  const result = apply(state, { ...c, at: Math.min(c.at, nowMs) })
  state.acks = [...state.acks, [c.id, result]].slice(-300)
  return true
}

export function clock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), two = n => String(n).padStart(2, "0")
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`
}
export function short(ms) {
  const m = Math.floor(ms / 60000)
  return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${m % 60}m`
}
