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
import { forMeter } from './time'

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
    expect(chordLengths(3, CHANGE_PATTERNS.half, 3)).toEqual([1.5, 1.5, 3])
    expect(chordLengths(4, CHANGE_PATTERNS.half, 3)).toEqual([1.5, 1.5, 1.5, 1.5])
    expect(chordLengths(2, CHANGE_PATTERNS.half, 4)).toEqual(chordLengths(2, CHANGE_PATTERNS.half))
    expect(chordSpans(3, CHANGE_PATTERNS.half, 3)).toEqual([
      { start: 0, length: 1.5 },
      { start: 1.5, length: 1.5 },
      { start: 3, length: 3 },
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

describe('chord changes in other meters', () => {
  it('measures the lengths in bars', () => {
    expect(chordLengths(3, CHANGE_PATTERNS.bar, 3)).toEqual([3, 3, 3])
    expect(chordLengths(3, CHANGE_PATTERNS.double, 3)).toEqual([6, 6, 6])
    expect(chordLengths(2, CHANGE_PATTERNS.double, 4)).toEqual([8, 8])
    expect(chordLengths(4, CHANGE_PATTERNS.half, 4)).toEqual([2, 2, 2, 2])
    expect(chordLengths(4, CHANGE_PATTERNS.half, 3)).toEqual([1.5, 1.5, 1.5, 1.5])
    expect(chordLengths(3, CHANGE_PATTERNS.longShort)).toEqual([6, 2, 8])
    expect(chordLengths(3, CHANGE_PATTERNS.tresillo)).toEqual([3, 3, 2])
  })

  it('pushes a change by half a beat in any bar', () => {
    expect(chordSpans(3, CHANGE_PATTERNS.push, 3)).toEqual([
      { start: 0, length: 3 },
      { start: 2.5, length: 3.5 },
      { start: 5.5, length: 3.5 },
    ])
  })

  it('changes on every beat with the beat pattern', () => {
    expect(chordLengths(5, CHANGE_PATTERNS.beat)).toEqual([1, 1, 1, 1, 4])
  })

  it('offers the patterns that fit the meter', () => {
    const offered = (meter: '4/4' | '3/4' | '6/8') => Object.keys(forMeter(CHANGE_PATTERNS, meter))
    expect(offered('4/4')).toEqual(['bar', 'half', 'beat', 'double', 'push', 'longShort', 'tresillo'])
    expect(offered('3/4')).toEqual(['bar', 'double', 'push'])
    expect(offered('6/8')).toEqual(['bar', 'half', 'double', 'push'])
  })
})

describe('chord rhythms in other meters', () => {
  const offered = (meter: '4/4' | '3/4' | '6/8') => Object.keys(forMeter(CHORD_RHYTHMS, meter))

  it('offers no 4/4 rhythm in 3/4', () => {
    expect(offered('3/4')).toEqual(['sustain', 'singleHit', 'waltz34', 'arpWaltz', 'heldTwo34', 'waltzPulse'])
  })

  it('keeps the 3/4 rhythms out of 4/4', () => {
    expect(offered('4/4')).not.toContain('waltz34')
    expect(offered('4/4')).toContain('sustain')
    expect(offered('4/4')).toContain('boomChick')
    expect(offered('6/8')).toEqual(['sustain', 'singleHit', 'arp68', 'pulse68', 'strum68'])
  })

  it('writes the waltz rhythms over 3 beats', () => {
    for (const id of ['waltz34', 'arpWaltz', 'waltzPulse']) expect(CHORD_RHYTHMS[id].cycle).toBe(3)
    const waltz = CHORD_RHYTHMS.waltz34.hits
    expect(waltz.map((h) => [h.beat, h.kind])).toEqual([
      [0, 'low'],
      [1, 'down'],
      [2, 'down'],
    ])
    const arp = CHORD_RHYTHMS.arpWaltz
    expect(arp.hits.map((h) => h.beat)).toEqual([0, 0.5, 1, 1.5, 2, 2.5])
    expect(arp.hits.every((h) => h.kind === 'arp')).toBe(true)
    expect(arp.arpeggio).toBe('upDown')
    const pulse = CHORD_RHYTHMS.waltzPulse.hits
    expect(pulse.map((h) => h.beat)).toEqual([0, 1, 2])
    expect(pulse[0].velocity).toBeGreaterThan(pulse[1].velocity)
  })

  it('plays the low root on the first beat of every bar of a waltz', () => {
    const hits = compHits(CHORD_RHYTHMS.waltz34, 3, 6, 3)
    expect(hits.map((h) => [h.beat, h.kind])).toEqual([
      [0, 'low'],
      [1, 'down'],
      [2, 'down'],
      [3, 'low'],
      [4, 'down'],
      [5, 'down'],
    ])
    expect(compNotes(hits.slice(0, 2), [67, 60, 64])).toEqual([[60], [67, 60, 64]])
  })

  it('fills the chord with a sustained chord in any meter, bar by bar', () => {
    expect(compHits(CHORD_RHYTHMS.sustain, 0, 3, 3).map((h) => [h.beat, h.beats])).toEqual([[0, 3]])
    expect(compHits(CHORD_RHYTHMS.sustain, 0, 6, 3).map((h) => [h.beat, h.beats])).toEqual([
      [0, 3],
      [3, 3],
    ])
    expect(compHits(CHORD_RHYTHMS.sustain, 0, 8).map((h) => h.beat)).toEqual([0, 4])
    expect(compHits(CHORD_RHYTHMS.singleHit, 0, 6, 3).map((h) => h.beat)).toEqual([0, 3])
  })

  it('restarts a 4 beat rhythm that is not written for the meter on its own cycle', () => {
    expect(compHits(CHORD_RHYTHMS.quarters, 0, 4, 3).map((h) => h.beat)).toEqual([0, 1, 2, 3])
  })
})

describe('chord rhythms in 6/8', () => {
  it('writes the 6/8 rhythms over 3 beats of eighths', () => {
    for (const id of ['arp68', 'pulse68', 'strum68']) {
      expect(CHORD_RHYTHMS[id].meters).toEqual(['6/8'])
      expect(CHORD_RHYTHMS[id].cycle).toBe(3)
    }
    const arp = CHORD_RHYTHMS.arp68
    expect(arp.hits.map((h) => h.beat)).toEqual([0, 0.5, 1, 1.5, 2, 2.5])
    expect(arp.hits.every((h) => h.kind === 'arp')).toBe(true)
    expect(arp.hits[0].velocity).toBeGreaterThan(arp.hits[1].velocity)
    const pulse = CHORD_RHYTHMS.pulse68.hits
    expect(pulse.map((h) => h.beat)).toEqual([0, 1.5])
    expect(pulse[0].velocity).toBeGreaterThan(pulse[1].velocity)
  })

  it('strums D on 1, then d u, with the accents on 1 and 4', () => {
    const { hits } = CHORD_RHYTHMS.strum68
    expect(hits.map((h) => [h.beat, h.kind])).toEqual([
      [0, 'down'],
      [0.5, 'down'],
      [1, 'up'],
      [1.5, 'down'],
      [2, 'down'],
      [2.5, 'up'],
    ])
    const loud = hits.map((h) => h.velocity)
    expect(Math.min(loud[0], loud[3])).toBeGreaterThan(Math.max(loud[1], loud[2], loud[4], loud[5]))
  })

  it('repeats on every bar of 3 beats', () => {
    expect(compHits(CHORD_RHYTHMS.pulse68, 0, 6, 3).map((h) => h.beat)).toEqual([0, 1.5, 3, 4.5])
    expect(compHits(CHORD_RHYTHMS.pulse68, 1.5, 1.5, 3).map((h) => h.beat)).toEqual([0])
  })

  it('offers them in 6/8 only', () => {
    const ids = ['arp68', 'pulse68', 'strum68']
    expect(Object.keys(forMeter(CHORD_RHYTHMS, '3/4'))).not.toEqual(expect.arrayContaining(ids))
    expect(Object.keys(forMeter(CHORD_RHYTHMS, '4/4'))).not.toEqual(expect.arrayContaining(ids))
    expect(Object.keys(forMeter(CHORD_RHYTHMS, '6/8'))).toEqual(expect.arrayContaining(ids))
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
