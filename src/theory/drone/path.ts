import { MAX_DRAW_POINTS, type DronePathState, type Point } from '../droneTypes'
import { noise } from './noise'

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))

// At size 50 a drawn path plays at the size it was drawn.
const DRAW_SCALE = 50

const length = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1])

// The point at a share of the way along a closed path, measured by distance, not by point count.
function along(points: Point[], share: number): Point {
  const n = points.length
  let total = 0
  for (let i = 0; i < n; i++) total += length(points[i], points[(i + 1) % n])
  if (total === 0) return points[0]
  let left = share * total
  for (let i = 0; i < n; i++) {
    const a = points[i]
    const b = points[(i + 1) % n]
    const d = length(a, b)
    if (left <= d || i === n - 1) {
      const t = d === 0 ? 0 : Math.min(1, left / d)
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
    }
    left -= d
  }
  return points[0]
}

// Evenly spaced points along a stroke, closed back to its start, at most MAX_DRAW_POINTS.
export function resamplePath(points: Point[], count = MAX_DRAW_POINTS): Point[] {
  if (points.length < 2) return points.map(([x, y]) => [clamp01(x), clamp01(y)])
  const n = Math.min(count, MAX_DRAW_POINTS)
  return Array.from({ length: n }, (_, i) => {
    const [x, y] = along(points, i / n)
    return [Math.round(clamp01(x) * 1000) / 1000, Math.round(clamp01(y) * 1000) / 1000] as Point
  })
}

export const centroid = (points: Point[]): Point => [
  points.reduce((s, p) => s + p[0], 0) / points.length,
  points.reduce((s, p) => s + p[1], 0) / points.length,
]

// Where the sounding point is after `bars` bars. Every path loops over path.bars and is centred on the puck.
export function puckAt(path: DronePathState, puck: Point, bars: number): Point {
  const [x, y] = puck
  const r = (path.size / 100) * 0.42
  const p = bars / path.bars
  switch (path.mode) {
    case 'orbit': {
      const a = p * Math.PI * 2
      return [clamp01(x + Math.cos(a) * r * 0.8), clamp01(y + Math.sin(a) * r)]
    }
    case 'wander': {
      const cells = 6
      const at = (p - Math.floor(p)) * cells
      return [clamp01(x + noise(at, 21, cells) * r * 1.3), clamp01(y + noise(at, 22, cells) * r * 1.5)]
    }
    case 'draw': {
      if (!path.drawn || path.drawn.length < 2) return puck
      const [cx, cy] = centroid(path.drawn)
      const [px, py] = along(path.drawn, p - Math.floor(p))
      const k = path.size / DRAW_SCALE
      return [clamp01(x + (px - cx) * k), clamp01(y + (py - cy) * k)]
    }
    default:
      return puck
  }
}
