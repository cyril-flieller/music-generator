import { describe, expect, it } from 'vitest'
import { DRUM_PATTERNS, patternRows } from '../theory/drums'
import { deriveScene } from './derive'
import { counter, fullScene } from './fixtures'
import { resolveScene } from './resolve'
import { defaultScene } from './scene'
import { newSong } from './song'
import type { Scene } from './types'

const scene = (): Scene => fullScene(counter('s'))

describe('deriveScene', () => {
  it('derives the scale, chords, timeline, piano voicing, bass line and drum rows of a scene', () => {
    const s = scene()
    const d = deriveScene(s)
    expect(d.scale).toHaveLength(7)
    expect(d.chords).toHaveLength(s.chords.slots.length)
    expect(d.timeline.lengths).toHaveLength(d.chords.length)
    expect(d.piano).toHaveLength(d.chords.length)
    expect(d.bass).toHaveLength(d.chords.length)
    expect(d.drumRows).toEqual(patternRows(DRUM_PATTERNS[s.drums!.pattern]))
  })

  it('derives a bass line and drum rows that fit the bar of a 3/4 scene', () => {
    const s = scene()
    for (const style of ['pedal', 'walking', 'two-feel', 'anticipation', 'boogie', 'funk', 'smooth'] as const) {
      const d = deriveScene({
        ...s,
        meter: '3/4',
        bass: { ...s.bass!, style, rhythm: 'waltzBass13', options: { ...s.bass!.options, fill: true } },
        drums: { ...s.drums!, pattern: 'waltz' },
      })
      expect(d.timeline.bar).toBe(3)
      expect(d.drumRows.kick).toHaveLength(12)
      for (const bar of d.bass) for (const n of bar) expect(n.beat + n.beats, style).toBeLessThanOrEqual(3 + 1e-9)
    }
  })

  it('rebuilds the drum rows when the meter changes', () => {
    const s = { ...scene(), drums: { ...scene().drums!, pattern: 'waltz' } }
    const before = deriveScene(s)
    const next = deriveScene({ ...s, meter: '3/4' }, before)
    expect(next.drumRows).not.toBe(before.drumRows)
    expect(next.drumRows).toEqual(patternRows(DRUM_PATTERNS.waltz, '3/4'))
  })

  it('has no bass line without a bass and still has drum rows without drums', () => {
    const d = deriveScene(defaultScene(counter('s')))
    expect(d.bass).toEqual([])
    expect(Object.keys(d.drumRows)).toContain('kick')
  })

  it('prefers the edited drum rows over the pattern', () => {
    const s = scene()
    const edits = patternRows(DRUM_PATTERNS.punk)
    expect(deriveScene({ ...s, drums: { ...s.drums!, edits } }).drumRows).toBe(edits)
  })

  it('follows the timeline of the change pattern', () => {
    const s = scene()
    const push = deriveScene({ ...s, chords: { ...s.chords, changes: 'push' } })
    expect(push.timeline.spans).not.toEqual(deriveScene(s).timeline.spans)
  })

  it('reuses what the previous derivation holds for modules that did not change', () => {
    const s = scene()
    const before = deriveScene(s)
    const kit = deriveScene({ ...s, drums: { ...s.drums!, kit: 'electro' } }, before)
    expect(kit.chords).toBe(before.chords)
    expect(kit.piano).toBe(before.piano)
    expect(kit.bass).toBe(before.bass)
    expect(kit.timeline).toBe(before.timeline)

    const grid = deriveScene({ ...s, drums: { ...s.drums!, edits: patternRows(DRUM_PATTERNS.punk) } }, before)
    expect(grid.drumRows).not.toBe(before.drumRows)
    expect(grid.chords).toBe(before.chords)

    const style = deriveScene({ ...s, bass: { ...s.bass!, style: 'funk' } }, before)
    expect(style.bass).not.toBe(before.bass)
    expect(style.chords).toBe(before.chords)
    expect(style.drumRows).toBe(before.drumRows)

    const key = deriveScene({ ...s, chords: { ...s.chords, key: 'F#' } }, before)
    expect(key.chords).not.toBe(before.chords)
    expect(key.bass).not.toBe(before.bass)
    expect(key.drumRows).toBe(before.drumRows)
  })

  it('rebuilds the timeline when the meter changes', () => {
    const s = scene()
    s.chords.changes = 'half'
    s.chords.slots = s.chords.slots.slice(0, 3)
    const first = deriveScene(s)
    expect(first.timeline).toMatchObject({ bar: 4, total: 8 })
    const next = deriveScene({ ...s, meter: '6/8' }, first)
    expect(next.timeline).toMatchObject({ bar: 3, total: 6, lengths: [1.5, 1.5, 3] })
    expect(resolveScene({ ...s, meter: '6/8' }, newSong(counter()).bpm).meter).toBe('6/8')
  })

  it('returns the previous derivation when no module it holds changed', () => {
    const s = scene()
    const before = deriveScene(s)
    expect(deriveScene({ ...s, tracks: [] }, before)).toBe(before)
  })

  it('gives the same result with or without a previous derivation', () => {
    const s = scene()
    const edited = { ...s, bass: { ...s.bass!, style: 'funk' as const } }
    expect(deriveScene(edited, deriveScene(s))).toEqual(deriveScene(edited))
  })

  it('is what resolveScene plays', () => {
    const s = scene()
    const song = newSong(counter())
    const d = deriveScene(s)
    const out = resolveScene(s, song.bpm, d)
    expect(out.chords).toBe(d.chords)
    expect(out.bass).toBe(d.bass)
    expect(out.drumRows).toBe(d.drumRows)
    expect(out.chords.map((_, i) => out.voicingFor(i).midi)).toEqual(d.piano)
    expect(resolveScene(s, song.bpm)).toMatchObject({ chords: d.chords, bass: d.bass, drumRows: d.drumRows })
  })
})
