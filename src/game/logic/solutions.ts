import type { Vec } from './board.ts'

/** Reference solutions (one list of strokes per level): the tests prove each level can be won within its bricks. */
export const SOLUTIONS: Vec[][][] = [
  [
    [
      { x: -1.98, z: 3.06 },
      { x: -0.54, z: 1.44 },
      { x: 0.72, z: -0.36 },
      { x: 1.52, z: -1.62 },
    ],
  ],
  [
    // Up the middle, then left to the first bell.
    [
      { x: 0.0, z: 3.78 },
      { x: 0.0, z: 1.08 },
      { x: -1.08, z: -0.18 },
      { x: -1.9, z: -1.0 },
    ],
    // A branch off the trunk to the right, round the box, to the second bell.
    [
      { x: 0.1, z: 1.52 },
      { x: 1.18, z: 0.36 },
      { x: 1.98, z: -0.9 },
      { x: 2.26, z: -2.52 },
    ],
  ],
  [
    // Straight up the left side to the bell there.
    [
      { x: -2.6, z: 3.86 },
      { x: -2.6, z: -0.82 },
    ],
    // Off the column to the right along the bottom, then up the right side to the second bell.
    [
      { x: -2.52, z: 3.24 },
      { x: -1.44, z: 2.7 },
      { x: 1.62, z: 2.7 },
      { x: 2.6, z: 1.8 },
      { x: 2.6, z: 0.82 },
    ],
    // Off the left column across the middle, between the boxes, up past the green one to the top bell.
    [
      { x: -2.52, z: 0.36 },
      { x: -1.8, z: -0.46 },
      { x: 1.5, z: -0.62 },
      { x: 2.5, z: -1.1 },
      { x: 2.55, z: -2.96 },
      { x: 0.9, z: -4.05 },
    ],
  ],
]
