// Project files (.ctide): the world you are working on, with the steps of undo and redo behind it, saved to a file on your
// computer and opened again later, here or in the desktop app. The file is JSON, squeezed with gzip where the browser can.
// See docs/PROJECT-FILE.md for the layout.
import { clone, tidyWorld, type World } from "@/engine/scene"
import { notify } from "@/notice"
import { engine, get, loadProject } from "@/store"

export const PROJECT_EXT = ".ctide"
const FORMAT = "chrometide-project", VERSION = 1, HISTORY_STEPS = 40

interface ProjectFile { format: typeof FORMAT; version: number; savedAt: string; name: string; thumbnail?: string; world: World; history: { past: World[]; future: World[] } }

const fileName = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "world"
let handle: FileSystemFileHandle | null = null // the file the project was last saved to or opened from, so Save writes to it again

async function squeeze(text: string): Promise<Blob> {
  if (typeof CompressionStream === "undefined") return new Blob([text], { type: "application/json" })
  return new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))).blob()
}
async function unsqueeze(file: Blob): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  if (head[0] === 0x1f && head[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") throw new Error("This browser cannot unpack the file.")
    return new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))).text()
  }
  return file.text()
}

/** Everything a project file holds, ready to write. */
export function projectData(): ProjectFile {
  const s = get(), w = clone(s.world)
  let thumbnail: string | undefined
  try { const c = engine && (document.querySelector("canvas") as HTMLCanvasElement | null); if (c) { const t = document.createElement("canvas"); t.width = 240; t.height = Math.round(240 * c.height / c.width); t.getContext("2d")!.drawImage(c, 0, 0, t.width, t.height); thumbnail = t.toDataURL("image/jpeg", 0.7) } } catch { /* a file without a picture is fine */ }
  return { format: FORMAT, version: VERSION, savedAt: new Date().toISOString(), name: w.name, thumbnail, world: w, history: { past: s.past.slice(-HISTORY_STEPS).map((x) => clone(x)), future: s.future.slice(0, HISTORY_STEPS).map((x) => clone(x)) } }
}

/** Read a project file's text. Throws a plain-words message when it is not one of ours. */
export function parseProject(text: string): { world: World; past: World[]; future: World[]; name: string } {
  let d: any; try { d = JSON.parse(text) } catch { throw new Error("This is not a Chrometide project file.") }
  if (!d || d.format !== FORMAT) throw new Error("This is not a Chrometide project file.")
  if (typeof d.version !== "number" || d.version > VERSION) throw new Error("This project was saved by a newer Chrometide. Update the app to open it.")
  const list = (x: unknown) => (Array.isArray(x) ? x.slice(0, HISTORY_STEPS).map((w) => tidyWorld(w)) : [])
  return { world: tidyWorld(d.world), past: list(d.history?.past), future: list(d.history?.future), name: String(d.name ?? "") }
}

const picker = (window as any)
async function writeTo(h: FileSystemFileHandle, blob: Blob) { const w = await h.createWritable(); await w.write(blob); await w.close() }
function download(blob: Blob, name: string) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000) }

/** Save the project. "Save" writes to the same file again once there is one; "Save as" always asks where. */
export async function saveProject(asNew = false) {
  try {
    const data = projectData(), blob = await squeeze(JSON.stringify(data)), name = fileName(data.name) + PROJECT_EXT
    if (picker.showSaveFilePicker) {
      if (asNew || !handle) handle = await picker.showSaveFilePicker({ suggestedName: name, types: [{ description: "Chrometide project", accept: { "application/octet-stream": [PROJECT_EXT] } }] })
      await writeTo(handle!, blob); notify(`Saved ${handle!.name}.`)
    } else { download(blob, name); notify(`Saved ${name} to your downloads.`) }
  } catch (e) { if ((e as Error)?.name !== "AbortError") notify("The project could not be saved: " + ((e as Error)?.message ?? "unknown problem")) }
}

/** Open a project file chosen by the person (or handed over, for a dropped file). */
export async function openProject(given?: File) {
  try {
    let file = given
    if (!file) {
      if (picker.showOpenFilePicker) { const [h] = await picker.showOpenFilePicker({ types: [{ description: "Chrometide project", accept: { "application/octet-stream": [PROJECT_EXT] } }] }); handle = h; file = await h.getFile() }
      else file = await new Promise<File | null>((ok) => { const i = document.createElement("input"); i.type = "file"; i.accept = PROJECT_EXT; i.onchange = () => ok(i.files?.[0] ?? null); i.oncancel = () => ok(null); i.click() }) ?? undefined
    }
    if (!file) return
    const p = parseProject(await unsqueeze(file)); loadProject(p.world, p.past, p.future); notify(`Opened ${p.name || file.name}.`)
  } catch (e) { if ((e as Error)?.name !== "AbortError") notify((e as Error)?.message || "The project could not be opened.") }
}
