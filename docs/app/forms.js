// What can be done to a task, a group or a note, each in its sheet. app gives
// the list as shown, act() for what the computer does by itself, even later,
// and talk for what needs Jira's answer now.
import { sheet, el, label, chips, choices, tick, fieldset } from "./sheet.js"
import { sends, places, wrong, blank } from "./core.js"
import { t, texts } from "./texts.js"

export function forms(app) {
  const { talk, act, toast } = app
  let hear = null, hushed = () => {}
  const say = (key, ...v) => ({ say: t(key, ...v), bad: false }), bad = (key, ...v) => ({ say: t(key, ...v), bad: true })
  // Why Jira couldn't, in the words for this kind of thing.
  const why = (kind, a) => ({ say: t(texts.en["why." + kind + a.problem] ? "why." + kind + a.problem : "why." + a.problem) + (a.detail ? " " + a.detail : ""), bad: true })
  const cancel = s => ({ text: t("cancel"), on: () => s().shut() })

  // A sheet that talks with the computer. got(answer) hears each answer.
  function talking(first, paint, got) {
    let s, again = false
    hear = a => {
      if (a.lost) { again = true; talk.start(first()); return s.refresh() }
      got(a)
      s?.refresh()
    }
    const mine = hear
    hushed = () => s?.refresh()
    s = sheet(() => {
      const p = paint()
      if (talk.silent()) return { ...p, ...bad(p.later ? "later" : "silent") }
      return again && !p.say ? { ...p, ...bad("lost") } : p
    }, () => { if (hear === mine) { hear = null; hushed = () => {}; talk.stop() } })
    if (first()) talk.start(first())
    s.refresh()
    return s
  }

  const field = (id, props) => el(id, { autocomplete: "off", ...props })
  const typed = (props, tag = "input") => field(tag, { maxLength: 255, enterKeyHint: "done", ...props })

  // What Jira's fields hold: as answered, with what the user changed on top.
  function filling(refresh, after = () => {}) {
    const f = { answer: null, touched: {}, bad: [],
      value: id => id in f.touched ? f.touched[id] : f.answer?.values?.[id],
      fields: () => (f.answer?.fields || []).map(x => x.id === "assignee" ? { ...x, name: t("assignee") } : x),
      draw: () => f.set.draw(f.fields(), f.bad),
      check() {
        f.bad = wrong(f.fields(), Object.fromEntries(f.fields().map(x => [x.id, f.value(x.id)])))
        if (f.bad.length) { refresh(); f.set.enter(f.bad[0]) }
        return !f.bad.length
      } }
    f.set = fieldset({ value: f.value, redraw: refresh, found: () => f.answer?.found, seek: (field, text) => talk.say({ seek: { field, text } }),
      set(id, v) { f.touched[id] = v; f.bad = f.bad.filter(b => b !== id); after(id); refresh() } })
    return f
  }
  // The project, looked for among many.
  function projects(refresh, get, set) {
    const f = fieldset({ value: get, redraw: refresh, found: () => get.answer()?.found, seek: (field, text) => talk.say({ seek: { field, text } }), set: (_, v) => set(v) })
    return () => {
      const a = get.answer()
      return a?.projects?.length ? f.draw([{ id: "project", name: t("new.project"), kind: "one", required: true, options: a.projects, more: a.manyProjects }], []) : []
    }
  }

  // ---- a new task

  function add(place) {
    const sub = app.view().tasks.find(x => x.id === place), name = typed({ placeholder: t("new.name"), ariaLabel: t("new.name") })
    let s, loose = false, project = "", type = "", missing = false
    const refresh = () => s?.refresh(), fill = filling(refresh)
    const makes = () => place === "" ? (loose && app.view().jira ? { project: project || fill.answer?.project || app.view().usual || "", kind: "task" } : null) : sends(app.view(), place)
    const first = () => makes() ? { what: "new", place, project: place === "" ? project : "", type } : null
    const types = m => fill.answer?.types?.length && fill.answer.project === m.project && fill.answer.kind === m.kind ? fill.answer.types : app.view().types[m.project + "/" + m.kind] || []
    const chosen = all => all.find(x => x.id === type) || all[0]
    function again() {
      fill.answer = null
      missing = false
      first() ? talk.start(first()) : talk.stop()
      refresh()
    }
    const get = Object.assign(() => makes()?.project || "", { answer: () => fill.answer })
    const pickProject = projects(refresh, get, v => { project = v; type = ""; again() })
    function save() {
      const title = name.value.trim(), m = makes()
      if (!title) return name.focus()
      if (m && !m.project) { missing = true; return refresh() }
      const ready = m && fill.answer?.ready
      if (ready && !fill.check()) return
      const c = { do: "add", title, place }
      if (m) {
        const pick = chosen(types(m))
        if (pick) c.type = { id: pick.id, name: pick.name, look: pick.look }
        if (place === "") c.project = m.project
        if (ready && fill.fields().length) c.fill = Object.fromEntries(fill.fields().map(f => [f.id, fill.value(f.id) ?? ""]))
      }
      act(c)
      s.shut()
    }
    s = talking(first, () => {
      const m = makes(), a = fill.answer, all = m ? types(m) : [], groups = [...app.view().groups, { id: "", name: t("none") }]
      return {
        title: sub ? t("sub.title", app.nameOf(sub)) : t("new.title"), later: true,
        nodes: [name, ...(sub ? [] : [label(t("new.group")), choices(t("new.group"), groups, place, id => { place = id; type = ""; again() })]),
          place === "" && app.view().jira && tick(t("toJira"), loose, () => { loose = !loose; again() }),
          ...(m && place === "" ? pickProject() : []),
          ...(all.length > 1 ? [label(t("new.type")), chips(t("new.type"), all, chosen(all).id, id => { type = id; again() })] : []),
          ...(m ? [el("div", { className: "fields" }, ...fill.draw())] : [])],
        ...(!m ? say("stays") : missing && !m.project ? bad("new.noproject") : a?.problem ? why("", a) : fill.bad.length ? bad("field.wrong") : a?.ready ? say("new.jira") : say("asking")),
        buttons: [cancel(() => s), { text: t("new.add"), cls: "main", on: save }]
      }
    }, a => { fill.answer = a })
    name.focus()
  }

  // Jira turned it down: what it wants, or why.
  function fix(task) {
    let s
    const refresh = () => s?.refresh(), fill = filling(refresh)
    s = talking(() => ({ what: "fix", id: task.id }), () => {
      const a = fill.answer
      return {
        title: a?.why === "fields" ? t("fix.title") : app.nameOf(task), nodes: [a?.why && label(t("create.task." + a.why) + (a.detail ? " " + a.detail : "")), el("div", { className: "fields" }, ...fill.draw())],
        ...(!a ? say("asking") : a.problem ? why("", a) : !a.ready ? say("asking") : fill.bad.length ? bad("field.wrong") : {}),
        buttons: [{ text: t("do.keep"), on: () => { act({ do: "keep", task: task.id }); s.shut() } },
          { text: t("retry"), cls: "main", off: !a?.ready, on: () => {
            if (!fill.check()) return
            act({ do: "retry", task: task.id, ...(fill.fields().length ? { fill: Object.fromEntries(fill.fields().map(f => [f.id, fill.value(f.id) ?? ""])) } : {}) })
            s.shut()
          } }, cancel(() => s)]
      }
    }, a => { fill.answer = a; if (a.done) s?.shut() })
  }

  // ---- editing

  // What's in Jira already: a task's, or an epic's group.
  function edit(id, title) {
    const name = typed({ value: title || "", ariaLabel: t("name") })
    let s, renamed = false, type = "", bare = false
    name.oninput = () => { renamed = true; bare = false }
    const refresh = () => s?.refresh(), fill = filling(refresh)
    function save() {
      const a = fill.answer
      bare = renamed && !name.value.trim() && !a.hidden
      if (bare) return refresh()
      if (!fill.check()) return
      talk.say({ act: "save", type: type || a.type || "", values: fill.touched, ...(renamed && name.value.trim() ? { name: name.value.trim() } : {}) })
      refresh()
    }
    s = talking(() => ({ what: "edit", id }), () => {
      const a = fill.answer, form = !!a?.fields?.length || !!a?.ready
      name.disabled = !!a?.saving
      return {
        title: t("edit.title"),
        nodes: [name, ...(a?.types?.length ? [label(t("new.type")), chips(t("new.type"), a.types, type || a.type, x => { type = x; talk.say({ type: x }); refresh() })] : []), el("div", { className: "fields" }, ...fill.draw())],
        ...(!a ? say("asking") : bare ? bad("field.wrong") : a.saving ? say("saving") : a.problem ? why("edit.", a) : a.blocked?.length ? bad("edit.type.blocked", a.blocked.join(", ")) : a.shuffles ? bad("edit.type.subtasks")
          : a.busy || !form || !a.ready ? say("asking") : fill.bad.length || a.wrong?.length ? bad("field.wrong") : "assignee" in fill.touched && fill.touched.assignee !== a.values.assignee ? say("edit.assignee.other") : {}),
        buttons: [cancel(() => s), { text: t("save"), cls: "main", off: !a?.ready || a.busy, on: save }]
      }
    }, a => {
      if (a.done) { toast(t("saved")); return s?.shut() }
      fill.answer = a
      if (a.hidden) name.placeholder = t("hidden")
      if (a.name !== undefined && !renamed) name.value = a.name
      if (a.wrong?.length) fill.bad = a.wrong.filter(x => x !== "name")
    })
  }

  // One line or more of the user's own, sent as it is.
  function text(title, about, value, long, empty, send) {
    const input = typed({ value, maxLength: 2000, placeholder: about, ariaLabel: about, rows: long ? 6 : 3 }, "textarea")
    const s = sheet(() => ({ title, nodes: [input], buttons: [{ text: t("cancel"), on: () => s.shut() }, { text: t("save"), cls: "main", on: () => {
      const v = input.value.trim()
      if (!v && !empty) return input.focus()
      if (v !== value) send(v)
      s.shut()
    } }] }))
    input.focus()
  }
  const rename = (it, name) => text(t("rename.title"), t("name"), name, false, false, v => act({ do: "rename", task: it.id, text: v }))
  const note = n => text(t("note.title"), t("note.name"), n?.text || "", true, false, v => act(n ? { do: "rename", task: n.id, text: v } : { do: "note", text: v }))
  const comment = task => text(t("comment.title"), t("comment.about"), task.comment || "", false, true, v => act({ do: "comment", task: task.id, comment: v.replace(/\s+/g, " ").slice(0, 250) }))

  // ---- moving one's own

  function move(task) {
    const all = places(app.view(), task.id).map(p => ({ ...p, name: p.name || t("none") }))
    let place = null, toJira = false, type = "", s
    const makes = () => place === null ? null : sends(app.view(), place), types = m => m && app.view().types[m.project + "/" + m.kind] || []
    s = sheet(() => {
      const m = makes(), list = toJira ? types(m) : []
      return {
        title: t("move.title", app.nameOf(task)),
        nodes: [all.length > 8 ? choices(t("new.group"), [{ id: "?", name: "…" }, ...all], place ?? "?", id => { place = id === "?" ? null : id; s.refresh() }) : chips(t("new.group"), all.map(p => ({ ...p, name: (p.sub ? "↳ " : "") + p.name })), place, id => { place = id; s.refresh() }),
          m && tick(t("move.jira"), toJira, () => { toJira = !toJira; s.refresh() }),
          ...(m && list.length > 1 ? [label(t("new.type")), chips(t("new.type"), list, type || list[0].id, id => { type = id; s.refresh() })] : [])],
        buttons: [cancel(() => s), { text: t("do.move"), cls: "main", off: place === null, on: () => {
          const pick = m && toJira ? list.find(x => x.id === type) || list[0] : null
          act({ do: "move", task: task.id, place, ...(m && toJira ? { jira: true } : {}), ...(pick ? { type: { id: pick.id, name: pick.name, look: pick.look } } : {}) })
          s.shut()
        } }]
      }
    })
  }

  // ---- deleting

  // told: how many tasks go with it. If there are more by then, nothing goes.
  function remove(id, name, told) {
    const s = sheet(() => ({ title: t("del.title", name.length > 60 ? name.slice(0, 59) + "…" : name), nodes: [told ? label(told === 1 ? t("del.one") : t("del.tasks", told)) : null, label(t("del.forever"))],
      buttons: [{ text: t("cancel"), on: () => s.shut() }, { text: t("do.delete"), cls: "danger", on: () => { act({ do: "delete", task: id, told }); s.shut() } }] }))
  }

  function removeInJira(id, name) {
    let a = null, s
    s = talking(() => ({ what: "delete", id }), () => {
      const b = a?.about, facts = !b ? [] : [a.news && t("delete.news"), t("delete.ask", [b.key, b.title].filter(Boolean).join(" ")), b.who && t("delete.who", b.who), b.epic && t("delete.epic"),
        !b.epic && b.many && t("delete.subtasks", b.many, b.subtasks.slice(0, 5).join(", ") + (b.many > 5 ? "…" : "")), b.seconds && t("delete.time", app.short(b.seconds * 1000)), t("del.forever")].filter(Boolean)
      return {
        title: t("del.title", name), nodes: facts.map(label),
        ...(a?.going ? say("going") : a?.problem ? why("delete.", a) : !a || a.busy ? say("asking") : {}),
        buttons: [cancel(() => s), b && { text: t("del.jira"), cls: "danger", off: a.busy || a.going, on: () => { talk.say({ act: "delete", about: b.number }); a = { ...a, busy: true }; s.refresh() } }]
      }
    }, x => { a = x; if (a.done) { toast(t("deleted")); s?.shut() } })
  }

  // ---- a status of Jira's

  function status(task) {
    let a = null, s, picked = false
    s = talking(() => ({ what: "status", id: task.id }), () => ({
      title: t("status.title"), nodes: [label([task.key, task.title].filter(Boolean).join(" ")), a?.options?.length ? chips(t("status.title"), a.options, "", id => { picked = true; talk.say({ act: "pick", option: id }); a = { busy: true }; s.refresh() }) : null],
      ...(!a || a.busy ? say(picked ? "saving" : "asking") : a.problem ? why("status.", a) : !a.options?.length ? say("status.none") : {}),
      buttons: [cancel(() => s)]
    }), x => { a = x; if (a.done) s?.shut() })
  }

  // ---- a new group, or a new epic

  function group() {
    const name = typed({ placeholder: t("group.name"), ariaLabel: t("group.name"), maxLength: 40 })
    let epic = false, project = "", s, making = false
    const refresh = () => s?.refresh(), fill = filling(refresh)
    const first = () => epic ? { what: "epic", project } : null
    const again = () => { fill.answer = null; first() ? talk.start(first()) : talk.stop(); refresh() }
    const get = Object.assign(() => project || fill.answer?.project || "", { answer: () => fill.answer })
    const pickProject = projects(refresh, get, v => { project = v; fill.touched = {}; again() })
    function save() {
      const title = name.value.trim()
      if (!title) return name.focus()
      if (!epic) { act({ do: "group", title }); return s.shut() }
      if (!fill.check()) return
      making = true
      talk.say({ act: "make", name: title, project: get(), values: Object.fromEntries(fill.fields().filter(f => !blank(fill.value(f.id))).map(f => [f.id, fill.value(f.id)])) })
      refresh()
    }
    s = talking(first, () => {
      const a = fill.answer
      return {
        title: t("group.title"), nodes: [name, app.view().jira && tick(t("group.epic"), epic, () => { epic = !epic; name.maxLength = epic ? 255 : 40; if (!epic) name.value = name.value.slice(0, 40); again() }),
          ...(epic ? [...pickProject(), el("div", { className: "fields" }, ...fill.draw())] : [])],
        ...(!epic ? say(app.view().jira ? "create.epic.off" : "stays") : !a ? say("asking") : a.saving ? say("making") : a.problem ? why("", a) : a.blocked?.length ? bad("create.blocked", a.blocked.join(", "))
          : fill.bad.length || a.wrong?.length ? bad("field.wrong") : !get() && a.projects?.length ? say("new.noproject") : !a.ready ? say("asking") : fill.value("assignee") !== a.values.assignee ? say("create.assignee.other") : say("create.epic.on")),
        buttons: [cancel(() => s), { text: t("make"), cls: "main", off: epic && (!a?.ready || a.busy || a.blocked?.length > 0), on: save }]
      }
    }, a => {
      if (a.done) { if (making) toast(t("made")); return s?.shut() }
      fill.answer = a
      if (a.wrong?.length) fill.bad = a.wrong
    })
    name.focus()
  }

  return { add, fix, edit, rename, note, comment, move, remove, removeInJira, status, group, heard: a => hear?.(a), hushed: () => hushed() }
}
