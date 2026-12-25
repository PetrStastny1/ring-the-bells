import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LEVELS, solutionDominoes } from './campaign.ts'
import { topple } from '../game/logic/topple.ts'
import { blockedAt } from '../game/logic/board.ts'

test('the campaign has 200 levels and every stored solution rings every bell within its dominoes', () => {
  assert.ok(LEVELS.length >= 200)
  for (const l of LEVELS) {
    const ds = solutionDominoes(l)
    assert.ok(l.solution.length <= l.bricks, `level ${l.id} fits its bricks`)
    const t = topple(l, ds)
    assert.ok(t.allRung, `level ${l.id} rings every bell`)
    assert.ok(t.falls.every((f) => Number.isFinite(f.start)), `level ${l.id} falls whole`)
  }
})

test('no stored solution stands a domino inside an obstacle or off the table', () => {
  for (const l of LEVELS) {
    const ds = solutionDominoes(l)
    for (let i = 1 + (l.fixed?.length ?? 0); i < ds.length; i++) {
      const b = blockedAt({ ...l, bells: [] }, [], ds[i], new Set())
      assert.ok(b === null, `level ${l.id} domino ${i}: ${b}`)
    }
  }
})
