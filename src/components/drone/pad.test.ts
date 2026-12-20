import { describe, expect, it } from 'vitest'
import { clampPoint, nudge, weightsText } from './pad'

describe('nudge', () => {
  it('moves by 5% with an arrow and by 1% with shift', () => {
    expect(nudge([0.5, 0.5], 'ArrowRight', false)).toEqual([0.55, 0.5])
    expect(nudge([0.5, 0.5], 'ArrowLeft', true)).toEqual([0.49, 0.5])
    expect(nudge([0.5, 0.5], 'ArrowUp', false)).toEqual([0.5, 0.45])
    expect(nudge([0.5, 0.5], 'ArrowDown', true)).toEqual([0.5, 0.51])
  })

  it('stays on the pad and keeps clean decimals', () => {
    expect(nudge([0.98, 0.02], 'ArrowRight', false)).toEqual([1, 0.02])
    expect(nudge([0.98, 0.02], 'ArrowUp', false)).toEqual([0.98, 0])
    expect(nudge([0.1, 0.1], 'ArrowRight', true)).toEqual([0.11, 0.1])
  })

  it('ignores every other key', () => {
    expect(nudge([0.5, 0.5], 'a', false)).toBeNull()
    expect(nudge([0.5, 0.5], 'Tab', false)).toBeNull()
  })
})

describe('clampPoint', () => {
  it('keeps a point on the pad at three decimals', () => {
    expect(clampPoint([-0.2, 1.4])).toEqual([0, 1])
    expect(clampPoint([0.123456, 0.5])).toEqual([0.123, 0.5])
  })
})

describe('weightsText', () => {
  it('names the share of each corner in corner order', () => {
    expect(weightsText([0.5, 0.5], ['Calm', 'Glass', 'Swarm', 'Storm'])).toBe(
      'Calm 25%, Glass 25%, Swarm 25%, Storm 25%',
    )
    expect(weightsText([0, 0], ['A', 'B', 'C', 'D'])).toBe('A 100%, B 0%, C 0%, D 0%')
  })
})
