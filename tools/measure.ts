// Initial download of a build: bytes fetched until the first level is on screen and the network is idle.
// Usage: node tools/measure.ts <url>
import { chromium } from '@playwright/test'
const url = process.argv[2] ?? 'http://127.0.0.1:43681/'
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
let bytes = 0
const files: string[] = []
const errors: string[] = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
page.on('response', async (r) => {
  if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`)
  try {
    const b = await r.body()
    bytes += b.length
    files.push(`${(b.length / 1024).toFixed(0)} KB ${r.url().split('/').pop()}`)
  } catch {
    // redirects and failed requests have no body
  }
})
const t0 = Date.now()
await page.goto(url)
await page.waitForSelector('.brick-pill', { timeout: 20000 })
const ready = Date.now() - t0
await page.waitForLoadState('networkidle')
await page.waitForTimeout(1500)
console.log(`playable after ${ready} ms; downloaded ${(bytes / 1048576).toFixed(2)} MB`)
console.log(files.sort((a, b) => parseInt(b) - parseInt(a)).slice(0, 12).join('\n'))
console.log('errors:', errors)
await browser.close()
