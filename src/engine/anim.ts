// Keyframes: a key is the whole pose of the world at a moment. Between two keys every number and
// colour glides from one to the other.
import * as THREE from "three"

import { type Anim, type FlyPath, type Pose, type Thing, type Vec3, type World, clone } from "./scene"

export const pose = (w: World): Pose => { const p = clone({ sky: w.sky, sea: w.sea, land: w.land, cam: w.cam, things: w.things, title: w.title }) as Pose; delete p.land.sculpt; return p }
const HEX = /^#[0-9a-f]{6}$/i
const mixHex = (a: string, b: string, k: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - k) + parseInt(b.slice(i, i + 2), 16) * k).toString(16).padStart(2, "0")).join("")
function mix(a: any, b: any, k: number): any {
  if (typeof a === "number" && typeof b === "number") return a + (b - a) * k
  if (typeof a === "string" && typeof b === "string") return HEX.test(a) && HEX.test(b) ? mixHex(a, b, k) : k < 0.5 ? a : b
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length && typeof a[0] === "object" && a[0] && "id" in a[0]) return (a as Thing[]).map((t) => { const u = (b as Thing[]).find((x) => x.id === t.id); return u ? mix(t, u, k) : t })
    return a.length === b.length ? a.map((x, i) => mix(x, b[i], k)) : k < 0.5 ? a : b
  }
  if (a && b && typeof a === "object" && typeof b === "object") { const o: any = {}; for (const key of Object.keys(a)) o[key] = key in b ? mix(a[key], b[key], k) : a[key]; return o }
  return k < 0.5 ? a : b
}
/** The world at a moment of its timeline, t from 0 to 1. */
export function at(w: World, t: number): World {
  const an = w.anim; if (!an || an.keys.length === 0) return w
  const keys = [...an.keys].sort((x, y) => x.t - y.t); let p: Pose
  if (keys.length === 1) p = keys[0].pose
  else {
    const ring = an.loop ? [...keys, { t: 1 + keys[0].t, pose: keys[0].pose }] : keys
    let tt = t; if (an.loop && tt < keys[0].t) tt += 1
    let i = ring.findIndex((k) => k.t > tt); if (i === -1) i = ring.length; const a = ring[Math.max(0, i - 1)], b = ring[Math.min(ring.length - 1, i)]
    const progress = a.t === b.t ? 0 : Math.min(1, Math.max(0, (tt - a.t) / (b.t - a.t)))
    const smooth = progress * progress * (3 - 2 * progress)
    p = a === b ? a.pose : mix(a.pose, b.pose, an.ease ? smooth : progress)
    if (a !== b && an.zoomCurve) {
      const zoom = an.zoomCurve === "smooth" ? smooth : progress
      p.cam.dist = a.pose.cam.dist + (b.pose.cam.dist - a.pose.cam.dist) * zoom
    }
  }
  const q = clone(p)
  if (an.path) follow(q, an.path, pathU(an, t))
  return { ...w, sky: q.sky, sea: q.sea, cam: q.cam, things: q.things, title: q.title, land: { ...q.land, sculpt: w.land.sculpt } }
}
// ---------- flight paths ----------
let curveFor: { pts: Vec3[]; closed: boolean; curve: THREE.CatmullRomCurve3 } | null = null
/** The smooth curve through a path's points (kept from one frame to the next). */
export function pathCurve(p: Pick<FlyPath, "pts" | "closed">): THREE.CatmullRomCurve3 {
  if (curveFor && curveFor.pts === p.pts && curveFor.closed === p.closed) return curveFor.curve
  const curve = new THREE.CatmullRomCurve3(p.pts.map((v) => new THREE.Vector3(...v)), p.closed, "centripetal")
  curveFor = { pts: p.pts, closed: p.closed, curve }; return curve
}
/** Where a path is at a moment (u from 0 to 1, at an even speed along it), and which way it is heading. */
export function pathAt(p: Pick<FlyPath, "pts" | "closed">, u: number): { pos: THREE.Vector3; dir: THREE.Vector3 } {
  const c = pathCurve(p), k = p.closed ? ((u % 1) + 1) % 1 : Math.min(1, Math.max(0, u))
  return { pos: c.getPointAt(k), dir: c.getTangentAt(k).normalize() }
}
/** How far along its path something is at moment t (0 to 1): it eases in and out when the animation does, unless the path is a closed ring. */
export const pathU = (an: Anim, t: number) => (an.ease && !an.path?.closed ? t * t * (3 - 2 * t) : t)
/** Put the camera or the thing on its path for moment t. `pose` is changed in place. */
function follow(pose: Pose, path: FlyPath, u: number) {
  if (path.pts.length < 2) return
  const { pos, dir } = pathAt(path, u)
  if (path.who === "camera") {
    const c = pose.cam, fw = path.look === "focus" ? new THREE.Vector3(...path.focus).sub(pos) : dir.clone()
    if (fw.lengthSq() < 1e-6) return
    fw.normalize()
    // the camera turns about a point `dist` in front of it, so put that point ahead of the eye
    c.pitch = Math.asin(Math.max(-1, Math.min(1, -fw.y))); c.yaw = Math.atan2(-fw.x, -fw.z)
    const at = pos.clone().addScaledVector(fw, c.dist); c.target = [at.x, at.y, at.z]
  } else {
    const th = pose.things.find((x) => x.id === path.who); if (!th) return
    th.pos = [pos.x, pos.y, pos.z]
    if (path.face) th.rot = [(Math.atan2(dir.x, dir.z) * 180) / Math.PI, th.rot[1], th.rot[2]]
  }
}
/** A new path starting from the camera's own place, or from a thing's. */
export function newPath(w: World, who: string): FlyPath {
  const c = w.cam, eye = new THREE.Vector3().setFromSphericalCoords(c.dist, Math.PI / 2 - c.pitch, c.yaw).add(new THREE.Vector3(...c.target)), th = who === "camera" ? undefined : w.things.find((x) => x.id === who)
  const start: Vec3 = th ? [...th.pos] : [eye.x, Math.max(1, eye.y), eye.z]
  return { pts: [start], who, look: "ahead", focus: [...c.target], face: true, closed: false }
}
export const newAnim = (): Anim => ({ seconds: 6, loop: true, ease: true, keys: [] })
export const keyAt = (an: Anim | undefined, t: number) => (an ? an.keys.findIndex((k) => Math.abs(k.t - t) < 0.006) : -1)
/** Whether there is something to play: two keys to glide between, or a path to travel. */
export const playable = (an: Anim | undefined): an is Anim => !!an && (an.keys.length > 1 || (!!an.path && an.keys.length > 0 && an.path.pts.length > 1))
