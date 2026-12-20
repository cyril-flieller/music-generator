import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { BASS_STYLES, RHYTHMS } from './bass'
import { validTypes } from './chords'
import { CHORD_RHYTHMS } from './comping'
import { DRUM_PATTERNS } from './drums'
import { FEELS, PRESETS, feelIn, feelOf, pickerPresets, presetChords, presetLength, randomSlots } from './presets'
import { seededRng } from './random'
import { ALL_MODES } from './scales'
import { fitsMeter } from './time'

describe('presets', () => {
  it('covers every length for every mode', () => {
    for (const mode of ALL_MODES) {
      for (let n = 2; n <= 8; n++) {
        for (const cat of ['major', 'minor', 'other'] as const) {
          const { suggested, other } = pickerPresets(n, mode.id, cat)
          expect(suggested.length).toBeGreaterThan(0)
          expect([...suggested, ...other].every((p) => presetLength(p) === n)).toBe(true)
        }
      }
    }
  })

  it('has unique names', () => {
    expect(new Set(PRESETS.map((p) => p.name)).size).toBe(PRESETS.length)
  })

  it('random keeps locked chords and avoids repeats', () => {
    const scale = scaleOf('C', 'major-0')
    const locked = { degree: 3, type: '7' as const, locked: true }
    for (let seed = 1; seed <= 20; seed++) {
      const slots = randomSlots([locked], 8, scale, seededRng(seed))
      expect(slots).toHaveLength(8)
      expect(slots[0]).toEqual(locked)
      for (const s of slots) expect(validTypes(scale, s.degree)).toContain(s.type)
      for (let i = 1; i < 8; i++) expect(slots[i].degree).not.toBe(slots[i - 1].degree)
    }
  })

  it('uses valid degrees and types', () => {
    for (const p of PRESETS) for (const c of presetChords(p)) expect(c.degree >= 0 && c.degree <= 6).toBe(true)
  })
})

describe('grooves', () => {
  it('links every preset to existing bass and drum presets', () => {
    for (const p of PRESETS) {
      const feel = FEELS[feelOf(p)]
      expect(BASS_STYLES).toContain(feel.bassStyle)
      expect(RHYTHMS[feel.bassRhythm]).toBeDefined()
      expect(DRUM_PATTERNS[feel.drums]).toBeDefined()
      expect(CHORD_RHYTHMS[feel.comp]).toBeDefined()
    }
  })

  it('picks sensible feels from the preset name', () => {
    const byName = (n: string) => feelOf(PRESETS.find((p) => p.name === n)!)
    expect(byName('Jazz ii-V-I')).toBe('jazz')
    expect(byName('Eight-bar blues')).toBe('blues')
    expect(byName('Andalusian cadence')).toBe('latin')
    expect(byName('Pop axis')).toBe('pop')
  })
})

describe('grooves in other meters', () => {
  it('leaves a feel alone in 4/4', () => {
    for (const feel of Object.values(FEELS)) {
      expect(feelIn(feel)).toBe(feel)
      expect(feelIn(feel, '4/4')).toBe(feel)
    }
  })

  it('gives every feel rhythms that fit 3/4', () => {
    for (const feel of Object.values(FEELS)) {
      const waltz = feelIn(feel, '3/4')
      expect(waltz.bassStyle).toBe(feel.bassStyle)
      expect(fitsMeter(CHORD_RHYTHMS[waltz.comp], '3/4'), feel.name).toBe(true)
      expect(fitsMeter(RHYTHMS[waltz.bassRhythm], '3/4'), feel.name).toBe(true)
      expect(fitsMeter(DRUM_PATTERNS[waltz.drums], '3/4'), feel.name).toBe(true)
    }
  })

  it('gives every feel rhythms that fit 6/8', () => {
    for (const feel of Object.values(FEELS)) {
      const compound = feelIn(feel, '6/8')
      expect(fitsMeter(CHORD_RHYTHMS[compound.comp], '6/8'), feel.name).toBe(true)
      expect(fitsMeter(RHYTHMS[compound.bassRhythm], '6/8'), feel.name).toBe(true)
      expect(fitsMeter(DRUM_PATTERNS[compound.drums], '6/8'), feel.name).toBe(true)
    }
    expect(feelIn(FEELS.hiphop, '6/8').comp).toBe('sustain')
  })

  it('keeps what already fits', () => {
    const hiphop = feelIn(FEELS.hiphop, '3/4')
    expect(hiphop.comp).toBe('sustain')
    expect(hiphop.bassRhythm).toBe('waltzBass')
    expect(hiphop.drums).toBe('waltz')
  })
})
