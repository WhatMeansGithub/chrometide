// The transform tool: arrows to move, rings to turn and boxes to resize, drawn on the selected thing.
// This file is only the maths: where each handle is, which one a point of the picture is over, and how far a
// drag has gone. The engine draws it (engine.ts) and the viewport feeds it the pointer (ui/Viewport.tsx).
import * as THREE from "three"

export type GizmoMode = "off" | "move" | "rotate" | "scale"
export type Vec3 = [number, number, number]
/** move/scale: the axis 0 to 2 is x, y, z. rotate: 0 is turn (about up), 1 is tilt, 2 is roll, as in Thing.rot. */
export interface Handle { kind: "move" | "rotate" | "scale" | "scaleAll"; axis: number }
export const handleKey = (h: Handle | null) => (h ? `${h.kind}${h.axis}` : "")
export const AXIS_COLOR = [0xff5a4a, 0x5fe06a, 0x4a9bff] // x red, y green, z blue
export const HOT_COLOR = 0xffe14a

/** What the gizmo needs to know about the view. The engine provides it. */
export interface View {
  ray(nx: number, ny: number): { ro: THREE.Vector3; rd: THREE.Vector3 }
  /** A point in the picture: [across 0 to 1, down 0 to 1, depth (above 1 is behind the eye)] */
  project(p: THREE.Vector3): [number, number, number]
  /** The picture's size in screen pixels, so distances can be judged in pixels */
  px: { w: number; h: number }
}

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1)
const deg = THREE.MathUtils.degToRad
/** The turn of a thing, the same one the ray tracer and the outlines use. */
export const rotationOf = (rot: Vec3) => new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(rot[1]), deg(rot[0]), deg(rot[2]), "YXZ"))
/** The axes the three rotation numbers turn about. Turn is up; tilt and roll follow what was turned before them. */
export function rotationAxes(rot: Vec3): THREE.Vector3[] {
  const qy = new THREE.Quaternion().setFromAxisAngle(Y, deg(rot[0])), qx = new THREE.Quaternion().setFromAxisAngle(X, deg(rot[1]))
  return [Y.clone(), X.clone().applyQuaternion(qy), Z.clone().applyQuaternion(qy.clone().multiply(qx))]
}
/** The axes of the thing's own size, which is how its size numbers are laid out. */
export const sizeAxes = (rot: Vec3): THREE.Vector3[] => { const q = rotationOf(rot); return [X, Y, Z].map((a) => a.clone().applyQuaternion(q)) }
/** The three axes the handles of this mode lie along. */
export const handleAxes = (mode: GizmoMode, rot: Vec3): THREE.Vector3[] => (mode === "rotate" ? rotationAxes(rot) : mode === "scale" ? sizeAxes(rot) : [X.clone(), Y.clone(), Z.clone()])

/** How big one unit of the gizmo is in the world: it stays the same size on screen wherever the thing is. */
export function gizmoUnit(view: View, center: THREE.Vector3): number { return view.ray(0.5, 0.5).ro.distanceTo(center) * 0.15 }

const toPx = (view: View, p: THREE.Vector3) => { const [x, y, z] = view.project(p); return { x: x * view.px.w, y: y * view.px.h, z } }
function segDist(px: number, py: number, a: { x: number; y: number }, b: { x: number; y: number }) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy, t = l2 ? Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / l2)) : 0
  return Math.hypot(px - (a.x + dx * t), py - (a.y + dy * t))
}
export const RING_STEPS = 64
/** Points of a ring of radius 1 about axis, centred on c. */
export function ringPoints(axis: THREE.Vector3, c: THREE.Vector3, r: number): THREE.Vector3[] {
  const u = Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0).cross(axis).normalize() : new THREE.Vector3(1, 0, 0).cross(axis).normalize(), v = axis.clone().cross(u)
  return Array.from({ length: RING_STEPS }, (_, i) => { const a = (i / RING_STEPS) * Math.PI * 2; return c.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r) })
}

/** The handle under a point of the picture, or null. nx, ny are 0 to 1 across and down. */
export function hitGizmo(view: View, mode: GizmoMode, center: THREE.Vector3, rot: Vec3, nx: number, ny: number): Handle | null {
  if (mode === "off") return null
  const px = nx * view.px.w, py = ny * view.px.h, u = gizmoUnit(view, center), axes = handleAxes(mode, rot), c = toPx(view, center)
  let best: Handle | null = null, bestD = Infinity
  const offer = (h: Handle, d: number, tol: number) => { if (d < tol && d < bestD) { best = h; bestD = d } }
  if (mode === "rotate") {
    axes.forEach((axis, i) => { const pts = ringPoints(axis, center, u).map((p) => toPx(view, p)); let d = Infinity
      for (let k = 0; k < pts.length; k++) { const a = pts[k], b = pts[(k + 1) % pts.length]; if (a.z > 1 || b.z > 1) continue; d = Math.min(d, segDist(px, py, a, b)) }
      offer({ kind: "rotate", axis: i }, d, 9) })
    return best
  }
  if (mode === "scale") offer({ kind: "scaleAll", axis: 0 }, Math.hypot(px - c.x, py - c.y), 11)
  axes.forEach((axis, i) => { const tip = toPx(view, center.clone().addScaledVector(axis, u * 1.1)); offer({ kind: mode, axis: i }, segDist(px, py, c, tip), mode === "scale" ? 10 : 8) })
  return best
}

export interface GizmoDrag {
  handle: Handle; center: THREE.Vector3; dir: THREE.Vector3
  /** the first place along the axis, the pointer's last angle round the centre on screen (turning), and the first distance from the centre (resizing all) */
  t0: number; angle: number; sign: number; d0: number
  /** what has been applied so far, so each pointer move only adds what is new */
  applied: THREE.Vector3
}
/** Where along a line (through origin, along dir) the pointer is, by the point of the line nearest its ray. */
export function axisParam(view: View, nx: number, ny: number, origin: THREE.Vector3, dir: THREE.Vector3): number | null {
  const { ro, rd } = view.ray(nx, ny), w0 = ro.clone().sub(origin), b = rd.dot(dir), d = rd.dot(w0), e = dir.dot(w0), den = 1 - b * b
  if (Math.abs(den) < 1e-4) return null // looking straight along the axis
  return (e - b * d) / den
}
/** The pointer's angle round a point of the picture, counter-clockwise as it looks, in degrees. */
const screenAngle = (view: View, c: { x: number; y: number }, nx: number, ny: number) => (Math.atan2(-(ny * view.px.h - c.y), nx * view.px.w - c.x) * 180) / Math.PI

export function beginDrag(view: View, handle: Handle, center: THREE.Vector3, rot: Vec3, nx: number, ny: number, mode: GizmoMode): GizmoDrag | null {
  const dir = handleAxes(mode, rot)[handle.axis] ?? Y.clone(), g: GizmoDrag = { handle, center: center.clone(), dir, t0: 0, angle: 0, sign: 1, d0: 1, applied: new THREE.Vector3() }
  // turning works like a dial on the picture, so it still works when the ring is seen edge on: turning the way the pointer goes round the centre
  // turns the thing that way, unless the axis points away from the eye, when it is the other way
  if (handle.kind === "rotate") { g.angle = screenAngle(view, toPx(view, center), nx, ny); g.sign = dir.dot(view.ray(0.5, 0.5).ro.clone().sub(center)) >= 0 ? 1 : -1 }
  else if (handle.kind === "scaleAll") { const c = toPx(view, center); g.d0 = Math.max(12, Math.hypot(nx * view.px.w - c.x, ny * view.px.h - c.y)) }
  else { const t = axisParam(view, nx, ny, center, dir); if (t === null) return null; g.t0 = t }
  return g
}
/** What this pointer position adds: a shift in the world (move), degrees (rotate), or the factor to size by (scale). */
export function dragTo(view: View, g: GizmoDrag, nx: number, ny: number): { shift?: THREE.Vector3; degrees?: number; factor?: number } | null {
  const h = g.handle
  if (h.kind === "move") { const t = axisParam(view, nx, ny, g.center, g.dir); if (t === null) return null; const total = g.dir.clone().multiplyScalar(t - g.t0), shift = total.clone().sub(g.applied); g.applied.copy(total); return { shift } }
  if (h.kind === "rotate") { const a = screenAngle(view, toPx(view, g.center), nx, ny); let d = a - g.angle; d -= Math.round(d / 360) * 360; g.angle = a; return { degrees: d * g.sign } }
  if (h.kind === "scaleAll") { const c = toPx(view, g.center); return { factor: Math.max(0.05, Math.min(20, Math.hypot(nx * view.px.w - c.x, ny * view.px.h - c.y) / g.d0)) } }
  const t = axisParam(view, nx, ny, g.center, g.dir); if (t === null) return null
  return { factor: Math.max(0.05, Math.min(20, Math.abs(g.t0) < 0.05 ? 1 : t / g.t0)) }
}
