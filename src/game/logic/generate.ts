// The campaign recipe: lays out a table from a few numbers and a seed, then proves it with the solver.
// Pure and deterministic (the seed is the only source of variety).
import { angleDiff, dist, insideBlock, PUSH_CONE, REACH, segmentDist, type Bell, type Block, type Level, type Vec } from './board.ts'
import { GATE_DELAY, SYNC, topple } from './topple.ts'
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
  /** Elements of this level. */
  rotated?: boolean
  fragile?: number
  fixed?: boolean
  ordered?: boolean
  gong?: boolean
  /** Two bells tied to ring together. */
  sync?: boolean
  /** A barrier across the row, lifted by a switch the chain must strike first. */
  gate?: boolean
  /** A fixed giant domino in the row that reaches twice as far. */
  giant?: boolean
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
    else if (r.rotated) b.angle = (rand() - 0.5) * 1.6
    if (Math.abs(x) + b.hw > hw - 0.4 || Math.abs(z) + b.hd > hd - 0.4) continue
    const clear = (p: Vec, c: number) => !insideBlock(b, p, c)
    if (!clear(start, 1.3) || bells.some((bl) => !clear(bl, 1.2))) continue
    if (blocks.some((o) => Math.abs(o.x - b.x) < o.hw + b.hw + 0.9 && Math.abs(o.z - b.z) < o.hd + b.hd + 0.9)) continue
    blocks.push(b)
  }
  // Glass: fragile objects, mostly on the way, that the row must keep clear of.
  let glass = 0
  for (let tries = 0; glass < (r.fragile ?? 0) && tries < 400; tries++) {
    const target = bells[Math.floor(rand() * bells.length)] ?? { x: 0, z: 0 }
    const t = 0.25 + rand() * 0.5
    const g: Block = { x: start.x + (target.x - start.x) * t + (rand() - 0.5) * 2.2, z: start.z + (target.z - start.z) * t + (rand() - 0.5) * 2.2, hw: 0.22 + rand() * 0.1, hd: 0, h: 1.1, colour: '#dfe9ec', kind: 'glass', round: true, fragile: true }
    g.hd = g.hw
    if (Math.abs(g.x) + g.hw > hw - 0.4 || Math.abs(g.z) + g.hw > hd - 0.4) continue
    if (dist(g, start) < g.hw + 1.9 || bells.some((bl) => dist(g, bl) < g.hw + 1.9)) continue
    if (blocks.some((o) => insideBlock(o, g, g.hw + 1.2))) continue
    blocks.push(g)
    glass++
  }
  if (r.gong && bells.length) bells[bells.length - 1].hits = 2
  return { id: r.id, hw, hd, start, bells, blocks, bricks: 999, par: 999 }
}

/** The first seed whose table has every bell and obstacle, is solvable and long enough. */
export function generate(r: Recipe, firstSeed = 1): Generated | null {
  for (let seed = firstSeed; seed < firstSeed + 300; seed++) {
    const level = layout(r, seed)
    if (level.bells.length < r.targets || level.blocks.length < r.obstacles + (r.fragile ?? 0)) continue
    const solution = solve(level)
    if (!solution || solution.used < r.minUsed) continue
    if (r.ordered && !numberBells(level, solution.dominoes)) continue
    if (r.fixed && !fixPieces(level, solution, seed)) continue
    if (r.sync && !pairBells(level, solution)) continue
    if (r.gate && !addGate(level, solution, seed)) continue
    if (r.giant && !addGiant(level, solution, seed)) continue
    level.bricks = Math.ceil(solution.used * (1 + r.slack))
    level.par = solution.used + Math.ceil(solution.used * 0.06)
    return { level, solution, seed }
  }
  return null
}

/** Numbers the bells in the order the solver's chain rings them (they must be clearly apart in time). */
function numberBells(level: Level, dominoes: Solution['dominoes']): boolean {
  if (level.bells.length < 2) return false
  const t = topple(level, dominoes)
  for (let k = 1; k < t.rings.length; k++) if (t.rings[k].at - t.rings[k - 1].at < 0.2) return false
  t.rings.forEach((ring, k) => (level.bells[ring.bell].order = k + 1))
  return topple(level, dominoes).allRung
}

/** Turns a stretch in the middle of the solver's first row into fixed pieces the player must build through. */
function fixPieces(level: Level, solution: Solution, seed: number): boolean {
  const ds = solution.dominoes
  const row = ds.map((d, i) => ({ d, i })).filter((e) => e.d.stroke === 0)
  if (row.length < 7) return false
  const len = Math.min(3 + (seed % 3), row.length - 4)
  const from = 2 + (seed % Math.max(1, row.length - len - 3))
  const pick = row.slice(from, from + len)
  level.fixed = pick.map((e) => ({ ...e.d, stroke: -2 }))
  const keep = new Set(pick.map((e) => e.i))
  solution.dominoes = [ds[0], ...level.fixed, ...ds.slice(1).filter((_, k) => !keep.has(k + 1))]
  solution.used = solution.dominoes.length - 1 - level.fixed.length
  return topple(level, solution.dominoes).allRung
}

/** Ties two bells the solver's chain rings close together: the player must keep their branches even. */
function pairBells(level: Level, solution: Solution): boolean {
  if (level.bells.length < 2) return false
  const t = topple(level, solution.dominoes)
  for (let k = 1; k < t.rings.length; k++) {
    const a = t.rings[k - 1]
    const b = t.rings[k]
    if (b.at - a.at <= SYNC * 0.6 && dist(level.bells[a.bell], level.bells[b.bell]) > 1.6) {
      level.bells[a.bell].pair = 1
      level.bells[b.bell].pair = 1
      return topple(level, solution.dominoes).allRung
    }
  }
  return false
}

/**
 * Turns the bell the chain rings first into a switch, and puts a barrier across the row some way after that,
 * on the way to a later bell: the switch must be struck before the row reaches the barrier.
 */
function addGate(level: Level, solution: Solution, seed: number): boolean {
  if (level.bells.length < 2 || level.bells.some((b) => b.order !== undefined || b.pair !== undefined)) return false
  const ds = solution.dominoes
  const t = topple(level, ds)
  const first = t.rings[0]
  const open = first.at + GATE_DELAY
  const sw = level.bells[first.bell]
  // Candidate crossings: a push from p to k well after the barrier is up, away from the switch.
  const cands: { p: number; k: number }[] = []
  ds.forEach((d, k) => {
    const fk = t.falls[k]
    if (k === 0 || !Number.isFinite(fk.start) || fk.start < open + 0.2) return
    let p = -1
    ds.forEach((e, j) => {
      const fj = t.falls[j]
      if (Number.isFinite(fj.start) && Math.abs(fj.start + 0.11 - fk.start) < 1e-6 && dist(e, d) < REACH && Math.abs(angleDiff(Math.atan2(d.z - e.z, d.x - e.x), fj.a)) <= PUSH_CONE) p = j
    })
    if (p >= 0 && dist(d, sw) > 1.6) cands.push({ p, k })
  })
  if (!cands.length) return false
  for (let n = 0; n < Math.min(cands.length, 8); n++) {
    const { p, k } = cands[(seed * 7 + n * 3) % cands.length]
    const a = ds[p]
    const b = ds[k]
    const mx = (a.x + b.x) / 2
    const mz = (a.z + b.z) / 2
    const ang = Math.atan2(b.z - a.z, b.x - a.x) + Math.PI / 2
    const half = 0.75
    const gate = { x1: mx - Math.cos(ang) * half, z1: mz - Math.sin(ang) * half, x2: mx + Math.cos(ang) * half, z2: mz + Math.sin(ang) * half, sx: sw.x, sz: sw.z }
    if (Math.abs(gate.x1) > level.hw - 0.4 || Math.abs(gate.x2) > level.hw - 0.4 || Math.abs(gate.z1) > level.hd - 0.4 || Math.abs(gate.z2) > level.hd - 0.4) continue
    if (ds.some((d) => segmentDist(d, { x: gate.x1, z: gate.z1 }, { x: gate.x2, z: gate.z2 }) < 0.16)) continue
    if (level.blocks.some((o) => insideBlock(o, { x: gate.x1, z: gate.z1 }, 0.1) || insideBlock(o, { x: gate.x2, z: gate.z2 }, 0.1))) continue
    const bells = level.bells.filter((x) => x !== sw)
    const trial: Level = { ...level, bells, gates: [gate] }
    if (!topple(trial, ds).allRung) continue
    // The barrier must matter: with its switch out of reach the chain stops at it.
    if (topple({ ...trial, gates: [{ ...gate, sx: 1e6, sz: 1e6 }] }, ds).allRung) continue
    level.bells = bells
    level.gates = [gate]
    return true
  }
  return false
}

/**
 * Replaces a stretch of the solver's first row with one fixed giant domino: it falls twice as far, so the
 * dominoes it reaches past are saved.
 */
function addGiant(level: Level, solution: Solution, seed: number): boolean {
  const ds = solution.dominoes
  const strokes = [...new Set(ds.map((d) => d.stroke).filter((k) => k >= 0))]
  for (const st of strokes) {
  const row = ds.map((d, i) => ({ d, i })).filter((e) => e.d.stroke === st)
  if (row.length < 4) continue
  const tries = row.length - 2
  for (let n = 0; n < tries; n++) {
    const from = (seed + n) % tries
    const g = row[from]
    // The first row domino past the giant's own reach (twice a normal one) that it still pushes.
    let to = -1
    for (let m = from + 2; m < row.length; m++) {
      const dd = dist(g.d, row[m].d)
      if (dd > REACH * 2) break
      if (dd > REACH * 1.4 && Math.abs(angleDiff(Math.atan2(row[m].d.z - g.d.z, row[m].d.x - g.d.x), g.d.a)) < PUSH_CONE * 0.8) to = m
    }
    if (to < 0) continue
    const drop = new Set(row.slice(from, to).map((e) => e.i))
    const giant = { ...g.d, stroke: -2, size: 2 }
    const fixed = [...(level.fixed ?? []), giant]
    const base = 1 + (level.fixed?.length ?? 0)
    const rest = ds.slice(base).filter((_, k) => !drop.has(k + base))
    const dominoes = [ds[0], ...fixed, ...rest]
    if (!topple({ ...level, fixed }, dominoes).allRung) continue
    level.fixed = fixed
    solution.dominoes = dominoes
    solution.used = dominoes.length - 1 - fixed.length
    return true
  }
  }
  return false
}
