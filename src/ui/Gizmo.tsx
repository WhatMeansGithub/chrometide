// Bryce's transform handles, drawn on the selected thing: arrows to move it, rings to turn it, boxes to size it.
import * as React from "react"
import * as THREE from "three"

import { type Engine } from "@/engine/engine"
import { type Thing, type Vec3 } from "@/engine/scene"
import { editThings, get, selectedIds, usePicks, shiftThings, useApp } from "@/store"

const COLORS = ["#ff5a5a", "#5adf6a", "#5a8aff"] // across, up, depth
const NAMES = ["across", "up", "depth"]
const RAD = Math.PI / 180

/** The way a thing's own axes point in the world. */
function axesOf(t: Thing): THREE.Vector3[] {
  const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(t.rot[1] * RAD, t.rot[0] * RAD, t.rot[2] * RAD, "YXZ"))
  return [0, 1, 2].map((i) => new THREE.Vector3().setFromMatrixColumn(m, i))
}
/** The axes a turn about Turn, Tilt, Roll goes round: Turn about world up, Tilt about the across axis it has been turned to, Roll about the depth axis after both. */
function turnAxes(t: Thing): THREE.Vector3[] {
  const ry = new THREE.Matrix4().makeRotationY(t.rot[0] * RAD), rx = new THREE.Matrix4().makeRotationX(t.rot[1] * RAD)
  return [new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 0, 0).applyMatrix4(ry), new THREE.Vector3(0, 0, 1).applyMatrix4(rx).applyMatrix4(ry)]
}
/** Closest point on a line (point p0, direction a) to a ray (origin o, direction d): how far along the line. */
function along(p0: THREE.Vector3, a: THREE.Vector3, o: THREE.Vector3, d: THREE.Vector3) {
  const w = p0.clone().sub(o), b = a.dot(d), dd = a.dot(w), e = d.dot(w), den = 1 - b * b
  return Math.abs(den) < 1e-5 ? 0 : (b * e - dd) / den
}

export function Gizmo({ engine, w, h }: { engine: Engine; w: number; h: number }) {
  const mode = useApp((s) => s.gizmo), world = useApp((s) => s.world), ids = usePicks(), sel = useApp((s) => s.sel)
  const t = sel.type === "thing" ? world.things.find((x) => x.id === sel.id) : undefined
  const svg = React.useRef<SVGSVGElement>(null)
  const grab = React.useRef<null | { kind: string; axis: number; p0: THREE.Vector3; a: THREE.Vector3; s0: number; sPrev: number; ang0: number; sign: number; rots: Map<string, Vec3>; sizes: Map<string, Vec3>; d0: number }>(null)
  if (mode === "off" || !t || t.hidden || world.cam.pano) return null
  const c = engine.project(t.pos, world.cam); if (!c) return null
  const px = (p: THREE.Vector3) => { const q = engine.project([p.x, p.y, p.z], world.cam); return q ? [q.nx * w, q.ny * h] as const : null }
  const L = c.z * 0.17, centre = new THREE.Vector3(...t.pos), cx = c.nx * w, cy = c.ny * h
  const pointer = (e: React.PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height] as const }
  const everyone = () => get().world.things.filter((x) => ids.includes(x.id))
  const begin = (e: React.PointerEvent, kind: string, axis: number, a: THREE.Vector3) => {
    e.stopPropagation(); e.preventDefault(); (e.currentTarget as Element).setPointerCapture(e.pointerId)
    const [nx, ny] = pointer(e), { ro, rd } = engine.ray(nx, ny, world.cam), p0 = new THREE.Vector3(...t.pos)
    const s0 = along(p0, a, ro, rd), mx = nx * w - cx, my = ny * h - cy
    grab.current = { kind, axis, p0, a: a.clone(), s0, sPrev: s0, ang0: Math.atan2(my, mx), sign: a.dot(engine.ray(0.5, 0.5, world.cam).basis.fw) > 0 ? 1 : -1, d0: Math.max(8, Math.hypot(mx, my)),
      rots: new Map(everyone().map((x) => [x.id, [...x.rot] as Vec3])), sizes: new Map(everyone().map((x) => [x.id, [...x.size] as Vec3])) }
  }
  const drag = (e: React.PointerEvent) => {
    const g = grab.current; if (!g) return
    const [nx, ny] = pointer(e), { ro, rd } = engine.ray(nx, ny, get().world.cam)
    if (g.kind === "move") { const s = along(g.p0, g.a, ro, rd), d = s - g.sPrev; g.sPrev = s; if (d) shiftThings(ids, [g.a.x * d, g.a.y * d, g.a.z * d], "gizmo-move") }
    else if (g.kind === "turn") { let da = Math.atan2(ny * h - cy, nx * w - cx) - g.ang0; da = Math.atan2(Math.sin(da), Math.cos(da)); const deg = da / RAD * g.sign
      editThings(ids, "gizmo-turn" + g.axis, (x) => { const r = g.rots.get(x.id); if (!r) return; const v = r[g.axis] + deg; x.rot[g.axis] = Math.round(((v + 540) % 360 - 180) * 10) / 10 }) }
    else if (g.kind === "size") { const s = along(g.p0, g.a, ro, rd), k = Math.max(0.05, Math.min(20, s / (g.s0 || 1)))
      editThings(ids, "gizmo-size" + g.axis, (x) => { const z = g.sizes.get(x.id); if (z) x.size = z.map((v, i) => (i === g.axis ? Math.max(0.02, v * k) : v)) as Vec3 }) }
    else if (g.kind === "all") { const k = Math.max(0.05, Math.min(20, Math.hypot(nx * w - cx, ny * h - cy) / g.d0))
      editThings(ids, "gizmo-all", (x) => { const z = g.sizes.get(x.id); if (z) x.size = z.map((v) => Math.max(0.02, v * k)) as Vec3 }) }
  }
  const end = (e: React.PointerEvent) => { grab.current = null; try { (e.currentTarget as Element).releasePointerCapture(e.pointerId) } catch { /* already let go */ } }
  const handlers = (kind: string, axis: number, a: THREE.Vector3) => ({ onPointerDown: (e: React.PointerEvent) => begin(e, kind, axis, a), onPointerMove: drag, onPointerUp: end, onPointerCancel: end })
  const hit = { stroke: "transparent", strokeWidth: 18, fill: "none", className: "pointer-events-auto cursor-pointer", strokeLinecap: "round" as const }

  const world3 = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)]
  const items: React.ReactNode[] = []
  if (mode === "move") world3.forEach((a, i) => {
    const e = px(centre.clone().addScaledVector(a, L)); if (!e) return
    items.push(<g key={"m" + i} {...handlers("move", i, a)}><title>{`Move ${NAMES[i]}`}</title>
      <line x1={cx} y1={cy} x2={e[0]} y2={e[1]} stroke={COLORS[i]} strokeWidth={2.5} /><circle cx={e[0]} cy={e[1]} r={6.5} fill={COLORS[i]} stroke="#000" strokeOpacity={0.4} />
      <line x1={cx} y1={cy} x2={e[0]} y2={e[1]} {...hit} /><circle cx={e[0]} cy={e[1]} r={12} fill="transparent" className="pointer-events-auto cursor-pointer" /></g>)
  })
  if (mode === "rotate") turnAxes(t).forEach((a, i) => {
    const u = new THREE.Vector3().crossVectors(a, Math.abs(a.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), v = new THREE.Vector3().crossVectors(a, u)
    const pts: [number, number][] = []; for (let k = 0; k <= 48; k++) { const th = (k / 48) * Math.PI * 2, q = px(centre.clone().addScaledVector(u, Math.cos(th) * L * 0.9).addScaledVector(v, Math.sin(th) * L * 0.9)); if (q) pts.push([q[0], q[1]]) }
    if (pts.length < 8) return
    const d = "M" + pts.map((q) => q.join(",")).join("L")
    items.push(<g key={"r" + i} {...handlers("turn", i, a)}><title>{["Turn", "Tilt", "Roll"][i]}</title>
      <path d={d} fill="none" stroke={COLORS[[1, 0, 2][i]]} strokeWidth={2.5} strokeOpacity={0.9} /><path d={d} {...hit} /></g>)
  })
  if (mode === "scale") {
    axesOf(t).forEach((a, i) => { const e = px(centre.clone().addScaledVector(a, L)); if (!e) return
      items.push(<g key={"s" + i} {...handlers("size", i, a)}><title>{`Size ${NAMES[i]}`}</title>
        <line x1={cx} y1={cy} x2={e[0]} y2={e[1]} stroke={COLORS[i]} strokeWidth={2.5} /><rect x={e[0] - 6} y={e[1] - 6} width={12} height={12} fill={COLORS[i]} stroke="#000" strokeOpacity={0.4} />
        <line x1={cx} y1={cy} x2={e[0]} y2={e[1]} {...hit} /><circle cx={e[0]} cy={e[1]} r={12} fill="transparent" className="pointer-events-auto cursor-pointer" /></g>) })
    items.push(<g key="sa" {...handlers("all", 0, new THREE.Vector3(0, 1, 0))}><title>Size all round</title><rect x={cx - 7} y={cy - 7} width={14} height={14} fill="#fff" fillOpacity={0.9} stroke="#000" strokeOpacity={0.5} /><circle cx={cx} cy={cy} r={14} fill="transparent" className="pointer-events-auto cursor-pointer" /></g>)
  }
  return (
    <svg ref={svg} className="pointer-events-none absolute inset-0 size-full touch-none" viewBox={`0 0 ${w} ${h}`} data-testid="gizmo" data-mode={mode} aria-label={`Handles to ${mode} ${t.name}`}>
      {items}<circle cx={cx} cy={cy} r={3} fill="#fff" fillOpacity={0.9} />
    </svg>)
}
