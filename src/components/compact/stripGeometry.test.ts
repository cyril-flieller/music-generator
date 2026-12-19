import { describe, expect, it } from 'vitest'
import { LANE_COUNT } from './noteLanes'
import { DECOR, ROW_HEIGHT, STRIP_HEIGHT, WIDE, rowTop } from './stripGeometry'

const lanes = Array.from({ length: LANE_COUNT }, (_, lane) => lane)

describe('the vertical geometry of the note strip', () => {
  it('keeps every row, with the widest ring or edge a chip wears, inside the strip', () => {
    for (const lane of lanes) {
      expect(rowTop(lane) - DECOR, `top of row ${lane}`).toBeGreaterThanOrEqual(0)
      expect(rowTop(lane) + ROW_HEIGHT + DECOR, `bottom of row ${lane}`).toBeLessThanOrEqual(STRIP_HEIGHT)
    }
  })

  it('keeps a long chip, with its ring, inside the strip', () => {
    expect(WIDE.top - DECOR).toBeGreaterThanOrEqual(0)
    expect(WIDE.top + WIDE.height + DECOR).toBeLessThanOrEqual(STRIP_HEIGHT)
  })

  it('keeps a long chip as tall as the rows together, from the first row to the last', () => {
    expect(WIDE.top).toBe(rowTop(0))
    expect(WIDE.top + WIDE.height).toBe(rowTop(LANE_COUNT - 1) + ROW_HEIGHT)
  })

  it('stacks the rows without overlap and spaces them evenly', () => {
    const gaps = lanes.slice(1).map((lane) => rowTop(lane) - (rowTop(lane - 1) + ROW_HEIGHT))
    gaps.forEach((gap) => expect(gap).toBeGreaterThanOrEqual(0))
    expect(new Set(gaps).size).toBe(1)
  })
})
