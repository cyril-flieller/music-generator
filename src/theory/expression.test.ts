import { describe, expect, it } from 'vitest'
import { DYNAMICS, markingOf } from './expression'

describe('markingOf', () => {
  it('names the marking of a demo score for its own level', () => {
    for (const [name, level] of Object.entries(DYNAMICS)) expect(markingOf(level)).toBe(name)
  })

  it('rounds to the nearest marking, with ff at full level and ppp at the bottom', () => {
    expect(markingOf(1)).toBe('ff')
    expect(markingOf(0.64)).toBe('mp')
    expect(markingOf(0.68)).toBe('mf')
    expect(markingOf(0.22)).toBe('ppp')
    expect(markingOf(0)).toBe('ppp')
  })
})
