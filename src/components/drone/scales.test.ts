import { describe, expect, it } from 'vitest'
import { BAR_STEPS, FADE_STEPS } from '../../theory/droneTypes'
import {
  activeAmountScale,
  amountScale,
  discreteScale,
  formatAmount,
  formatBars,
  ratioScale,
  unitScale,
} from './scales'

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

describe('ratioScale', () => {
  const scale = ratioScale(1, 400)

  it('spreads the range by ratio, so the low end is not squeezed', () => {
    expect(scale.toPos(1)).toBe(0)
    expect(scale.toPos(400)).toBe(1)
    expect(scale.toPos(20)).toBeCloseTo(Math.log(20) / Math.log(400), 6)
  })

  it('goes back to the value from its position, inside the range', () => {
    for (const v of [1, 7, 40, 250, 400]) expect(Math.abs(scale.fromPos(scale.toPos(v)) - v) / v).toBeLessThan(0.06)
    expect(scale.fromPos(-1)).toBe(1)
    expect(scale.fromPos(2)).toBe(400)
  })

  it('always moves a key press, up and down, and never leaves the range', () => {
    for (const v of [1, 1.5, 9, 10, 100, 399]) {
      expect(scale.next(v, 1, 'step')).toBeGreaterThan(v)
      expect(scale.next(v, -1, 'step')).toBeLessThanOrEqual(v)
    }
    expect(scale.next(400, 1, 'step')).toBe(400)
    expect(scale.next(1, -1, 'step')).toBe(1)
    expect(scale.next(100, 1, 'page')).toBeGreaterThan(scale.next(100, 1, 'step'))
    expect(scale.next(100, 1, 'fine')).toBeLessThan(scale.next(100, 1, 'step'))
  })
})

describe('amountScale', () => {
  it('runs from -100 to 100 with zero in the middle, and snaps a pointer to it', () => {
    expect(amountScale.toPos(0)).toBe(0.5)
    expect(amountScale.fromPos(0)).toBe(-100)
    expect(amountScale.snap).toEqual({ value: 0, radius: expect.any(Number) })
  })

  it('steps by 5, 1 and 20 and stays in range, passing through zero', () => {
    expect(amountScale.next(3, -1, 'step')).toBe(-2)
    expect(amountScale.next(5, -1, 'step')).toBe(0)
    expect(amountScale.next(0, 1, 'fine')).toBe(1)
    expect(amountScale.next(95, 1, 'page')).toBe(100)
  })

  it('steps over zero in the list of active routes, where zero is not a route', () => {
    expect(activeAmountScale.next(5, -1, 'step')).toBe(-5)
    expect(activeAmountScale.next(-5, 1, 'step')).toBe(5)
    expect(activeAmountScale.next(1, -1, 'fine')).toBe(-1)
    expect(activeAmountScale.next(40, -1, 'step')).toBe(35)
  })

  it('writes a sign on a positive amount', () => {
    expect([formatAmount(30), formatAmount(-5), formatAmount(0)]).toEqual(['+30', '-5', '0'])
  })
})
