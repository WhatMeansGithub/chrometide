// One small store for the whole app: the world, what is selected, undo history, saved worlds.
import * as React from "react"

import type { Engine, Status } from "./engine/engine"
import { type DesignOpts, designOpts } from "./design/opts"
import { at, keyAt, newAnim, newPath, pose } from "./engine/anim"
import { type Land, type LockKey, LANDS, MAX_TERRAINS, landFrom, type Thing, type World, type FlyPath, MAX_PATH_POINTS, MAX_THINGS, STARTERS, clone, decodeWorld, encodeWorld, newId, readCode, landscape, roll, usesCutout } from "./engine/scene"
import type { GizmoMode } from "./engine/gizmo"
import { keep, recall } from "./lib/keep"
import { notify } from "./notice"

export type CamMode = "orbit" | "trackball" | "fly"
export type Sel = { type: "sky" | "sea" | "title" | "camera" | "picture" | "sound" } | { type: "land"; id?: string } | { type: "thing"; id: string }
export interface Saved { id: string; name: string; code: string; thumb: string; at: number }
export interface State {
  world: World; sel: Sel; locks: LockKey[];
  /** every thing that is picked when several are (the one in sel is the main one, the others follow it); read it through selectedIds */
  picks: string[]
  /** which handles the transform tool shows on the picked thing */
  gizmo: GizmoMode; past: World[]; future: World[]
  /** what each step of undo was, so the history panel can say so: pastNames[i] made past[i], nowName made the world, futureNames[i] made future[i] */
  pastNames: string[]; nowName: string; futureNames: string[]
  /** how dragging the picture moves the camera */
  camMode: CamMode
  quality: number; status: Status; saved: Saved[]; sculpt: { tool: "off" | "raise" | "lower" | "smooth" | "erode"; size: number }
  wires: boolean; draft: boolean; grid: { show: boolean; snap: boolean; size: number; turn: number }; mask: number; dialog: null | "cover" | "loop" | "find" | "gallery" | "render"; rolls: number
  playhead: number; playing: boolean; timeline: boolean; phase: number | null
  /** drawing a flight path: clicks in the picture add points. pathSel is the point picked (-1 for none) */
  pathEdit: boolean; pathSel: number
  /** the music: what is loaded, whether it is sounding, and whether the picture is following it */
  /** the words and layout of the design being made (cover, flyer, …) */
  design: DesignOpts
  song: { name: string; duration: number; bpm: number; beats: number } | null; sounding: boolean; mic: boolean
}
const KEY = "chrometide:saved"
const SHELF_LIMIT = 40
const loadSaved = (): Saved[] => {
  try { const v = recall<unknown>(KEY, []); return Array.isArray(v) ? v.filter((s): s is Saved => !!s && typeof s.id === "string" && typeof s.name === "string" && typeof s.code === "string").map((s) => ({ ...s, thumb: typeof s.thumb === "string" && s.thumb.startsWith("data:image/") ? s.thumb : "", at: +s.at || 0 })).slice(0, SHELF_LIMIT) : [] }
  catch { return [] } // storage blocked (a private window) or spoiled: start with an empty shelf
}

let state: State = {
  world: STARTERS[0](), sel: { type: "sky" }, picks: [], gizmo: "move", locks: [], past: [], future: [], pastNames: [], nowName: "Start", futureNames: [], camMode: "orbit", quality: 1,
  status: { phase: "blocks", samples: 0, target: 16 }, saved: loadSaved(), sculpt: { tool: "off", size: 0.12 },
  wires: true, draft: false, grid: { show: false, snap: false, size: 1, turn: 15 }, mask: 0, dialog: null, rolls: 0, playhead: 0, playing: false, timeline: false, phase: null, pathEdit: false, pathSel: -1, song: null, sounding: false, mic: false, design: designOpts({ format: "cd" }),
}
const subs = new Set<() => void>()
const emit = () => subs.forEach((f) => f())
export const get = () => state
const HISTORY = 80
/** The history panel's words for an edit: "orbit" becomes "Moved the camera", and ids on the end are dropped. */
const NAMES: [RegExp, string][] = [[/^(orbit|pan|zoom|cam)/, "Moved the camera"], [/^view-go/, "Went to a saved view"], [/^view-save/, "Saved a view"], [/^view-clear/, "Cleared a saved view"], [/^view-/, "Changed the view"],
  [/^gizmo-move|^move|^nudge/, "Moved"], [/^gizmo-turn/, "Turned"], [/^gizmo-size/, "Resized"], [/^add-terrain/, "Added terrain"], [/^remove-terrain/, "Removed terrain"], [/^add/, "Added a thing"], [/^remove/, "Removed things"], [/^dice/, "Rolled the dice"],
  [/^land|^sculpt/, "Changed the land"], [/^sky|^sun/, "Changed the sky"], [/^sea/, "Changed the sea"], [/^paint/, "Painted copies"], [/^align/, "Aligned"], [/^distribute/, "Spaced out"], [/^anchor/, "Anchored"], [/^open/, "Opened a world"], [/^name/, "Renamed"], [/^anim/, "Changed the animation"], [/^frame/, "Changed the frame"], [/^replace/, "Replaced the world"]]
export const friendly = (label: string) => NAMES.find(([re]) => re.test(label))?.[1] ?? (label.replace(/[:\d].*$/, "").replace(/^./, (c) => c.toUpperCase()).slice(0, 28) || "Changed")
/** The history fields for a step that is not one of the grouped edits: what was current goes to the past. */
const stepped = (name: string): Pick<State, "past" | "future" | "pastNames" | "nowName" | "futureNames"> => ({ past: [...state.past.slice(-HISTORY), state.world], pastNames: [...state.pastNames.slice(-HISTORY), state.nowName], nowName: name, future: [], futureNames: [] })
export function patch(p: Partial<State>) { if (p.sel && !p.picks) p = { ...p, picks: [] } /* choosing something new drops the old group */; state = { ...state, ...p }; emit() }
export function useApp<T>(pick: (s: State) => T): T {
  return React.useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f) }, () => pick(state))
}

export let engine: Engine | null = null
export const setEngine = (e: Engine | null) => { engine = e }

let lastLabel = "", lastAt = 0
/** Told of every change to the world, with its label (the time-lapse keeps a record this way). */
export const worldTaps = new Set<(w: World, label: string) => void>()
const tap = (label: string) => worldTaps.forEach((f) => f(state.world, label))
/** Change the world. Changes with the same label within a moment count as one step of undo. */
export function edit(label: string, fn: (w: World) => void, groupWindowMs = 700) {
  const now = Date.now(), fresh = label !== lastLabel || lastAt === 0 || now - lastAt > groupWindowMs
  const next = clone(state.world); fn(next)
  // editing while the playhead sits on a key changes that key
  const ki = keyAt(next.anim, state.playhead); if (ki >= 0 && !label.startsWith("anim")) next.anim!.keys[ki].pose = pose(next)
  if (next.cutout && !usesCutout(next)) delete next.cutout
  state = { ...state, world: next, past: fresh ? [...state.past.slice(-HISTORY), state.world] : state.past, pastNames: fresh ? [...state.pastNames.slice(-HISTORY), state.nowName] : state.pastNames, nowName: fresh ? friendly(label) : state.nowName, future: [], futureNames: [] }
  lastLabel = label; lastAt = now; emit(); tap(label)
}
export function replaceWorld(w: World, label = "replace") { lastLabel = label; lastAt = 0; state = { ...state, world: w, ...stepped(friendly(label)), sel: { type: "sky" } }; emit(); tap(label) }
export function undo() { travel(1, "undo") }
export function redo() { travel(-1, "redo") }
/** Go back `n` steps in the history (forward, if n is negative) in one move, so a click on an old step is one change. */
export function travel(n: number, label = n > 0 ? "undo" : "redo") {
  const back = Math.max(-state.future.length, Math.min(state.past.length, Math.trunc(n))); if (!back) return
  lastAt = 0
  const all = [...state.past, state.world, ...state.future], names = [...state.pastNames, state.nowName, ...state.futureNames], now = state.past.length - back
  state = { ...state, world: all[now], past: all.slice(0, now), future: all.slice(now + 1), pastNames: names.slice(0, now), nowName: names[now], futureNames: names.slice(now + 1) }; emit(); tap(label)
}
/** Open a project: its world, and the steps of undo and redo it was saved with. */
export function loadProject(world: World, past: World[] = [], future: World[] = []) {
  lastLabel = "open-project"; lastAt = 0; const p = past.slice(-HISTORY)
  state = { ...state, world, past: p, pastNames: p.map(() => "Earlier step"), nowName: "Opened a project", future, futureNames: future.map(() => "Later step"), sel: { type: "sky" }, picks: [] }; emit(); tap("open-project")
}

export const terrainById = (w: World, id?: string): Land | undefined => id ? w.terrains?.find(t => t.id === id) : w.land
export const selectedTerrainId = (s: State) => s.sel.type === "land" && s.sel.id && terrainById(s.world, s.sel.id) ? s.sel.id : undefined
export function editTerrain(id: string | undefined, label: string, fn: (t: Land) => void) {
  edit(`land:${id ?? "original"}:${label}`, w => { const t = terrainById(w, id); if (t) fn(t) })
}
export function addTerrain() {
  const w = state.world, count = w.terrains?.length ?? 0
  if (count >= MAX_TERRAINS - 1) { notify(`A world holds up to ${MAX_TERRAINS} terrain pieces.`); return }
  const id = newId(), angle = w.cam.yaw + count * 2.4
  const offset = w.land.on || count ? Math.max(4, w.land.radius * 0.8) : 0
  const pos: Land["pos"] = [w.cam.target[0] + offset * Math.cos(angle), 0, w.cam.target[2] - offset * Math.sin(angle)]
  const names = new Set(w.terrains?.map(t => t.name))
  let number = 2
  while (names.has(`Terrain ${number}`)) number++
  const piece = { ...landFrom(LANDS[0], { radius: 4.5, height: 4, seed: Math.random() * 50, pos }), id, name: `Terrain ${number}` }
  edit("add-terrain:" + id, next => { (next.terrains ??= []).push(piece) })
  patch({ sel: { type: "land", id } })
}
export function rollTerrain(id: string) {
  const fresh = roll(state.world, new Set(), "land").land
  editTerrain(id, "roll", t => Object.assign(t, fresh, { on: true, flat: false, sculpt: undefined, channel: fresh.channel }))
}
export function removeTerrain(id: string) {
  edit("remove-terrain:" + id, w => { w.terrains = w.terrains?.filter(t => t.id !== id) })
  patch({ sel: { type: "land" } })
}

export const selectedThing = (s: State): Thing | undefined => (s.sel.type === "thing" ? s.world.things.find((t) => t.id === (s.sel as { id: string }).id) : undefined)
/** Things anchored to a thing (and the things anchored to those) follow it when it moves. They keep their own turn and size. */
function carry(w: World, id: string, d: Thing["pos"], skip: Set<string>, seen = new Set<string>([id])) {
  for (const c of w.things) if (c.parent === id && !seen.has(c.id) && !skip.has(c.id)) { seen.add(c.id); c.pos = [c.pos[0] + d[0], c.pos[1] + d[1], c.pos[2] + d[2]]; carry(w, c.id, d, skip, seen) }
}
export function editThing(id: string, label: string, fn: (t: Thing) => void) {
  edit(`${label}:${id}`, (w) => { const t = w.things.find((x) => x.id === id); if (!t) return
    const was = [...t.pos] as Thing["pos"]; fn(t); const d: Thing["pos"] = [t.pos[0] - was[0], t.pos[1] - was[1], t.pos[2] - was[2]]
    if (d.some((x) => x)) carry(w, id, d, new Set()) })
}
/** Move several things by the same amount, with whatever is anchored to them. */
export function moveThings(ids: string[], label: string, d: Thing["pos"]) {
  edit(label, (w) => { const moving = new Set(ids)
    for (const id of ids) { const t = w.things.find((x) => x.id === id); if (t) t.pos = [t.pos[0] + d[0], t.pos[1] + d[1], t.pos[2] + d[2]] }
    for (const id of ids) carry(w, id, d, moving) })
}
/** Line things up with a reference thing: fn moves one thing to meet it. Anchored things go along. */
export function alignThings(ids: string[], refId: string, fn: (t: Thing, ref: Thing) => void) {
  edit("align", (w) => { const ref = w.things.find((x) => x.id === refId); if (!ref) return; const moving = new Set(ids)
    for (const id of ids) { if (id === refId) continue; const t = w.things.find((x) => x.id === id); if (!t) continue
      const was = [...t.pos] as Thing["pos"]; fn(t, ref); const d: Thing["pos"] = [t.pos[0] - was[0], t.pos[1] - was[1], t.pos[2] - was[2]]; if (d.some((v) => v)) carry(w, id, d, moving) } })
}
/** Space things evenly along an axis (0 across, 1 up, 2 in depth), between the two furthest apart. */
export function distributeThings(ids: string[], axis: 0 | 1 | 2) {
  edit("distribute", (w) => { const ts = ids.map((id) => w.things.find((x) => x.id === id)).filter((t): t is Thing => !!t).sort((a, b) => a.pos[axis] - b.pos[axis]); if (ts.length < 3) return
    const lo = ts[0].pos[axis], hi = ts[ts.length - 1].pos[axis], moving = new Set(ids)
    ts.forEach((t, i) => { const to = lo + ((hi - lo) * i) / (ts.length - 1), d: Thing["pos"] = [0, 0, 0]; d[axis] = to - t.pos[axis]; t.pos[axis] = to; if (d[axis]) carry(w, t.id, d, moving) }) })
}
export const selectedIds = (s: State): string[] => s.sel.type !== "thing" ? [] : s.picks.includes(s.sel.id) ? s.picks.filter((id) => s.world.things.some((t) => t.id === id)) : [s.sel.id]
export const selectedThings = (s: State): Thing[] => selectedIds(s).map((id) => s.world.things.find((t) => t.id === id)).filter((t): t is Thing => !!t)
/** Pick a thing. With `more`, add it to what is picked (or take it out again if it already is). */
export function selectThing(id: string, more = false) {
  const cur = selectedIds(state)
  if (!more) { patch({ sel: { type: "thing", id }, picks: [id] }); return }
  if (cur.includes(id)) { const rest = cur.filter((x) => x !== id); patch(rest.length ? { sel: { type: "thing", id: rest[rest.length - 1] }, picks: rest } : { sel: { type: "sky" }, picks: [] }) }
  else patch({ sel: { type: "thing", id }, picks: [...cur, id] })
}
export function selectAllThings() { const ids = state.world.things.filter((t) => !t.hidden).map((t) => t.id); if (ids.length) patch({ sel: { type: "thing", id: ids[ids.length - 1] }, picks: ids }) }
/** True if anchoring `id` to `to` would make a thing follow itself. */
export const wouldLoop = (w: World, id: string, to: string) => { for (let at: string | undefined = to, n = 0; at && n < 100; n++) { if (at === id) return true; at = w.things.find((t) => t.id === at)?.parent } return false }
/** Anchor things to another (or let go, with undefined): they follow it when it is moved. */
export function anchorThings(ids: string[], to: string | undefined) {
  edit("anchor", (w) => { for (const id of ids) { const t = w.things.find((x) => x.id === id); if (!t || id === to) continue
    if (!to) delete t.parent; else if (!wouldLoop(w, id, to)) t.parent = to } })
}
export function addThing(t: Thing) {
  if (state.world.things.length >= MAX_THINGS) { notify(`A world holds up to ${MAX_THINGS} things. Remove one to make room.`); return false }
  edit("add" + t.id, (w) => { w.things.push(t) }); patch({ sel: { type: "thing", id: t.id } }); return true
}
export function removeThing(id: string) { removeThings([id]) }
export function removeThings(ids: string[]) { edit("remove" + ids.join(), (w) => { w.things = w.things.filter((t) => !ids.includes(t.id)); for (const t of w.things) if (t.parent && ids.includes(t.parent)) delete t.parent }); patch({ sel: { type: "sky" }, picks: [] }) }
export function duplicateThing(id: string) {
  const src = state.world.things.find((t) => t.id === id); if (!src) return
  const copy = { ...clone(src), id: newId(), name: src.name.replace(/( copy)?$/, " copy"), pos: [src.pos[0] + src.size[0] * 1.4, src.pos[1], src.pos[2] + src.size[2] * 0.6] as Thing["pos"] }
  addThing(copy)
}
export function toggleLock(k: LockKey) { patch({ locks: state.locks.includes(k) ? state.locks.filter((x) => x !== k) : [...state.locks, k] }) }
export function rollDice(only?: LockKey) {
  const w = roll(state.world, new Set(state.locks), only); lastAt = 0
  state = { ...state, world: w, ...stepped("Rolled the dice"), rolls: state.rolls + 1, sel: state.sel.type === "thing" ? { type: "sky" } : state.sel }; emit(); tap("dice")
}
/** Throw a whole landscape: terrain, sky, sea, strange objects and a camera. Kept parts stay. */
export function rollLandscape() {
  const w = landscape(state.world, new Set(state.locks)); lastAt = 0
  state = { ...state, world: w, past: [...state.past.slice(-80), state.world], future: [], rolls: state.rolls + 1, sel: state.sel.type === "thing" ? { type: "sky" } : state.sel }; emit(); tap("landscape")
}

// ---------- links and the shelf of saved worlds ----------
export async function shareLink(): Promise<string> { return `${location.origin}${location.pathname}#w=${await encodeWorld(state.world)}` }
export async function loadFromHash(): Promise<boolean> {
  const m = /^#w=(.*)$/s.exec(location.hash); if (!m) return false
  const clear = () => { try { history.replaceState(null, "", location.pathname + location.search) } catch { /* ignore */ } }
  const got = await readCode(m[1])
  if (!got.world) { clear(); notify(`${got.why} Here is a world to start from instead.`, { ms: 9000 }); return false }
  const w = await (await import("./text")).prepare(got.world)
  w.remixOf = w.remixOf ?? w.name; state = { ...state, world: w, ...(state.past.length ? stepped("Opened a shared world") : { past: [], pastNames: [], nowName: "Opened a shared world", future: [], futureNames: [] }), sel: { type: "sky" } }; emit(); tap("open"); clear()
  if (got.note) notify(got.note); return true
}
// ---------- the timeline ----------
export function seek(t: number) { t = Math.min(1, Math.max(0, t)); const w = state.world; state = { ...state, playhead: t, world: w.anim && w.anim.keys.length ? at(w, t) : w }; emit() }
export function addKey() { const t = state.playhead; edit("anim-key", (w) => { const an = (w.anim ??= newAnim()); const i = keyAt(an, t); const k = { t, pose: pose(w) }; if (i >= 0) an.keys[i] = k; else an.keys.push(k); an.keys.sort((a, b) => a.t - b.t) }) }
export function removeKey(i: number) { edit("anim-unkey", (w) => { w.anim?.keys.splice(i, 1) }) }

// ---------- flight paths ----------
/** Change the flight path, then show the picture as it is at the playhead. */
function editPath(label: string, fn: (p: FlyPath, w: World) => void) { edit(label, (w) => { if (w.anim?.path) fn(w.anim.path, w) }); seek(state.playhead) }
/** Begin a path for the camera, or for a thing, and start drawing it. The path needs a key to stand on, so one is made if there are none. */
export function startPath(who: string) {
  edit("anim-path", (w) => { const an = (w.anim ??= newAnim()); if (!an.keys.length) an.keys.push({ t: 0, pose: pose(w) }); an.path = newPath(w, who) })
  patch({ pathEdit: true, pathSel: 0, timeline: true, playing: false }); seek(state.playhead)
}
export function addPathPoint(p: Thing["pos"]) {
  const n = state.world.anim?.path?.pts.length ?? 0; if (n >= MAX_PATH_POINTS) { notify(`A path holds up to ${MAX_PATH_POINTS} points.`); return }
  editPath("anim-path-add", (f) => { f.pts.push(p) }); patch({ pathSel: n })
}
export function movePathPoint(i: number, p: Thing["pos"]) { editPath("anim-path-move", (f) => { if (f.pts[i]) f.pts[i] = p }) }
export function removePathPoint(i: number) { editPath("anim-path-del", (f) => { f.pts.splice(i, 1) }); patch({ pathSel: Math.min(i, (state.world.anim?.path?.pts.length ?? 1) - 1) }) }
export function setPath(label: string, fn: (p: FlyPath, w: World) => void) { editPath("anim-path-" + label, fn) }
export function clearPath() { edit("anim-path-clear", (w) => { if (w.anim) delete w.anim.path }); patch({ pathEdit: false, pathSel: -1 }) }

/** Play the loop moves (rise, wave, bob, spin) once in the picture, then put everything back. */
let movesRun = 0
export function previewMoves(seconds = 4) { const id = ++movesRun, t0 = performance.now(); const tick = (now: number) => { if (id !== movesRun) return; const k = (now - t0) / 1000 / seconds; if (k >= 1) { patch({ phase: null }); return } patch({ phase: k }); requestAnimationFrame(tick) }; requestAnimationFrame(tick) }

export async function saveToShelf(replaceId?: string) {
  const renderer = engine
  if (!renderer) return
  const w = state.world
  const code = await encodeWorld(w, true)
  const entries = state.saved
  if (replaceId !== undefined && !entries.some((s) => s.id === replaceId)) return
  if (replaceId === undefined && entries.length >= SHELF_LIMIT) {
    notify(`My worlds holds ${SHELF_LIMIT} saves. Replace or remove a saved world to make room.`)
    return
  }
  const item: Saved = { id: replaceId ?? newId(), name: w.name, code, thumb: renderer.thumb(w, 192, 144), at: Date.now() }
  const saved = replaceId === undefined ? [item, ...entries] : entries.map((s) => s.id === replaceId ? item : s)
  patch({ saved }); if (!keepShelf(saved)) notify("Saved for this visit only: this browser is full or is not letting the page keep things. Remove a few saved worlds, or save the picture instead.", { ms: 9000 })
}
/** Write the shelf; false if the browser would not keep it (full, or a private window). */
const keepShelf = (saved: Saved[]) => keep(KEY, saved)
export function dropFromShelf(id: string) { const saved = state.saved.filter((s) => s.id !== id); keepShelf(saved); patch({ saved }) }
export async function openSaved(s: Saved) { const w = await decodeWorld(s.code); if (w) replaceWorld(await (await import("./text")).prepare(w), "open"); else notify("That saved world could not be opened. It may be from an older version.") }
