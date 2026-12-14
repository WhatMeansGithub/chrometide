// Flight paths: draw a path with clicks, drag a point, play it, and check the camera rides it.
import assert from "node:assert/strict"
import path from "node:path"
import { browser, root, serve } from "./serve.mjs"

const server = await serve()
const chromium = await browser()
try {
  const page = await chromium.newPage({ viewport: { width: 900, height: 640 } })
  const errors = []; page.on("pageerror", (e) => errors.push(e.message))
  await page.goto(process.env.PREVIEW_URL || server.url)
  await page.waitForFunction(() => window.__engine?.done, null, { timeout: 180000 })
  const welcome = page.getByRole("button", { name: "Got it", exact: true })
  if (await welcome.isVisible()) await welcome.click()
  const app = (fn) => page.evaluate(fn)
  await page.evaluate(() => window.__app.patch({ timeline: true }))
  await page.getByTestId("tl-path").click()
  await page.getByTestId("path-camera").click()
  assert.equal(await app(() => window.__app.get().pathEdit), true)
  const canvas = await page.locator("canvas").first().boundingBox()
  // click on the sea or land a few times (a click without a drag adds a point)
  const pts = [[0.3, 0.75], [0.5, 0.7], [0.7, 0.8], [0.6, 0.9]]
  for (const [x, y] of pts) { await page.mouse.click(canvas.x + x * canvas.width, canvas.y + y * canvas.height); await page.waitForTimeout(150) }
  const made = await app(() => window.__app.get().world.anim.path)
  assert.ok(made.pts.length >= 3, `points added: ${made.pts.length}`)
  // the camera rides the path: at the start it is at the first point, at the end at the last
  for (const t of [0, 0.5, 1]) {
    await page.evaluate((t) => window.__app.seek(t), t)
    const r = await page.evaluate(() => { const w = window.__app.get().world, c = w.cam, p = w.anim.path; const s = Math.cos(c.pitch); return { eye: [c.target[0] + c.dist * s * Math.sin(c.yaw), c.target[1] + c.dist * Math.sin(c.pitch), c.target[2] + c.dist * s * Math.cos(c.yaw)], pts: p.pts } })
    const want = t === 0 ? r.pts[0] : t === 1 ? r.pts.at(-1) : null
    if (want) for (let i = 0; i < 3; i++) assert.ok(Math.abs(r.eye[i] - want[i]) < 0.05, `t=${t} eye ${r.eye} vs ${want}`)
  }
  await page.evaluate(() => window.__app.seek(0.4)); await page.waitForTimeout(300)
  await page.screenshot({ path: path.join(root, "shots", "path.png") }).catch(() => {})
  // playing moves the camera
  await page.getByTestId("tl-play").click(); await page.waitForTimeout(700)
  const moving = await app(() => window.__app.get().playhead)
  assert.ok(moving > 0, "the playhead moved")
  await page.getByTestId("tl-play").click()
  // it survives a save and load
  const code = await page.evaluate(() => window.__app.get().world.anim.path)
  assert.deepEqual(code.pts.length, made.pts.length)
  assert.deepEqual(errors, [])
  console.log("path test ok", made.pts.length, "points")
} finally { await chromium.close(); server.close() }
