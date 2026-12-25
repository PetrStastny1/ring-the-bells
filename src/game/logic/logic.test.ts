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

// A plain table and a straight row along +x for the element tests.
const table = (extra: Partial<import('./board.ts').Level>) => ({ id: 0, hw: 8, hd: 8, start: { x: 0, z: 0, a: 0, stroke: -1 }, bells: [], blocks: [], bricks: 99, par: 99, ...extra })
const row = (n: number, from = 0): Domino[] => Array.from({ length: n }, (_, i) => ({ x: from + i * 0.5, z: 0, a: 0, stroke: i === 0 ? -1 : 0 }))

test('a barrier stops the row until its switch is struck', () => {
  const bells = [{ x: 5.3, z: 0 }]
  const gate = { x1: 2.75, z1: -0.6, x2: 2.75, z2: 0.6, sx: 50, sz: 50 }
  assert.equal(topple(table({ bells }), row(11)).allRung, true)
  assert.equal(topple(table({ bells, gates: [gate] }), row(11)).allRung, false)
  // The first domino falls past a switch beside it, so the barrier is up long before the row gets there.
  const lifted = topple(table({ bells, gates: [{ ...gate, sx: 0.6, sz: 0.7 }] }), row(11))
  assert.equal(lifted.allRung, true)
  assert.ok(lifted.gates[0] < 0.5)
})

test('tied bells must ring together', () => {
  const bells = [{ x: 1.4, z: 0.75 }, { x: 4.3, z: 0 }]
  assert.equal(topple(table({ bells }), row(9)).allRung, true)
  const tied = topple(table({ bells: bells.map((b) => ({ ...b, pair: 1 })) }), row(9))
  assert.equal(tied.allRung, false)
  assert.equal(tied.fault, 'sync')
})

test('a giant domino reaches twice as far', () => {
  const ds = [...row(4), ...row(4, 3.1)]
  const bells = [{ x: 5.1, z: 0 }]
  assert.equal(topple(table({ bells }), ds).allRung, false)
  ds[3] = { ...ds[3], size: 2, stroke: -2 }
  assert.equal(topple(table({ bells }), ds).allRung, true)
})

test('a marble run carries the chain across a gap', () => {
  const ds = [...row(3), ...row(4, 3.5)]
  const bells = [{ x: 5.3, z: 0 }]
  assert.equal(topple(table({ bells }), ds).allRung, false)
  const runs = [{ in: { x: 1.75, z: 0 }, out: { x: 3, z: 0, a: 0, stroke: -9 } }]
  const r = topple(table({ bells, runs }), ds)
  assert.equal(r.allRung, true)
  assert.ok(r.runs[0] < r.rings[0].at)
})

test('a coloured bell rings only for its own chain', () => {
  const ds = [...row(5), { x: 0, z: 3, a: 0, stroke: -3 }, ...row(4, 0.5).map((d) => ({ ...d, z: 3, stroke: 1 }))]
  const blue = { x: 2.8, z: 0, colour: 0 }
  const orange = { x: 2.8, z: 3, colour: 1 }
  assert.equal(topple(table({ bells: [blue, orange] }), ds).allRung, true)
  const swapped = topple(table({ bells: [{ ...blue, colour: 1 }, orange] }), ds)
  assert.equal(swapped.allRung, false)
  assert.equal(swapped.fault, 'colour')
})

test('a row climbs a ramp onto a deck but cannot step straight up', () => {
  const bells = [{ x: 4.3, z: 0 }]
  const deck = { x: 3.6, z: 0, hw: 1, hd: 1, angle: 0, h: 0.6 }
  const ramp = { x: 1.6, z: 0, hw: 1, hd: 0.5, angle: 0, h: 0.6, ramp: true }
  assert.equal(topple(table({ bells, decks: [deck] }), row(9)).allRung, false)
  assert.equal(topple(table({ bells, decks: [deck, ramp] }), row(9)).allRung, true)
})
