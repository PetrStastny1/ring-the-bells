// Stills of a build in the portal's landscape frame sizes (new player in level 1, and a returning player's menu).
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
const [url = 'http://127.0.0.1:43681/', out = '/tmp/tt-land'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
for (const [w, h] of [[640, 360], [1031, 580], [1920, 1080]]) {
  for (const returning of [false, true]) {
    const page = await browser.newPage({ viewport: { width: w, height: h } })
    if (returning) await page.addInitScript(() => localStorage.setItem('ring-the-bells/save', JSON.stringify({ v: 1, stars: { 1: 3, 2: 3, 3: 2 }, coins: 140, sound: false, lang: 'en' })))
    await page.goto(url)
    await page.waitForTimeout(3500)
    await page.screenshot({ path: `${out}/${w}x${h}-${returning ? 'menu' : 'first'}.jpg`, type: 'jpeg', quality: 80 })
    await page.close()
  }
}
await browser.close()
