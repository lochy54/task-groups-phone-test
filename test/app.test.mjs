import test from "node:test"
import assert from "node:assert/strict"
import { apply, rows, running, places, sends, wrong, labelOf } from "../docs/app/core.js"
import { talker } from "../docs/app/talk.js"
import { texts } from "../docs/app/texts.js"
const list = () => ({ jira: true, groups: [{ id: "e", name: "Epic", project: "PRJ", size: 2 }, { id: "h", name: "Home", size: 1 }], types: { "PRJ/task": [{ id: "4", look: "bug" }] }, choose: { task: "a", options: [] },
  tasks: [{ id: "a", title: "Café", key: "PRJ-1", group: "e", ms: 0, kids: 1 }, { id: "b", title: "Sub", group: "e", under: "a", ms: 0 }, { id: "c", title: "Home", group: "h", ms: 0 }] })
const rest = () => ({ done: [{ id: "d", title: "Old", group: "h", ms: 5 }], notes: [{ id: "n", text: "Note", at: 1 }] })
const run = (...cs) => { const l = list(), r = rest(); cs.forEach(c => { apply(l, r, c); apply(l, r, c) }); return Object.assign(l, { rest: r }) }

test("what's on its way shows as done, even when the list has it already", () => {
  const l = run({ do: "start", task: "a", at: 1000 }, { do: "start", task: "c", at: 61000 })
  assert.equal(running(l).id, "c")
  assert.equal(l.tasks[0].ms, 60000)
  assert.equal(run({ do: "done", task: "c", at: 1 }).tasks.length, 2)
  assert.equal(run({ do: "done", task: "a", at: 1 }).tasks[0].closing, true)
  assert.equal(run({ do: "status", task: "a" }).choose, undefined)
  assert.deepEqual(run({ do: "add", id: "n1", title: "New", place: "e", type: { id: "4", look: "bug" }, at: 1 }).tasks.filter(t => t.id === "n1"), [{ id: "n1", title: "New", group: "e", ms: 0, make: "wait", look: "bug", logs: true }])
  assert.equal(run({ do: "stop", task: "gone", at: 1 }).tasks.length, 3)
})
test("everything else the phone does shows at once too", () => {
  assert.equal(run({ do: "add", id: "s", title: "Part", place: "c", at: 1 }).tasks[0].under, "c")
  assert.equal(run({ do: "add", id: "s", title: "Beside", place: "b", at: 1 }).tasks[0].under, "a")
  assert.equal(run({ do: "rename", task: "c", text: "House" }).tasks[2].title, "House")
  assert.equal(run({ do: "rename", task: "h", text: "House" }).groups[1].name, "House")
  assert.equal(run({ do: "rename", task: "n", text: "Other" }).rest.notes[0].text, "Other")
  const m = run({ do: "move", task: "c", place: "e", jira: true })
  assert.deepEqual([m.tasks[2].group, m.tasks[2].make], ["e", "wait"])
  assert.deepEqual(run({ do: "move", task: "c", place: "" }).tasks[2].group, "")
  assert.deepEqual(run({ do: "delete", task: "a" }).tasks.map(t => t.id), ["c"])
  const g = run({ do: "delete", task: "h" })
  assert.deepEqual([g.groups.length, g.tasks.length, g.rest.done.length], [1, 2, 0])
  assert.equal(run({ do: "delete", task: "n" }).rest.notes.length, 0)
  const t = run({ do: "todo", task: "d" })
  assert.deepEqual([t.tasks[0].id, t.rest.done.length], ["d", 0])
  assert.equal(run({ do: "note", id: "x", text: "Hi", at: 1 }).rest.notes[0].text, "Hi")
  assert.equal(run({ do: "group", id: "x", title: "Shop" }).groups.length, 3)
  assert.equal(run({ do: "comment", task: "a", comment: "On it" }).tasks[0].comment, "On it")
})
test("subtasks follow their task, and searching ignores accents", () => {
  assert.deepEqual(rows(list(), "e").map(r => [r.t.id, r.sub]), [["a", false], ["b", true]])
  assert.deepEqual(rows(list(), "e", "cafe").map(r => r.t.id), ["a"])
  assert.deepEqual(rows(run({ do: "start", task: "a", at: 1 }), "e").map(r => [r.t.id, r.sub]), [["b", false]])
})
test("where a task can go, and whether Jira could have it there", () => {
  assert.deepEqual(places(list(), "c").map(p => p.id), ["e", "a", ""])
  assert.deepEqual(places(list(), "a").map(p => p.id), ["h", ""])   // it holds one
  assert.equal(sends(list(), "e").kind, "task")
  assert.deepEqual(sends(list(), "a"), { project: "PRJ", kind: "subtask" })
  assert.equal(sends(list(), "h"), null)
  assert.equal(sends({ ...list(), jira: false }, "e"), null)
})
test("fields not filled in right", () => {
  const f = (id, kind, required) => ({ id, kind, required })
  const all = [f("a", "text", true), f("b", "number"), f("c", "date"), f("d", "link"), f("e", "many", true)]
  assert.deepEqual(wrong(all, { b: "x", c: "1/2", d: "www", e: [] }), ["a", "b", "c", "d", "e"])
  assert.deepEqual(wrong(all, { a: "x", b: "1,5", c: "2027-01-31", d: "https://a.b", e: ["1"] }), [])
  assert.deepEqual(wrong([{ ...f("a", "text", true), hidden: true }], {}), [])
  assert.equal(labelOf({ kind: "many", options: [["1", "One"], ["2", "Two"]] }, ["2", "1"]), "Two, One")
})

test("a talk: said again until answered, and each answer counts once, in order", () => {
  let now = 0
  const sent = [], t = talker({ send: m => sent.push(structuredClone(m)), now: () => now })
  t.start({ what: "edit", id: "a" })
  const q = sent[0].q
  assert.deepEqual([sent[0].step, sent[0].do], [1, "talk"])
  now += 3500; t.tick()
  assert.equal(sent.length, 2)
  assert.equal(t.heard({ q, k: 5, step: 1, pass: "p", busy: false }), true)
  assert.equal(t.heard({ q, k: 4, step: 1 }), false)
  assert.equal(t.heard({ q: "other", k: 9, step: 1 }), false)
  now += 4000; t.tick()
  assert.equal(sent.length, 2)
  t.say({ act: "save", values: { a: "1" } })
  assert.deepEqual([sent[2].step, sent[2].pass, sent[2].act, sent[2].id], [2, "p", "save", "a"])
  assert.equal(t.heard({ q, k: 6, step: 1 }), false)           // from before
  now += 13000; t.tick()
  assert.equal(t.silent(), true)
  assert.equal(sent[3].step, 2)
  assert.equal(t.heard({ q, k: 7, step: 2, busy: true }), true)
  assert.equal(t.silent(), false)
  now += 6000; t.tick()                                        // still busy: asks how it goes
  assert.equal(sent.length, 5)
  t.say({ type: "4" })
  assert.equal(sent[5].act, "")
  t.stop()
  assert.equal(sent.at(-1).act, "close")
  assert.equal(t.heard({ q, k: 99, step: 3 }), false)
})
test("what's changed before the first answer starts over", () => {
  const sent = [], t = talker({ send: m => sent.push(structuredClone(m)), now: () => 0 })
  t.start({ what: "new", place: "e" })
  t.say({ type: "4" })
  assert.notEqual(sent[1].q, sent[0].q)
  assert.deepEqual([sent[1].step, sent[1].type, sent[1].place], [1, "4", "e"])
})
test("both languages say the same things", () => assert.deepEqual(Object.keys(texts.it), Object.keys(texts.en)))
