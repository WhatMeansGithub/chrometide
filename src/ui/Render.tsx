// Final render: the finished picture at any size. It is traced one pass at a time and the picture so
// far is shown, so you can watch it sharpen, with an estimate of the time left. Stop any time; a
// stopped render leaves its last picture on the screen, but starts over if rendered again.
import * as React from "react"
import { Camera, Download, Square } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { QUALITY } from "@/engine/engine"
import { FRAMES } from "@/engine/scene"
import { engine, get, patch, useApp } from "@/store"
import { notify } from "@/notice"

import { Row, Segmented } from "./fields"
import { download, fileName } from "./TopBar"

const MIN = 64, MAX = 4096
const clampSize = (n: number) => Math.min(MAX, Math.max(MIN, Math.round(n) || MIN))
/** 83 seconds → "1 min 23 s". */
export function span(s: number) {
  if (!isFinite(s) || s < 0) return "…"
  if (s < 1.5) return "a second"
  if (s < 60) return `${Math.round(s)} s`
  const m = Math.floor(s / 60), r = Math.round(s - m * 60)
  return m < 60 ? `${m} min ${r ? `${r} s` : ""}`.trim() : `${Math.floor(m / 60)} h ${m % 60} min`
}
const SAMPLES = QUALITY.map((q, i) => ({ value: String(i), label: q.name, samples: q.samples }))

export function RenderDialog() {
  const open = useApp((s) => s.dialog === "render"), name = useApp((s) => s.world.name), frame = useApp((s) => s.world.frame)
  const [w, setW] = React.useState(frame.w), [h, setH] = React.useState(frame.h), [q, setQ] = React.useState("2")
  const [progress, setProgress] = React.useState<number | null>(null), [eta, setEta] = React.useState<number | null>(null), [elapsed, setElapsed] = React.useState(0)
  const [done, setDone] = React.useState<HTMLCanvasElement | null>(null), [guess, setGuess] = React.useState<number | null>(null), [note, setNote] = React.useState("")
  const view = React.useRef<HTMLCanvasElement>(null), run = React.useRef(0), stop = React.useRef(false)
  const samples = SAMPLES[+q].samples, busy = progress !== null
  React.useEffect(() => { if (open) { setW(get().world.frame.w); setH(get().world.frame.h); setDone(null); setNote("") } else { run.current++; stop.current = true; setProgress(null) } }, [open])

  // before rendering: a quick look at the shape of the picture, and a rough time (a small test pass, scaled up)
  React.useEffect(() => {
    if (!open || busy || done) return
    let raf = 0, tries = 0
    const t = setTimeout(function look() {
      const v = view.current; if (!engine || !v) { if (tries++ < 60) raf = requestAnimationFrame(look); return }
      const bw = 192, bh = Math.max(8, Math.round((bw * h) / w)), t0 = performance.now()
      engine.frame(get().world, bw, bh, 2, 0, v); const per = (performance.now() - t0) / 2
      setGuess(Math.max(0.3, (per * (w * h) / (bw * bh) * samples) / 1000 * 0.8)) // a little under: the test pass carries fixed costs
    }, 250)
    return () => { clearTimeout(t); cancelAnimationFrame(raf) }
  }, [open, busy, done, w, h, samples])

  const go = async () => {
    if (!engine) return; const id = ++run.current, W = clampSize(w), H = clampSize(h), t0 = performance.now(); stop.current = false
    setW(W); setH(H); setDone(null); setNote(""); setProgress(0); setEta(null); setElapsed(0)
    const v = view.current; if (v) { v.width = W; v.height = H }
    try {
      const c = await engine.still(get().world, W, H, samples, (f) => {
        if (run.current !== id) return false
        if (stop.current) return false
        const t = (performance.now() - t0) / 1000; setProgress(f); setElapsed(t); setEta(f > 0.03 ? (t * (1 - f)) / f : null)
        return true
      }, v ?? undefined)
      if (run.current !== id) return
      if (v) { v.width = W; v.height = H; v.getContext("2d")!.drawImage(c, 0, 0) }
      setDone(c); setElapsed((performance.now() - t0) / 1000)
    } catch (e) {
      if (run.current !== id) return
      if ((e as Error)?.name === "AbortError") setNote("Stopped. Rendering again starts over.")
      else notify((e as Error)?.message?.endsWith(".") ? (e as Error).message : "The picture could not be made. Try again, or a smaller size.")
    } finally { if (run.current === id) setProgress(null) }
  }
  const saveJpg = () => done?.toBlob((b) => { if (!b) return; const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${fileName(name)}.jpg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }, "image/jpeg", 0.92)
  const num = (v: number, set: (n: number) => void, other: number, setOther: (n: number) => void, lock: boolean) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const n = +e.target.value; set(n); if (lock && n > 0 && v > 0) setOther(Math.round((other * n) / v)); setDone(null)
  }
  const [lock, setLock] = React.useState(true)
  const preset = FRAMES.findIndex((f) => f.w === w && f.h === h)
  return (
    <Dialog open={open} onOpenChange={(v) => patch({ dialog: v ? "render" : null })}>
      <DialogContent className="max-h-[92dvh] w-[min(900px,96vw)] max-w-none overflow-y-auto sm:max-w-none" data-testid="render-dialog">
        <DialogHeader><DialogTitle>Final render</DialogTitle><DialogDescription>The finished picture at any size. Watch it sharpen, then save it.</DialogDescription></DialogHeader>
        <div className="grid gap-4 md:grid-cols-[1fr_260px]">
          <div className="grid min-h-48 place-items-center overflow-hidden rounded-lg bg-black/40 ring-1 ring-border md:min-h-64"><canvas ref={view} className="max-h-[40dvh] w-full object-contain md:max-h-[62dvh]" data-testid="render-view" /></div>
          <div className="flex flex-col gap-2.5">
            <Row label="Size">
              <select value={preset} disabled={busy} aria-label="Picture size" data-testid="render-size" className="h-8 w-full rounded-md bg-muted/60 px-2 text-[12px] outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring"
                onChange={(e) => { const f = FRAMES[+e.target.value]; if (f) { setW(f.w); setH(f.h); setDone(null) } }}>
                {preset < 0 && <option value={-1}>Custom</option>}
                {FRAMES.map((f, i) => <option key={f.name} value={i}>{f.name}</option>)}
              </select>
            </Row>
            <div className="flex items-center gap-1.5 text-[12px]">
              <input type="number" min={MIN} max={MAX} value={w} disabled={busy} aria-label="Width" data-testid="render-w" onChange={num(w, setW, h, setH, lock)} onBlur={() => setW(clampSize(w))} className="h-8 w-full min-w-0 rounded-md bg-muted/60 px-2 tabular-nums outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring" />
              <button type="button" disabled={busy} onClick={() => setLock(!lock)} aria-pressed={lock} title={lock ? "Shape locked: changing one number changes the other" : "Shape free"} className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring aria-pressed:text-foreground">{lock ? "⛓" : "×"}</button>
              <input type="number" min={MIN} max={MAX} value={h} disabled={busy} aria-label="Height" data-testid="render-h" onChange={num(h, setH, w, setW, lock)} onBlur={() => setH(clampSize(h))} className="h-8 w-full min-w-0 rounded-md bg-muted/60 px-2 tabular-nums outline-none ring-1 ring-border focus-visible:ring-2 focus-visible:ring-ring" />
            </div>
            <Segmented label="Quality" value={q} options={SAMPLES} onChange={(v) => { if (!busy) { setQ(v); setDone(null) } }} />
            <p className="text-[12px] text-muted-foreground" data-testid="render-estimate">
              {busy ? (eta !== null ? `About ${span(eta)} left · ${span(elapsed)} so far` : `Starting… ${span(elapsed)} so far`)
                : done ? `Finished in ${span(elapsed)}` : guess !== null ? `Roughly ${span(guess)} at this size and quality` : "Working out the time…"}
            </p>
            {note && <p className="text-[12px] text-muted-foreground">{note}</p>}
            <div className="mt-auto flex flex-col gap-2">
              {busy && <div className="h-1 overflow-hidden rounded-full bg-muted"><div className="h-full bg-foreground/70 transition-[width]" style={{ width: `${(progress ?? 0) * 100}%` }} /></div>}
              {busy
                ? <Button variant="glass" onClick={() => { stop.current = true }} data-testid="render-stop"><Square /> Stop</Button>
                : <Button className="glass-primary" onClick={() => void go()} data-testid="render-go"><Camera /> {done ? "Render again" : "Render"}</Button>}
              {done && <div className="flex gap-2">
                <Button variant="glass" className="flex-1" onClick={() => download(done, `${fileName(name)}.png`)} data-testid="render-save"><Download /> PNG</Button>
                <Button variant="glass" className="flex-1" onClick={saveJpg} data-testid="render-save-jpg"><Download /> JPG</Button>
              </div>}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
