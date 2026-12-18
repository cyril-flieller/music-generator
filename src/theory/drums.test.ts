import { describe, expect, it } from 'vitest'
import { DRUM_PATTERNS, DRUM_VOICES, nextHit, patternRows } from './drums'

describe('drums', () => {
  it('has well-formed patterns on a 12 or 16 step grid', () => {
    for (const pattern of Object.values(DRUM_PATTERNS)) {
      expect([12, 16]).toContain(pattern.steps)
      for (const row of Object.values(pattern.rows)) {
        expect(row).toHaveLength(pattern.steps)
        expect(row).toMatch(/^[.xo]+$/)
      }
      const rows = patternRows(pattern)
      for (const v of DRUM_VOICES) expect(rows[v]).toHaveLength(pattern.steps)
    }
  })

  it('cycles a step through hit, accent, ghost and off', () => {
    expect([nextHit('.'), nextHit('x'), nextHit('X'), nextHit('g')]).toEqual(['x', 'X', 'g', '.'])
  })

  it('accents backbeats and beat-start hats, keeps ghost notes', () => {
    const funk = patternRows(DRUM_PATTERNS.funk)
    expect(funk.snare[4]).toBe('X')
    expect(funk.snare[7]).toBe('g')
    expect(funk.closedHat[0]).toBe('X')
    expect(funk.closedHat[1]).toBe('g')
    expect(funk.closedHat[2]).toBe('x')
  })
})
