// Pure board rules: where a domino may stand and how a drawn stroke turns into a row of dominoes.
// Units: a domino is 1 tall (H), the table is the x/z plane. No DOM, no time, no randomness.

export interface Vec {
  x: number
  z: number
}

export interface Domino {
  x: number
  z: number
  /** Facing angle in radians: the domino falls towards (cos a, sin a). */
  a: number
  /** Index of the stroke that placed it; -1 for the starting domino. */
  stroke: number
  /** 2 for a giant domino: twice the height and reach (fixed pieces only). */
  size?: number
}

/** The stroke of a second (third) starting domino: it falls with the first when the player pushes. */
export const EXTRA_START = -3

/** A toy the chain must set off: a bell rings, a lamp lights, a windmill turns. */
export interface Bell {
  x: number
  z: number
  kind?: 'bell' | 'lamp' | 'mill'
  /** Bells with a number must ring in that order (1 first). */
  order?: number
  /** A gong needs this many strikes, from different dominoes (default 1). */
  hits?: number
  /** Bells with the same pair number are tied with a ribbon and must ring together (within SYNC seconds). */
  pair?: number
  /** A coloured bell rings only for the chain of the start with this colour (0 the first start, 1 the next). */
  colour?: number
}

/**
 * A marble run: a raised wooden track. A domino falling onto its lever at `in` sends the marble rolling; at
 * `out` it knocks over whatever stands in front, as a domino facing `out.a` would.
 */
export interface Run {
  in: Vec
  out: Domino
}

/**
 * A raised deck (a wooden crate) or a ramp up to one: a turned rectangle. A deck is `h` high all over; a ramp
 * rises from the table at its local -x end to `h` at its +x end.
 */
export interface Deck {
  x: number
  z: number
  hw: number
  hd: number
  angle: number
  h: number
  ramp?: boolean
}

/** How high a falling domino may push up (one ramp step) and down (off a deck). */
export const STEP_UP = 0.3
export const STEP_DOWN = 1.0

function local(d: Deck, p: Vec): { lx: number; lz: number } {
  const c = Math.cos(-d.angle)
  const s = Math.sin(-d.angle)
  const dx = p.x - d.x
  const dz = p.z - d.z
  return { lx: dx * c - dz * s, lz: dx * s + dz * c }
}

/** The height of the table surface at p: 0, or the top of a deck or ramp. */
export function heightAt(level: Level, p: Vec): number {
  let h = 0
  for (const d of level.decks ?? []) {
    const { lx, lz } = local(d, p)
    if (Math.abs(lx) > d.hw || Math.abs(lz) > d.hd) continue
    h = Math.max(h, d.ramp ? (d.h * (lx + d.hw)) / (2 * d.hw) : d.h)
  }
  return h
}

/** Whether p is near a deck's side (where a domino would stand half off it). Ramps run onto their deck. */
function onDeckEdge(level: Level, p: Vec): boolean {
  for (const d of level.decks ?? []) {
    if (d.ramp) continue
    const { lx, lz } = local(d, p)
    const inside = Math.abs(lx) <= d.hw + 0.16 && Math.abs(lz) <= d.hd + 0.16
    const core = Math.abs(lx) <= d.hw - 0.16 && Math.abs(lz) <= d.hd - 0.16
    if (inside && !core && heightAt({ ...level, decks: (level.decks ?? []).filter((x) => x !== d) }, p) < d.h - 0.2) return true
  }
  return false
}

/** Seconds the marble needs per unit of track. */
export const MARBLE_PACE = 0.5

/** A barrier (a ruler on a hinge) from (x1, z1) to (x2, z2): no push crosses it until its switch is struck. */
export interface Gate {
  x1: number
  z1: number
  x2: number
  z2: number
  /** The switch that lifts it: struck like a bell, the barrier rises GATE_DELAY seconds later. */
  sx: number
  sz: number
}

/** A book or box on the table: an axis-aligned rectangle (centre, half sizes) with a height for drawing. */
export interface Block {
  x: number
  z: number
  hw: number
  hd: number
  h: number
  colour: string
  /** How it is drawn. Round ones (mug, vase, bowl, candle, plant) use hw as their radius. */
  kind?: 'books' | 'box' | 'mug' | 'vase' | 'bowl' | 'candle' | 'plant' | 'glass'
  round?: boolean
  /** Turn of a rectangle in radians. */
  angle?: number
  /** Glass: no domino may stand near it or fall onto it. */
  fragile?: boolean
}

/** Room a fragile object keeps clear around it, so no falling domino can touch it. */
export const FRAGILE_CLEAR = 1.05

/** Whether a point is inside an obstacle grown by `pad`. */
export function insideBlock(b: Block, p: Vec, pad: number): boolean {
  if (b.round) return dist(p, b) < b.hw + pad
  const c = Math.cos(-(b.angle ?? 0))
  const s = Math.sin(-(b.angle ?? 0))
  const dx = p.x - b.x
  const dz = p.z - b.z
  const lx = dx * c - dz * s
  const lz = dx * s + dz * c
  return Math.abs(lx) < b.hw + pad && Math.abs(lz) < b.hd + pad
}

/** Low objects a giant domino reaches over. */
export const LOW = 0.9

/** Whether segments ab and cd cross. */
export function segmentsCross(a: Vec, b: Vec, c: Vec, d: Vec): boolean {
  const o = (p: Vec, q: Vec, r: Vec) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x)
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0
}

/** Distance from p to the segment ab. */
export function segmentDist(p: Vec, a: Vec, b: Vec): number {
  const vx = b.x - a.x
  const vz = b.z - a.z
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.z - a.z) * vz) / (vx * vx + vz * vz || 1)))
  return Math.hypot(p.x - a.x - vx * t, p.z - a.z - vz * t)
}

/** Whether the straight line from a to b passes through an obstacle (a push cannot go through a book). */
export function lineBlocked(level: Level, a: Vec, b: Vec, giant = false): boolean {
  for (const o of level.blocks) {
    if (o.fragile || (giant && o.h < LOW)) continue
    for (let k = 1; k < 6; k++) {
      const t = k / 6
      if (insideBlock(o, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, 0.02)) return true
    }
  }
  return false
}

export interface Level {
  id: number
  /** Table half sizes. */
  hw: number
  hd: number
  start: Domino
  bells: Bell[]
  blocks: Block[]
  /** Dominoes the player may place (the starting one and the fixed pieces not counted). */
  bricks: number
  /** Fixed pieces: dominoes already standing, part of the table (cannot be undone). */
  fixed?: Domino[]
  gates?: Gate[]
  runs?: Run[]
  decks?: Deck[]
  /** Three stars at or under this many, two stars at or under `par + 4`. */
  par: number
  /** Tutorial: a path the hand traces on the first level. */
  hint?: Vec[]
}

export const H = 1
/** Spacing between neighbouring dominoes along a drawn row. */
export const SPACING = 0.5
/** How far a falling domino reaches (centre to centre). */
export const REACH = 0.86
/** A falling domino pushes standing ones inside this cone around its facing. */
export const PUSH_CONE = (55 * Math.PI) / 180
/** The row turns at most this much from one domino to the next (drawn corners round off on their own). */
export const STEP_TURN = (34 * Math.PI) / 180
/** A branch may leave a domino at most this far off its facing. */
export const BRANCH_TURN = (48 * Math.PI) / 180
export const BELL_RADIUS = 0.5
const MIN_GAP = 0.36
const EDGE = 0.35

export function angleDiff(a: number, b: number): number {
  let d = (a - b) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return d
}

export function dist(a: Vec, b: Vec): number {
  return Math.hypot(a.x - b.x, a.z - b.z)
}

/** Why a spot is refused, or null when a domino may stand there. */
export type Blocked = 'edge' | 'block' | 'glass' | 'bell' | 'domino' | null

export function blockedAt(level: Level, dominoes: readonly Domino[], p: Vec, ignore: ReadonlySet<number>): Blocked {
  if (Math.abs(p.x) > level.hw - EDGE || Math.abs(p.z) > level.hd - EDGE) return 'edge'
  for (const b of level.blocks) {
    if (insideBlock(b, p, b.fragile ? FRAGILE_CLEAR : 0.28)) return b.fragile ? 'glass' : 'block'
  }
  for (const b of level.bells) if (dist(p, b) < BELL_RADIUS + 0.18) return 'bell'
  for (const g of level.gates ?? []) {
    if (segmentDist(p, { x: g.x1, z: g.z1 }, { x: g.x2, z: g.z2 }) < 0.16) return 'block'
    if (dist(p, { x: g.sx, z: g.sz }) < BELL_RADIUS + 0.18) return 'bell'
  }
  if (onDeckEdge(level, p)) return 'block'
  for (const r of level.runs ?? []) {
    // The lever and the two legs stand on the table; the row may run under the track.
    if (dist(p, r.in) < BELL_RADIUS + 0.18) return 'bell'
    if (dist(p, r.out) < 0.34) return 'block'
  }
  for (let i = 0; i < dominoes.length; i++) {
    if (ignore.has(i)) continue
    if (dist(p, dominoes[i]) < MIN_GAP) return 'domino'
  }
  return null
}

/** The domino a new stroke grows from: the nearest one within reach of the touch, or -1. */
export function anchorAt(dominoes: readonly Domino[], p: Vec, radius = 0.9): number {
  let best = -1
  let bestD = radius
  for (let i = 0; i < dominoes.length; i++) {
    // Measure from a point just ahead of the domino, so touching its front picks it over one behind.
    const d = dominoes[i]
    const front = { x: d.x + Math.cos(d.a) * 0.2, z: d.z + Math.sin(d.a) * 0.2 }
    const dd = dist(front, p)
    if (dd < bestD) {
      bestD = dd
      best = i
    }
  }
  return best
}

/**
 * A stroke in progress: it starts at an anchor domino and places a new domino every SPACING towards the finger,
 * turning at most STEP_TURN per domino (BRANCH_TURN for the first one), until something is in the way or the
 * bricks run out.
 */
export class Stroke {
  readonly placed: number[] = []
  stopped: Blocked | 'empty' | null = null
  private lastIndex: number
  private readonly level: Level
  private readonly dominoes: Domino[]
  readonly id: number
  private readonly left: () => number

  constructor(level: Level, dominoes: Domino[], anchor: number, id: number, left: () => number) {
    this.level = level
    this.dominoes = dominoes
    this.id = id
    this.left = left
    this.lastIndex = anchor
  }

  private aimAtBell(): void {
    const last = this.dominoes[this.lastIndex]
    if (last.stroke < 0) return
    let best: Bell | null = null
    for (const b of this.level.bells) if (!best || dist(b, last) < dist(best, last)) best = b
    if (!best || dist(best, last) > H + BELL_RADIUS) return
    const want = Math.atan2(best.z - last.z, best.x - last.x)
    if (Math.abs(angleDiff(want, last.a)) < (60 * Math.PI) / 180) last.a = want
  }

  /** Feed the finger position; returns the dominoes placed by this call. */
  extend(p: Vec): Domino[] {
    const out: Domino[] = []
    for (let guard = 0; guard < 64 && !this.stopped; guard++) {
      const last = this.dominoes[this.lastIndex]
      const far = dist(last, p)
      if (far < SPACING * 1.02) break
      if (this.left() <= 0) {
        this.stopped = 'empty'
        break
      }
      const want = Math.atan2(p.z - last.z, p.x - last.x)
      const limit = this.placed.length === 0 ? BRANCH_TURN : STEP_TURN
      const turn = Math.max(-limit, Math.min(limit, angleDiff(want, last.a)))
      const a = last.a + turn
      const ignore = new Set([this.lastIndex])
      let next = { x: last.x + Math.cos(a) * SPACING, z: last.z + Math.sin(a) * SPACING }
      let blocked = blockedAt(this.level, this.dominoes, next, ignore)
      // A branch squeezed against the row it leaves: stand the first one a little further out (still in reach).
      for (let step = SPACING + 0.1; blocked === 'domino' && this.placed.length === 0 && step <= REACH - 0.04; step += 0.1) {
        next = { x: last.x + Math.cos(a) * step, z: last.z + Math.sin(a) * step }
        blocked = blockedAt(this.level, this.dominoes, next, ignore)
      }
      if (blocked) {
        // A branch that cannot leave yet just waits for the finger to swing clear of the row.
        if (this.placed.length === 0 && blocked === 'domino' && far < REACH * 2.5) break
        // Reaching a bell: the last domino turns to face it, so the row always strikes it.
        if (blocked === 'bell') this.aimAtBell()
        this.stopped = blocked
        break
      }
      const d: Domino = { x: next.x, z: next.z, a, stroke: this.id }
      this.dominoes.push(d)
      this.lastIndex = this.dominoes.length - 1
      this.placed.push(this.lastIndex)
      out.push(d)
    }
    return out
  }
}

/** Places a whole stroke from a list of points (tests, the tutorial and the level checker). */
export function drawStroke(level: Level, dominoes: Domino[], points: readonly Vec[], id: number, left: () => number): Stroke | null {
  if (points.length === 0) return null
  const anchor = anchorAt(dominoes, points[0])
  if (anchor < 0) return null
  const s = new Stroke(level, dominoes, anchor, id, left)
  for (let i = 1; i < points.length; i++) {
    // Walk the segment in small steps so the row follows the drawn line, not just its corners.
    const a = points[i - 1]
    const b = points[i]
    const n = Math.max(1, Math.ceil(dist(a, b) / 0.1))
    for (let k = 1; k <= n; k++) s.extend({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n })
  }
  return s
}

export function stars(level: Level, used: number): number {
  if (used <= level.par) return 3
  if (used <= level.par + 4) return 2
  return 1
}
