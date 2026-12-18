import { describe, expect, it } from 'vitest'
import { CHANGE_PATTERNS, CHORD_RHYTHMS, arpeggioOrder, chordSpans, fitToLength, totalBeats } from './comping'

describe('rhythms', () => {
  it('keeps every chord rhythm inside the bar', () => {
    for (const r of Object.values(CHORD_RHYTHMS)) {
      for (const h of r.hits) expect(h.beat + h.beats, r.name).toBeLessThanOrEqual(4 + 1e-9)
    }
  })

  it('orders arpeggios up, or up and down', () => {
    expect(arpeggioOrder(3, 8, 'up')).toEqual([0, 1, 2, 0, 1, 2, 0, 1])
    expect(arpeggioOrder(4, 8, 'upDown')).toEqual([0, 1, 2, 3, 2, 1, 0, 1])
  })
})

describe('chord changes', () => {
  it('lays chords out according to the change pattern', () => {
    expect(chordSpans(4, CHANGE_PATTERNS.bar)).toEqual([
      { start: 0, length: 4 },
      { start: 4, length: 4 },
      { start: 8, length: 4 },
      { start: 12, length: 4 },
    ])
    expect(chordSpans(4, CHANGE_PATTERNS.longShort).map((s) => s.length)).toEqual([6, 2, 6, 2])
    expect(chordSpans(3, CHANGE_PATTERNS.tresillo).map((s) => s.start)).toEqual([0, 3, 6])
    expect(totalBeats(4, CHANGE_PATTERNS.half)).toBe(8)
  })

  it('anticipates every change after the first one when pushed', () => {
    const spans = chordSpans(3, CHANGE_PATTERNS.push)
    expect(spans[0]).toEqual({ start: 0, length: 4 })
    expect(spans[1]).toEqual({ start: 3.5, length: 4.5 })
  })

  it('cuts or repeats a one-bar pattern to fit a chord length', () => {
    const bar = [
      { beat: 0, beats: 2 },
      { beat: 2, beats: 2 },
    ]
    expect(fitToLength(bar, 2)).toEqual([{ beat: 0, beats: 2 }])
    expect(fitToLength(bar, 3)).toEqual([
      { beat: 0, beats: 2 },
      { beat: 2, beats: 1 },
    ])
    expect(fitToLength(bar, 8).map((e) => e.beat)).toEqual([0, 2, 4, 6])
  })
})
