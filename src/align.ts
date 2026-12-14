// Bryce's Align: line a thing up with another thing (or with everything else) along an axis, by its low edge, its middle or its high edge.
import * as THREE from "three"

import { type Thing, type Vec3, type World } from "./engine/scene"
import { descendants, edit } from "./store"

export type AlignMode = "low" | "centre" | "high"
export const ALIGN_WORDS: Record<number, [string, string, string]> = { 0: ["Left", "Centre", "Right"], 1: ["Bottom", "Middle", "Top"], 2: ["Front", "Centre", "Back"] }

/** How far a thing reaches each way along the world's axes: its size, turned the way it is turned. */
export function halfExtents(t: Thing): Vec3 {
  if (t.kind === "plane") return [t.size[0], t.size[1], t.size[2]]
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(THREE.MathUtils.degToRad(t.rot[1]), THREE.MathUtils.degToRad(t.rot[0]), THREE.MathUtils.degToRad(t.rot[2]), "YXZ")).elements
  const s = t.size; return [0, 1, 2].map((r) => Math.abs(m[r]) * s[0] + Math.abs(m[4 + r]) * s[1] + Math.abs(m[8 + r]) * s[2]) as Vec3
}
const edgeOf = (lo: number, hi: number, mode: AlignMode) => (mode === "low" ? lo : mode === "high" ? hi : (lo + hi) / 2)

/** The box round some things, along one axis: [low, high]. */
export function span(ts: Thing[], axis: number): [number, number] {
  let lo = Infinity, hi = -Infinity
  for (const t of ts) { const h = halfExtents(t)[axis]; lo = Math.min(lo, t.pos[axis] - h); hi = Math.max(hi, t.pos[axis] + h) }
  return [lo, hi]
}

/** Slide a thing (and what is attached to it) along one axis until its edge or middle meets the same edge or middle of the reference: another thing, or all the others together (ref "*"). */
export function alignThing(id: string, ref: string, axis: 0 | 1 | 2, mode: AlignMode) { alignThings([id], ref, axis, mode) }
/** The same for several things at once (each against the reference, not against each other). */
export function alignThings(ids: string[], ref: string, axis: 0 | 1 | 2, mode: AlignMode) {
  edit(`align${axis}:${ids.join(",")}`, (w) => { for (const id of ids) alignIn(w, id, ref, axis, mode) })
}
function alignIn(w: World, id: string, ref: string, axis: 0 | 1 | 2, mode: AlignMode) {
  {
    const t = w.things.find((x) => x.id === id); if (!t || t.kind === "light") return
    const others = ref === "*" ? w.things.filter((x) => x.id !== id && x.kind !== "plane" && x.kind !== "light" && !x.hidden) : w.things.filter((x) => x.id === ref)
    if (!others.length || others.some((o) => o.id === id)) return
    const [rlo, rhi] = span(others, axis), h = halfExtents(t)[axis], target = edgeOf(rlo, rhi, mode)
    const delta = mode === "low" ? target - (t.pos[axis] - h) : mode === "high" ? target - (t.pos[axis] + h) : target - t.pos[axis]
    if (!isFinite(delta) || delta === 0) return
    for (const c of [t, ...descendants(w, id)]) { const p = [...c.pos] as Vec3; p[axis] += delta; c.pos = p } }
}
