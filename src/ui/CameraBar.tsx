// The camera's own little bar over the picture: quick views, how dragging moves the camera, and
// the saved views (bookmarks) with a picture of each.
import * as React from "react"
import { Bookmark, Globe, Orbit, Plane } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { type QuickView, goView, viewOf } from "@/camera"
import { type Camera, clone } from "@/engine/scene"
import { cn } from "@/lib/utils"
import { type CamMode, edit, engine, get, patch, useApp } from "@/store"

import { Tip } from "./Viewport"

/** One saved view: its picture. Press to go there; an empty slot keeps the current view. */
export function ViewDot({ i, view }: { i: number; view: Camera | null }) {
  const [src, setSrc] = React.useState<string>()
  React.useEffect(() => { if (!view || !engine) { setSrc(undefined); return } const id = setTimeout(() => setSrc(engine!.thumb({ ...get().world, cam: view }, 96, 72)), 60); return () => clearTimeout(id) }, [view])
  return (
    <button title={view ? `View ${i + 1}: tap to go, Shift-tap to replace` : `Save this view in slot ${i + 1}`} aria-label={`View ${i + 1}`} data-testid={`view-${i + 1}`}
      onClick={(e) => { if (!view || e.shiftKey) edit("view-save" + i, (w) => { w.views[i] = clone(w.cam) }); else edit("view-go" + i, (w) => { w.cam = clone(view) }) }}
      onContextMenu={(e) => { e.preventDefault(); edit("view-clear" + i, (w) => { w.views[i] = null }) }}
      className={cn("grid aspect-[4/3] place-items-center overflow-hidden rounded-md text-[11px] text-muted-foreground ring-1 ring-border transition-transform hover:scale-105", !view && "border border-dashed border-border ring-0")}>
      {src ? <img src={src} alt="" className="size-full object-cover" /> : i + 1}
    </button>
  )
}

const VIEWS: { id: QuickView; label: string; tip: string }[] = [
  { id: "persp", label: "Persp", tip: "Back to the angled view" }, { id: "top", label: "Top", tip: "Look straight down" },
  { id: "front", label: "Front", tip: "Look from the front" }, { id: "side", label: "Side", tip: "Look from the side" },
]
const MODES: { id: CamMode; label: string; tip: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "orbit", label: "Orbit", tip: "Drag to swing round what you look at", icon: Orbit },
  { id: "trackball", label: "Trackball", tip: "Drag to swing round; drag near the edge to roll the horizon", icon: Globe },
  { id: "fly", label: "Fly around", tip: "Drag sideways to turn, up and down to fly forward and back (Alt: look up and down)", icon: Plane },
]

export function CameraBar() {
  const cam = useApp((s) => s.world.cam), mode = useApp((s) => s.camMode), views = useApp((s) => s.world.views)
  const now = viewOf(cam), kept = views.filter(Boolean).length
  return (
    <div className="glass-panel absolute top-2 left-2 z-10 flex flex-col items-stretch gap-0.5 rounded-lg p-0.5 max-md:top-1 max-md:left-1" role="toolbar" aria-label="Camera" data-testid="camera-bar">
      <div className="flex flex-col gap-0.5" role="group" aria-label="Views">
        {VIEWS.map((v) => <Tip key={v.id} label={v.tip}><Button variant={now === v.id ? "glass" : "ghost"} size="xs" aria-pressed={now === v.id} data-testid={`cam-${v.id}`}
          onClick={() => edit("view-" + v.id, (w) => goView(w.cam, v.id))}>{v.label}</Button></Tip>)}
      </div>
      <div className="mx-0.5 h-px bg-border" />
      <div className="flex items-center justify-between gap-0.5" role="group" aria-label="How dragging moves the camera">
        {MODES.map((m) => <Tip key={m.id} label={m.tip}><Button variant={mode === m.id ? "glass" : "ghost"} size="icon-xs" aria-pressed={mode === m.id} aria-label={m.label} data-testid={`cam-mode-${m.id}`}
          onClick={() => patch({ camMode: m.id })}><m.icon /></Button></Tip>)}
      </div>
      <div className="mx-0.5 h-px bg-border" />
      <Popover>
        <Tip label="Saved views: keep a camera angle and come back to it (keys 1 to 7)"><PopoverTrigger render={<Button variant="ghost" size="xs" aria-label="Saved views" data-testid="cam-bookmarks" />}><Bookmark />{kept > 0 && <span className="font-mono text-[10px]">{kept}</span>}</PopoverTrigger></Tip>
        <PopoverContent side="right" align="start" className="w-64 gap-2 p-2.5" data-testid="bookmarks-panel">
          <div className="grid grid-cols-4 gap-1.5">{Array.from({ length: 7 }, (_, i) => <ViewDot key={i} i={i} view={views[i] ?? null} />)}</div>
          <p className="text-[11.5px] leading-snug text-muted-foreground">Press an empty slot to keep this view. Press a picture to go back to it, Shift-press to replace it, right-click to clear it. Keys 1 to 7 go there too; Shift with a key keeps it.</p>
        </PopoverContent>
      </Popover>
    </div>
  )
}
