import test from "node:test"
import assert from "node:assert/strict"
import { apply, take, running, clock, short } from "../docs/core.js"
const make = () => ({ acks: [], groups: [{ id: "g" }], tasks: ["a", "b"].map(id => ({ id, title: id, group: "g", ms: 0, since: 0, done: false })) })
const c = (id, what, task, at, more) => ({ id, do: what, task, at, ...more })

test("start, change task, stop: time is counted from when each was pressed", () => {
  const s = make()
  take(s, c("1", "start", "a", 1000), 9e9)
  take(s, c("2", "start", "b", 61000), 9e9)
  take(s, c("3", "stop", "b", 181000, { comment: "done it" }), 9e9)
  assert.deepEqual(s.tasks.map(t => t.ms), [60000, 120000])
  assert.equal(running(s), null)
  assert.equal(s.tasks[1].comment, "done it")
})
test("a command that arrives twice counts once", () => {
  const s = make()
  take(s, c("1", "start", "a", 0 + 1), 9e9)
  take(s, c("2", "stop", "a", 60001), 9e9)
  assert.equal(take(s, c("1", "start", "a", 1), 9e9), false)
  assert.equal(take(s, c("2", "stop", "a", 60001), 9e9), false)
  assert.equal(s.tasks[0].ms, 60000)
  assert.equal(running(s), null)
})
test("an old start doesn't replace a timer started later", () => {
  const s = make()
  take(s, c("1", "start", "a", 5000), 9e9)
  take(s, c("2", "start", "b", 1000), 9e9)
  assert.equal(running(s).id, "a")
  assert.deepEqual(s.acks[1], ["2", "late"])
})
test("a phone ahead of time can't start in the future", () => {
  const s = make()
  take(s, c("1", "start", "a", 50000), 20000)
  assert.equal(s.tasks[0].since, 20000)
})
test("what makes no sense changes nothing", () => {
  const s = make(), before = JSON.stringify(s)
  for (const x of [null, {}, c("1", "delete", "a", 1), c("2", "start", "zz", 1), c("3", "add", "", 1, { title: " ", group: "g" }), c("4", "add", "", 1, { title: "x", group: "no" }), c("5", "stop", "a", 1)]) assert.notEqual(apply(s, x), "ok")
  assert.equal(JSON.stringify(s), before)
})
test("add and complete", () => {
  const s = make()
  take(s, c("n", "add", undefined, 1, { title: " Buy  milk ", group: "g" }), 9)
  assert.equal(s.tasks[2].title, "Buy milk")
  take(s, c("m", "done", "n", 2), 9)
  assert.equal(s.tasks[2].done, true)
})
test("times", () => { assert.equal(clock(3723000), "1:02:03"); assert.equal(short(4800000), "1h 20m") })
