import { describe, expect, it } from 'vitest'
import { stackLayout } from './stackLayout'

const chords = { itemWidth: 76, minWidth: 44, gap: 4, minSlice: 14 }

describe('stackLayout', () => {
  it('gives every item its width while they fit, with the gap between them', () => {
    expect(stackLayout({ ...chords, count: 4, available: 880 })).toEqual({
      regime: 'natural',
      width: 76,
      step: 80,
      overlap: 0,
      fits: true,
    })
    expect(stackLayout({ ...chords, count: 4, available: 316 }).regime).toBe('natural')
  })

  it('shrinks the items together, down to the width they can be read at, before it stacks any', () => {
    const shrunk = stackLayout({ ...chords, count: 8, available: 500 })
    expect(shrunk.regime).toBe('shrunk')
    expect(shrunk.width).toBeCloseTo((500 - 7 * 4) / 8)
    expect(shrunk.step).toBeCloseTo(shrunk.width + 4)
    expect(shrunk.overlap).toBe(0)
    const narrowest = stackLayout({ ...chords, count: 8, available: 8 * 44 + 7 * 4 })
    expect(narrowest).toMatchObject({ regime: 'shrunk', width: 44, overlap: 0, fits: true })
  })

  it('stacks the items at their narrowest only when that is not enough, just as much as the room asks', () => {
    const stack = stackLayout({ ...chords, count: 8, available: 335 })
    expect(stack.regime).toBe('stacked')
    expect(stack.width).toBe(44)
    expect(stack.step).toBeCloseTo((335 - 44) / 7)
    expect(stack.overlap).toBeCloseTo(44 - (335 - 44) / 7)
    expect(stack.fits).toBe(true)
  })

  it('stacks 16 chords on a phone, each in sight by a slice', () => {
    const stack = stackLayout({ ...chords, count: 16, available: 329 })
    expect(stack).toMatchObject({ regime: 'stacked', width: 44, fits: true })
    expect(stack.step).toBeCloseTo((329 - 44) / 15)
    expect(stack.step).toBeGreaterThanOrEqual(14)
  })

  it('never leaves less than the minimum slice, and says when it no longer fits', () => {
    const stack = stackLayout({ ...chords, count: 40, available: 300 })
    expect(stack).toMatchObject({ regime: 'stacked', step: 14, fits: false })
    expect(stackLayout({ ...chords, count: 40, available: 300, minSlice: 8 }).step).toBe(8)
  })

  it('does not stack more than the gap would have spaced them', () => {
    const stack = stackLayout({ ...chords, count: 9, available: 9 * 44 + 8 * 4 - 1 })
    expect(stack.regime).toBe('stacked')
    expect(stack.step).toBeLessThan(44 + 4)
    expect(stack.step).toBeGreaterThan(44)
  })

  it('has nothing to stack for one item or none', () => {
    expect(stackLayout({ ...chords, count: 1, available: 30 })).toMatchObject({ regime: 'stacked', step: 48 })
    expect(stackLayout({ ...chords, count: 0, available: 0 }).regime).toBe('natural')
  })

  it('takes a minimum wider than the natural width as the width', () => {
    expect(stackLayout({ count: 2, itemWidth: 30, minWidth: 40, available: 500 }).width).toBe(40)
  })
})
