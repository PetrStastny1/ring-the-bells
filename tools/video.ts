// Phone video of one table on a stepped clock: the row being drawn, the push, the follow shot, the win card.
// Usage: node tools/video.ts <baseUrl> <outDir> <level> [width height]   (then ffmpeg the frames)
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync } from 'node:fs'
import { SOLUTIONS } from '../src/game/logic/solutions.ts'

const [base = 'http://127.0.0.1:43661/', out = '/tmp/tt-video', lv = '2', w = '390', h = '844'] = process.argv.slice(2)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const tall = Number(w) < Number(h)
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: tall ? 2 : 1 })
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.addInitScript(() => localStorage.setItem('topple-town/save', JSON.stringify({ v: 1, stars: { 1: 3, 2: 3 }, coins: 120, sound: true, lang: 'cs' })))
await page.goto(`${base}?capture`)
await page.waitForFunction(() => 'topple' in window)
let frame = 0
const shoot = async (n: number, dt = 1 / 30) => {
  for (let i = 0; i < n; i++) {
    await page.evaluate((d) => (window as any).topple.advance(d), dt)
    await page.screenshot({ path: `${out}/${String(frame++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 85 })
  }
}
await shoot(20)
await page.locator('.level-tile').nth(Number(lv) - 1).click()
await shoot(15)
// Draw each stroke over a few frames, the way a finger would.
for (const stroke of SOLUTIONS[Number(lv) - 1]) {
  const pts = []
  for (const p of stroke) pts.push(await page.evaluate((q) => (window as any).topple.screen(q), p))
  await page.mouse.move(pts[0].x, pts[0].y)
  await page.mouse.down()
  let k = 0
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6)
    for (let j = 1; j <= n; j++) {
      await page.mouse.move(a.x + ((b.x - a.x) * j) / n, a.y + ((b.y - a.y) * j) / n)
      if (++k % 3 === 0) await shoot(1)
    }
  }
  await page.mouse.up()
  await shoot(8)
}
await shoot(10)
await page.locator('.btn.push').click()
for (let i = 0; i < 400; i++) {
  await shoot(1)
  if (await page.evaluate(() => (window as any).topple.state().phase === 'result')) break
}
await shoot(60)
await browser.close()
console.log(`${frame} frames`)
