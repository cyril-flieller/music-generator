import { describe, expect, it } from 'vitest'
import { layoutGridRows } from './tabLayout'

describe('tab layout', () => {
  it('puts bars in the same columns as the chord cards', () => {
    const rows = layoutGridRows(6, 4, 1232, 16)
    expect(rows.map((r) => r.bars)).toEqual([
      [0, 1, 2, 3],
      [4, 5],
    ])
    expect(rows[0].start.get(1)).toBeCloseTo(296 + 16)
    expect(rows[1].start.get(5)).toBeCloseTo(rows[0].start.get(1)!)
  })
})
