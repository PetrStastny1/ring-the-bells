// A clean square still for the portal thumbnail: no UI, the solver's row standing before the bells, the first
// dominoes just tipping. Usage: node tools/thumb.ts <baseUrl> <out.png> <level> <yaw> <pitch> <zoom> <seconds>
import { chromium } from '@playwright/test'
import { LEVELS } from '../src/content/campaign.ts'
const [base = 'http://127.0.0.1:43661/', out = '/tmp/thumb.png', lv = '12', yaw = '-0.12', pitch = '0.62', zoom = '0.8', secs = '0.3'] = process.argv.slice(2)
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH ?? '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
const page = await browser.newPage({ viewport: { width: 1080, height: 1080 }, deviceScaleFactor: 1 })
await page.addInitScript(() => localStorage.setItem('ring-the-bells/save', JSON.stringify({ v: 1, stars: { 1: 3 }, coins: 0, sound: false, lang: 'en' })))
await page.goto(`${base}?capture&level=${lv}`)
await page.waitForFunction(() => 'topple' in window)
await page.addStyleTag({ content: '.ui, .hand, .nope-mark { display: none !important; }' })
await page.evaluate((k) => (window as any).topple.placeSolution(k), LEVELS[Number(lv) - 1].solution.length)
await page.evaluate(([y, p, z]) => { const t = (window as any).topple; t.debugView(0, y, p, 0); t.zoom?.(z) }, [Number(yaw), Number(pitch), Number(zoom)])
for (let i = 0; i < 20; i++) await page.evaluate(() => (window as any).topple.advance(1 / 30))
if (Number(secs) > 0) {
  await page.evaluate(() => (document.querySelector('.btn.push') as HTMLButtonElement).click())
  const n = Math.round(Number(secs) * 30)
  for (let i = 0; i < n; i++) await page.evaluate(() => (window as any).topple.advance(1 / 30))
}
await page.screenshot({ path: out })
await browser.close()
