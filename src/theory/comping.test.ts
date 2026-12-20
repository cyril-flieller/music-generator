import { describe, expect, it } from 'vitest'
import {
  CHANGE_PATTERNS,
  CHORD_RHYTHMS,
  arpeggioOrder,
  chordLengths,
  chordSpans,
  compHits,
  compNotes,
  fitToLength,
} from './comping'

describe('rhythms', () => {
  it('keeps every chord rhythm inside the bar', () => {
    for (const r of Object.values(CHORD_RHYTHMS)) {
      for (const h of r.hits) expect(h.beat + h.beats, r.name).toBeLessThanOrEqual((r.cycle ?? 4) + 1e-9)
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

describe('arpeggio orders', () => {
  it('builds each pattern over four notes', () => {
    expect(arpeggioOrder(4, 4, 'down')).toEqual([3, 2, 1, 0])
    expect(arpeggioOrder(4, 4, 'alberti')).toEqual([0, 3, 1, 3])
    expect(arpeggioOrder(4, 4, 'broken')).toEqual([0, 2, 1, 3])
    expect(arpeggioOrder(5, 4, 'travis')).toEqual([0, 4, 1, 3])
  })

  it('stays inside the chord for small voicings', () => {
    for (const mode of ['up', 'upDown', 'down', 'alberti', 'broken', 'travis'] as const) {
      for (const n of [2, 3]) expect(Math.max(...arpeggioOrder(n, 8, mode))).toBeLessThan(n)
    }
  })
})

describe('chords in the bar', () => {
  it('stretches the last chord so the loop ends on a bar line', () => {
    expect(chordLengths(4, CHANGE_PATTERNS.tresillo)).toEqual([3, 3, 2, 4])
    expect(chordLengths(3, CHANGE_PATTERNS.half)).toEqual([2, 2, 4])
    expect(chordLengths(4, CHANGE_PATTERNS.bar)).toEqual([4, 4, 4, 4])
  })

  it('stretches the last chord to a bar of another length', () => {
    expect(chordLengths(2, CHANGE_PATTERNS.half, 3)).toEqual([2, 4])
    expect(chordLengths(4, CHANGE_PATTERNS.half, 3)).toEqual([2, 2, 2, 3])
    expect(chordLengths(2, CHANGE_PATTERNS.half, 4)).toEqual(chordLengths(2, CHANGE_PATTERNS.half))
    expect(chordSpans(2, CHANGE_PATTERNS.half, 3)).toEqual([
      { start: 0, length: 2 },
      { start: 2, length: 4 },
    ])
  })

  it('lets the rhythm run through the bar when two chords share it', () => {
    const second = compHits(CHORD_RHYTHMS.eighths, 2, 2)
    expect(second.map((h) => h.beat)).toEqual([0, 0.5, 1, 1.5])
    expect(compHits(CHORD_RHYTHMS.sustain, 2, 2)).toEqual([{ ...CHORD_RHYTHMS.sustain.hits[0], beat: 0, beats: 2 }])
    expect(compHits(CHORD_RHYTHMS.houseStabs, 2, 2).map((h) => h.beat)).toEqual([0.5, 1.5])
  })

  it('plays the second bar of two-bar rhythms on the second chord', () => {
    expect(compHits(CHORD_RHYTHMS.clave32, 4, 4).map((h) => h.beat)).toEqual([1, 2])
  })
})

describe('compNotes', () => {
  const block = { beat: 0, beats: 1, velocity: 1, kind: 'block' as const }

  it('keeps the whole voicing on block, down and up hits', () => {
    const hits = [block, { ...block, kind: 'down' as const }, { ...block, kind: 'up' as const }]
    expect(compNotes(hits, [67, 60, 64])).toEqual([
      [67, 60, 64],
      [67, 60, 64],
      [67, 60, 64],
    ])
  })

  it('plays the lowest note on low hits', () => {
    expect(compNotes([{ ...block, kind: 'low' }, block], [67, 60, 64])).toEqual([[60], [67, 60, 64]])
  })

  it('walks the sorted notes in arpeggio order, indexed by hit position', () => {
    const arp = { ...block, kind: 'arp' as const }
    expect(compNotes([arp, arp, arp, arp], [67, 60, 64], 'up')).toEqual([[60], [64], [67], [60]])
    expect(compNotes([arp, arp, arp, arp, arp], [60, 64, 67], 'upDown')).toEqual([[60], [64], [67], [64], [60]])
    expect(compNotes([block, arp], [60, 64, 67], 'up')).toEqual([[60, 64, 67], [64]])
  })

  it('repeats the only note of a single-note voicing', () => {
    const arp = { ...block, kind: 'arp' as const }
    expect(compNotes([arp, arp], [60], 'up')).toEqual([[60], [60]])
  })
})
