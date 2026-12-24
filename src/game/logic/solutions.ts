import type { Vec } from './board.ts'

/** Reference solutions (one list of strokes per level): the tests prove each level can be won within its bricks. */
export const SOLUTIONS: Vec[][][] = [
  [
    [
      { x: -1.65, z: 2.55 },
      { x: -0.45, z: 1.2 },
      { x: 0.6, z: -0.3 },
      { x: 1.27, z: -1.35 },
    ],
  ],
  [
    // Up the middle, then left to the first bell.
    [
      { x: 0.0, z: 3.15 },
      { x: 0.0, z: 0.9 },
      { x: -0.9, z: -0.15 },
      { x: -1.58, z: -0.83 },
    ],
    // A branch off the trunk to the right, round the box, to the second bell.
    [
      { x: 0.08, z: 1.27 },
      { x: 0.98, z: 0.3 },
      { x: 1.65, z: -0.75 },
      { x: 1.88, z: -2.1 },
    ],
  ],
  [
    // Straight up the left side to the bell there.
    [
      { x: -2.17, z: 3.22 },
      { x: -2.17, z: -0.68 },
    ],
    // Off the column to the right along the bottom, then up the right side to the second bell.
    [
      { x: -2.1, z: 2.7 },
      { x: -1.2, z: 2.25 },
      { x: 1.35, z: 2.25 },
      { x: 2.17, z: 1.5 },
      { x: 2.17, z: 0.68 },
    ],
    // Off the left column across the middle, between the boxes, up past the green one to the top bell.
    [
      { x: -2.1, z: 0.3 },
      { x: -1.5, z: -0.38 },
      { x: 1.2, z: -0.6 },
      { x: 1.88, z: -1.2 },
      { x: 1.88, z: -2.47 },
      { x: 0.98, z: -3.3 },
    ],
  ],
]
