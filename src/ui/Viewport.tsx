// The picture, and everything you do by touching it: look around, move things, drag the sun,
// push the land up and down.
import * as React from "react"
import * as THREE from "three"
import { Paintbrush, ImagePlus, Box, Boxes, Type, Circle, Cone, Copy, Cylinder, Dices, Diamond, Donut, Droplet, Hand, Lock, LockOpen, Mountain, Plus, Scissors, SlidersHorizontal, Sparkles, Trash2, TreeDeciduous, TreePine, Triangle, ArrowDownToLine, Disc, X, Lightbulb, Flashlight, SunDim, RectangleHorizontal, Grid3x3, Move3d, Rotate3d, Scale3d, MousePointer2, PencilRuler, Layers } from "lucide-react"

import { cn } from "@/lib/utils"
import { Switch } from "@/components/ui/switch"
import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { nowLevels } from "@/audio"
import { Engine, GRID, QUALITY } from "@/engine/engine"
import { pathU } from "@/engine/anim"
import { react } from "@/sound"
import { PLANE_KINDS, clone, MATERIALS, MAX_THINGS, MAX_LIGHTS, newId, type Kind, type LightType, type LockKey, type Vec3, KINDS, KIND_LABEL, LIGHT_LABEL, LIGHT_TYPES, lightThing, mat, thing } from "@/engine/scene"
import { notify } from "@/notice"
import { pickCutout } from "@/io"
import { WordBox } from "@/features/word-world"
import { SHAPE_BY_ID, SHAPES } from "@/engine/shapes"
import { useIsMobile } from "@/hooks/use-mobile"
import { addPathPoint, movePathPoint, addTerrain, selectedTerrainId, editTerrain, addThing, duplicateThing, edit, editThing, engine, get, moveThings, patch, removeThing, rollDice, rollLandscape, selectedIds, selectedThing, selectThing, setEngine, shareLink, toggleLock, undo, useApp } from "@/store"
import { type GizmoDrag, type GizmoMode, type Handle, beginDrag, dragTo, hitGizmo } from "@/engine/gizmo"

import { fly, onRim, orbit, swing, trackball } from "@/camera"

import { CameraBar } from "./CameraBar"
import { WELCOME_KEY, toggleSheet, useSheet } from "./sheet"

export const KIND_ICON: Record<Kind, React.ComponentType<{ className?: string }>> = {
  cutout: ImagePlus, sphere: Circle, box: Box, pyramid: Triangle, cylinder: Cylinder, cone: Cone, torus: Donut, disc: Disc, stone: Diamond, blob: Droplet, tree: TreeDeciduous, pine: TreePine, crag: Mountain, model: Boxes, text: Type, light: Lightbulb, plane: Layers,
  ...Object.fromEntries(SHAPES.map((s) => [s.id, s.icon])),
}
export const ADDABLE = KINDS.filter((k) => k !== "model" && k !== "text" && k !== "cutout" && k !== "light" && k !== "plane")
export const LIGHT_ICON: Record<LightType, React.ComponentType<{ className?: string }>> = { radial: Lightbulb, spot: Flashlight, parallel: SunDim, area: RectangleHorizontal }
export { LIGHT_LABEL, LIGHT_TYPES }
/** Add a light of a kind, above what the camera looks at. */
export function newLight(type: LightType) {
  const w = get().world, c = w.cam.target, lamps = w.things.filter((t) => (t.kind === "light" || (t.mat.glow > 0 && t.role === "solid" && t.kind !== "cutout")) && !t.hidden).length
  if (lamps >= MAX_LIGHTS) notify(`Up to ${MAX_LIGHTS} lights and glowing things light a world. This one is added, but it stays dark until one is removed or hidden.`)
  addThing(lightThing(type, [c[0] + (Math.random() - 0.5) * 2, Math.max(4, c[1] + 4), c[2] + (Math.random() - 0.5) * 2]))
}
const LOCKS: { key: LockKey; label: string }[] = [{ key: "sky", label: "Sky" }, { key: "sea", label: "Sea" }, { key: "land", label: "Land" }, { key: "things", label: "Things" }, { key: "camera", label: "Camera" }]

/** Add a ground, water or cloud plane: it runs on for ever, at its own height, and is a thing like any other (move, hide, colour it). */
export function newPlane(id: (typeof PLANE_KINDS)[number]["id"]) {
  const p = PLANE_KINDS.find((x) => x.id === id)!
  addThing(thing("plane", [0, p.y, 0], [...p.size] as Vec3, mat(p.material), { name: p.label }))
}
export function newThing(kind: Kind) {
  const w = get().world, c = w.cam.target
  const size: Vec3 = SHAPE_BY_ID[kind]?.size ?? (kind === "disc" ? [1.6, 0.08, 1.6] : kind === "crag" ? [3, 2.2, 3] : kind === "tree" || kind === "pine" ? [1.4, 1.8, 1.4] : [1.2, 1.2, 1.2])
  const m = SHAPE_BY_ID[kind]?.material ? mat(SHAPE_BY_ID[kind]!.material!) : kind === "tree" || kind === "pine" ? mat("Leaf") : kind === "stone" || kind === "crag" ? mat("Stone") : mat("Chrome")
  addThing(thing(kind, [c[0] + (Math.random() - 0.5) * 3, Math.max(size[1] + 0.2, c[1]), c[2] + (Math.random() - 0.5) * 3], size, m, { name: KIND_LABEL[kind] }))
}

/** Push the land up or down around a point: a grid of heights, kept in the world as text. */
export function readGrid(sculpt?: string) { const d = new Uint8Array(GRID * GRID).fill(128); if (sculpt) { try { const raw = atob(sculpt); for (let i = 0; i < Math.min(raw.length, d.length); i++) d[i] = raw.charCodeAt(i) } catch { /* start again from flat */ } } return d }
export function writeGrid(d: Uint8Array) { let s = ""; for (let i = 0; i < d.length; i += 0x4000) s += String.fromCharCode(...d.subarray(i, i + 0x4000)); return btoa(s) }
export type SculptTool = "raise" | "lower" | "smooth" | "erode"
function sculptAt(id: string | undefined, x: number, z: number, tool: SculptTool, size: number) {
  editTerrain(id, "sculpt", (land) => {
    const N = GRID, d = readGrid(land.sculpt)
    const u = (x - (land.pos?.[0] ?? 0)) / (land.radius * 3.2) + 0.5, v = (z - (land.pos?.[2] ?? 0)) / (land.radius * 3.2) + 0.5, r = size * N
    const src = d.slice(), cl = (n: number) => Math.max(0, Math.min(N - 1, n))
    if (tool === "erode") {
      // water drops: each lands in the brush, runs downhill and away from the middle, and wears a gully as it goes
      for (let n = 0; n < 26; n++) { const a = Math.random() * 6.283, q = Math.sqrt(Math.random()) * r; let px = u * N + Math.cos(a) * q, py = v * N + Math.sin(a) * q
        for (let step = 0; step < 34; step++) { const i = cl(Math.round(px)), j = cl(Math.round(py)), k = j * N + i
          const gx = d[j * N + cl(i + 1)] - d[j * N + cl(i - 1)], gy = d[cl(j + 1) * N + i] - d[cl(j - 1) * N + i]
          let dx = -gx + (px - N / 2) * 0.05 + (Math.random() - 0.5) * 0.8, dy = -gy + (py - N / 2) * 0.05 + (Math.random() - 0.5) * 0.8; const l = Math.hypot(dx, dy) || 1
          d[k] = Math.max(0, d[k] - (step < 28 ? 2 : 0)); px += dx / l; py += dy / l; if (px < 1 || py < 1 || px > N - 2 || py > N - 2) break } }
    } else for (let j = Math.max(0, Math.floor(v * N - r)); j <= Math.min(N - 1, Math.ceil(v * N + r)); j++)
      for (let i = Math.max(0, Math.floor(u * N - r)); i <= Math.min(N - 1, Math.ceil(u * N + r)); i++) {
        const k = Math.max(0, 1 - Math.hypot(i + 0.5 - u * N, j + 0.5 - v * N) / r); if (k <= 0) continue
        const f = k * k * (3 - 2 * k), at = j * N + i
        if (tool === "smooth") { const a = (src[at] + src[Math.max(0, at - 1)] + src[Math.min(N * N - 1, at + 1)] + src[Math.max(0, at - N)] + src[Math.min(N * N - 1, at + N)]) / 5; d[at] = Math.round(src[at] + (a - src[at]) * f) }
        else d[at] = Math.max(0, Math.min(255, Math.round(src[at] + (tool === "raise" ? 9 : -9) * f)))
      }
    land.sculpt = writeGrid(d); land.on = true
  })
}

/** The nearest step of a grid. */
const snapTo = (v: number, step: number) => Math.round(Math.round(v / step) * step * 1e4) / 1e4

export function Viewport() {
  const world = useApp((s) => s.world), sel = useApp((s) => s.sel), quality = useApp((s) => s.quality), wires = useApp((s) => s.wires), mask = useApp((s) => s.mask)
  const locks = useApp((s) => s.locks), rolls = useApp((s) => s.rolls), status = useApp((s) => s.status), sculpt = useApp((s) => s.sculpt)
  const picked = useApp(selectedThing), many = useApp((s) => selectedIds(s).length)
  const canUndo = useApp(s => s.past.length > 0), camMode = useApp((s) => s.camMode)
  const [brushId, setBrushId] = React.useState<string | null>(null)
  const painting = !!picked && brushId === picked.id
  React.useEffect(() => { setBrushId(null) }, [picked?.id])
  const stroke = React.useRef({ label: "", x: 0, y: 0 })
  const box = React.useRef<HTMLDivElement>(null), canvas = React.useRef<HTMLCanvasElement>(null)
  const [css, setCss] = React.useState({ w: 640, h: 480 }); const [err, setErr] = React.useState(""); const [lost, setLost] = React.useState<"" | "lost" | "gone">("")

  React.useEffect(() => {
    const surface = canvas.current!
    if (!surface.getContext("webgl2", { antialias: false, alpha: false, preserveDrawingBuffer: true, powerPreference: "high-performance" })) {
      setErr("Chrometide needs WebGL2 to draw. Check that graphics acceleration is enabled in your browser, then reload.")
      return
    }
    const e = new Engine(surface); (window as any).__engine = e
    if (!e.ok) { setErr(e.error); e.dispose(); return }
    setEngine(e); e.onStatus = (s) => patch({ status: s }); e.setWorld(get().world)
    e.onContext = (s) => setLost(s === "back" ? "" : s)
    return () => { e.dispose(); setEngine(null) }
  }, [])
  const sounding = useApp((s) => s.sounding)
  React.useEffect(() => { if (!sounding) engine?.setWorld(world) }, [world, sounding])
  // while music sounds, every frame is the world as the music moves it
  React.useEffect(() => {
    if (!engine || !sounding) return; const e = engine; e.live = true; let raf = 0
    const tick = () => { const r = react(get().world, nowLevels()); e.time = r.time; e.setWorld(r.world); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick); return () => { cancelAnimationFrame(raf); e.live = false; e.time = 0; e.setWorld(get().world) }
  }, [sounding])
  React.useEffect(() => { engine?.setQuality(QUALITY[quality].samples) }, [quality])
  const pickKey = useApp((s) => selectedIds(s).join())
  React.useEffect(() => { engine?.setSelected(sel.type === "thing" ? sel.id : null, pickKey ? pickKey.split(",") : []); engine?.touch(true) }, [sel, pickKey]) // every picked thing is outlined; the main one in white, the rest in gold
  React.useEffect(() => { engine?.setWires(wires) }, [wires])
  const grid = useApp((s) => s.grid)
  React.useEffect(() => { engine?.setGrid(grid.show ? grid.size : 0) }, [grid.show, grid.size, status.phase])
  const draft = useApp((s) => s.draft)
  React.useEffect(() => { engine?.setDraft(draft) }, [draft, status.phase])
  const phase = useApp((s) => s.phase)
  React.useEffect(() => { if (engine) { engine.livePhase = phase; engine.touch() } }, [phase])
  React.useEffect(() => { if (engine) { engine.mode = mask; engine.touch() } }, [mask])

  // fit the frame inside the space there is
  const aspect = world.frame.w / world.frame.h, narrow = useIsMobile(), sheet = useSheet()
  React.useEffect(() => {
    // on a phone the dock sits in the flow under the picture, so the picture leaves room for it
    const el = box.current!; const fit = () => { const pw = el.clientWidth - (narrow ? 16 : 24), ph = el.clientHeight - (narrow ? 84 : 24); const w = Math.max(80, Math.min(pw, ph * aspect)); setCss({ w: Math.round(w), h: Math.round(w / aspect) }) }
    fit(); const ro = new ResizeObserver(fit); ro.observe(el); return () => ro.disconnect()
  }, [aspect, narrow])
  React.useEffect(() => {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5); let w = css.w * dpr, h = css.h * dpr; const k = Math.sqrt(1_300_000 / (w * h)); if (k < 1) { w *= k; h *= k }
    engine?.setSize(w, h)
  }, [css])

  // ---------- touching the picture ----------
  const drag = React.useRef<null | { mode: "orbit" | "thing" | "sun" | "sculpt" | "pan" | "paint" | "gizmo" | "pathpt" | "trackball" | "fly"; id?: string; x: number; y: number; moved: boolean; planeY: number; off: [number, number]; hit: string; ids?: string[]; start?: [number, number, number]; applied?: [number, number, number]; raw?: [number, number, number]; rawLift?: number; rawDeg?: number; turned?: number; ang?: [number, number]; roll?: boolean; g?: GizmoDrag; starts?: Record<string, { rot: [number, number, number]; size: [number, number, number] }> }>(null)
  const [hot, setHot] = React.useState<Handle | null>(null)
  const gizmo = useApp((s) => s.gizmo), picks = useApp((s) => selectedIds(s).join())
  // the transform tool sits on the main picked thing (in the middle of them all when several move)
  React.useEffect(() => {
    const s = get(), ids = selectedIds(s), main = s.world.things.find((t) => s.sel.type === "thing" && t.id === s.sel.id)
    if (!engine || !main || main.hidden || gizmo === "off" || (main.kind === "light" && main.light?.type === "parallel")) { engine?.setGizmo(null); return }
    const things = s.world.things.filter((t) => ids.includes(t.id)), mid = (i: number) => things.reduce((a, t) => a + t.pos[i], 0) / Math.max(1, things.length)
    engine.setGizmo({ mode: gizmo, center: gizmo === "move" ? [mid(0), mid(1), mid(2)] : main.pos, rot: main.rot, hot })
  }, [world, sel, picks, gizmo, hot, engine])
  // the flight path is drawn on the picture while the timeline is open (with its points while it is being drawn)
  const flight = world.anim?.path, pathEdit = useApp((s) => s.pathEdit), pathSel = useApp((s) => s.pathSel), playhead = useApp((s) => s.playhead), playing = useApp((s) => s.playing), timeline = useApp((s) => s.timeline)
  React.useEffect(() => {
    const an = world.anim; if (!engine) return
    engine.setPath(an?.path && an.path.pts.length && timeline && (pathEdit || !playing) ? { pts: an.path.pts, closed: an.path.closed, sel: pathSel, t: pathU(an, playhead), edit: pathEdit } : null)
  }, [world, pathEdit, pathSel, playhead, playing, timeline, engine])
  const pendingTouchStamp = React.useRef<ReturnType<Engine["pick"]> | null>(null)
  const pts = React.useRef(new Map<number, [number, number]>()); const pinch = React.useRef(0)
  const at = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const }
  const onPlane = (nx: number, ny: number, y: number) => { const { ro, rd } = engine!.ray(nx, ny); if (Math.abs(rd.y) < 1e-4) return null; const t = (y - ro.y) / rd.y; return t > 0 && t < 400 ? ro.clone().addScaledVector(rd, t) : null }

  function stamp(hit: ReturnType<Engine["pick"]>) {
    const state = get(), source = selectedThing(state)
    if (!source || source.id !== brushId || state.world.things.length >= MAX_THINGS) return
    if (hit?.kind !== "land" && hit?.kind !== "sea") return
    const copy = clone(source)
    copy.id = newId()
    copy.name = source.name + " copy"
    copy.pos = [hit.point[0], hit.point[1] + copy.size[1], hit.point[2]]
    edit(stroke.current.label, world => { world.things.push(copy) }, Infinity)
  }

  function pinchDistance() {
    if (pts.current.size !== 2) return 0
    const [a, b] = pts.current.values()
    return Math.hypot(a[0] - b[0], a[1] - b[1])
  }

  const down = (e: React.PointerEvent) => {
    if (!engine) return
    canvas.current!.setPointerCapture(e.pointerId); pts.current.set(e.pointerId, [e.clientX, e.clientY]); pinch.current = pinchDistance()
    if (pts.current.size > 1) { pendingTouchStamp.current = null; drag.current = null; return }
    const [nx, ny] = at(e), w = get().world, hit = engine.pick(nx, ny)
    const d = { x: e.clientX, y: e.clientY, moved: false, planeY: 0, off: [0, 0] as [number, number], hit: hit?.kind ?? "sky", id: hit?.id }
    if (painting && e.button === 0 && !e.shiftKey) {
      drag.current = { ...d, mode: "paint" }
      stroke.current = { label: "paint:" + newId(), x: e.clientX, y: e.clientY }
      if (e.pointerType === "touch") pendingTouchStamp.current = hit
      else stamp(hit)
      return
    }
    // drawing a flight path: grab one of its points, or look around (a click without a drag adds a point)
    const fp = w.anim?.path
    if (pathEdit && fp && timeline && e.button === 0) {
      const view = engine.gizmoView({ w: css.w, h: css.h }); let best = -1, bestD = 16
      fp.pts.forEach((p, i) => { const [px, py, pz] = view.project(new THREE.Vector3(...p)); if (pz > 1) return; const dd = Math.hypot(px * css.w - nx * css.w, py * css.h - ny * css.h); if (dd < bestD) { bestD = dd; best = i } })
      if (best >= 0) { const p = fp.pts[best], q = onPlane(nx, ny, p[1]); patch({ pathSel: best }); drag.current = { ...d, mode: "pathpt", id: String(best), planeY: p[1], off: q ? [p[0] - q.x, p[2] - q.z] : [0, 0] }; return }
      drag.current = { ...d, mode: "orbit" }; return
    }
    // the handles of the transform tool come first, so they can be grabbed over what is behind them
    const gs = get(), main = gs.sel.type === "thing" ? w.things.find((x) => x.id === (gs.sel as { id: string }).id) : undefined
    if (main && gs.gizmo !== "off" && !main.hidden && !(e.ctrlKey || e.metaKey)) {
      const ids = selectedIds(gs), things = w.things.filter((t) => ids.includes(t.id)), mid = (i: number) => things.reduce((a, t) => a + t.pos[i], 0) / Math.max(1, things.length)
      const center = new THREE.Vector3(...(gs.gizmo === "move" ? [mid(0), mid(1), mid(2)] as [number, number, number] : main.pos)), view = engine.gizmoView({ w: css.w, h: css.h })
      const h = hitGizmo(view, gs.gizmo, center, main.rot, nx, ny), g = h && beginDrag(view, h, center, main.rot, nx, ny, gs.gizmo)
      if (h && g) { drag.current = { ...d, mode: "gizmo", id: main.id, ids, g, starts: Object.fromEntries(things.map((t) => [t.id, { rot: [...t.rot] as [number, number, number], size: [...t.size] as [number, number, number] }])) }; setHot(h); return }
    }
    if (hit?.kind === "thing" && hit.id) {
      const t = w.things.find((x) => x.id === hit.id)!
      if (e.ctrlKey || e.metaKey) { selectThing(t.id, true); drag.current = null; return } // add to the picked things, or take out
      const already = selectedIds(get()).includes(t.id); if (!already) selectThing(t.id); else patch({ sel: { type: "thing", id: t.id }, picks: selectedIds(get()) })
      const p = onPlane(nx, ny, t.pos[1]); drag.current = { ...d, mode: "thing", id: t.id, ids: selectedIds(get()), start: [...t.pos], applied: [0, 0, 0], planeY: t.pos[1], off: p ? [t.pos[0] - p.x, t.pos[2] - p.z] : [0, 0] }; return
    }
    if (hit?.kind === "land" && get().sel.type === "land" && hit.id === selectedTerrainId(get()) && get().sculpt.tool !== "off") { drag.current = { ...d, mode: "sculpt" }; sculptAt(hit.id, hit.point[0], hit.point[2], get().sculpt.tool as SculptTool, get().sculpt.size); return }
    if (hit?.kind === "sky") { const { rd } = engine.ray(nx, ny), s = w.sky.sun
      const sd = new THREE.Vector3(Math.cos(s.el) * Math.sin(s.az), Math.sin(s.el), Math.cos(s.el) * Math.cos(s.az))
      if (rd.dot(sd) > Math.cos(0.09)) { drag.current = { ...d, mode: "sun" }; patch({ sel: { type: "sky" } }); return } }
    drag.current = e.shiftKey || e.button === 2 ? { ...d, mode: "pan" } : { ...d, mode: get().camMode, ang: [nx, ny], roll: get().camMode === "trackball" && onRim(nx, ny) }
  }
  const move = (e: React.PointerEvent) => {
    const p = pts.current.get(e.pointerId); if (!p || !engine) return
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.current.set(e.pointerId, [e.clientX, e.clientY])
    if (pts.current.size === 2) { const dist = pinchDistance()
      if (pinch.current && dist) { const k = pinch.current / dist; edit("zoom", (w) => { w.cam.dist = Math.max(3, Math.min(120, w.cam.dist * k)) }) } pinch.current = dist; return }
    const d = drag.current; if (!d) return
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 3) d.moved = true
    const [nx, ny] = at(e)
    if (d.mode === "paint") {
      if (!painting || get().world.things.length >= MAX_THINGS) return
      if (Math.hypot(e.clientX - stroke.current.x, e.clientY - stroke.current.y) < 36) return
      if (pendingTouchStamp.current) {
        stamp(pendingTouchStamp.current)
        pendingTouchStamp.current = null
      }
      stroke.current.x = e.clientX
      stroke.current.y = e.clientY
      if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) stamp(engine.pick(nx, ny))
      return
    }
    if (d.mode === "orbit") edit("orbit", (w) => orbit(w.cam, dx, dy))
    else if (d.mode === "trackball") { const was = d.ang ?? [nx, ny]; d.ang = [nx, ny]; edit("orbit", (w) => trackball(w.cam, dx, dy, d.roll ? swing(was[0], was[1], nx, ny, css.w / css.h) : 0)) }
    else if (d.mode === "fly") edit("fly", (w) => fly(w.cam, dx, dy, e.altKey))
    else if (d.mode === "pan") edit("pan", (w) => { const b = engine!.ray(0.5, 0.5).basis, k = w.cam.dist * 0.0016; w.cam.target = [w.cam.target[0] - b.rt.x * dx * k + b.up.x * dy * k, Math.max(0, w.cam.target[1] - b.rt.y * dx * k + b.up.y * dy * k), w.cam.target[2] - b.rt.z * dx * k + b.up.z * dy * k] })
    else if (d.mode === "pathpt" && d.id) {
      const i = +d.id, p = get().world.anim?.path?.pts[i]; if (!p) return
      if (e.altKey || e.shiftKey) movePathPoint(i, [p[0], Math.max(0.2, p[1] - dy * get().world.cam.dist * 0.0022), p[2]])
      else { const q = onPlane(nx, ny, d.planeY); if (q) movePathPoint(i, [q.x + d.off[0], p[1], q.z + d.off[1]]) }
    }
    else if (d.mode === "gizmo" && d.g && d.ids && d.starts) {
      const r = dragTo(engine.gizmoView({ w: css.w, h: css.h }), d.g, nx, ny); if (!r) return
      if (r.shift) {
        const step: [number, number, number] = [r.shift.x, r.shift.y, r.shift.z], gs = get(), main = gs.sel.type === "thing" ? gs.world.things.find((x) => x.id === (gs.sel as { id: string }).id) : undefined
        if (gs.grid.snap && main) { d.raw ??= [...main.pos]; for (let i = 0; i < 3; i++) if (Math.abs(step[i]) > 1e-9) { d.raw[i] += step[i]; step[i] = snapTo(d.raw[i], gs.grid.size) - main.pos[i] } } // snapping: follow the unsnapped pointer, land on the grid
        if (step.some((v) => v)) moveThings(d.ids, "gizmo-move", step) }
      else if (r.degrees !== undefined) { let deg = r.degrees; const gs = get()
        if (gs.grid.snap) { d.rawDeg = (d.rawDeg ?? 0) + deg; const to = snapTo(d.rawDeg, gs.grid.turn); deg = to - (d.turned ?? 0); d.turned = to }
        if (deg) edit("gizmo-turn", (w) => { for (const id of d.ids!) { const t = w.things.find((x) => x.id === id); if (t) { t.rot[d.g!.handle.axis] += deg; t.rot[d.g!.handle.axis] = ((t.rot[d.g!.handle.axis] + 180) % 360 + 360) % 360 - 180 } } }) }
      else if (r.factor !== undefined) edit("gizmo-size", (w) => { for (const id of d.ids!) { const t = w.things.find((x) => x.id === id), s0 = d.starts![id]; if (!t || !s0) continue
        if (d.g!.handle.kind === "scaleAll") t.size = s0.size.map((v) => Math.max(0.02, v * r.factor!)) as typeof t.size
        else t.size[d.g!.handle.axis] = Math.max(0.02, s0.size[d.g!.handle.axis] * r.factor!) } })
    }
    else if (d.mode === "thing" && d.id && d.moved && d.ids && d.start && d.applied) {
      // the picked things move together: the one grabbed goes where the pointer is, and the rest keep their places around it
      const cur = get().world.things.find((x) => x.id === d.id); if (!cur) return
      let to: [number, number, number] | null = null
      const gs = get().grid
      if (e.altKey || e.shiftKey) { to = [cur.pos[0], Math.max(-20, cur.pos[1] - dy * get().world.cam.dist * 0.0022), cur.pos[2]]; if (gs.snap) { d.rawLift = (d.rawLift ?? cur.pos[1]) - dy * get().world.cam.dist * 0.0022; to[1] = snapTo(d.rawLift, gs.size) } }
      else { const q = onPlane(nx, ny, d.planeY); if (q) to = gs.snap ? [snapTo(q.x + d.off[0], gs.size), cur.pos[1], snapTo(q.z + d.off[1], gs.size)] : [q.x + d.off[0], cur.pos[1], q.z + d.off[1]] }
      if (to) { const step: [number, number, number] = [to[0] - cur.pos[0], to[1] - cur.pos[1], to[2] - cur.pos[2]]; if (step.some((v) => v)) moveThings(d.ids, "move", step) }
    }
    else if (d.mode === "sun") { const { rd } = engine.ray(nx, ny); edit("sun", (w) => { w.sky.sun = { az: Math.atan2(rd.x, rd.z), el: Math.max(0.02, Math.asin(Math.max(-1, Math.min(1, rd.y)))) } }) }
    else if (d.mode === "sculpt") { const h = engine.pick(nx, ny); if (h && ((h.kind === "land" && h.id === d.id) || h.kind === "sea")) sculptAt(d.id, h.point[0], h.point[2], get().sculpt.tool as SculptTool, get().sculpt.size) }
  }
  const up = (e: React.PointerEvent) => {
    if (e.type === "pointerup" && drag.current?.mode === "paint" && pendingTouchStamp.current) stamp(pendingTouchStamp.current)
    pendingTouchStamp.current = null
    pts.current.delete(e.pointerId); pinch.current = pinchDistance(); const d = drag.current; drag.current = null; setHot(null)
    if (d && !d.moved && (d.mode === "orbit" || d.mode === "trackball" || d.mode === "fly") && pathEdit && get().world.anim?.path && engine && e.type === "pointerup") {
      const [nx, ny] = at(e), h = engine.pick(nx, ny), fp = get().world.anim!.path!
      if (h && h.kind !== "sky") { const th = fp.who === "camera" ? undefined : get().world.things.find((t) => t.id === fp.who); addPathPoint([h.point[0], h.point[1] + (th ? th.size[1] : 2), h.point[2]]) }
      return
    }
    if (d && !d.moved && (d.mode === "orbit" || d.mode === "trackball" || d.mode === "fly")) { const k = d.hit; if (k === "land") patch({ sel: { type: "land", id: d.id } }); else if (k === "sky" || k === "sea" || k === "title") patch({ sel: { type: k } }) }
  }
  const wheel = React.useCallback((e: WheelEvent) => { e.preventDefault(); edit("zoom", (w) => { w.cam.dist = Math.max(3, Math.min(120, w.cam.dist * Math.exp(e.deltaY * 0.0012))) }) }, [])
  React.useEffect(() => { const c = canvas.current!; c.addEventListener("wheel", wheel, { passive: false }); return () => c.removeEventListener("wheel", wheel) }, [wheel])
  // the handle under the pointer lights up before it is grabbed
  const hover = (e: React.PointerEvent) => {
    if (!engine || drag.current || e.pointerType === "touch") return
    const gs = get(), main = gs.sel.type === "thing" ? gs.world.things.find((x) => x.id === (gs.sel as { id: string }).id) : undefined
    if (!main || gs.gizmo === "off") { if (hot) setHot(null); return }
    const [nx, ny] = at(e), ids = selectedIds(gs), things = gs.world.things.filter((t) => ids.includes(t.id)), mid = (i: number) => things.reduce((a, t) => a + t.pos[i], 0) / Math.max(1, things.length)
    const h = hitGizmo(engine.gizmoView({ w: css.w, h: css.h }), gs.gizmo, new THREE.Vector3(...(gs.gizmo === "move" ? [mid(0), mid(1), mid(2)] as [number, number, number] : main.pos)), main.rot, nx, ny)
    if ((h?.kind ?? "") + (h?.axis ?? "") !== (hot?.kind ?? "") + (hot?.axis ?? "")) setHot(h)
  }
  /** A material swatch dropped on a thing in the picture (or on the title lettering) gives it that material. */
  const dropMaterial = (e: React.DragEvent) => {
    const name = e.dataTransfer.getData("application/x-chrometide-material"); if (!engine || !name) return
    e.preventDefault(); const [nx, ny] = at(e), h = engine.pick(nx, ny), m = MATERIALS.find((x) => x.name === name); if (!m || !h) return
    if (h.kind === "thing" && h.id) { const id = h.id; edit("material:" + name, (w) => { const t = w.things.find((x) => x.id === id); if (t) t.mat = clone(m) }); selectThing(id) }
    else if (h.kind === "title") edit("material:" + name, (w) => { if (w.title) w.title.mat = clone(m) })
  }
  const dbl = (e: React.MouseEvent) => { if (!engine || painting) return; const [nx, ny] = at(e), h = engine.pick(nx, ny); if (h && h.kind !== "sky") edit("focus", (w) => { w.cam.focus = Math.max(0.5, h.dist) }) }

  const pct = status.phase === "done" ? 1 : status.samples / Math.max(1, status.target)
  return (
    <div ref={box} className="relative flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-hidden max-md:pb-2" data-testid="viewport">
      <div className="relative shadow-[0_30px_80px_-30px_rgba(0,0,0,.8)] ring-1 ring-white/10" style={{ width: css.w, height: css.h }}>
        <canvas ref={canvas} className={cn("block size-full touch-none rounded-[3px]", painting || (sculpt.tool !== "off" && sel.type === "land") ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing")}
          onPointerDown={down} onPointerMove={(e) => { move(e); hover(e) }} onPointerUp={up} onPointerCancel={up} onDragOver={(e) => { if (e.dataTransfer.types.includes("application/x-chrometide-material")) { e.preventDefault(); e.dataTransfer.dropEffect = "copy" } }} onDrop={dropMaterial} onDoubleClick={dbl} onContextMenu={(e) => e.preventDefault()} aria-label="The world. Drag to look around." />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 overflow-hidden rounded-b-[3px]">
          <div className="h-full bg-white/70 transition-[width,opacity] duration-300" style={{ width: `${pct * 100}%`, opacity: status.phase === "done" ? 0 : 1 }} />
        </div>
        {camMode === "trackball" && <div className="pointer-events-none absolute inset-0 inset-[6%] rounded-[50%] border border-dashed border-white/25" aria-hidden data-testid="trackball-ring" />}
        {err && <div className="absolute inset-0 grid place-items-center bg-background p-6 text-center text-sm text-muted-foreground" data-testid="trouble">{err}</div>}
        {lost && <PictureRest gone={lost === "gone"} />}
      </div>

      <CameraBar />

      {/* what you can do to the selected thing, right where it is */}
      {picked && (
        <div className="glass-panel absolute top-3 left-1/2 z-10 flex max-w-[calc(100%-1rem)] -translate-x-1/2 items-center gap-0.5 rounded-lg p-1" role="toolbar" aria-label={`${picked.name}: quick actions`} data-testid="thing-bar">
          <span className="max-w-40 truncate px-2 text-[12.5px] font-medium">{picked.name}{many > 1 && <span className="ml-1.5 font-mono text-[10px] text-muted-foreground">+{many - 1}</span>}</span>
          <div className="mr-0.5 flex items-center gap-0.5 border-r border-border/60 pr-1" role="group" aria-label="Transform tool" data-testid="gizmo-modes">
            {([["off", "No handles (Q)", MousePointer2], ["move", "Move: drag an arrow (W)", Move3d], ["rotate", "Turn: drag a ring (E)", Rotate3d], ["scale", "Resize: drag a box (R)", Scale3d]] as const).map(([m, label, I]) =>
              <Tip key={m} label={label}><Button variant={gizmo === m ? "glass" : "ghost"} size="icon-sm" aria-pressed={gizmo === m} aria-label={label} data-testid={`gizmo-${m}`} onClick={() => patch({ gizmo: m as GizmoMode })}><I /></Button></Tip>)}
          </div>
          <Tip label={picked.role === "cut" ? "It cuts a hole now: make it solid again" : "Cut a hole with it in what it touches"}><Button variant={picked.role === "cut" ? "glass" : "ghost"} size="icon-sm" aria-pressed={picked.role === "cut"} aria-label="Cut a hole with it" onClick={() => editThing(picked.id, "role", (t) => { t.role = t.role === "cut" ? "solid" : "cut" })}><Scissors /></Button></Tip>
          <Tip label="Rest it on the ground"><Button variant="ghost" size="icon-sm" aria-label="Rest it on the ground" onClick={() => { const g = engine?.groundAt(picked.pos[0], picked.pos[2]) ?? 0; editThing(picked.id, "land", (t) => { t.pos[1] = g + t.size[1] }) }}><ArrowDownToLine /></Button></Tip>
          <Tip label="Drag across land or water to paint copies"><Button variant={painting ? "glass" : "ghost"} size="sm" aria-pressed={painting} onClick={() => setBrushId(painting ? null : picked.id)}><Paintbrush /> Paint copies</Button></Tip>
          <Tip label="Make a copy (Ctrl D)"><Button variant="ghost" size="icon-sm" aria-label="Make a copy" onClick={() => duplicateThing(picked.id)}><Copy /></Button></Tip>
          <Tip label="Remove it (Delete)"><Button variant="ghost" size="icon-sm" aria-label="Remove it" onClick={() => removeThing(picked.id)}><Trash2 /></Button></Tip>
        </div>
      )}

      {pathEdit && flight && timeline && <div className="glass-panel pointer-events-none absolute top-3 flex items-center gap-2 rounded-md px-3 py-1 text-xs" role="status" data-testid="path-hint">
        {flight.pts.length < 2 ? "Click the land or water to add the next point of the path" : "Click to add points · drag a point to move it · Shift or Alt drag lifts it · Esc when done"}</div>}
      {painting && <div className="glass-panel pointer-events-none absolute top-14 flex items-center gap-2 rounded-md px-3 py-1 text-xs">
        <span role="status">
        {world.things.length >= MAX_THINGS ? "World full" : "Drag on land or water"} · {world.things.length}/{MAX_THINGS}</span>
        {world.things.length >= MAX_THINGS && canUndo && <Button className="pointer-events-auto" variant="glass" size="sm" onClick={undo}>Undo</Button>}
      </div>}

      {/* the dock: add a thing, roll the dice. Floats on the picture on a wide screen, sits under it on a phone */}
      <div className="relative z-10 shrink-0 md:absolute md:bottom-4 md:left-1/2 md:-translate-x-1/2">
        <Welcome />
        <div className="glass-panel flex items-center gap-1 rounded-xl p-1.5" role="toolbar" aria-label="Dock">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button title="Add a shape to the world" variant="ghost" size="sm" className="h-8" data-testid="dock-add" />}><Plus /> Add</DropdownMenuTrigger>
            <DropdownMenuContent side="top" align="start" className="max-h-[min(30rem,70dvh)] w-48">
              <DropdownMenuItem data-testid="add-cutout" onClick={() => void pickCutout()}><ImagePlus className="size-4" /> Add cutout…</DropdownMenuItem>
              {ADDABLE.map((k) => { const I = KIND_ICON[k]; return <DropdownMenuItem key={k} onClick={() => newThing(k)}><I className="size-4" /> {KIND_LABEL[k]}</DropdownMenuItem> })}
              <DropdownMenuSeparator />
              {PLANE_KINDS.map((p) => <DropdownMenuItem key={p.id} data-testid={`add-plane-${p.id}`} onClick={() => newPlane(p.id)}><Layers className="size-4" /> {p.label}</DropdownMenuItem>)}
              <DropdownMenuSeparator />
              {LIGHT_TYPES.map((k) => { const I = LIGHT_ICON[k]; return <DropdownMenuItem key={k} data-testid={`add-light-${k}`} onClick={() => newLight(k)}><I className="size-4" /> {LIGHT_LABEL[k]}</DropdownMenuItem> })}
              <DropdownMenuSeparator />
              <DropdownMenuItem data-testid="add-terrain" onClick={addTerrain}><Mountain className="size-4" /> Add terrain</DropdownMenuItem>
              <DropdownMenuItem onClick={toggleIsland}><Mountain className="size-4" /> {world.land.on ? "Island (take it away)" : "An island"}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <div className="mx-0.5 h-5 w-px bg-border" />
          <Tip label="Roll a new world (Space). Kept parts stay.">
            <button onClick={() => { rollDice(); seenWelcome() }} aria-label="Roll a new world" data-testid="dice"
              className="glass-primary grid size-10 place-items-center rounded-lg text-primary-foreground transition-transform outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background active:scale-90">
              <Dices key={rolls} className="size-5 animate-[tumble_.5s_cubic-bezier(.3,1.5,.5,1)]" />
            </button>
          </Tip>
          <Tip label="Random landscape: new land, sky, sea and strange things">
            <Button variant="ghost" size="sm" className="h-8" onClick={() => { rollLandscape(); seenWelcome() }} aria-label="Random landscape" data-testid="landscape"><Mountain /> <span className="hidden sm:inline">Landscape</span></Button>
          </Tip>
          <Tip label={draft ? "Draft mode: the picture stays a quick outline view so placing things is not interrupted. Tap to render fully again." : "Draft mode: stop the full render restarting while you place things"}>
            <Button variant={draft ? "glass" : "ghost"} size="sm" className="h-8" aria-pressed={draft} data-testid="draft-toggle" onClick={() => patch({ draft: !draft })}><PencilRuler /> {draft ? "Draft" : "Draft off"}</Button>
          </Tip>
          <Popover>
            <PopoverTrigger render={<Button title="Grid and snapping for placing things" variant={grid.show || grid.snap ? "glass" : "ghost"} size="sm" className="h-8" data-testid="dock-grid" />}><Grid3x3 /> Grid</PopoverTrigger>
            <PopoverContent side="top" className="w-60" data-testid="grid-panel">
              <label className="flex items-center justify-between py-1 text-[13px]">Show the grid<Switch checked={grid.show} onCheckedChange={(v) => patch({ grid: { ...grid, show: v } })} aria-label="Show the grid" /></label>
              <label className="flex items-center justify-between py-1 text-[13px]">Snap to the grid<Switch checked={grid.snap} onCheckedChange={(v) => patch({ grid: { ...grid, snap: v } })} aria-label="Snap to the grid" /></label>
              <label className="flex items-center justify-between py-1 text-[13px]">Square size<select aria-label="Grid square size" value={grid.size} onChange={(e) => patch({ grid: { ...grid, size: +e.target.value } })} className="h-6 rounded-sm bg-muted/60 px-1.5 text-[12px] outline-none">{[0.25, 0.5, 1, 2, 4].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <label className="flex items-center justify-between py-1 text-[13px]">Turn in steps of<select aria-label="Turn step" value={grid.turn} onChange={(e) => patch({ grid: { ...grid, turn: +e.target.value } })} className="h-6 rounded-sm bg-muted/60 px-1.5 text-[12px] outline-none">{[5, 15, 45, 90].map((n) => <option key={n} value={n}>{n}°</option>)}</select></label>
              <p className="pt-1 text-[11.5px] text-muted-foreground">Snapping applies when you drag a thing or use its move and turn handles.</p>
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger render={<Button title="Choose what the dice leave alone" variant="ghost" size="sm" className="h-8" data-testid="dock-keep" />}>{locks.length ? <Lock /> : <LockOpen />} {locks.length ? `${locks.length} kept` : "Keep"}</PopoverTrigger>
            <PopoverContent side="top" align="end" className="w-[min(16rem,calc(100vw-1rem))] p-2">
              <p className="px-1 pb-2 text-[12px] leading-snug text-muted-foreground">Keep the parts you love. The dice roll the rest.</p>
              {LOCKS.map((l) => { const on = locks.includes(l.key); return (
                <div key={l.key} className="flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-muted/60">
                  <button className="flex flex-1 items-center gap-2 rounded-sm py-1 text-left text-[13px] outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => toggleLock(l.key)} aria-pressed={on} aria-label={on ? `${l.label}: kept` : `Keep the ${l.label.toLowerCase()}`}>
                    {on ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5 text-muted-foreground" />} {l.label}{on && <span className="text-[11px] text-muted-foreground">kept</span>}
                  </button>
                  <Button variant="ghost" size="xs" onClick={() => rollDice(l.key)} aria-label={`Roll only the ${l.label.toLowerCase()}`}><Dices /> Roll</Button>
                </div>) })}
              <p className="mt-2 border-t border-border/60 px-1 pt-2 pb-1.5 text-[12px] text-muted-foreground">Or grow a world from a word.</p>
              <WordBox className="px-1 pb-1" />
            </PopoverContent>
          </Popover>
          <div className="mx-0.5 h-5 w-px bg-border max-md:hidden" />
          <Tip label={world.land.on ? "The island: show its dials" : "Add an island"}><Button variant="ghost" size="icon" className="size-8 max-md:hidden" aria-label={world.land.on ? "The island" : "Add an island"} onClick={() => { if (!world.land.on) edit("land-on", (w) => { w.land.on = true }); patch({ sel: { type: "land" } }) }}><Mountain /></Button></Tip>
          {narrow && <>
            <div className="mx-0.5 h-5 w-px bg-border" />
            <Button variant={sheet ? "glass" : "ghost"} size="sm" className="h-8" onClick={toggleSheet} aria-pressed={sheet} aria-label="Edit" data-testid="controls"><SlidersHorizontal /> Edit</Button>
          </>}
        </div>
      </div>
    </div>
  )
}

const toggleIsland = () => { edit("land-on", (w) => { w.land.on = !w.land.on }); patch({ sel: { type: get().world.land.on ? "land" : "sky" } }) }

// ---------- the first visit ----------
const seenWelcome = () => { try { localStorage.setItem(WELCOME_KEY, "1") } catch { /* private window: it shows again next time */ } welcomeSubs.forEach((f) => f()) }
const welcomeSubs = new Set<() => void>()
const readSeen = () => { try { return localStorage.getItem(WELCOME_KEY) === "1" } catch { return true } }

/** A small card over the dock on the very first visit: the three things worth knowing. */
function Welcome() {
  const seen = React.useSyncExternalStore((f) => { welcomeSubs.add(f); return () => welcomeSubs.delete(f) }, readSeen)
  React.useEffect(() => { if (seen) return; const esc = (e: KeyboardEvent) => { if (e.key === "Escape") seenWelcome() }; addEventListener("keydown", esc); return () => removeEventListener("keydown", esc) }, [seen])
  if (seen) return null
  return (
    <div role="dialog" aria-label="Welcome" data-testid="welcome"
      className="glass-panel absolute bottom-full left-1/2 mb-3 w-[min(21rem,calc(100vw-1.5rem))] -translate-x-1/2 animate-in rounded-xl p-3.5 pr-3 text-[12.5px] leading-snug fade-in-0 slide-in-from-bottom-2 duration-500">
      <div className="mb-2 flex items-start justify-between gap-2">
        <p className="text-[14px] font-medium">Make a picture in a minute</p>
        <Button variant="ghost" size="icon-xs" className="-mt-0.5" onClick={seenWelcome} aria-label="Close the welcome"><X /></Button>
      </div>
      <ul className="flex flex-col gap-1.5 text-foreground/85">
        <li className="flex gap-2"><Dices className="mt-px size-4 shrink-0" /><span><b className="font-medium text-foreground">Roll the dice</b> below for a whole new world. Press Keep to hold on to the parts you like.</span></li>
        <li className="flex gap-2"><Hand className="mt-px size-4 shrink-0" /><span><b className="font-medium text-foreground">Drag the picture</b> to look around. Drag a thing to move it, or drag the sun.</span></li>
        <li className="flex gap-2"><Sparkles className="mt-px size-4 shrink-0" /><span><b className="font-medium text-foreground">Modes</b>, at the top, has a screensaver, 1994 mode, flying and more.</span></li>
      </ul>
      <div className="mt-3 flex justify-end"><Button variant="glass" size="sm" onClick={seenWelcome} data-testid="welcome-ok">Got it</Button></div>
    </div>
  )
}

// on a touch screen a tooltip only gets in the way (it stays up after the tap), so there are none
const touchOnly = typeof matchMedia !== "undefined" && matchMedia("(hover: none)").matches
/** Shown over the picture while the browser has taken the 3D graphics away. */
function PictureRest({ gone }: { gone: boolean }) {
  const reload = async () => { try { history.replaceState(null, "", await shareLink()) } catch { /* reload as it is */ } location.reload() }
  return <div className="absolute inset-0 grid place-items-center bg-background/85 p-6 text-center text-sm" data-testid="context-lost">
    {gone ? <div className="flex max-w-xs flex-col items-center gap-3"><p>The graphics chip stopped drawing and has not come back. Your world is safe: reload to carry on where you were.</p>
      <Button size="sm" className="glass-primary" onClick={() => void reload()}>Reload the picture</Button></div>
      : <p className="text-muted-foreground">The graphics chip is taking a break. The picture will be back in a moment…</p>}
  </div>
}

export function Tip({ label, children }: { label: string; children: React.ReactElement }) {
  if (touchOnly) return children
  return <Tooltip><TooltipTrigger render={children} /><TooltipContent>{label}</TooltipContent></Tooltip>
}
