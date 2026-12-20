import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { bassLine } from './bass'
import { RHYTHMS } from './bassRhythms'
import { BASS_STYLES } from './bassTypes'
import { CHORD_TYPES, buildChord, isBorrowed, seventhsOf, typeFits, validTypes, type Alteration } from './chords'
import { buildImprovView, createImprovModel, type ImprovSettings } from './improvNeck'
import { followHint } from './melodyState'
import { nameOfNote } from './noteNames'
import { mod, noteName } from './notes'
import { GUITAR_TUNING } from './neck'
import { diatonic, settled, type Slot } from './presets'
import { applyPreset, rerolled, type KeyedSlot } from './progression'
import { presetByName } from './presets'
import { seededRng } from './random'

const C = scaleOf('C', 'major-0')
const A_MINOR = scaleOf('A', 'major-5')
const names = (tones: { letter: number; acc: number; pc: number }[]) => tones.map(noteName)
const on = (scale: typeof C, degree: number, alt: Alteration, type: (typeof CHORD_TYPES)[number] = 'triad') =>
  buildChord(scale, degree, type, alt)

describe('an altered root', () => {
  it.each([
    ['bVII', 6, -1, 'B♭', '♭VII', ['B♭', 'D', 'F']],
    ['bVI', 5, -1, 'A♭', '♭VI', ['A♭', 'C', 'E♭']],
    ['bIII', 2, -1, 'E♭', '♭III', ['E♭', 'G', 'B♭']],
    ['bII', 1, -1, 'D♭', '♭II', ['D♭', 'F', 'A♭']],
  ] as const)('spells %s in C on the letter of the degree', (_, degree, alter, symbol, roman, tones) => {
    const chord = on(C, degree, { alter })
    expect(chord.symbol).toBe(symbol)
    expect(chord.roman).toBe(roman)
    expect(names(chord.tones)).toEqual(tones)
    expect(chord.alter).toBe(alter)
    expect(chord.quality).toBe('major')
  })

  it('writes a sharp fourth diminished as ♯iv° in C and in A minor', () => {
    const c = on(C, 3, { alter: 1, quality: 'dim' })
    expect([c.symbol, c.roman, names(c.tones)]).toEqual(['F♯°', '♯iv°', ['F♯', 'A', 'C']])
    const a = on(A_MINOR, 3, { alter: 1, quality: 'dim' })
    expect([a.symbol, a.roman, names(a.tones)]).toEqual(['D♯°', '♯iv°', ['D♯', 'F♯', 'A']])
  })

  it('writes the Neapolitan chord in a minor key', () => {
    const b = on(A_MINOR, 1, { alter: -1 })
    expect([b.symbol, b.roman, names(b.tones)]).toEqual(['B♭', '♭II', ['B♭', 'D', 'F']])
  })

  it('spells an augmented dominant in both keys', () => {
    const g = on(C, 4, { quality: 'aug' })
    expect([g.symbol, g.roman, names(g.tones)]).toEqual(['G+', 'V+', ['G', 'B', 'D♯']])
    const e = on(A_MINOR, 4, { quality: 'aug' })
    expect([e.symbol, e.roman, names(e.tones)]).toEqual(['E+', 'V+', ['E', 'G♯', 'B♯']])
  })

  it('moves the chord scale with the root: B flattened for B♭ in C', () => {
    expect(names(on(C, 6, { alter: -1 }).scale)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B♭'])
    expect(names(on(C, 5, { alter: -1 }).scale)).toEqual(['C', 'D', 'E♭', 'F', 'G', 'A♭', 'B'])
  })

  it('takes the seventh and the ninth into the chord scale', () => {
    expect(names(on(C, 6, { alter: -1 }, '7').scale)).toEqual(['C', 'D', 'E', 'F', 'G', 'A♭', 'B♭'])
    expect(names(on(C, 6, { alter: -1, seventh: 'major' }, '7').scale)).toEqual(['C', 'D', 'E', 'F', 'G', 'A', 'B♭'])
  })

  it('reads as a major triad when nothing says more', () => {
    expect(on(C, 2, { alter: -1 }).intervals).toEqual([0, 4, 7])
    expect(on(C, 2, { alter: -1, quality: 'minor' }).symbol).toBe('E♭m')
  })
})

describe('the qualities', () => {
  it.each([
    ['major', 'C', 'I', [0, 4, 7]],
    ['minor', 'Cm', 'i', [0, 3, 7]],
    ['dim', 'C°', 'i°', [0, 3, 6]],
    ['aug', 'C+', 'I+', [0, 4, 8]],
  ] as const)('writes %s on the tonic of C', (quality, symbol, roman, intervals) => {
    const chord = on(C, 0, { quality })
    expect([chord.symbol, chord.roman, chord.intervals]).toEqual([symbol, roman, intervals])
    expect(chord.alter).toBeUndefined()
  })
})

describe('sevenths and other types outside the key', () => {
  it('builds a dominant seventh from a major triad: E7 in A minor, A7 in C', () => {
    const e = on(A_MINOR, 4, { quality: 'major' }, '7')
    expect([e.symbol, e.roman, names(e.tones)]).toEqual(['E7', 'V7', ['E', 'G♯', 'B', 'D']])
    const a = on(C, 5, { quality: 'major' }, '7')
    expect([a.symbol, a.roman, names(a.tones)]).toEqual(['A7', 'VI7', ['A', 'C♯', 'E', 'G']])
  })

  it('defaults to the minor seventh on every triad', () => {
    expect(on(C, 1, { quality: 'minor' }, '7').symbol).toBe('Dm7')
    expect(on(C, 6, { quality: 'dim' }, '7').symbol).toBe('B' + 'm7♭5')
    expect(on(C, 6, { quality: 'dim' }, '7').roman).toBe('vii' + 'ø7')
    expect(on(C, 0, { quality: 'aug' }, '7').symbol).toBe('C+7')
  })

  it('takes the seventh that was asked for when the triad allows it', () => {
    const bbmaj7 = on(C, 6, { alter: -1, seventh: 'major' }, '7')
    expect([bbmaj7.symbol, bbmaj7.roman, bbmaj7.seventh]).toEqual(['B♭maj7', '♭VIImaj7', 'major'])
    expect(names(bbmaj7.tones)).toEqual(['B♭', 'D', 'F', 'A'])
    expect(on(C, 0, { quality: 'minor', seventh: 'major' }, '7').symbol).toBe('Cm(maj7)')
    expect(on(C, 0, { quality: 'aug', seventh: 'major' }, '7').symbol).toBe('C+maj7')
    expect(on(C, 6, { quality: 'dim', seventh: 'minor' }, '7').symbol).toBe('B°7')
    expect(on(C, 4, { quality: 'major', seventh: 'major' }, '9').symbol).toBe('Gmaj9')
    expect(on(C, 4, { quality: 'major' }, '9').symbol).toBe('G9')
  })

  it('falls back to the dominant seventh when the asked one does not suit the triad', () => {
    for (const [type, quality, seventh] of [
      ['7', 'major', 'minor'],
      ['7', 'dim', 'major'],
      ['9', 'minor', 'minor'],
      ['7sus4', 'major', 'major'],
    ] as const) {
      const chord = on(C, 4, { quality, seventh }, type)
      expect(chord.seventh, `${type} ${quality} ${seventh}`).toBe('dominant')
    }
  })

  it('lists the sevenths a type takes and the types a quality takes', () => {
    expect(seventhsOf('7', 'major')).toEqual(['dominant', 'major'])
    expect(seventhsOf('7', 'dim')).toEqual(['dominant', 'minor'])
    expect(seventhsOf('9', 'minor')).toEqual(['dominant', 'major'])
    expect(seventhsOf('7sus4', 'major')).toEqual(['dominant'])
    expect(seventhsOf('triad', 'major')).toEqual([])
    expect(CHORD_TYPES.filter((t) => typeFits(t, 'dim'))).toEqual(['triad', '7'])
    expect(CHORD_TYPES.filter((t) => typeFits(t, 'aug'))).toEqual(['triad', '7'])
    expect(CHORD_TYPES.filter((t) => typeFits(t, 'minor'))).toEqual([...CHORD_TYPES])
    expect(validTypes(C, 6, { alter: -1 })).toEqual([...CHORD_TYPES])
    expect(validTypes(C, 6, { alter: -1, quality: 'dim' })).toEqual(['triad', '7'])
  })

  it('builds a suspension on a perfect fifth only, and falls back to the triad on a dim chord', () => {
    expect(on(C, 4, { quality: 'major' }, 'sus4').symbol).toBe('Gsus4')
    expect(on(C, 4, { quality: 'dim' }, 'sus4').symbol).toBe('G°')
    expect(on(C, 4, { quality: 'aug' }, '9').symbol).toBe('G+7')
  })

  it('builds on the letters of the degree: a flat seventh on the B♭ chord is A♭, not G♯', () => {
    expect(names(on(C, 6, { alter: -1 }, '7').tones)).toEqual(['B♭', 'D', 'F', 'A♭'])
  })

  it('reads an alteration only as outside the key', () => {
    expect(isBorrowed(undefined)).toBe(false)
    expect(isBorrowed({ seventh: 'major' })).toBe(false)
    expect(isBorrowed({ quality: 'dim' })).toBe(true)
    expect(isBorrowed({ alter: 1 })).toBe(true)
    expect(buildChord(C, 4, '7', { seventh: 'major' }).symbol).toBe('G7')
  })
})

describe('the function of a chord outside the key', () => {
  it.each([
    ['bVII', 6, { alter: -1 }, 'PD'],
    ['bVI', 5, { alter: -1 }, 'PD'],
    ['bII', 1, { alter: -1 }, 'PD'],
    ['bIII', 2, { alter: -1 }, 'T'],
    ['#iv°', 3, { alter: 1, quality: 'dim' }, 'PD'],
    ['A7 in C', 5, { quality: 'major' }, 'D'],
    ['V+', 4, { quality: 'aug' }, 'D'],
    ['IV in A minor', 3, { quality: 'major' }, 'PD'],
  ] as const)('puts %s on %s', (_, degree, alt, func) => {
    const type = _ === 'A7 in C' ? '7' : 'triad'
    expect(on(C, degree, alt, type).func).toBe(func)
  })

  it('makes a dominant of any major triad with a dominant seventh, away from the dominant degree', () => {
    expect(on(C, 0, { quality: 'major' }, '7').func).toBe('D')
    expect(on(A_MINOR, 4, { quality: 'major' }, '7').func).toBe('D')
    expect(on(C, 0, { quality: 'major', seventh: 'major' }, '7').func).toBe('T')
    expect(on(C, 1, { quality: 'minor' }, '7').func).toBe('PD')
    expect(on(C, 6, { alter: -1 }, '7').func).toBe('PD')
  })
})

describe('what plays over a chord with an altered root', () => {
  const bb = on(C, 6, { alter: -1 })
  const chords = [buildChord(C, 0), buildChord(C, 3), bb, buildChord(C, 0)]
  const pcs = (notes: { midi: number }[]) => new Set(notes.map((n) => mod(n.midi, 12)))
  const B = 11

  it('never plays B natural in the bass over B♭, bar the last note that approaches the next root', () => {
    for (const style of BASS_STYLES) {
      for (let seed = 1; seed <= 20; seed++) {
        const line = bassLine(chords, style, C, (bar) => seededRng(bar + seed), RHYTHMS.quarters, {
          jazz: true,
          fill: false,
        })
        expect(pcs(line[2].slice(0, -1)).has(B), `${style} ${seed}`).toBe(false)
      }
    }
  })

  it('plays the root of the chord', () => {
    const line = bassLine([bb], 'pedal', C)
    expect(mod(line[0][0].midi, 12)).toBe(10)
  })

  it('walks the improv neck of a chord follow over the chord scale', () => {
    const settings: ImprovSettings = {
      mode: 'major-0',
      scale: C,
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
    expect(names(model.scaleFor(2).tones)).toEqual(['B♭', 'C', 'D', 'E', 'F', 'G', 'A'])
    const view = buildImprovView(model, 2, 'current', true)
    expect(JSON.stringify(view)).toContain('B♭')
    expect(names(createImprovModel({ ...settings, follow: 'key' }).scaleFor(2).tones)).toEqual(names(C))
    const triads = createImprovModel({ ...settings, neckMode: 'triads' })
    expect(names(triads.triadOf(2).triad.tones)).toEqual(['B♭', 'D', 'F'])
  })

  it('names its notes by its own spelling and says what the follow does', () => {
    expect(nameOfNote(70, bb, C)).toBe('B♭')
    expect(followHint({ mode: 'major-0', tonic: C[0], chord: bb, audible: true })).toBe(
      'On: the key scale from B♭, altered to fit over B♭. Off: C major throughout.',
    )
  })
})

describe('the slot of a chord outside the key', () => {
  const slot = (extra: Partial<Slot>, locked = false): KeyedSlot => ({
    id: 1,
    degree: 6,
    type: 'triad',
    locked,
    ...extra,
  })

  it('is cleared of everything it has when it is rerolled, unless it is locked', () => {
    const all = { alter: -1, quality: 'major', seventh: 'major', type: '7' } as const
    for (const random of [true, false]) {
      const result = rerolled(slot(all), random, C, seededRng(3))
      expect([result.alter, result.quality, result.seventh]).toEqual([undefined, undefined, undefined])
      const locked = slot(all, true)
      expect(rerolled(locked, random, C)).toBe(locked)
    }
    expect(diatonic(slot(all))).toEqual({ id: 1, degree: 6, type: '7', locked: false })
  })

  it('flags a preset as modified for any part of an alteration', () => {
    const preset = presetByName('Pop axis add9')
    const slots = applyPreset(preset, []).slots
    for (const extra of [{ alter: -1 }, { quality: 'dim' }, { quality: 'major' }] as const) {
      const locked = { ...slots[1], locked: true, ...extra }
      expect(applyPreset(preset, [slots[0], locked]).modified, JSON.stringify(extra)).toBe(true)
    }
    expect(applyPreset(preset, slots).modified).toBe(false)
  })

  it('settles into fields that agree', () => {
    expect(settled(slot({ seventh: 'major', type: '7' }))).toEqual({ id: 1, degree: 6, type: '7', locked: false })
    expect(settled(slot({ quality: 'dim', type: 'sus4' }))).toMatchObject({ type: 'triad', quality: 'dim' })
    expect(settled(slot({ alter: -1, type: 'triad', seventh: 'major' }))).not.toHaveProperty('seventh')
    expect(settled(slot({ alter: 1, type: '7', seventh: 'major' }))).toMatchObject({ type: '7', seventh: 'major' })
    expect(settled(slot({ quality: 'dim', type: '7', seventh: 'major' }))).not.toHaveProperty('seventh')
    expect(settled(slot({ quality: 'major', type: '7', seventh: 'major' }))).toMatchObject({ seventh: 'major' })
  })
})
