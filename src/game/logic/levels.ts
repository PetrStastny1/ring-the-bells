import type { Level } from './board.ts'

const UP = -Math.PI / 2

/** The prototype's three tables. z grows towards the player (the bottom of the screen). */
export const LEVELS: Level[] = [
  {
    id: 1,
    hw: 4.8,
    hd: 6.59,
    start: { x: -2.88, z: 4.32, a: -0.75, stroke: -1 },
    bells: [{ x: 2.64, z: -3.12 }],
    blocks: [],
    bricks: 22,
    par: 17,
    hint: [
      { x: -2.64, z: 4.08 },
      { x: -0.72, z: 1.92 },
      { x: 0.96, z: -0.48 },
      { x: 2.03, z: -2.16 },
    ],
  },
  {
    id: 2,
    hw: 4.8,
    hd: 6.59,
    start: { x: 0.0, z: 5.28, a: UP, stroke: -1 },
    bells: [
      { x: -3.12, z: -1.92 },
      { x: 3.12, z: -4.08 },
    ],
    blocks: [{ x: 0.0, z: -3.12, hw: 1.09, hd: 0.66, h: 0.7, colour: '#2f5d6f', kind: 'books' }],
    bricks: 36,
    par: 29,
  },
  {
    id: 3,
    hw: 4.8,
    hd: 6.59,
    start: { x: -3.47, z: 5.41, a: UP, stroke: -1 },
    bells: [
      { x: 3.47, z: 0.24 },
      { x: -3.36, z: -1.92 },
      { x: 0.72, z: -5.41 },
    ],
    blocks: [
      { x: -0.24, z: 1.44, hw: 2.03, hd: 0.9, h: 0.9, colour: '#8f3a33', kind: 'books' },
      { x: 1.09, z: -2.64, hw: 1.33, hd: 0.72, h: 0.6, colour: '#3b5e45', kind: 'books' },
    ],
    bricks: 64,
    par: 53,
  },
]
