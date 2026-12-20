import { MAX_DRAW_POINTS, type Point } from '../../theory/droneTypes'
import { centroid, resamplePath } from '../../theory/drone/path'

export const SHAPES = ['circle', 'eight', 'line'] as const
export type Shape = (typeof SHAPES)[number]

export const SHAPE_NAMES: Record<Shape, string> = { circle: 'Circle', eight: 'Figure eight', line: 'Line' }

const SIZE = 0.3

// A closed outline for a path that cannot be drawn by hand, centered on the pad.
export function shapePath(shape: Shape): Point[] {
  if (shape === 'line')
    return resamplePath([
      [0.5 - SIZE, 0.5],
      [0.5 + SIZE, 0.5],
    ])
  const points = Array.from({ length: MAX_DRAW_POINTS }, (_, i): Point => {
    const a = (i / MAX_DRAW_POINTS) * Math.PI * 2
    return shape === 'circle'
      ? [0.5 + Math.cos(a) * SIZE, 0.5 + Math.sin(a) * SIZE]
      : [0.5 + Math.sin(a) * SIZE, 0.5 + Math.sin(a) * Math.cos(a) * SIZE * 1.4]
  })
  return resamplePath(points)
}

// The drawn path and the home point a stroke gives: the stroke resampled, and its center. Null for a stroke too short to
// be a path, such as a tap.
export function pathOfStroke(stroke: Point[]): { drawn: Point[]; puck: Point } | null {
  let length = 0
  for (let i = 1; i < stroke.length; i++)
    length += Math.hypot(stroke[i][0] - stroke[i - 1][0], stroke[i][1] - stroke[i - 1][1])
  if (length < 0.05) return null
  const drawn = resamplePath(stroke)
  const puck = centroid(drawn)
  return { drawn, puck: [Math.round(puck[0] * 1000) / 1000, Math.round(puck[1] * 1000) / 1000] }
}
