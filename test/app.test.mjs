import test from "node:test"
import assert from "node:assert/strict"
import { apply, rows, running } from "../docs/app/core.js"
const list = () => ({ groups: [{ id: "e", project: "PRJ" }, { id: "h" }], types: { PRJ: [{ id: "4", look: "bug" }] }, choose: { task: "a", options: [] },
  tasks: [{ id: "a", title: "Café", key: "PRJ-1", group: "e", ms: 0 }, { id: "b", title: "Sub", group: "e", under: "a", ms: 0 }, { id: "c", title: "Home", group: "h", ms: 0 }] })
const run = (...cs) => { const l = list(); cs.forEach(c => apply(l, c)); return l }

test("what's on its way shows as done", () => {
  const l = run({ do: "start", task: "a", at: 1000 }, { do: "start", task: "c", at: 61000 })
  assert.equal(running(l).id, "c")
  assert.equal(l.tasks[0].ms, 60000)
  assert.equal(run({ do: "done", task: "c", at: 1 }).tasks.length, 2)
  assert.equal(run({ do: "done", task: "a", at: 1 }).tasks[0].closing, true)
  assert.equal(run({ do: "status", task: "a" }).choose, undefined)
  assert.deepEqual(run({ do: "add", id: "n", title: "New", group: "e", type: "4", at: 1 }).tasks[3], { id: "n", title: "New", group: "e", ms: 0, look: "bug", logs: true })
  assert.equal(run({ do: "stop", task: "gone", at: 1 }).tasks.length, 3)
})
test("subtasks follow their task, and searching ignores accents", () => {
  assert.deepEqual(rows(list(), "e").map(r => [r.t.id, r.sub]), [["a", false], ["b", true]])
  assert.deepEqual(rows(list(), "e", "cafe").map(r => r.t.id), ["a"])
  assert.deepEqual(rows(run({ do: "start", task: "a", at: 1 }), "e").map(r => [r.t.id, r.sub]), [["b", false]])
})
