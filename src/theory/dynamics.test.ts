import { describe, expect, it } from 'vitest'
import { DYNAMICS } from '../demos/build'
import { markingOf } from './dynamics'

describe('markingOf', () => {
  it('names the marking of a demo score for its own level', () => {
    for (const [name, level] of Object.entries(DYNAMICS)) {
      if (name !== 'ppp') expect(markingOf(level)).toBe(name)
    }
  })

  it('rounds to the nearest marking, with ff at full level and pp at the bottom', () => {
    expect(markingOf(1)).toBe('ff')
    expect(markingOf(0.64)).toBe('mp')
    expect(markingOf(0.68)).toBe('mf')
    expect(markingOf(0)).toBe('pp')
  })
})
