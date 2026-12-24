import type { Vec } from './board.ts'

/** Reference solutions (one list of strokes per level): the tests prove each level can be won within its bricks. */
export const SOLUTIONS: Vec[][][] = [
  [
    [
      { x: -2.64, z: 4.08 },
      { x: -0.72, z: 1.92 },
      { x: 0.96, z: -0.48 },
      { x: 2.03, z: -2.16 },
    ],
  ],
  [
    // Up the middle, then left to the first bell.
    [
      { x: 0.0, z: 5.04 },
      { x: 0.0, z: 1.44 },
      { x: -1.44, z: -0.24 },
      { x: -2.53, z: -1.33 },
    ],
    // A branch off the trunk to the right, round the box, to the second bell.
    [
      { x: 0.13, z: 2.03 },
      { x: 1.57, z: 0.48 },
      { x: 2.64, z: -1.2 },
      { x: 3.01, z: -3.36 },
    ],
  ],
  [
    // Straight up the left side to the bell there.
    [
      { x: -3.47, z: 5.15 },
      { x: -3.47, z: -1.09 },
    ],
    // Off the column to the right along the bottom, then up the right side to the second bell.
    [
      { x: -3.36, z: 4.32 },
      { x: -1.92, z: 3.6 },
      { x: 2.16, z: 3.6 },
      { x: 3.47, z: 2.4 },
      { x: 3.47, z: 1.09 },
    ],
    // Off the left column across the middle, between the boxes, up past the green one to the top bell.
    [
      { x: -3.36, z: 0.48 },
      { x: -2.4, z: -0.61 },
      { x: 1.92, z: -0.96 },
      { x: 3.01, z: -1.92 },
      { x: 3.01, z: -3.95 },
      { x: 1.2, z: -5.4 },
    ],
  ],
]
