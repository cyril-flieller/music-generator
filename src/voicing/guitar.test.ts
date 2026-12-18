import { describe, expect, it } from 'vitest'
import { chordsOf, scaleOf } from '../test/helpers'
import { CHORD_TYPES, buildChord, type ChordType } from '../theory/chords'
import { ALL_MODES } from '../theory/scales'
import { TUNINGS, findShapes, stringName, voiceGuitar } from './guitar'

describe('guitar', () => {
  const best = (key: string, mode: string, degree: number, type: ChordType = 'triad') =>
    findShapes(chordsOf(key, mode, type)[degree])[0]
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

  it('finds a shape for every chord of every mode in every key', () => {
    for (const key of ['C', 'F#', 'Bb', 'E']) {
      for (const mode of ALL_MODES) {
        for (const type of CHORD_TYPES) {
          for (const c of chordsOf(key, mode.id, type)) expect(findShapes(c).length, c.symbol).toBeGreaterThan(0)
        }
      }
    }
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
    expect(stringName(TUNINGS.dropD.notes[0])).toBe('D')
    expect(stringName(TUNINGS.halfDown.notes[0])).toBe('E♭')
    const c = [buildChord(scaleOf('C', 'major-0'), 0)]
    const standard = voiceGuitar(c)[0]!
    const openG = voiceGuitar(c, [], TUNINGS.openG.notes)[0]!
    expect(openG.tuning).toEqual(TUNINGS.openG.notes)
    expect(openG.frets).not.toEqual(standard.frets)
  })
})
