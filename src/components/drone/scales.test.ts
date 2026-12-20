import { describe, expect, it } from 'vitest'
import { BAR_STEPS, FADE_STEPS } from '../../theory/droneTypes'
import { discreteScale, formatBars, unitScale } from './scales'

describe('discreteScale', () => {
  const scale = discreteScale(BAR_STEPS)

  it('gives every stop the same travel', () => {
    expect(scale.toPos(0.25)).toBe(0)
    expect(scale.toPos(32)).toBe(1)
    expect(scale.toPos(BAR_STEPS[5])).toBeCloseTo(5 / (BAR_STEPS.length - 1))
  })

  it('lands on a stop from a position and goes back to the same position', () => {
    for (const step of BAR_STEPS) expect(scale.fromPos(scale.toPos(step))).toBe(step)
  })

  it('moves one stop at a time and stops at the ends', () => {
    expect(scale.next(2, 1, 'step')).toBe(3)
    expect(scale.next(2, -1, 'step')).toBe(1)
    expect(scale.next(32, 1, 'step')).toBe(32)
    expect(discreteScale(FADE_STEPS).next(0.25, -1, 'step')).toBe(0)
  })
})

describe('unitScale', () => {
  it('moves by 2, by 1 with shift and by 10 with the page keys', () => {
    expect(unitScale.next(50, 1, 'step')).toBe(52)
    expect(unitScale.next(50, -1, 'fine')).toBe(49)
    expect(unitScale.next(50, 1, 'page')).toBe(60)
    expect(unitScale.next(99, 1, 'page')).toBe(100)
  })
})

describe('formatBars', () => {
  it('writes fractions and plurals', () => {
    expect(formatBars(0.25)).toBe('1/4 bar')
    expect(formatBars(0.5)).toBe('1/2 bar')
    expect(formatBars(1)).toBe('1 bar')
    expect(formatBars(12)).toBe('12 bars')
    expect(formatBars(0)).toBe('None')
  })
})
