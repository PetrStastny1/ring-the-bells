import { test } from 'node:test'
import assert from 'node:assert/strict'
import { anchorAt, drawStroke, SPACING, stars, type Domino } from './board.ts'
import { LEVELS } from './levels.ts'
import { SOLUTIONS } from './solutions.ts'
import { topple } from './topple.ts'

function play(li: number): { used: number; result: ReturnType<typeof topple> } {
  const level = LEVELS[li]
  const ds: Domino[] = [{ ...level.start }]
  SOLUTIONS[li].forEach((pts, si) => drawStroke(level, ds, pts, si, () => level.bricks - (ds.length - 1)))
  return { used: ds.length - 1, result: topple(level, ds) }
}

test('every level is won by its reference solution within its bricks and par', () => {
  LEVELS.forEach((level, li) => {
    const { used, result } = play(li)
    assert.ok(result.allRung, `level ${level.id} rings every bell`)
    assert.ok(used <= level.par, `level ${level.id}: ${used} ≤ par ${level.par}`)
    assert.ok(result.falls.every((f) => Number.isFinite(f.start)), `level ${level.id}: the whole chain falls`)
  })
})

test('a straight row is spaced evenly and falls in order', () => {
  const level = LEVELS[0]
  const ds: Domino[] = [{ x: -2, z: 0, a: 0, stroke: -1 }]
  drawStroke(level, ds, [{ x: -2, z: 0 }, { x: 2, z: 0 }], 0, () => 99)
  assert.ok(ds.length >= 8)
  for (let i = 1; i < ds.length; i++) assert.ok(Math.abs(ds[i].x - ds[i - 1].x - SPACING) < 1e-9)
  const t = topple(level, ds)
  for (let i = 1; i < ds.length; i++) assert.ok(t.falls[i].start > t.falls[i - 1].start)
})

test('a gap breaks the chain', () => {
  const level = LEVELS[0]
  const ds: Domino[] = [
    { x: 0, z: 0, a: 0, stroke: -1 },
    { x: 0.5, z: 0, a: 0, stroke: 0 },
    { x: 1.6, z: 0, a: 0, stroke: 0 },
  ]
  const t = topple(level, ds)
  assert.ok(Number.isFinite(t.falls[1].start))
  assert.equal(t.falls[2].start, Infinity)
})

test('a stroke must start at a domino and stops at the bricks limit', () => {
  const level = LEVELS[0]
  const ds: Domino[] = [{ ...level.start }]
  assert.equal(anchorAt(ds, { x: 2.5, z: -3 }), -1)
  const s = drawStroke(level, ds, [{ x: level.start.x, z: level.start.z }, { x: 2, z: -2 }], 0, () => 3 - (ds.length - 1))
  assert.equal(s?.placed.length, 3)
  assert.equal(s?.stopped, 'empty')
})

test('stars follow the par', () => {
  const level = LEVELS[0]
  assert.equal(stars(level, level.par), 3)
  assert.equal(stars(level, level.par + 4), 2)
  assert.equal(stars(level, level.par + 5), 1)
})

test('a row drawn roughly towards a bell still rings it (the last domino turns to face it)', () => {
  const level = LEVELS[0]
  const bell = level.bells[0]
  for (const off of [-0.45, 0, 0.45]) {
    const ds: Domino[] = [{ ...level.start }]
    // Aim past the side of the bell; the finger keeps going beyond it.
    const tx = bell.x + off * Math.cos(level.start.a + Math.PI / 2)
    const tz = bell.z + off * Math.sin(level.start.a + Math.PI / 2)
    drawStroke(level, ds, [{ x: level.start.x, z: level.start.z }, { x: tx, z: tz }, { x: tx + (tx - level.start.x) * 0.3, z: tz + (tz - level.start.z) * 0.3 }], 0, () => 99)
    assert.ok(topple(level, ds).allRung, `offset ${off}`)
  }
})
