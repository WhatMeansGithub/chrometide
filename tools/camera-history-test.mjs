// The history panel and the camera bar, driven in headless Chromium.
import path from "path"; import fs from "fs"; import { serve, browser, root } from "./serve.mjs"
const s = await serve(), b = await browser(); const logs = [], res = {}
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await ctx.newPage()
p.on("console", (m) => m.type() === "error" && logs.push(m.text().slice(0, 300))); p.on("pageerror", (e) => logs.push("PAGEERROR " + e.message.slice(0, 300)))
fs.mkdirSync(path.join(root, "shots"), { recursive: true })
const shot = (n) => p.screenshot({ path: path.join(root, "shots", n) })
const app = (f, a) => p.evaluate(f, a), cam = () => app(() => window.__app.get().world.cam)
await p.goto(s.url); await p.waitForFunction(() => window.__engine && window.__engine.done, null, { timeout: 90000 }).catch(() => logs.push("not done"))
// history: three named steps, then go back to the first
await p.click('[data-testid="dice"]'); await p.waitForTimeout(200); await p.click('[data-testid="dice"]'); await p.waitForTimeout(200)
await p.click('button:has-text("Add")'); await p.click('role=menuitem[name="Ring"]'); await p.waitForTimeout(300)
const names = await app(() => window.__app.get().pastNames.concat(window.__app.get().nowName)); res.names = names
const things = (await app(() => window.__app.get().world.things.length))
await p.click('[data-testid="open-history"]'); await p.waitForTimeout(1500)
res.steps = await p.locator('[data-testid="history-step"]').count(); res.thumbs = await p.locator('[data-testid="history-step"] img').count()
await shot("history.png")
await p.locator('[data-testid="history-step"]').nth(1).click(); await p.waitForTimeout(300)
res.wentBack = (await app(() => window.__app.get().world.things.length)) < things; res.futureKept = await app(() => window.__app.get().future.length)
await p.locator('[data-testid="history-step"]').first().click(); await p.waitForTimeout(300)
res.wentForward = (await app(() => window.__app.get().world.things.length)) === things
await p.keyboard.press("Escape")
// camera: quick views
await p.click('[data-testid="cam-top"]'); res.top = (await cam()).pitch
await p.click('[data-testid="cam-front"]'); res.front = [(await cam()).yaw, (await cam()).pitch]
await p.click('[data-testid="cam-side"]'); res.side = (await cam()).yaw
await p.click('[data-testid="cam-persp"]'); res.persp = [(await cam()).yaw, (await cam()).pitch]
// camera: modes
const cv = await p.locator("canvas").boundingBox(), X = (f) => cv.x + cv.width * f, Y = (f) => cv.y + cv.height * f
const drag = async (a, c) => { await p.mouse.move(X(a[0]), Y(a[1])); await p.mouse.down(); await p.mouse.move(X((a[0] + c[0]) / 2), Y((a[1] + c[1]) / 2), { steps: 5 }); await p.mouse.move(X(c[0]), Y(c[1]), { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(150) }
await p.click('[data-testid="cam-mode-trackball"]'); const t0 = await cam(); await drag([0.97, 0.5], [0.5, 0.97]); const t1 = await cam(); res.rolled = t1.roll !== t0.roll && t1.yaw === t0.yaw
await drag([0.5, 0.2], [0.6, 0.25]); res.trackOrbit = (await cam()).yaw !== t1.yaw
await p.click('[data-testid="cam-mode-fly"]'); await app(() => window.__app.edit("reset", (w) => { w.cam.roll = 0 })); const f0 = await cam(); await drag([0.08, 0.1], [0.08, 0.3]); const f1 = await cam()
res.flewForward = f1.target[0] !== f0.target[0] || f1.target[2] !== f0.target[2]; res.flyKeptEye = Math.abs(f1.dist - f0.dist) < 1e-6
await drag([0.08, 0.1], [0.2, 0.1]); res.turned = (await cam()).yaw !== f1.yaw
await shot("camera-fly.png")
await p.click('[data-testid="cam-mode-trackball"]'); await shot("camera-trackball.png")
// bookmarks
await p.click('[data-testid="cam-bookmarks"]'); await p.click('[data-testid="view-1"]'); await p.waitForTimeout(200)
res.saved = !!(await app(() => window.__app.get().world.views[0])); await shot("bookmarks.png")
res.logs = logs; console.log(JSON.stringify(res, null, 1)); await b.close(); s.close()
