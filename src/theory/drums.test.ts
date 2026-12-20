import { describe, expect, it } from 'vitest'
import { DRUM_PATTERNS, DRUM_VOICES, nextHit, patternRows } from './drums'
import { fitsMeter, forMeter } from './time'

const WALTZ = [
  'waltz',
  'waltzBrush',
  'jazzWaltz',
  'waltzBallad',
  'waltzToms',
  'countryWaltz',
  'minuet',
  'oomPahPah',
  'bolero',
  'mazurka',
]
const SIX_EIGHT = [
  'sixEight',
  'sixEightBallad',
  'sixEightRock',
  'sixEightBlues',
  'sixEightDoowop',
  'bembe',
  'jig',
  'sixEightMarch',
]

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

describe('drums in 6/8', () => {
  it('writes the 6/8 patterns for 6/8 on a 12 step grid', () => {
    for (const id of SIX_EIGHT) {
      expect(DRUM_PATTERNS[id].meters).toEqual(['6/8'])
      expect(DRUM_PATTERNS[id].steps).toBe(12)
      expect(fitsMeter(DRUM_PATTERNS[id], '6/8')).toBe(true)
      expect(fitsMeter(DRUM_PATTERNS[id], '4/4')).toBe(false)
      for (const row of Object.values(DRUM_PATTERNS[id].rows)) expect(row).toHaveLength(12)
    }
    expect(Object.keys(forMeter(DRUM_PATTERNS, '6/8'))).toEqual(SIX_EIGHT)
  })

  it('puts the kick on 1 and the snare on 4, with eighth hats', () => {
    const rows = patternRows(DRUM_PATTERNS.sixEight)
    const at = (row: string[]) => row.flatMap((h, k) => (h === '.' ? [] : [k]))
    expect(at(rows.kick)).toEqual([0])
    expect(at(rows.snare)).toEqual([6])
    expect(at(rows.closedHat)).toEqual([0, 2, 4, 6, 8, 10])
  })

  it('plays the bembe bell on the standard 7 stroke pattern, kick on the 2 pulses', () => {
    const rows = patternRows(DRUM_PATTERNS.bembe)
    const at = (row: string[]) => row.flatMap((h, k) => (h === '.' ? [] : [k]))
    expect(at(rows.ride)).toEqual([0, 2, 4, 5, 7, 9, 11])
    expect(at(rows.kick)).toEqual([0, 6])
  })

  it('accents the start of each of the 2 pulses', () => {
    const rows = patternRows(DRUM_PATTERNS.sixEight, '6/8')
    expect(rows.closedHat.join('')).toBe('X.x.x.X.x.x.')
    const ballad = patternRows(DRUM_PATTERNS.sixEightBallad)
    expect(ballad.closedHat.join('')).toBe('X.g.g.X.g.g.')
    expect(ballad.kick.flatMap((h, k) => (h === '.' ? [] : [k]))).toEqual([0, 8])
  })
})

describe('drums in 3/4', () => {
  it('writes the waltz patterns for 3/4 on a 12 step grid', () => {
    for (const id of WALTZ) {
      expect(DRUM_PATTERNS[id].meters).toEqual(['3/4'])
      expect(DRUM_PATTERNS[id].steps).toBe(12)
      expect(fitsMeter(DRUM_PATTERNS[id], '3/4')).toBe(true)
      expect(fitsMeter(DRUM_PATTERNS[id], '4/4')).toBe(false)
      for (const row of Object.values(DRUM_PATTERNS[id].rows)) expect(row).toHaveLength(12)
    }
  })

  it('offers only the patterns that fit the meter', () => {
    expect(Object.keys(forMeter(DRUM_PATTERNS, '3/4'))).toEqual(WALTZ)
    expect(Object.keys(forMeter(DRUM_PATTERNS, '4/4'))).toHaveLength(
      Object.keys(DRUM_PATTERNS).length - WALTZ.length - SIX_EIGHT.length,
    )
    expect(Object.keys(forMeter(DRUM_PATTERNS, '4/4'))).toContain('rock')
  })

  it('puts the kick on 1 and the snare on 2 and 3', () => {
    const rows = patternRows(DRUM_PATTERNS.waltz, '3/4')
    expect(rows.kick.map((h, k) => (h === '.' ? '' : k)).filter((k) => k !== '')).toEqual([0])
    expect(rows.snare.map((h, k) => (h === '.' ? '' : k)).filter((k) => k !== '')).toEqual([4, 8])
  })

  it('splits the steps over the 3 beats of the bar', () => {
    const rows = patternRows(DRUM_PATTERNS.waltz, '3/4')
    // 4 steps a beat: the hat accents the start of each beat.
    expect(rows.closedHat.join('')).toBe('X.x.X.x.X.x.')
    expect(patternRows(DRUM_PATTERNS.waltz)).toEqual(rows)
  })

  it('counts the steps of a 4/4 pattern over 4 beats', () => {
    const rock = patternRows(DRUM_PATTERNS.rock, '4/4')
    expect(rock.closedHat[2]).toBe('x')
    expect(rock.closedHat[4]).toBe('X')
    expect(patternRows(DRUM_PATTERNS.rock)).toEqual(rock)
  })
})
