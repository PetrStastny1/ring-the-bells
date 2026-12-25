// Phone video of one table on a stepped clock: the row being drawn, the push, the follow shot, the win card.
// Usage: node tools/video.ts <baseUrl> <outDir> <level> [width height]   (then ffmpeg the frames)
import { chromium } from '@playwright/test'
import { mkdirSync, rmSync } from 'node:fs'
import { LEVELS } from '../src/content/campaign.ts'

const [base = 'http://127.0.0.1:43661/', out = '/tmp/tt-video', lv = '2', w = '390', h = '844'] = process.argv.slice(2)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const tall = Number(w) < Number(h)
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: tall ? 2 : 1 })
page.on('pageerror', (e) => console.log('pageerror:', e.message))
await page.addInitScript(() => localStorage.setItem('ring-the-bells/save', JSON.stringify({ v: 1, stars: { 1: 3, 2: 3 }, coins: 120, sound: true, lang: process.env.LANG_CODE ?? 'en' })))
await page.goto(`${base}?capture`)
await page.waitForFunction(() => 'topple' in window)
let frame = 0
const shoot = async (n: number, dt = 1 / 30) => {
  for (let i = 0; i < n; i++) {
    await page.evaluate((d) => (window as any).topple.advance(d), dt)
    await page.screenshot({ path: `${out}/${String(frame++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 85 })
  }
}
if (!process.env.SKIP_TITLE) await shoot(20)
await page.goto(`${base}?capture&level=${lv}`)
await page.waitForFunction(() => 'topple' in window)
await shoot(15)
// Draw each stroke over a few frames, the way a finger would.
// Stand the solver's row a few dominoes per frame, the way a finger would.
const total = LEVELS[Number(lv) - 1].solution.length
for (let n = 1; n <= total; n++) {
  await page.evaluate((k) => (window as any).topple.placeSolution(k), n)
  // One domino every two frames: the row grows at a finger's pace, not in a blink.
  await shoot(2)
}
await shoot(8)

await shoot(10)
await page.locator('.btn.push').click()
for (let i = 0; i < 400; i++) {
  await shoot(1)
  if (await page.evaluate(() => (window as any).topple.state().phase === 'result')) break
}
await shoot(60)
await browser.close()
console.log(`${frame} frames`)
