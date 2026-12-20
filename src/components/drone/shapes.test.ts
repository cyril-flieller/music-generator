import { describe, expect, it } from 'vitest'
import { MAX_DRAW_POINTS, type Point } from '../../theory/droneTypes'
import { centroid } from '../../theory/drone/path'
import { SHAPES, pathOfStroke, shapePath } from './shapes'

describe('shapePath', () => {
  it.each(SHAPES)('gives a closed %s that fits the pad, in at most the points a path can hold', (shape) => {
    const points = shapePath(shape)
    expect(points.length).toBeLessThanOrEqual(MAX_DRAW_POINTS)
    expect(points.length).toBeGreaterThan(8)
    for (const [x, y] of points) {
      expect(x).toBeGreaterThanOrEqual(0)
      expect(x).toBeLessThanOrEqual(1)
      expect(y).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(1)
    }
  })

  it('is centered on the pad', () => {
    for (const shape of SHAPES) {
      const [x, y] = centroid(shapePath(shape))
      expect(x).toBeCloseTo(0.5, 1)
      expect(y).toBeCloseTo(0.5, 1)
    }
  })

  it('is a flat line for Line, and goes out and back', () => {
    const points = shapePath('line')
    expect(new Set(points.map((p) => p[1]))).toEqual(new Set([0.5]))
    const xs = points.map((p) => p[0])
    expect(Math.min(...xs)).toBeCloseTo(0.2, 1)
    expect(Math.max(...xs)).toBeCloseTo(0.8, 1)
  })

  it('crosses itself in the middle for Figure eight', () => {
    const ys = shapePath('eight').map((p) => p[1])
    expect(Math.min(...ys)).toBeLessThan(0.4)
    expect(Math.max(...ys)).toBeGreaterThan(0.6)
  })
})

describe('pathOfStroke', () => {
  const stroke: Point[] = [
    [0.2, 0.2],
    [0.6, 0.2],
    [0.6, 0.6],
    [0.2, 0.6],
  ]

  it('resamples a stroke and puts the home point at its center', () => {
    const path = pathOfStroke(stroke)!
    expect(path.drawn).toHaveLength(MAX_DRAW_POINTS)
    expect(path.puck[0]).toBeCloseTo(0.4, 1)
    expect(path.puck[1]).toBeCloseTo(0.4, 1)
  })

  it('has no path for a tap or a stroke that hardly moved', () => {
    expect(pathOfStroke([[0.5, 0.5]])).toBeNull()
    expect(
      pathOfStroke([
        [0.5, 0.5],
        [0.51, 0.5],
      ]),
    ).toBeNull()
  })
})
