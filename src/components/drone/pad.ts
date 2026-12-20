import type { Point } from '../../theory/droneTypes'
import { cornerWeights } from '../../theory/drone/patch'

const clamp01 = (v: number) => Math.min(1, Math.max(0, v))
const round = (v: number) => Math.round(clamp01(v) * 1000) / 1000

export const COARSE_STEP = 0.05
export const FINE_STEP = 0.01

const ARROWS: Record<string, Point> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

// The home position after an arrow key, or null when the key is not one. Shift takes the small step.
export function nudge(puck: Point, key: string, fine: boolean): Point | null {
  const dir = ARROWS[key]
  if (!dir) return null
  const step = fine ? FINE_STEP : COARSE_STEP
  return [round(puck[0] + dir[0] * step), round(puck[1] + dir[1] * step)]
}

export const clampPoint = ([x, y]: Point): Point => [round(x), round(y)]

// "Calm 37%, Glass 21%, ...": the mix of the four textures at the home position, in corner order.
export function weightsText(puck: Point, names: readonly string[]) {
  return cornerWeights(puck)
    .map((w, i) => `${names[i]} ${Math.round(w * 100)}%`)
    .join(', ')
}
