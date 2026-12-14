// Flight paths: draw a curve in the picture and the camera (or a thing) follows it over the length of the animation.
import * as React from "react"
import { Route, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Switch } from "@/components/ui/switch"
import { clearPath, get, patch, removePathPoint, selectedThing, setPath, startPath, useApp } from "@/store"

import { Segmented } from "./fields"
import { Tip } from "./Viewport"

export function FlightPath() {
  const path = useApp((s) => s.world.anim?.path), editing = useApp((s) => s.pathEdit), sel = useApp((s) => s.pathSel), picked = useApp(selectedThing)
  const thingName = useApp((s) => s.world.things.find((t) => t.id === s.world.anim?.path?.who)?.name)
  const who = path ? (path.who === "camera" ? "The camera" : thingName ?? "A thing") : ""
  if (!path) return (
    <DropdownMenu>
      <Tip label="Draw a path for the camera or a thing to follow"><DropdownMenuTrigger render={<Button variant="ghost" size="sm" className="shrink-0" data-testid="tl-path" aria-label="Flight path" />}><Route /> <span className="max-sm:hidden">Path</span></DropdownMenuTrigger></Tip>
      <DropdownMenuContent side="top" align="end" className="w-60">
        <DropdownMenuItem data-testid="path-camera" onClick={() => startPath("camera")}>Fly the camera along a path</DropdownMenuItem>
        {picked && <DropdownMenuItem data-testid="path-thing" onClick={() => startPath(picked.id)}>Move {picked.name} along a path</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
  )
  const cam = path.who === "camera"
  return (
    <div className="flex shrink-0 items-center gap-0.5">
      <Tip label={editing ? "Done drawing the path" : "Draw and move the path's points"}><Button variant={editing ? "glass" : "ghost"} size="sm" aria-pressed={editing} data-testid="tl-path" onClick={() => patch({ pathEdit: !editing, pathSel: -1 })}><Route /> <span className="max-sm:hidden">{editing ? "Drawing" : "Path"}</span></Button></Tip>
      <Popover>
        <PopoverTrigger render={<Button variant="ghost" size="sm" className="px-1.5 text-[11px] text-muted-foreground" aria-label="Path options" data-testid="path-options" />}>{path.pts.length} pts</PopoverTrigger>
        <PopoverContent side="top" align="end" className="w-[min(18rem,calc(100vw-1rem))] gap-2 p-3 text-[12.5px]">
          <p className="text-muted-foreground">{who} follows this path over the length of the animation. Click the picture to add points; drag a point to move it (hold Shift or Alt to lift it).</p>
          {cam
            ? <div className="flex items-center justify-between gap-2"><span>Looks</span><Segmented label="Where the camera looks" value={path.look} options={[{ value: "ahead", label: "Ahead" }, { value: "focus", label: "At a spot" }]} onChange={(v) => setPath("look", (p, w) => { p.look = v as "ahead" | "focus"; if (v === "focus") { const t = selectedThing(get()); p.focus = t ? [...t.pos] : [...w.cam.target] } })} /></div>
            : <label className="flex items-center justify-between gap-2"><span>Turn to face the way it goes</span><Switch checked={path.face} onCheckedChange={(v) => setPath("face", (p) => { p.face = v })} /></label>}
          {cam && path.look === "focus" && <Button variant="outline" size="sm" disabled={!picked} onClick={() => picked && setPath("focus", (p) => { p.focus = [...picked.pos] })}>{picked ? `Look at ${picked.name}` : "Pick a thing to look at it"}</Button>}
          <label className="flex items-center justify-between gap-2"><span>Join the end to the start</span><Switch checked={path.closed} onCheckedChange={(v) => setPath("closed", (p) => { p.closed = v })} /></label>
          <div className="flex gap-1.5">
            <Button variant="outline" size="sm" className="flex-1" disabled={sel < 0 || path.pts.length < 2} onClick={() => removePathPoint(sel)}>Remove point</Button>
            <Button variant="outline" size="sm" className="flex-1" onClick={clearPath} data-testid="path-clear"><Trash2 /> Delete path</Button>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
