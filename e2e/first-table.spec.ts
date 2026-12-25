import { expect, test } from '@playwright/test'
import { LEVELS } from '../src/content/campaign.ts'

type Hook = { state: () => { phase: string; placed: number; rung: number[] }; screen: (p: { x: number; z: number }) => { x: number; y: number } }

test('the first table: draw the row, push, every toy goes off and the win card shows', async ({ page }) => {
  test.setTimeout(240_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('/')
  await page.waitForFunction(() => 'topple' in window)
  await expect(page.getByRole('button', { name: /Play|Hrát/ })).toBeVisible()
  await page.getByRole('button', { name: /Play|Hrát/ }).click()
  await expect(page.locator('.brick-pill')).toBeVisible()
  await expect(page.getByRole('button', { name: /Paused|Pauza/ })).toBeVisible()
  const pts = []
  for (const p of [LEVELS[0].start, ...LEVELS[0].solution]) pts.push(await page.evaluate((q) => (window as unknown as { topple: Hook }).topple.screen(q), p))
  await page.mouse.move(pts[0].x, pts[0].y)
  await page.mouse.down()
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 6)
    for (let k = 1; k <= n; k++) await page.mouse.move(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n)
  }
  await page.mouse.up()
  const placed = await page.evaluate(() => (window as unknown as { topple: Hook }).topple.state().placed)
  expect(placed).toBeGreaterThan(5)
  await page.locator('.btn.push').click()
  await page.waitForFunction(() => (window as unknown as { topple: Hook }).topple.state().phase === 'result', undefined, { timeout: 200_000 })
  await expect(page.locator('.result.win')).toBeVisible()
  expect(errors).toEqual([])
})

test('pause opens a menu with resume, settings and main menu', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: /Play|Hrát/ }).click()
  await page.getByRole('button', { name: /Paused|Pauza/ }).click()
  await expect(page.locator('.sheet')).toBeVisible()
  await page.getByRole('button', { name: /Main menu|Hlavní menu/ }).click()
  await expect(page.locator('.title-screen')).toBeVisible()
})

test('the shop sells skins for coins and wears them', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('ring-the-bells/save', JSON.stringify({ v: 1, stars: { 1: 3 }, coins: 500, sound: false, lang: 'en' })))
  await page.goto('/')
  await page.getByRole('button', { name: 'Shop' }).click()
  await expect(page.locator('.shop-tile')).toHaveCount(7)
  await page.getByRole('button', { name: 'Candy' }).click()
  await expect(page.locator('.shop-purse span')).toHaveText('200')
  await expect(page.locator('.shop-tile.worn')).toContainText('Candy')
  await page.getByRole('button', { name: 'Neon' }).click()
  await expect(page.locator('.shop-purse span')).toHaveText('200')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ring-the-bells/save')!))
  expect(saved.skin.domino).toBe('candy')
})
