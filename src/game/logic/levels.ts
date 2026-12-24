import type { Level } from './board.ts'

const UP = -Math.PI / 2

/** The prototype's three tables. z grows towards the player (the bottom of the screen). */
export const LEVELS: Level[] = [
  {
    id: 1,
    hw: 3.0,
    hd: 4.12,
    start: { x: -1.8, z: 2.7, a: -0.75, stroke: -1 },
    bells: [{ x: 1.65, z: -1.95 }],
    blocks: [],
    bricks: 14,
    par: 10,
    hint: [
      { x: -1.65, z: 2.55 },
      { x: -0.45, z: 1.2 },
      { x: 0.6, z: -0.3 },
      { x: 1.27, z: -1.35 },
    ],
  },
  {
    id: 2,
    hw: 3.0,
    hd: 4.12,
    start: { x: 0.0, z: 3.3, a: UP, stroke: -1 },
    bells: [
      { x: -1.95, z: -1.2, kind: 'lamp' },
      { x: 1.95, z: -2.55, kind: 'mill' },
    ],
    blocks: [{ x: 0.0, z: -1.95, hw: 0.68, hd: 0.41, h: 0.7, colour: '#2f6f8f' }],
    bricks: 22,
    par: 17,
  },
  {
    id: 3,
    hw: 3.0,
    hd: 4.12,
    start: { x: -2.17, z: 3.38, a: UP, stroke: -1 },
    bells: [
      { x: 2.17, z: 0.15, kind: 'lamp' },
      { x: -2.1, z: -1.2, kind: 'mill' },
      { x: 0.45, z: -3.38, kind: 'bell' },
    ],
    blocks: [
      { x: -0.15, z: 0.9, hw: 1.27, hd: 0.56, h: 0.9, colour: '#9b3b3b' },
      { x: 0.68, z: -1.65, hw: 0.83, hd: 0.45, h: 0.6, colour: '#3d6b4a' },
    ],
    bricks: 36,
    par: 31,
  },
]
