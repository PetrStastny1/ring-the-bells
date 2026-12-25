// The fall of the chain, worked out in advance: who falls when, how far, and which bells ring.
// Deterministic and purely geometric, so the same layout always plays the same way.
import { angleDiff, BELL_RADIUS, dist, H, lineBlocked, PUSH_CONE, REACH, type Domino, type Level } from './board.ts'

/** Seconds a domino takes to tip over once pushed. */
export const FALL_TIME = 0.24
/** Seconds from being pushed to pushing the next one. */
export const HANDOFF = 0.11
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
}

export interface Ring {
  bell: number
  /** Seconds after the tap. */
  at: number
}

export interface Topple {
  falls: Fall[]
  rings: Ring[]
  /** Seconds until the last domino lies still. */
  end: number
  allRung: boolean
  /** Why the level is not won although the chain ran: bells out of order, or a gong struck only once. */
  fault?: 'order' | 'gong'
}

function pushes(from: Domino, fa: number, to: Domino): boolean {
  const d = dist(from, to)
  if (d > REACH || d < 1e-6) return false
  const dir = Math.atan2(to.z - from.z, to.x - from.x)
  return Math.abs(angleDiff(dir, fa)) <= PUSH_CONE
}

export function topple(level: Level, dominoes: readonly Domino[], first = 0): Topple {
  const n = dominoes.length
  const falls: Fall[] = dominoes.map((d) => ({ start: Infinity, tilt: 0, a: d.a, rest: -1 }))
  if (n === 0) return { falls, rings: [], end: 0, allRung: level.bells.length === 0 }
  falls[first] = { start: 0, tilt: 0, a: dominoes[first].a, rest: -1 }
  // Dijkstra over hand-off times (all equal, so a queue sorted by time is enough).
  const queue: number[] = [first]
  const done = new Set<number>()
  while (queue.length) {
    queue.sort((i, j) => falls[i].start - falls[j].start || i - j)
    const i = queue.shift()!
    if (done.has(i)) continue
    done.add(i)
    const fi = falls[i]
    for (let j = 0; j < n; j++) {
      if (done.has(j) || j === i) continue
      if (!pushes(dominoes[i], fi.a, dominoes[j])) continue
      if (lineBlocked(level, dominoes[i], dominoes[j])) continue
      const facing = angleDiff(dominoes[j].a, fi.a)
      let a: number
      if (Math.abs(facing) <= SIDE_ON) a = dominoes[j].a
      else if (Math.abs(facing) >= Math.PI - SIDE_ON) a = dominoes[j].a + Math.PI
      else continue
      const t = fi.start + HANDOFF
      if (t < falls[j].start) {
        falls[j] = { start: t, tilt: 0, a, rest: -1 }
        queue.push(j)
      }
    }
  }
  // Rest: each domino comes to lie on the nearest one it pushed (the chain collapses into a slope), or on the table.
  for (let i = 0; i < n; i++) {
    const fi = falls[i]
    if (!Number.isFinite(fi.start)) continue
    let best = -1
    let bestD = Infinity
    for (let j = 0; j < n; j++) {
      if (j === i || !Number.isFinite(falls[j].start) || falls[j].start <= fi.start) continue
      if (!pushes(dominoes[i], fi.a, dominoes[j])) continue
      const d = dist(dominoes[i], dominoes[j])
      if (d < bestD) {
        bestD = d
        best = j
      }
    }
    fi.rest = best
  }
  const final = tiltsAt({ falls, rings: [], end: Infinity, allRung: false }, dominoes, Infinity)
  falls.forEach((f, i) => (f.tilt = final[i]))
  // Bells: struck when a falling domino's top sweeps through the bell. A gong needs strikes from several dominoes.
  const rings: Ring[] = []
  let gongShort = false
  level.bells.forEach((b, bi) => {
    const strikes: number[] = []
    for (let i = 0; i < n; i++) {
      const fi = falls[i]
      if (!Number.isFinite(fi.start)) continue
      const d = dominoes[i]
      const reach = H * Math.sin(fi.tilt) + 0.1
      const ex = Math.cos(fi.a)
      const ez = Math.sin(fi.a)
      const along = Math.max(0, Math.min(reach, (b.x - d.x) * ex + (b.z - d.z) * ez))
      const px = d.x + ex * along
      const pz = d.z + ez * along
      if (Math.hypot(b.x - px, b.z - pz) <= BELL_RADIUS + 0.3 && along > 0.1) strikes.push(fi.start + FALL_TIME * 0.8)
    }
    strikes.sort((p, q) => p - q)
    const need = b.hits ?? 1
    if (strikes.length >= need) rings.push({ bell: bi, at: strikes[need - 1] })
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
  const all = rings.length === level.bells.length
  const fault = all && !inOrder ? 'order' : !all && gongShort ? 'gong' : undefined
  return { falls, rings, end, allRung: all && inOrder, fault }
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
