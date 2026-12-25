// One still per world (a mid-world level with its solution built), for approving the looks.
// Usage: node tools/worlds.ts <baseUrl> <outDir>
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { LEVELS } from '../src/content/campaign.ts'

const [base = 'http://127.0.0.1:43661/', out = '/tmp/tt-worlds'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
page.on('pageerror', (e) => console.log('pageerror:', e.message))
const list = process.env.LEVELS ? process.env.LEVELS.split(',').map(Number) : Array.from({ length: 10 }, (_, w) => w * 20 + 12)
for (const [w0, lv] of list.entries()) {
  const w = w0 + 1
  await page.goto(`${base}?level=${lv}`)
  await page.waitForFunction(() => 'topple' in window)
  await page.waitForTimeout(2500)
  await page.evaluate((k) => (window as any).topple.placeSolution(k), LEVELS[lv - 1].solution.length)
  await page.waitForTimeout(800)
  await page.screenshot({ path: `${out}/w${w}.jpg`, quality: 85, type: 'jpeg' })
  console.log('shot', w, 'level', lv)
}
await browser.close()
