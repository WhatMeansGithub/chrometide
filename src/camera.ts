// How the camera moves: the quick views (top, front, side, perspective) and the three ways of
// dragging the picture. The camera sits `dist` away from `target`, looking at it, `pitch` above the
// ground and `yaw` round it.
import type { Camera } from "./engine/scene"

export type QuickView = "persp" | "top" | "front" | "side"
const FLAT = 0.05 // a hair above level, so the ground and the sea still read as a horizon
const TOP = 1.5   // the highest the camera goes: looking nearly straight down

const near = (a: number, b: number, e = 0.02) => Math.abs(a - b) < e
const turns = (a: number) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)

/** Which quick view the camera is in now (perspective is anything else). */
export function viewOf(c: Camera): QuickView {
  if (near(c.pitch, TOP, 0.03) && !c.roll) return "top"
  if (near(c.pitch, FLAT) && !c.roll) { const y = turns(c.yaw); if (near(y, 0)) return "front"; if (near(y, Math.PI / 2)) return "side" }
  return "persp"
}
let lastPersp: Pick<Camera, "yaw" | "pitch"> = { yaw: 0.5, pitch: 0.3 }
/** Point the camera for a quick view. Where it looks and how far away stay as they were. */
export function goView(c: Camera, v: QuickView) {
  if (viewOf(c) === "persp") lastPersp = { yaw: c.yaw, pitch: c.pitch } // so Perspective brings the old angle back
  c.roll = 0
  if (v === "persp") { c.yaw = lastPersp.yaw; c.pitch = lastPersp.pitch }
  else if (v === "top") c.pitch = TOP
  else { c.yaw = v === "front" ? 0 : Math.PI / 2; c.pitch = FLAT }
}

/** Where the camera itself is. */
const eye = (c: Camera): [number, number, number] => [c.target[0] + c.dist * Math.cos(c.pitch) * Math.sin(c.yaw), c.target[1] + c.dist * Math.sin(c.pitch), c.target[2] + c.dist * Math.cos(c.pitch) * Math.cos(c.yaw)]
/** Turn the camera to a new yaw and pitch while it stays where it is: the thing it looks at moves instead. */
function lookFrom(c: Camera, yaw: number, pitch: number) {
  const e = eye(c); c.yaw = yaw; c.pitch = Math.max(0.01, Math.min(TOP, pitch))
  c.target = [e[0] - c.dist * Math.cos(c.pitch) * Math.sin(c.yaw), Math.max(0, e[1] - c.dist * Math.sin(c.pitch)), e[2] - c.dist * Math.cos(c.pitch) * Math.cos(c.yaw)]
}

/** Orbit: swing round what the camera looks at. */
export function orbit(c: Camera, dx: number, dy: number) { c.yaw -= dx * 0.006; c.pitch = Math.max(0.01, Math.min(TOP, c.pitch + dy * 0.004)) }
/** Trackball: the middle of the picture swings round like the orbit; the rim of it rolls the horizon, as the rim of a trackball spins it. */
export function trackball(c: Camera, dx: number, dy: number, rolled: number) { if (rolled) c.roll = Math.max(-180, Math.min(180, c.roll + rolled)); else orbit(c, dx, dy) }
/** Fly around: dragging sideways turns the camera where it stands, up and down flies it forward and back. With Alt, up and down looks up and down. */
export function fly(c: Camera, dx: number, dy: number, look: boolean) {
  if (look) { lookFrom(c, c.yaw + dx * 0.004, c.pitch + dy * 0.004); return }
  lookFrom(c, c.yaw + dx * 0.004, c.pitch)
  const k = -dy * Math.max(0.02, c.dist * 0.004)
  c.target = [c.target[0] - Math.sin(c.yaw) * k, c.target[1], c.target[2] - Math.cos(c.yaw) * k]
}
/** How far (in degrees) the pointer swung round the middle of the picture; the aspect keeps the swing round, not oval. */
export const swing = (ax: number, ay: number, bx: number, by: number, aspect: number) => {
  let d = Math.atan2(by - 0.5, (bx - 0.5) * aspect) - Math.atan2(ay - 0.5, (ax - 0.5) * aspect); if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI
  return (d * 180) / Math.PI
}
/** True near the edge of the picture, where a trackball drag rolls. */
export const onRim = (nx: number, ny: number) => ((nx - 0.5) / 0.5) ** 2 + ((ny - 0.5) / 0.5) ** 2 > 0.72
