// The campaign recipe: lays out a table from a few numbers and a seed, then proves it with the solver.
// Pure and deterministic (the seed is the only source of variety).
import { dist, type Bell, type Block, type Level, type Vec } from './board.ts'
import { solve, type Solution } from './solver.ts'

export interface Recipe {
  id: number
  hw: number
  hd: number
  targets: number
  obstacles: number
  /** Obstacle kinds this world uses (drawn by the scene). */
  decor: Block['kind'][]
  /** Extra dominoes over the solver's row, as a fraction (0.6 early, 0.1 late). */
  slack: number
  /** The solver's row must be at least this long, so a level is not a straight dash. */
  minUsed: number
  /** Cover colours for books and boxes in this world. */
  colours: string[]
}

export interface Generated {
  level: Level
  solution: Solution
  seed: number
}

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}

const ROUND: Block['kind'][] = ['mug', 'vase', 'bowl', 'candle', 'plant']

function layout(r: Recipe, seed: number): Level {
  const rand = rng(seed * 2654435761 + r.id * 97)
  const { hw, hd } = r
  const m = 0.8
  // The start stands near one edge, facing into the table.
  const side = r.id <= 20 ? 0 : Math.floor(rand() * 4)
  const along = (rand() * 2 - 1) * 0.7
  const starts = [
    { x: along * hw, z: hd - m, a: -Math.PI / 2 },
    { x: -hw + m, z: along * hd, a: 0 },
    { x: hw - m, z: along * hd, a: Math.PI },
    { x: along * hw, z: -hd + m, a: Math.PI / 2 },
  ]
  const s0 = starts[side]
  const start = { x: s0.x, z: s0.z, a: s0.a + (rand() - 0.5) * 0.5, stroke: -1 }
  const bells: Bell[] = []
  for (let tries = 0; bells.length < r.targets && tries < 400; tries++) {
    const p = { x: (rand() * 2 - 1) * (hw - m), z: (rand() * 2 - 1) * (hd - m) }
    if (dist(p, start) < Math.min(hw, hd) * 0.9) continue
    if (bells.some((b) => dist(b, p) < 2.2)) continue
    bells.push(p)
  }
  const blocks: Block[] = []
  for (let tries = 0; blocks.length < r.obstacles && tries < 600; tries++) {
    const kind = r.decor[Math.floor(rand() * r.decor.length)]
    const round = ROUND.includes(kind)
    // Most obstacles sit on the way from the start to a bell, so they shape the route.
    const target = bells[Math.floor(rand() * bells.length)] ?? { x: 0, z: 0 }
    const t = 0.3 + rand() * 0.45
    const onWay = rand() < 0.7
    const x = onWay ? start.x + (target.x - start.x) * t + (rand() - 0.5) * 1.6 : (rand() * 2 - 1) * (hw - 1)
    const z = onWay ? start.z + (target.z - start.z) * t + (rand() - 0.5) * 1.6 : (rand() * 2 - 1) * (hd - 1)
    const b: Block = round
      ? { x, z, hw: 0.3 + rand() * 0.35, hd: 0, h: 0.6 + rand() * 0.8, colour: r.colours[Math.floor(rand() * r.colours.length)], kind, round: true }
      : { x, z, hw: 0.5 + rand() * 0.8, hd: 0.35 + rand() * 0.5, h: 0.5 + rand() * 0.6, colour: r.colours[Math.floor(rand() * r.colours.length)], kind }
    if (round) b.hd = b.hw
    if (Math.abs(x) + b.hw > hw - 0.4 || Math.abs(z) + b.hd > hd - 0.4) continue
    const clear = (p: Vec, c: number) => (round ? dist(p, b) > b.hw + c : Math.abs(p.x - b.x) > b.hw + c || Math.abs(p.z - b.z) > b.hd + c)
    if (!clear(start, 1.3) || bells.some((bl) => !clear(bl, 1.2))) continue
    if (blocks.some((o) => Math.abs(o.x - b.x) < o.hw + b.hw + 0.9 && Math.abs(o.z - b.z) < o.hd + b.hd + 0.9)) continue
    blocks.push(b)
  }
  return { id: r.id, hw, hd, start, bells, blocks, bricks: 999, par: 999 }
}

/** The first seed whose table has every bell and obstacle, is solvable and long enough. */
export function generate(r: Recipe, firstSeed = 1): Generated | null {
  for (let seed = firstSeed; seed < firstSeed + 300; seed++) {
    const level = layout(r, seed)
    if (level.bells.length < r.targets || level.blocks.length < r.obstacles) continue
    const solution = solve(level)
    if (!solution || solution.used < r.minUsed) continue
    level.bricks = Math.ceil(solution.used * (1 + r.slack))
    level.par = solution.used + Math.ceil(solution.used * 0.06)
    return { level, solution, seed }
  }
  return null
}
