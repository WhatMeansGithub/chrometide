// Desktop shell for ChromeTide. Serves the built web app (dist/) from a custom
// app:// origin so module scripts, fetch, workers and WebCodecs behave exactly as
// they do on the web (file:// would block module scripts).
const { app, BrowserWindow, protocol, net, shell, dialog } = require("electron")
const path = require("node:path")
const { pathToFileURL } = require("node:url")

const root = path.join(__dirname, "..", "dist")
const devUrl = process.env.CHROMETIDE_DEV_URL // e.g. http://127.0.0.1:5192 while running `npm run dev`

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } },
])

function createWindow() {
  const win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 900, minHeight: 600,
    backgroundColor: "#0b0b0f", autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, backgroundThrottling: false },
  })
  win.once("ready-to-show", () => win.show())
  // Links that leave the app open in the real browser.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: "deny" } })
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://") && !(devUrl && url.startsWith(devUrl))) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url) } })
  // Saves (PNG, video, world files) are normal downloads. Show a native Save As dialog for each.
  win.webContents.session.on("will-download", (_e, item) => {
    const target = dialog.showSaveDialogSync(win, { defaultPath: path.join(app.getPath("downloads"), item.getFilename()) })
    if (target) item.setSavePath(target); else item.cancel()
  })
  // CI smoke test: exit 0 once the page has loaded, 1 if it fails.
  if (process.env.CHROMETIDE_SMOKE) {
    win.webContents.on("did-finish-load", () => setTimeout(() => app.exit(0), 3000))
    win.webContents.on("did-fail-load", (_e, code, desc) => { console.error("load failed", code, desc); app.exit(1) })
  }
  win.loadURL(devUrl || "app://chrometide/index.html")
}

app.whenReady().then(() => {
  protocol.handle("app", (req) => {
    let p = decodeURIComponent(new URL(req.url).pathname)
    if (p === "/" || p === "") p = "/index.html"
    const file = path.normalize(path.join(root, p))
    if (!file.startsWith(root)) return new Response("Forbidden", { status: 403 })
    return net.fetch(pathToFileURL(file).toString())
  })
  createWindow()
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow() })
})
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit() })
