// A level solver: finds a domino network that rings every bell, using the same placement rules as a finger
// (spacing, turn limits, branches, collisions). Used offline to prove generated levels and set their budgets.
// Pure and deterministic.
import { angleDiff, EXTRA_START, BELL_RADIUS, blockedAt, BRANCH_TURN, dist, H, lineBlocked, REACH, SPACING, STEP_TURN, type Domino, type Level, type Vec } from './board.ts'
import { topple } from './topple.ts'

const STEP_TURNS = [-1, -0.5, 0, 0.5, 1].map((k) => k * STEP_TURN)
const BRANCH_TURNS = [-1, -0.5, 0, 0.5, 1].map((k) => k * BRANCH_TURN)
const NONE: ReadonlySet<number> = new Set()
const BRANCH_STEPS = [SPACING, SPACING + 0.1, SPACING + 0.2, REACH - 0.06]

interface Node {
  x: number
  z: number
  a: number
  g: number
  f: number
  parent: Node | null
  /** Index of the network domino this path grows from (for the first node). */
  root: number
}

/** A domino the chain can strike the bell from: close enough, roughly facing it (the stroke turns it the rest). */
function strikes(n: { x: number; z: number; a: number }, bell: Vec): boolean {
  const d = dist(n, bell)
  if (d > H + BELL_RADIUS - 0.05 || d < BELL_RADIUS + 0.18) return false
  return Math.abs(angleDiff(Math.atan2(bell.z - n.z, bell.x - n.x), n.a)) < (55 * Math.PI) / 180
}

function key(x: number, z: number, a: number): string {
  const h = Math.round((((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 18))
  return `${Math.round(x / 0.12)},${Math.round(z / 0.12)},${h % 36}`
}

/**
 * Shortest row (in dominoes) from any domino of the network to a spot that strikes `bell`.
 * Returns the new dominoes in order (the last one turned to face the bell), or null.
 */
function connect(level: Level, network: Domino[], bell: Vec, stroke: number, limit: number): Domino[] | null {
  const open: Node[] = []
  const seen = new Map<string, number>()
  const h = (x: number, z: number) => Math.max(0, dist({ x, z }, bell) - H) / SPACING
  network.forEach((d, i) => {
    for (const t of BRANCH_TURNS) {
      for (const step of BRANCH_STEPS) {
        const a = d.a + t
        const x = d.x + Math.cos(a) * step
        const z = d.z + Math.sin(a) * step
        if (blockedAt(level, network, { x, z }, new Set([i])) || lineBlocked(level, d, { x, z })) continue
        // Only one of the standing neighbours may be within reach of a new branch's first domino from behind;
        // the topple check at the end rejects anything that does not actually fall.
        const n: Node = { x, z, a, g: 1, f: 1 + h(x, z), parent: null, root: i }
        open.push(n)
        if (step !== SPACING) break
      }
    }
  })
  let iterations = 0
  while (open.length && iterations++ < 60000) {
    // Small open lists: a linear scan for the best node is fast enough offline.
    let bi = 0
    for (let i = 1; i < open.length; i++) if (open[i].f < open[bi].f) bi = i
    const cur = open[bi]
    open[bi] = open[open.length - 1]
    open.pop()
    if (cur.g > limit) continue
    const k = key(cur.x, cur.z, cur.a)
    const prev = seen.get(k)
    if (prev !== undefined && prev <= cur.g) continue
    seen.set(k, cur.g)
    if (strikes(cur, bell)) {
      const out: Domino[] = []
      for (let n: Node | null = cur; n; n = n.parent) out.unshift({ x: n.x, z: n.z, a: n.a, stroke })
      const last = out[out.length - 1]
      last.a = Math.atan2(bell.z - last.z, bell.x - last.x)
      return out
    }
    // Collisions are checked against the network plus this path (except the domino it grows from).
    const path: Domino[] = []
    for (let n: Node | null = cur.parent; n; n = n.parent) path.push({ x: n.x, z: n.z, a: n.a, stroke })
    const others = network.concat(path)
    for (const t of STEP_TURNS) {
      const a = cur.a + t
      const x = cur.x + Math.cos(a) * SPACING
      const z = cur.z + Math.sin(a) * SPACING
      if (blockedAt(level, others, { x, z }, NONE) || lineBlocked(level, cur, { x, z })) continue
      if (dist({ x, z }, { x: cur.x, z: cur.z }) < 0.3) continue
      open.push({ x, z, a, g: cur.g + 1, f: cur.g + 1 + h(x, z), parent: cur, root: cur.root })
    }
  }
  return null
}

export interface Solution {
  dominoes: Domino[]
  used: number
}

/** Rings every bell (a gong twice), nearest first, each row growing from the best domino of the network so far. */
export function solve(level: Level, limit = 400): Solution | null {
  const net: Domino[] = [{ ...level.start, stroke: -1 }, ...(level.fixed ?? []).map((d) => ({ ...d, stroke: d.stroke === EXTRA_START ? EXTRA_START : -2 }))]
  const fixed = net.length - 1
  // One entry per strike needed: a gong appears twice.
  const left: number[] = []
  level.bells.forEach((b, i) => {
    for (let k = 0; k < (b.hits ?? 1); k++) left.push(i)
  })
  let stroke = 0
  while (left.length) {
    left.sort((p, q) => Math.min(...net.map((d) => dist(d, level.bells[p]))) - Math.min(...net.map((d) => dist(d, level.bells[q]))))
    let done = -1
    for (let k = 0; k < left.length; k++) {
      const row = connect(level, net, level.bells[left[k]], stroke, limit - (net.length - 1 - fixed))
      if (row) {
        net.push(...row)
        done = k
        break
      }
    }
    if (done < 0) return null
    left.splice(done, 1)
    stroke++
  }
  const t = topple(level, net)
  if (!t.allRung || t.falls.some((f) => !Number.isFinite(f.start))) return null
  return { dominoes: net, used: net.length - 1 - fixed }
}
