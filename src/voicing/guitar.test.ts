import { describe, expect, it } from 'vitest'
import { diatonicChords, scaleOf } from '../test/helpers'
import { CHORD_TYPES, buildChord, type Chord, type ChordType } from '../theory/chords'
import { mod, KEY_ROOTS } from '../theory/notes'
import { ALL_MODES } from '../theory/scales'
import { TUNINGS, evaluate, findShapes, stringNames, voiceGuitar, type GuitarShape } from './guitar'

describe('guitar', () => {
  const best = (key: string, mode: string, degree: number, type: ChordType = 'triad') =>
    findShapes(diatonicChords(key, mode, type)[degree])[0]
      ?.frets.map((f) => (f === null ? 'x' : f))
      .join('')

  it('finds the usual open and barre shapes', () => {
    expect(best('C', 'major-0', 0)).toBe('x32010')
    expect(best('C', 'major-0', 5)).toBe('x02210')
    expect(best('C', 'major-0', 2)).toBe('022000')
    expect(best('C', 'major-0', 3)).toBe('133211')
    expect(best('G', 'major-0', 0)).toBe('320003')
    expect(best('C', 'major-0', 4, '7')).toBe('320001')
    expect(best('C', 'major-0', 3, 'sus2')).toBe('xx3011')
  })

  describe.each(KEY_ROOTS)('key %s', (key) => {
    it.each(ALL_MODES.map((m) => m.id))('finds a shape for every chord of %s', (mode) => {
      for (const type of CHORD_TYPES) {
        for (const c of diatonicChords(key, mode, type)) expect(findShapes(c).length, c.symbol).toBeGreaterThan(0)
      }
    })
  })
})

describe('shape search', () => {
  const referenceSearch = (chord: Chord, relaxed: boolean, tuning: number[]): GuitarShape[] => {
    const pcs = new Set(chord.tones.map((t) => t.pc))
    const seen = new Map<string, GuitarShape>()
    for (let pos = 1; pos <= 12; pos++) {
      const allowed = pos <= 4 ? [0, pos, pos + 1, pos + 2, pos + 3] : [pos, pos + 1, pos + 2, pos + 3]
      const options = tuning.map((open) => [null, ...allowed.filter((f) => pcs.has(mod(open + f, 12)))])
      const walk = (s: number, acc: (number | null)[]) => {
        if (s === tuning.length) {
          const score = evaluate(chord, acc, relaxed, tuning)
          const key = acc.join(',')
          if (score !== null && !seen.has(key)) seen.set(key, { frets: [...acc], score, tuning })
          return
        }
        for (const f of options[s]) walk(s + 1, [...acc, f])
      }
      walk(0, [])
    }
    return [...seen.values()].sort((a, b) => a.score - b.score).slice(0, 12)
  }
  const referenceShapes = (chord: Chord, tuning: number[]) => {
    const strict = referenceSearch(chord, false, tuning)
    return strict.length > 0 ? strict : referenceSearch(chord, true, tuning)
  }

  const samples: [string, string, ChordType, string][] = [
    ['C', 'major-0', 'triad', 'standard'],
    ['G', 'major-0', '7', 'standard'],
    ['F#', 'major-5', '9', 'standard'],
    ['Bb', 'harmonic-0', 'sus4', 'dropD'],
    ['E', 'major-0', 'sus2', 'openG'],
    ['D', 'major-0', 'triad', 'dadgad'],
  ]

  it.each(samples)('matches the unpruned search for %s %s %s in %s tuning', (key, mode, type, tuning) => {
    for (const chord of diatonicChords(key, mode, type)) {
      expect(findShapes(chord, TUNINGS[tuning].notes), chord.symbol).toEqual(
        referenceShapes(chord, TUNINGS[tuning].notes),
      )
    }
  })

  it('returns the same shapes on repeated calls', () => {
    const chord = diatonicChords('C', 'major-0')[0]
    expect(findShapes(chord)).toBe(findShapes(chord))
    expect(findShapes(chord, TUNINGS.dropD.notes)).not.toBe(findShapes(chord))
  })
})

describe('guitar shape choice', () => {
  it('forces the chosen shape and keeps the others voice-led', () => {
    const scale = scaleOf('C', 'major-0')
    const chords = [0, 4, 5, 3].map((d) => buildChord(scale, d))
    const auto = voiceGuitar(chords)
    const options = findShapes(chords[1])
    const forced = voiceGuitar(chords, [undefined, 3])
    expect(forced[1]?.frets).toEqual(options[3].frets)
    expect(forced[0]?.frets).toBeDefined()
    expect(auto.length).toBe(4)
  })
})

describe('tunings', () => {
  it('finds shapes in every tuning, using the open low string in drop D', () => {
    const scale = scaleOf('D', 'major-0')
    const d = buildChord(scale, 0)
    for (const t of Object.values(TUNINGS)) expect(findShapes(d, t.notes).length, t.name).toBeGreaterThan(0)
    const dropD = findShapes(d, TUNINGS.dropD.notes)[0]
    expect(dropD.frets[0]).toBe(0)
    expect(stringNames(TUNINGS.dropD.notes)[0]).toBe('D')
    expect(stringNames(TUNINGS.halfDown.notes)[0]).toBe('E♭')
    const c = [buildChord(scaleOf('C', 'major-0'), 0)]
    const standard = voiceGuitar(c)[0]!
    const openG = voiceGuitar(c, [], TUNINGS.openG.notes)[0]!
    expect(openG.tuning).toEqual(TUNINGS.openG.notes)
    expect(openG.frets).not.toEqual(standard.frets)
  })
})
