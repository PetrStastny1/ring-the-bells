// Stills of the rewards: title with the daily table, the shop (dominoes and bells), a win card with a chest,
// and a level in a bought skin. Usage: node tools/rewards-shots.ts <baseUrl> <outDir>
import { chromium, type Page } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { LEVELS } from '../src/content/campaign.ts'

const [base = 'http://127.0.0.1:43661/', out = '/tmp/tt-rewards'] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
page.on('pageerror', (e) => console.log('pageerror:', e.message))
const stars: Record<number, number> = {}
for (let i = 1; i <= 12; i++) stars[i] = i === 5 ? 0 : 3
delete stars[5]
const save = (skin: string) =>
  JSON.stringify({ v: 1, stars, coins: 1240, owned: { domino: ['painted', 'candy', skin], bell: ['brass', 'silver'] }, skin: { domino: skin, bell: 'silver' }, chests: [10], daily: { day: -1, streak: 0 }, sound: false, lang: 'cs' })
const shot = (p: Page, name: string) => p.screenshot({ path: `${out}/${name}.jpg`, quality: 85, type: 'jpeg' })

await page.addInitScript((s) => localStorage.setItem('ring-the-bells/save', s), save('painted'))
await page.goto(base)
await page.waitForFunction(() => 'topple' in window)
await page.waitForTimeout(1500)
await shot(page, '1-title')
await page.locator('.title-row .btn').nth(1).click()
await page.waitForTimeout(400)
await shot(page, '2-shop-dominoes')
await page.locator('.shop-tabs button').nth(1).click()
await page.waitForTimeout(300)
await shot(page, '3-shop-bells')

// Level 5 won for the first time: the chest.
await page.goto(`${base}?level=5&capture`)
await page.waitForFunction(() => 'topple' in window)
await page.waitForTimeout(1200)
await page.evaluate((k) => (window as any).topple.placeSolution(k), LEVELS[4].solution.length)
await page.locator('.btn.push').click()
for (let i = 0; i < 400; i++) {
  const phase = await page.evaluate(() => (window as any).topple.advance(0.1) ?? (window as any).topple.state().phase)
  if (phase === 'result') break
}
await page.waitForTimeout(1500)
await shot(page, '4-chest')

// A level in gold dominoes and silver bells.
for (const skin of (process.env.SKINS ?? 'gold,glass,neon').split(',')) {
  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })
  await p2.addInitScript((s) => localStorage.setItem('ring-the-bells/save', s), save(skin))
  await p2.goto(`${base}?level=12`)
  await p2.waitForFunction(() => 'topple' in window)
  await p2.waitForTimeout(2000)
  await p2.evaluate((k) => (window as any).topple.placeSolution(k), LEVELS[11].solution.length)
  await p2.waitForTimeout(800)
  await shot(p2, `5-skin-${skin}`)
  await p2.close()
}
await browser.close()
