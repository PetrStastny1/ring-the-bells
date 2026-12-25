import type { Level } from './board.ts'

const UP = -Math.PI / 2

/** The prototype's three tables. z grows towards the player (the bottom of the screen). */
export const LEVELS: Level[] = [
  {
    id: 1,
    hw: 3.6,
    hd: 4.94,
    start: { x: -2.16, z: 3.24, a: -0.75, stroke: -1 },
    bells: [{ x: 1.98, z: -2.34 }],
    blocks: [],
    bricks: 18,
    par: 13,
    hint: [
      { x: -1.98, z: 3.06 },
      { x: -0.54, z: 1.44 },
      { x: 0.72, z: -0.36 },
      { x: 1.52, z: -1.62 },
    ],
  },
  {
    id: 2,
    hw: 3.6,
    hd: 4.94,
    start: { x: 0.0, z: 3.96, a: UP, stroke: -1 },
    bells: [
      { x: -2.34, z: -1.44 },
      { x: 2.34, z: -3.06 },
    ],
    blocks: [{ x: 0.0, z: -2.34, hw: 0.82, hd: 0.49, h: 0.7, colour: '#2f5d6f', kind: 'books' }],
    bricks: 28,
    par: 22,
  },
  {
    id: 3,
    hw: 3.6,
    hd: 4.94,
    start: { x: -2.6, z: 4.06, a: UP, stroke: -1 },
    bells: [
      { x: 2.6, z: 0.18 },
      { x: -2.52, z: -1.44 },
      { x: 0.54, z: -4.06 },
    ],
    blocks: [
      { x: -0.18, z: 1.08, hw: 1.52, hd: 0.68, h: 0.9, colour: '#8f3a33', kind: 'books' },
      { x: 0.82, z: -1.98, hw: 1.0, hd: 0.54, h: 0.6, colour: '#3b5e45', kind: 'books' },
    ],
    bricks: 50,
    par: 42,
  },
]
