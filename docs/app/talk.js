// A talk with the computer about what needs Jira's answer meanwhile: the fields
// of a new task, editing, deleting. Each thing said has a number and is said
// again until it's answered; the computer does it once. No I/O here.
export const newId = () => [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(36).padStart(2, "0")).join("")

export function talker({ send, now = Date.now }) {
  let t = null
  function push() {
    t.at = now()
    send({ ...t.m, do: "talk", q: t.q, step: t.step, pass: t.pass })
  }
  return {
    start(m) {
      if (t) this.stop()
      t = { q: newId(), step: 1, pass: "", k: 0, m: { act: "", ...m }, got: false, busy: false, asked: now(), at: 0 }
      push()
    },
    say(more) {
      if (!t) return
      // The computer has yet to answer: it hears the new question instead.
      if (!t.pass) return this.start({ ...t.m, ...more })
      t.step++
      t.m = { ...t.m, act: "", ...more }
      t.got = false
      t.asked = now()
      push()
    },
    heard(a) {
      if (!t || a.q !== t.q || a.step !== t.step || a.k <= t.k) return false
      t.k = a.k
      t.pass ||= a.pass || ""
      t.got = true
      t.busy = !!a.busy
      t.last = now()
      return true
    },
    // Every second or so.
    tick() {
      if (!t) return
      const quiet = now() - t.at
      if (!t.got ? quiet >= 3000 : t.busy ? quiet >= 5000 : quiet >= 45000) push()
    },
    silent: () => !!t && !t.got && now() - t.asked > 12000,
    on: () => !!t,
    stop() {
      if (!t) return
      if (t.pass) { t.step++; t.m = { what: t.m.what, act: "close" }; push() }
      t = null
    }
  }
}
