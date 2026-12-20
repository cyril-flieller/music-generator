import { describe, expect, it } from 'vitest'
import { diatonicChords, scaleOf } from '../test/helpers'
import { bassLine } from './bass'
import { RHYTHMS } from './bassRhythms'
import { BASS_STYLES } from './bassTypes'
import { CHORD_TYPES, buildChord, validTypes } from './chords'
import { buildImprovView, createImprovModel, type ImprovSettings } from './improvNeck'
import { followHint } from './melodyState'
import { nameOfNote } from './noteNames'
import { mod, noteName } from './notes'
import { droneVoicing } from './drone/voicing'
import { GUITAR_TUNING } from './neck'
import { applyPreset, rerolled, type KeyedSlot } from './progression'
import { presetByName, type Slot } from './presets'
import { seededRng } from './random'

const A_MINOR = scaleOf('A', 'major-5')
const names = (tones: { letter: number; acc: number; pc: number }[]) => tones.map(noteName)

describe('a triad outside the mode', () => {
  it('spells D major in A minor as D F♯ A and E major as E G♯ B', () => {
    const d = buildChord(A_MINOR, 3, 'triad', { quality: 'major' })
    expect(names(d.tones)).toEqual(['D', 'F♯', 'A'])
    expect(d.symbol).toBe('D')
    const e = buildChord(A_MINOR, 4, 'triad', { quality: 'major' })
    expect(names(e.tones)).toEqual(['E', 'G♯', 'B'])
    expect(e.symbol).toBe('E')
  })

  it('shows the quality in the numeral', () => {
    expect(buildChord(A_MINOR, 3).roman).toBe('iv')
    expect(buildChord(A_MINOR, 3, 'triad', { quality: 'major' }).roman).toBe('IV')
    expect(buildChord(A_MINOR, 4, 'triad', { quality: 'major' }).roman).toBe('V')
    expect(buildChord(A_MINOR, 0, 'triad', { quality: 'major' }).roman).toBe('I')
  })

  it('makes a major degree minor, with the third on its letter', () => {
    const c = scaleOf('C', 'major-0')
    const f = buildChord(c, 3, 'triad', { quality: 'minor' })
    expect(names(f.tones)).toEqual(['F', 'A♭', 'C'])
    expect(f.symbol).toBe('Fm')
    expect(f.roman).toBe('iv')
  })

  it('spells the fifth of a diminished degree', () => {
    const b = buildChord(scaleOf('C', 'major-0'), 6, 'triad', { quality: 'major' })
    expect(names(b.tones)).toEqual(['B', 'D♯', 'F♯'])
    expect(b.symbol).toBe('B')
    expect(b.roman).toBe('VII')
  })

  it('keeps the root on the scale degree and the intervals of the quality', () => {
    for (let d = 0; d < 7; d++) {
      const major = buildChord(A_MINOR, d, 'triad', { quality: 'major' })
      const minor = buildChord(A_MINOR, d, 'triad', { quality: 'minor' })
      expect(major.root).toEqual(A_MINOR[d])
      expect(major.intervals).toEqual([0, 4, 7])
      expect(minor.intervals).toEqual([0, 3, 7])
      expect(major.degree).toBe(d)
      expect(major.quality).toBe('major')
    }
  })

  it('gives the chord the key scale with its third and fifth in place of the key ones', () => {
    const d = buildChord(A_MINOR, 3, 'triad', { quality: 'major' })
    expect(names(d.scale)).toEqual(['A', 'B', 'C', 'D', 'E', 'F♯', 'G'])
    const e = buildChord(A_MINOR, 4, 'triad', { quality: 'major' })
    expect(names(e.scale)).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G♯'])
  })

  it('leaves a diatonic chord on the key scale, without a quality', () => {
    const chords = diatonicChords('A', 'major-5')
    for (const c of chords) {
      expect(c.quality).toBeUndefined()
      expect(c.scale).toEqual(A_MINOR)
    }
  })

  it('builds every other type from the chosen triad, not from the key', () => {
    const d = (type: (typeof CHORD_TYPES)[number]) => buildChord(A_MINOR, 3, type, { quality: 'major' })
    expect(d('7').symbol).toBe('D7')
    expect(names(d('7').tones)).toEqual(['D', 'F♯', 'A', 'C'])
    expect(d('9').symbol).toBe('D9')
    expect(d('6').symbol).toBe('D6')
    expect(d('add9').symbol).toBe('Dadd9')
    expect(d('sus2').symbol).toBe('Dsus2')
    expect(d('sus4').symbol).toBe('Dsus4')
    expect(d('7sus4').symbol).toBe('D7sus4')
    expect(buildChord(A_MINOR, 3, '7').symbol).toBe('Dm7')
  })

  it('offers the types the quality takes', () => {
    expect(validTypes(A_MINOR, 3, { quality: 'major' })).toEqual([...CHORD_TYPES])
    expect(validTypes(A_MINOR, 3, { quality: 'minor' })).toEqual([...CHORD_TYPES])
    expect(validTypes(A_MINOR, 3, { quality: 'dim' })).toEqual(['triad', '7'])
    expect(validTypes(A_MINOR, 3, { quality: 'aug' })).toEqual(['triad', '7'])
    expect(validTypes(A_MINOR, 3).length).toBeGreaterThan(1)
  })

  it('names the notes of the chord by its own spelling', () => {
    const d = buildChord(A_MINOR, 3, 'triad', { quality: 'major' })
    expect(nameOfNote(66, d, A_MINOR)).toBe('F♯')
  })
})

describe('what plays over a triad outside the mode', () => {
  const d = buildChord(A_MINOR, 3, 'triad', { quality: 'major' })
  const chords = [buildChord(A_MINOR, 0), d, buildChord(A_MINOR, 4), buildChord(A_MINOR, 0)]
  const pcs = (notes: { midi: number }[]) => new Set(notes.map((n) => mod(n.midi, 12)))
  const FSHARP = 6

  it('plays F♯ and never F natural in the bass over D major, bar the last note that approaches the next root', () => {
    for (const style of BASS_STYLES) {
      const heard = new Set<number>()
      for (let seed = 1; seed <= 20; seed++) {
        const line = bassLine(chords, style, A_MINOR, (bar) => seededRng(bar + seed), RHYTHMS.quarters, {
          jazz: true,
          fill: false,
        })
        for (const n of line[1].slice(0, -1)) heard.add(mod(n.midi, 12))
      }
      expect(heard.has(5), style).toBe(false)
    }
    const walking = bassLine(chords, 'walking', A_MINOR, (bar) => seededRng(bar + 3), RHYTHMS.quarters, {
      jazz: true,
      fill: false,
    })
    expect(pcs(walking[1]).has(FSHARP)).toBe(true)
  })

  it('keeps F natural over the diatonic Dm', () => {
    const line = bassLine([buildChord(A_MINOR, 3)], 'arpeggio', A_MINOR)
    expect(pcs(line[0]).has(FSHARP)).toBe(false)
  })

  it('ends on the altered scale when the last bar fills', () => {
    const last = [buildChord(A_MINOR, 0), d]
    for (const style of ['walking', 'two-feel', 'funk', 'anticipation'] as const) {
      for (let seed = 1; seed <= 20; seed++) {
        const line = bassLine(last, style, A_MINOR, (bar) => seededRng(bar + seed), RHYTHMS.quarters, {
          jazz: true,
          fill: true,
        })
        expect(pcs(line[1].slice(0, -1)).has(5), `${style} ${seed}`).toBe(false)
      }
    }
  })

  it('walks the improv neck of a chord follow over its own scale', () => {
    const settings: ImprovSettings = {
      mode: 'major-5',
      scale: A_MINOR,
      chords,
      tuning: GUITAR_TUNING,
      piano: false,
      penta: false,
      follow: 'chord',
      neckMode: 'scale',
      position: 0,
      stringSets: [2],
    }
    const model = createImprovModel(settings)
    expect(names(model.scaleFor(1).tones)).toEqual(['D', 'E', 'F♯', 'G', 'A', 'B', 'C'])
    const view = buildImprovView(model, 1, 'current', true)
    const cells = Object.values(view).flat() as unknown[]
    expect(JSON.stringify(cells)).toContain('F♯')
    const key = createImprovModel({ ...settings, follow: 'key' })
    expect(names(key.scaleFor(1).tones)).toEqual(names(A_MINOR))
  })

  it('builds the triad of the improv view from the quality', () => {
    const model = createImprovModel({
      mode: 'major-5',
      scale: A_MINOR,
      chords,
      tuning: GUITAR_TUNING,
      piano: false,
      penta: false,
      follow: 'chord',
      neckMode: 'triads',
      position: 0,
      stringSets: [2],
    })
    expect(names(model.triadOf(1).triad.tones)).toEqual(['D', 'F♯', 'A'])
  })

  it('holds the third in the drone that shares notes, and the root and fifth in the one that follows the root', () => {
    const shared = droneVoicing('shared', A_MINOR, chords)
    expect(pcs(shared[1].map((midi) => ({ midi }))).has(FSHARP)).toBe(true)
    const root = droneVoicing('root', A_MINOR, chords)
    expect([...pcs(root[1].map((midi) => ({ midi })))].sort((x, y) => x - y)).toEqual([2, 9])
    const key = droneVoicing('key', A_MINOR, chords)
    expect(key[1]).toEqual(key[0])
  })

  it('says in the follow hint which scale it plays', () => {
    expect(followHint({ mode: 'major-5', tonic: A_MINOR[0], chord: d, audible: true })).toBe(
      'On: the key scale from D, altered to fit over D. Off: A natural minor throughout.',
    )
  })
})

describe('the progression and a triad outside the mode', () => {
  const free = (degree: number, quality?: Slot['quality']): KeyedSlot => ({
    id: degree + 1,
    degree,
    type: 'triad',
    locked: false,
    ...(quality ? { quality } : {}),
  })

  it('clears the quality when an unlocked slot is rerolled, and keeps it on a locked one', () => {
    for (const random of [true, false]) {
      expect(rerolled(free(3, 'major'), random, A_MINOR, seededRng(2)).quality).toBeUndefined()
      const locked = { ...free(3, 'major'), locked: true }
      expect(rerolled(locked, random, A_MINOR)).toBe(locked)
    }
  })

  it('flags a preset with a chord outside the mode as modified', () => {
    const preset = presetByName('Pop axis add9')
    const slots = applyPreset(preset, []).slots
    expect(applyPreset(preset, slots).modified).toBe(false)
    const kept = { ...slots[1], locked: true, quality: 'major' as const }
    const same = { ...kept, degree: 4, type: 'triad' as const }
    expect(applyPreset(preset, [slots[0], same]).modified).toBe(true)
  })
})
