import { describe, expect, it } from 'vitest'
import { CHANGE_PATTERNS, chordLengths, chordSpans } from './comping'
import { chordTimeline, isStrongOnset, startsOf, timelineOf } from './timeline'

describe('timeline', () => {
  it('sums lengths into cumulative starts', () => {
    expect(startsOf([])).toEqual([])
    expect(startsOf([4])).toEqual([0])
    expect(startsOf([4, 2, 2, 8])).toEqual([0, 4, 6, 8])
    expect(startsOf([1.5, 0.5, 2])).toEqual([0, 1.5, 2])
  })

  it('flags on-beat even onsets as strong', () => {
    expect([0, 2, 4].map(isStrongOnset)).toEqual([true, true, true])
    expect([1, 3].map(isStrongOnset)).toEqual([false, false])
    expect([0.5, 1.5, 2.5, 1 / 3].map(isStrongOnset)).toEqual([false, false, false, false])
    expect(isStrongOnset(2 + 1e-7)).toBe(true)
  })

  it('lines up nominal starts and lengths with the spans', () => {
    const { lengths, starts, spans } = chordTimeline(3, CHANGE_PATTERNS.tresillo)
    expect(lengths).toEqual([3, 3, 2])
    expect(starts).toEqual([0, 3, 6])
    expect(spans).toEqual([
      { start: 0, length: 3 },
      { start: 3, length: 3 },
      { start: 6, length: 2 },
    ])
  })

  it('shifts pushed chords earlier and lengthens them', () => {
    const { lengths, starts, spans } = chordTimeline(3, CHANGE_PATTERNS.push)
    expect(lengths).toEqual([4, 4, 4])
    expect(starts).toEqual([0, 4, 8])
    expect(spans).toEqual([
      { start: 0, length: 4 },
      { start: 3.5, length: 4.5 },
      { start: 7.5, length: 4.5 },
    ])
  })

  it('stretches the last chord to the next bar line', () => {
    expect(chordTimeline(2, CHANGE_PATTERNS.tresillo).lengths).toEqual([3, 5])
  })

  it('matches chordLengths and chordSpans for every pattern', () => {
    for (const pattern of Object.values(CHANGE_PATTERNS)) {
      for (const count of [0, 1, 4, 7]) {
        const timeline = chordTimeline(count, pattern)
        expect(timeline.lengths).toEqual(chordLengths(count, pattern))
        expect(timeline.spans).toEqual(chordSpans(count, pattern))
        expect(timeline.starts).toHaveLength(count)
        expect(timeline.total).toBe(timeline.lengths.reduce((a, b) => a + b, 0))
      }
    }
  })

  it('totals whole bars', () => {
    expect(chordTimeline(4, CHANGE_PATTERNS.half).total).toBe(8)
    expect(chordTimeline(3, CHANGE_PATTERNS.tresillo).total).toBe(8)
  })

  it('carries the bar length and stretches the last chord to a 3 beat bar', () => {
    expect(chordTimeline(2, CHANGE_PATTERNS.half).bar).toBe(4)
    const t = chordTimeline(3, CHANGE_PATTERNS.half, 3)
    expect(t).toMatchObject({ bar: 3, lengths: [1.5, 1.5, 3], starts: [0, 1.5, 3], total: 6 })
    expect(t.spans).toEqual(chordSpans(3, CHANGE_PATTERNS.half, 3))
    expect(timelineOf(3, 'half', '6/8')).toEqual(t)
    expect(timelineOf(2, 'half', '6/8').bar).toBe(3)
    expect(timelineOf(2, 'half', '4/4')).toEqual(timelineOf(2, 'half'))
  })

  it('resolves the change pattern by name and falls back to one chord per bar', () => {
    expect(timelineOf(3, 'half')).toEqual(chordTimeline(3, CHANGE_PATTERNS.half))
    expect(timelineOf(3, 'nope')).toEqual(chordTimeline(3, CHANGE_PATTERNS.bar))
    expect(timelineOf(3)).toEqual(chordTimeline(3, CHANGE_PATTERNS.bar))
  })
})
