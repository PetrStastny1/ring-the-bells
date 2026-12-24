// The fall of the chain, worked out in advance: who falls when, how far, and which bells ring.
// Deterministic and purely geometric, so the same layout always plays the same way.
import { angleDiff, BELL_RADIUS, dist, H, PUSH_CONE, REACH, type Domino, type Level } from './board.ts'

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
}

function pushes(from: Domino, fa: number, to: Domino): boolean {
  const d = dist(from, to)
  if (d > REACH || d < 1e-6) return false
  const dir = Math.atan2(to.z - from.z, to.x - from.x)
  return Math.abs(angleDiff(dir, fa)) <= PUSH_CONE
}

export function topple(level: Level, dominoes: readonly Domino[], first = 0): Topple {
  const n = dominoes.length
  const falls: Fall[] = dominoes.map((d) => ({ start: Infinity, tilt: 0, a: d.a }))
  if (n === 0) return { falls, rings: [], end: 0, allRung: level.bells.length === 0 }
  falls[first] = { start: 0, tilt: 0, a: dominoes[first].a }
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
      const facing = angleDiff(dominoes[j].a, fi.a)
      let a: number
      if (Math.abs(facing) <= SIDE_ON) a = dominoes[j].a
      else if (Math.abs(facing) >= Math.PI - SIDE_ON) a = dominoes[j].a + Math.PI
      else continue
      const t = fi.start + HANDOFF
      if (t < falls[j].start) {
        falls[j] = { start: t, tilt: 0, a }
        queue.push(j)
      }
    }
  }
  // Tilt: lean on the nearest fallen domino ahead, or lie flat.
  for (let i = 0; i < n; i++) {
    const fi = falls[i]
    if (!Number.isFinite(fi.start)) continue
    let lean = Math.PI / 2 - 0.02
    for (let j = 0; j < n; j++) {
      if (j === i || !Number.isFinite(falls[j].start) || falls[j].start <= fi.start) continue
      if (!pushes(dominoes[i], fi.a, dominoes[j])) continue
      lean = Math.min(lean, Math.asin(Math.min(1, dist(dominoes[i], dominoes[j]) / H)))
    }
    fi.tilt = lean
  }
  // Bells: struck when a falling domino's top sweeps through the bell.
  const rings: Ring[] = []
  level.bells.forEach((b, bi) => {
    let at = Infinity
    for (let i = 0; i < n; i++) {
      const fi = falls[i]
      if (!Number.isFinite(fi.start)) continue
      const d = dominoes[i]
      const reach = H * Math.sin(fi.tilt) + 0.1
      // Closest point of the swept top (the segment from the base to the landing point) to the bell.
      const ex = Math.cos(fi.a)
      const ez = Math.sin(fi.a)
      const along = Math.max(0, Math.min(reach, (b.x - d.x) * ex + (b.z - d.z) * ez))
      const px = d.x + ex * along
      const pz = d.z + ez * along
      if (Math.hypot(b.x - px, b.z - pz) <= BELL_RADIUS + 0.06 && along > 0.25) at = Math.min(at, fi.start + FALL_TIME * 0.8)
    }
    if (Number.isFinite(at)) rings.push({ bell: bi, at })
  })
  rings.sort((p, q) => p.at - q.at)
  let end = 0
  for (const f of falls) if (Number.isFinite(f.start)) end = Math.max(end, f.start + FALL_TIME)
  return { falls, rings, end, allRung: rings.length === level.bells.length }
}
