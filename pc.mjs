#!/usr/bin/env node
// Plays the part of the plugin, with made-up tasks. It never touches the real
// plugin's files, or Jira.
//   node pc.mjs            run it          node pc.mjs qr      show the QR code
//   node pc.mjs list       what it holds   node pc.mjs unlink  a new key
//   node pc.mjs start 2 | stop             change the timer from the computer
import fs from "node:fs"
import path from "node:path"
import os from "node:os"
import readline from "node:readline"
import { randomBytes } from "node:crypto"
import { execFileSync, spawn } from "node:child_process"
import { connect, toText, toSeed, RELAYS } from "./docs/link.js"
import { take, running, short } from "./docs/core.js"

const PAGE = process.env.TG_PAGE || "https://lochy54.github.io/task-groups-phone-test/"
const dir = process.env.TG_DIR || path.join(os.homedir(), ".local/share/task-groups-phone-test"), file = path.join(dir, "state.json")
const task = (id, title, group, key, min) => ({ id, title, group, key, ms: min * 60000, since: 0, done: false })
const fresh = () => ({
  seed: toText(randomBytes(32)), n: 0, sentAt: 0, acks: [],
  groups: [{ id: "shop", name: "Rifacimento checkout", color: "#b48ee6" }, { id: "home", name: "Casa", color: "#7fdbda" }],
  tasks: [task("t1", "Validare il modulo di pagamento", "shop", "SHOP-31", 0), task("t2", "Completamento indirizzi", "shop", "SHOP-34", 80), task("t3", "Carte salvate", "shop", "SHOP-29", 45), task("t4", "Chiamare per la caldaia", "home", "", 0), task("t5", "Prenotare il dentista", "home", "", 0)]
})
function save(s) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 })
  fs.writeFileSync(file + ".new", JSON.stringify(s, null, 1), { mode: 0o600 })
  fs.renameSync(file + ".new", file)
}
const load = () => { try { return JSON.parse(fs.readFileSync(file, "utf8")) } catch (e) { if (e.code !== "ENOENT") throw e; const s = fresh(); save(s); return s } }
const say = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a)

const [what = "run", which] = process.argv.slice(2), s = load()
if (what === "list") {
  s.tasks.forEach((t, i) => console.log(i + 1, t.since ? "▶" : t.done ? "✓" : " ", t.title, short(t.ms + (t.since ? Date.now() - t.since : 0)), t.comment ? `“${t.comment}”` : ""))
} else if (what === "qr") {
  const png = path.join(dir, "qr.png")
  // The link goes in by stdin: it holds the key.
  execFileSync("qrencode", ["-s", "10", "-m", "4", "-o", png], { input: PAGE + "#" + s.seed })
  fs.chmodSync(png, 0o600)
  console.log(png)
} else if (what === "unlink") {
  s.seed = toText(randomBytes(32)); s.acks = []; save(s)
  console.log("New key. Restart it, and scan the code again.")
} else if (what === "start" || what === "stop") {
  const t = what === "stop" ? running(s) : s.tasks[which - 1]
  if (!t) { console.log("No such task"); process.exit(1) }
  const c = { id: toText(randomBytes(9)), do: what, task: t.id, at: Date.now() }
  let link, e
  link = connect({ seed: toSeed(s.seed), side: "phone", waiting: () => [e], got() {} })
  e = link.seal(c.id, c)
  setTimeout(() => process.exit(link.up() ? 0 : 1), 4000)
} else run()

function run() {
  // What the plugin will do: the helper has the key and the network, this has
  // the list.
  const helper = spawn(new URL("helper/phone_link.py", import.meta.url).pathname, { stdio: ["pipe", "pipe", "inherit"] })
  const tell = m => helper.stdin.write(JSON.stringify(m) + "\n")
  let due
  const publish = () => {
    s.n++
    s.sentAt = Math.max(Math.floor(Date.now() / 1000), s.sentAt + 1)
    save(s)
    tell({ state: { n: s.n, at: Date.now(), groups: s.groups, tasks: s.tasks.filter(t => !t.done), acks: s.acks }, at: s.sentAt })
  }
  tell({ seed: s.seed, relays: RELAYS })
  publish()
  say("ready,", s.tasks.length, "tasks")
  readline.createInterface({ input: helper.stdout }).on("line", line => {
    const m = JSON.parse(line), c = m.command
    if (!c) return say(line)
    if (!take(s, c, Date.now())) return
    save(s)
    const how = s.acks.at(-1)[1], t = s.tasks.find(t => t.id === (c.task || c.id))
    say(c.do, t ? t.title : "", how, `${((Date.now() - c.at) / 1000).toFixed(1)}s after it was pressed`)
    if (how === "ok" && !process.env.TG_QUIET) spawn("notify-send", ["Dal telefono", { start: "Avviato: ", stop: "Fermato: ", done: "Completato: ", add: "Aggiunto: " }[c.do] + t.title], { stdio: "ignore" }).on("error", () => {})
    clearTimeout(due)
    due = setTimeout(publish, 150)
  })
  helper.on("exit", code => { say("helper ended", code); process.exit(1) })
}
