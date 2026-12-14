// The history panel: every step of undo as a small picture, newest at the top. Press a step to go
// back to it (or forward to it); whatever you do next carries on from there.
import * as React from "react"
import { History as HistoryIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import type { World } from "@/engine/scene"
import { engine, travel, useApp } from "@/store"

import { Tip } from "./Viewport"

const SHOWN = 40 // steps listed (the store keeps a few more than this)
const thumbs = new WeakMap<World, string>()

/** A small picture of a world, made once and kept. Drawn a few at a time so the panel opens at once. */
function useThumb(world: World, on: boolean) {
  const [src, setSrc] = React.useState(() => thumbs.get(world))
  React.useEffect(() => {
    const have = thumbs.get(world); if (have) { setSrc(have); return }
    if (!on || !engine) return
    const id = setTimeout(() => { try { const t = engine!.thumb(world, 96, 72); thumbs.set(world, t); setSrc(t) } catch { /* the graphics chip is resting: no picture for this step */ } }, 30)
    return () => clearTimeout(id)
  }, [world, on])
  return src
}

function Step({ world, name, state, onGo, on, index }: { world: World; name: string; state: "past" | "now" | "future"; onGo: () => void; on: boolean; index: number }) {
  // thumbnails come in one after another, newest nearest the top first
  const [ready, setReady] = React.useState(false)
  React.useEffect(() => { if (!on) { setReady(false); return } const id = setTimeout(() => setReady(true), index * 40); return () => clearTimeout(id) }, [on, index])
  const src = useThumb(world, ready)
  return (
    <button onClick={onGo} aria-current={state === "now" ? "step" : undefined} data-testid="history-step" data-state={state}
      className={cn("flex w-full items-center gap-2 rounded-md p-1 text-left text-[12.5px] outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring", state === "now" && "glass-control bg-(--glass-control)", state === "future" && "text-muted-foreground")}>
      <span className="grid aspect-[4/3] w-14 shrink-0 place-items-center overflow-hidden rounded-[3px] bg-black/30 ring-1 ring-border">{src ? <img src={src} alt="" className="size-full object-cover" /> : null}</span>
      <span className="min-w-0 flex-1 truncate">{name}</span>
      {state === "now" && <span className="pr-1 text-[10.5px] text-muted-foreground">now</span>}
    </button>
  )
}

export function HistoryButton() {
  const [open, setOpen] = React.useState(false)
  const count = useApp((s) => s.past.length)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tip label="History: see every step as a picture and go back to any of them">
        <PopoverTrigger render={<Button variant={open ? "glass" : "ghost"} size="icon-sm" aria-label="History" data-testid="open-history" disabled={!count && !open} />}><HistoryIcon /></PopoverTrigger>
      </Tip>
      <PopoverContent align="start" className="w-72 gap-1 p-2" data-testid="history-panel"><HistoryList open={open} /></PopoverContent>
    </Popover>
  )
}

function HistoryList({ open }: { open: boolean }) {
  const past = useApp((s) => s.past), future = useApp((s) => s.future), world = useApp((s) => s.world)
  const pastNames = useApp((s) => s.pastNames), nowName = useApp((s) => s.nowName), futureNames = useApp((s) => s.futureNames)
  // newest first: what you undid, then now, then what came before
  const rows = [
    ...future.map((w, i) => ({ w, name: futureNames[i], state: "future" as const, go: -(i + 1) })).reverse(),
    { w: world, name: nowName, state: "now" as const, go: 0 },
    ...past.map((w, i) => ({ w, name: pastNames[i], state: "past" as const, go: past.length - i })).reverse(),
  ].slice(0, SHOWN)
  return <>
    <p className="px-1 pb-1 text-[12px] leading-snug text-muted-foreground">Press a step to go back to it. What you do next carries on from there.</p>
    <div className="flex max-h-[min(26rem,60dvh)] flex-col gap-0.5 overflow-y-auto pr-0.5">
      {rows.map((r, i) => <Step key={`${r.state}${r.go}`} world={r.w} name={r.name} state={r.state} index={i} on={open} onGo={() => travel(r.go, r.go > 0 ? "undo" : "redo")} />)}
    </div>
  </>
}
