// Stills of the prototype: title, the first table with the hand, a drawn row, mid-fall and the win card.
// Usage: node tools/shots.ts <baseUrl> <outDir> <w> <h> <level>
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { LEVELS } from '../src/content/campaign.ts'

const [base = 'http://127.0.0.1:43661/', out = '/tmp/tt', w = '390', h = '844', lv = '1'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const phone = Number(w) < Number(h)
const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) }, deviceScaleFactor: phone ? 2 : 1 })
page.on('pageerror', (e) => console.log('pageerror:', e.message))
page.on('console', (m) => m.type() === 'error' && console.log('console:', m.text()))
await page.addInitScript(() => localStorage.setItem('topple-town/save', JSON.stringify({ v: 1, stars: { 1: 3, 2: 2 }, coins: 85, sound: true, lang: 'cs' })))
await page.goto(base)
await page.waitForFunction(() => 'topple' in window)
await page.waitForTimeout(1500)
const tag = `${w}x${h}`
await page.screenshot({ path: `${out}/${tag}-1-title.jpg`, quality: 85, type: 'jpeg' })
const li = Number(lv) - 1
await page.goto(`${base}?level=${lv}`)
await page.waitForFunction(() => 'topple' in window)
await page.waitForTimeout(1200)
await page.screenshot({ path: `${out}/${tag}-2-start.jpg`, quality: 85, type: 'jpeg' })
await page.evaluate((k) => (window as any).topple.placeSolution(k), LEVELS[li].solution.length)

console.log('state', JSON.stringify(await page.evaluate(() => (window as any).topple.state())), 'level bricks', LEVELS[li].bricks)
await page.waitForTimeout(400)
await page.screenshot({ path: `${out}/${tag}-3-built.jpg`, quality: 85, type: 'jpeg' })
await page.locator('.btn.push').click()
await page.waitForTimeout(2500)
await page.screenshot({ path: `${out}/${tag}-4-fall.jpg`, quality: 85, type: 'jpeg' })
await page.waitForFunction(() => (window as any).topple.state().phase === 'result', undefined, { timeout: 400000 })
await page.waitForTimeout(1500)
await page.screenshot({ path: `${out}/${tag}-5-end.jpg`, quality: 85, type: 'jpeg' })
console.log('state', JSON.stringify(await page.evaluate(() => (window as any).topple.state())))
await browser.close()
