// The fall of the chain, worked out in advance: who falls when, how far, and which bells ring.
// Deterministic and purely geometric, so the same layout always plays the same way.
import { angleDiff, BELL_RADIUS, dist, EXTRA_START, H, heightAt, lineBlocked, MARBLE_PACE, PUSH_CONE, REACH, segmentsCross, STEP_DOWN, STEP_UP, type Domino, type Level, type Vec } from './board.ts'

/** Seconds a domino takes to tip over once pushed. */
export const FALL_TIME = 0.24
/** Seconds from being pushed to pushing the next one. */
export const HANDOFF = 0.11
/** Seconds from a switch being struck to its barrier being up. */
export const GATE_DELAY = 0.2
/** Bells tied in a pair must ring at most this far apart. */
export const SYNC = 0.25
/** A pushed domino whose facing differs more than this from the push stays standing (it is hit side-on). */
const SIDE_ON = (75 * Math.PI) / 180

export interface Fall {
  /** Seconds after the tap when it starts to tip; Infinity if it never falls. */
  start: number
  /** Final tilt from upright in radians (leaning on the next one, or flat on the table). */
  tilt: number
  /** The direction it falls in (its facing, or the reverse if pushed from the front). */
  a: number
  /** The domino it comes to rest on, or -1 if it lies on the table. */
  rest: number
  /** The start whose chain knocked it over (0 the first start). */
  colour: number
}

export interface Ring {
  bell: number
  /** Seconds after the tap. */
  at: number
  /** The colour of the chain that rang it. */
  colour: number
}

export interface Topple {
  falls: Fall[]
  rings: Ring[]
  /** Seconds until the last domino lies still. */
  end: number
  allRung: boolean
  /** Why the level is not won although the chain ran: bells out of order, a gong struck only once, a pair apart. */
  fault?: 'order' | 'gong' | 'sync' | 'colour'
  /** When each barrier is up (Infinity if its switch was never struck). */
  gates: number[]
  /** When each marble starts rolling (Infinity if never). */
  runs: number[]
}

function pushes(from: Domino, fa: number, to: Domino): boolean {
  const d = dist(from, to)
  if (d > REACH * (from.size ?? 1) || d < 1e-6) return false
  const dir = Math.atan2(to.z - from.z, to.x - from.x)
  return Math.abs(angleDiff(dir, fa)) <= PUSH_CONE
}

/** Whether a domino falling along `a` sweeps its top through a toy at `t` (reach: how far its top gets). */
function sweeps(d: Domino, a: number, reach: number, t: Vec): boolean {
  const ex = Math.cos(a)
  const ez = Math.sin(a)
  const along = Math.max(0, Math.min(reach, (t.x - d.x) * ex + (t.z - d.z) * ez))
  return Math.hypot(t.x - d.x - ex * along, t.z - d.z - ez * along) <= BELL_RADIUS + 0.3 && along > 0.1
}

export function topple(level: Level, input: readonly Domino[], first = 0): Topple {
  const n = input.length
  // Each marble run's exit acts as one more domino, standing until its marble arrives.
  const runs = level.runs ?? []
  const dominoes: Domino[] = [...input, ...runs.map((r) => ({ ...r.out, stroke: -9 }))]
  const all = dominoes.length
  const falls: Fall[] = dominoes.map((d) => ({ start: Infinity, tilt: 0, a: d.a, rest: -1, colour: 0 }))
  const gates = level.gates ?? []
  const openAt = gates.map(() => Infinity)
  // Heights: a push goes up at most a ramp step, down at most off a deck.
  const hs = dominoes.map((d) => heightAt(level, d))
  const climbs = (i: number, j: number) => hs[j] - hs[i] <= STEP_UP && hs[i] - hs[j] <= STEP_DOWN
  const rollAt = runs.map(() => Infinity)
  if (n === 0) return { falls: [], rings: [], end: 0, allRung: level.bells.length === 0, gates: openAt, runs: rollAt }
  // Every start falls at once when pushed: the first, and any extra (coloured) ones.
  const queue: number[] = [first]
  falls[first] = { start: 0, tilt: 0, a: dominoes[first].a, rest: -1, colour: 0 }
  let colours = 1
  input.forEach((d, i) => {
    if (d.stroke === EXTRA_START && i !== first) {
      falls[i] = { start: 0, tilt: 0, a: d.a, rest: -1, colour: colours++ }
      queue.push(i)
    }
  })
  const done = new Set<number>()
  while (queue.length) {
    queue.sort((i, j) => falls[i].start - falls[j].start || i - j)
    const i = queue.shift()!
    if (done.has(i)) continue
    done.add(i)
    const fi = falls[i]
    // A switch in this domino's way lifts its barrier a moment after the domino lands on it.
    const reach = H * (dominoes[i].size ?? 1) * 0.95 + 0.1
    gates.forEach((g, k) => {
      if (sweeps(dominoes[i], fi.a, reach, { x: g.sx, z: g.sz })) openAt[k] = Math.min(openAt[k], fi.start + FALL_TIME * 0.8 + GATE_DELAY)
    })
    // A domino landing on a run's lever sends the marble; its exit falls when the marble gets there.
    runs.forEach((r, k) => {
      if (i >= n || !sweeps(dominoes[i], fi.a, reach, r.in)) return
      const t = fi.start + FALL_TIME * 0.8
      if (t >= rollAt[k]) return
      rollAt[k] = t
      const at = t + dist(r.in, r.out) * MARBLE_PACE
      if (at < falls[n + k].start) {
        falls[n + k] = { start: at, tilt: 0, a: r.out.a, rest: -1, colour: fi.colour }
        queue.push(n + k)
      }
    })
    for (let j = 0; j < all; j++) {
      if (done.has(j) || j === i) continue
      if (!pushes(dominoes[i], fi.a, dominoes[j])) continue
      if (!climbs(i, j)) continue
      if (lineBlocked(level, dominoes[i], dominoes[j], (dominoes[i].size ?? 1) > 1)) continue
      if (gates.some((g, k) => fi.start + HANDOFF < openAt[k] && segmentsCross(dominoes[i], dominoes[j], { x: g.x1, z: g.z1 }, { x: g.x2, z: g.z2 }))) continue
      const facing = angleDiff(dominoes[j].a, fi.a)
      let a: number
      if (Math.abs(facing) <= SIDE_ON) a = dominoes[j].a
      else if (Math.abs(facing) >= Math.PI - SIDE_ON) a = dominoes[j].a + Math.PI
      else continue
      if (j >= n) continue
      const t = fi.start + HANDOFF
      if (t < falls[j].start) {
        falls[j] = { start: t, tilt: 0, a, rest: -1, colour: fi.colour }
        queue.push(j)
      }
    }
  }
  // Rest: each domino comes to lie on the nearest one it pushed (the chain collapses into a slope), or on the table.
  for (let i = 0; i < n; i++) {
    const fi = falls[i]
    if (!Number.isFinite(fi.start) || (dominoes[i].size ?? 1) > 1) continue
    let best = -1
    let bestD = Infinity
    for (let j = 0; j < n; j++) {
      if (j === i || !Number.isFinite(falls[j].start) || falls[j].start <= fi.start) continue
      if (!pushes(dominoes[i], fi.a, dominoes[j])) continue
      // Leaning on a domino at another height is not worked out: it lies flat instead.
      if (Math.abs(hs[j] - hs[i]) > 0.05) continue
      const d = dist(dominoes[i], dominoes[j])
      if (d < bestD) {
        bestD = d
        best = j
      }
    }
    fi.rest = best
  }
  const final = tiltsAt({ falls, rings: [], end: Infinity, allRung: false, gates: openAt, runs: rollAt }, dominoes, Infinity)
  falls.forEach((f, i) => (f.tilt = final[i]))
  // Bells: struck when a falling domino's top sweeps through the bell. A gong needs strikes from several dominoes.
  const rings: Ring[] = []
  let gongShort = false
  let wrongColour = false
  level.bells.forEach((b, bi) => {
    const strikes: { at: number; colour: number }[] = []
    for (let i = 0; i < n; i++) {
      const fi = falls[i]
      if (!Number.isFinite(fi.start)) continue
      const d = dominoes[i]
      if (!sweeps(d, fi.a, H * (d.size ?? 1) * Math.sin(fi.tilt) + 0.1, b)) continue
      const hb = heightAt(level, b)
      if (hb - hs[i] > STEP_UP || hs[i] - hb > STEP_DOWN) continue
      // A coloured bell answers only its own chain; a strike from another colour spoils the level.
      if (b.colour !== undefined && fi.colour !== b.colour) wrongColour = true
      else strikes.push({ at: fi.start + FALL_TIME * 0.8, colour: fi.colour })
    }
    strikes.sort((p, q) => p.at - q.at)
    const need = b.hits ?? 1
    if (strikes.length >= need) rings.push({ bell: bi, at: strikes[need - 1].at, colour: strikes[need - 1].colour })
    else if (strikes.length > 0 && need > 1) gongShort = true
  })
  rings.sort((p, q) => p.at - q.at)
  // Numbered bells must ring 1, 2, 3 ... (each at least a hand-off after the one before).
  const numbered = rings.filter((r) => level.bells[r.bell].order !== undefined)
  let inOrder = true
  for (let k = 1; k < numbered.length; k++) {
    const a = numbered[k - 1]
    const b = numbered[k]
    if ((level.bells[b.bell].order ?? 0) < (level.bells[a.bell].order ?? 0) || b.at - a.at < HANDOFF * 0.9) inOrder = false
  }
  for (const r of numbered) if (level.bells[r.bell].order !== numbered.indexOf(r) + 1) inOrder = false
  let end = 0
  for (const f of falls) if (Number.isFinite(f.start)) end = Math.max(end, f.start + FALL_TIME)
  // Tied bells: every pair rings, and close together.
  let together = true
  const at = new Map(rings.map((r) => [r.bell, r.at]))
  const pairs = new Map<number, number[]>()
  level.bells.forEach((b, bi) => b.pair !== undefined && pairs.set(b.pair, [...(pairs.get(b.pair) ?? []), at.get(bi) ?? Infinity]))
  for (const times of pairs.values()) if (Math.max(...times) - Math.min(...times) > SYNC) together = false
  const every = rings.length === level.bells.length
  const fault = wrongColour ? 'colour' : every && !inOrder ? 'order' : every && !together ? 'sync' : !every && gongShort ? 'gong' : undefined
  return { falls: falls.slice(0, n), rings, end, allRung: every && inOrder && together && !wrongColour, fault, gates: openAt, runs: rollAt }
}

const THICK = 0.16
const FLAT = Math.PI / 2 - 0.035

/** Tilt of a domino tipping freely, `t` seconds after it was pushed: slow at first, then accelerating. */
function freeTilt(t: number): number {
  if (t <= 0) return 0
  const k = Math.min(1, t / FALL_TIME)
  return FLAT * k * k * (1.4 - 0.4 * k)
}

/** The tilt at which a domino `gap` in front of another, leaning at `under`, touches it with its top. */
export function leanOn(gap: number, under: number): number {
  // Signed distance of this domino's top corner from the line through the other's pivot edge, measured along the
  // other's back-face normal: it touches the back face when that distance falls to the thickness.
  const f = (t: number) => -(H * Math.sin(t) - gap) * Math.cos(under) + H * Math.cos(t) * Math.sin(under) - THICK
  if (f(FLAT) > 0) return FLAT
  if (f(0) <= 0) return 0
  let lo = 0
  let hi = FLAT
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2
    if (f(mid) > 0) lo = mid
    else hi = mid
  }
  return lo
}

/** Every domino's tilt at `ft` seconds into the fall (later ones first: a domino leans on the one after it). */
export function tiltsAt(result: Topple, dominoes: readonly Domino[], ft: number): number[] {
  const n = dominoes.length
  const out: number[] = Array.from({ length: n }, () => 0)
  const order = [...result.falls.keys()].filter((i) => Number.isFinite(result.falls[i].start)).sort((p, q) => result.falls[q].start - result.falls[p].start)
  for (const i of order) {
    const f = result.falls[i]
    const free = freeTilt(ft - f.start)
    if (f.rest < 0) {
      out[i] = free
      continue
    }
    const r = dominoes[f.rest]
    const gap = (r.x - dominoes[i].x) * Math.cos(f.a) + (r.z - dominoes[i].z) * Math.sin(f.a)
    out[i] = Math.min(free, leanOn(gap, out[f.rest]))
  }
  return out
}
