import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { buildChord } from './chords'
import { followHint, resolveMelodyState } from './melodyState'
import type { NeckMode } from './improvNeck'

const base = {
  neckMode: 'scale' as NeckMode,
  arp: 'line',
  penta: false,
  follow: 'key' as 'key' | 'chord',
  stringSets: [0, 1],
}
const state = (patch: Partial<typeof base>, piano = false) => resolveMelodyState({ ...base, ...patch }, { piano })
const ids = (s: ReturnType<typeof state>) => s.patternOptions.flatMap((g) => g.items.map((i) => i.value))

describe('resolveMelodyState', () => {
  it('offers the three play modes on a guitar and drops Position on a piano', () => {
    expect(state({}).modes.map((m) => m.label)).toEqual(['Whole neck', 'Position', 'Triads'])
    expect(state({}, true).modes.map((m) => m.label)).toEqual(['Whole keyboard', 'Triads'])
  })

  it('treats a stored Position as the whole keyboard on a piano', () => {
    const s = state({ neckMode: 'positions' }, true)
    expect(s.neckMode).toBe('scale')
    expect(s.visible.position).toBe(false)
  })

  describe.each(['scale', 'positions', 'triads'] as const)('in %s mode', (neckMode) => {
    it.each([false, true])('lists the patterns of this mode only (piano %s)', (piano) => {
      const s = state({ neckMode }, piano)
      const list = ids(s)
      if (neckMode === 'triads') {
        expect(list).toContain('inversions')
        expect(list).not.toContain('line')
      } else {
        expect(list).toContain('line')
        expect(list).not.toContain('inversions')
      }
      expect(list).toContain('random')
      expect(list).toContain('alberti')
      expect(s.patternOptions.flatMap((g) => g.items).some((i) => 'disabled' in i)).toBe(false)
    })
  })

  it('names the line and the inversions, and the random arpeggio, as the spec says', () => {
    const labels = (s: ReturnType<typeof state>) => s.patternOptions.flatMap((g) => g.items.map((i) => i.label))
    expect(labels(state({}))).toContain('Scale line')
    expect(labels(state({}))).toContain('Random arpeggio')
    expect(labels(state({ neckMode: 'triads' }))).toContain('Triad inversions')
  })

  it('swaps the stored pattern for its counterpart without rewriting it, and gets it back with the mode', () => {
    const stored = { arp: 'line' }
    expect(state({ ...stored, neckMode: 'triads' }).arpId).toBe('inversions')
    expect(state({ ...stored, neckMode: 'scale' }).arpId).toBe('line')
    expect(state({ arp: 'inversions', neckMode: 'scale' }).arpId).toBe('line')
    expect(state({ arp: 'inversions', neckMode: 'triads' }).arpId).toBe('inversions')
    expect(state({ arp: 'alberti', neckMode: 'triads' }).arpId).toBe('alberti')
    expect(state({ arp: 'random', neckMode: 'positions' }).arpId).toBe('random')
  })

  it('falls back to the scale line for a pattern that does not exist', () => {
    expect(state({ arp: 'gone' }).arpId).toBe('line')
  })

  describe('the scale settings', () => {
    it('are the playback in the position and with the scale line', () => {
      expect(state({ neckMode: 'positions', arp: 'alberti' }).scaleRole).toBe('playback')
      expect(state({ neckMode: 'scale', arp: 'line' }).scaleRole).toBe('playback')
    })

    it('only draw the background with a free arpeggio on the whole neck', () => {
      expect(state({ neckMode: 'scale', arp: 'alberti' }).scaleRole).toBe('background')
      expect(state({ neckMode: 'scale', arp: 'random' }).scaleRole).toBe('background')
    })

    it('are hidden in triads, which sit on the whole key', () => {
      const s = state({ neckMode: 'triads', penta: true, follow: 'chord' })
      expect(s.scaleRole).toBe('hidden')
      expect(s.visible.scaleType).toBe(false)
      expect(s.visible.follow).toBe(false)
      expect(s.penta).toBe(false)
      expect(s.follow).toBe('key')
    })

    it('keep the stored values outside triads', () => {
      const s = state({ penta: true, follow: 'chord' })
      expect(s.penta).toBe(true)
      expect(s.follow).toBe('chord')
    })
  })

  describe('followAudible', () => {
    it('is false for the full scale on the whole neck', () => {
      expect(state({ penta: false, follow: 'chord' }).followAudible).toBe(false)
    })
    it('is true for the pentatonic scale line', () => {
      expect(state({ penta: true, follow: 'chord' }).followAudible).toBe(true)
    })
    it('is true in the position even with the full scale, since the box moves', () => {
      expect(state({ neckMode: 'positions', penta: false }).followAudible).toBe(true)
    })
    it('is false when the scale only draws the background', () => {
      expect(state({ arp: 'alberti', penta: true }).followAudible).toBe(false)
    })
    it('is false in triads', () => {
      expect(state({ neckMode: 'triads', penta: true }).followAudible).toBe(false)
    })
  })

  describe('what is shown', () => {
    it('shows Position only in the position, and the choice for the notes outside the focus there and in the guitar triads', () => {
      expect(state({ neckMode: 'positions' }).visible).toMatchObject({ position: true, outsideNotes: true })
      expect(state({ neckMode: 'scale' }).visible).toMatchObject({ position: false, outsideNotes: false })
      expect(state({ neckMode: 'triads' }).visible).toMatchObject({ position: false, outsideNotes: true })
      expect(state({ neckMode: 'triads' }, true).visible).toMatchObject({ outsideNotes: false })
    })

    it('shows the string groups and the triad view on a guitar in triads only', () => {
      expect(state({ neckMode: 'triads' }).visible).toMatchObject({ stringGroups: true, triadView: true })
      expect(state({ neckMode: 'triads' }, true).visible).toMatchObject({ stringGroups: false, triadView: false })
      expect(state({ neckMode: 'scale' }).visible).toMatchObject({ stringGroups: false, triadView: false })
    })
  })

  it('summarizes Scale, Position or Triads with their strings', () => {
    expect(state({}).summary).toEqual({ label: 'Scale', detail: null })
    expect(state({ neckMode: 'positions' }).summary).toEqual({ label: 'Position', detail: null })
    expect(state({ neckMode: 'triads', stringSets: [0, 2] }).summary).toEqual({
      label: 'Triads',
      detail: 'E A D, D G B',
    })
    expect(state({ neckMode: 'triads' }, true).summary).toEqual({ label: 'Triads', detail: null })
  })
})

describe('followHint', () => {
  const scale = scaleOf('C', 'major-0')
  const chord = buildChord(scale, 1, '7')

  it('says what each side does with the real chord and key', () => {
    expect(followHint({ mode: 'major-0', tonic: scale[0], chord, audible: true })).toBe(
      'On: D Dorian over Dm7. Off: C major throughout.',
    )
  })

  it('adds what stays the same when nothing audible changes', () => {
    expect(followHint({ mode: 'major-0', tonic: scale[0], chord, audible: false })).toBe(
      'On: D Dorian over Dm7. Off: C major throughout. Same notes, changes pentatonic and positions.',
    )
  })
})
