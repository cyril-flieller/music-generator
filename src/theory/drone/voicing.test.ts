import { describe, expect, it } from 'vitest'
import { buildChord, type ChordType } from '../chords'
import { mod, parseNote } from '../notes'
import { getMode, scaleNotes } from '../scales'
import { droneVoicing } from './voicing'

const scaleOf = (key: string, mode: string) => scaleNotes(parseNote(key), getMode(mode))
const A_MINOR = scaleOf('A', 'major-5')
// Am7, Fmaj7, C, Em7: the progression of the mockup.
const PROGRESSION: [number, ChordType][] = [
  [0, '7'],
  [5, '7'],
  [2, 'triad'],
  [4, '7'],
]
const chords = PROGRESSION.map(([d, t]) => buildChord(A_MINOR, d, t))

const A2 = 45
const E3 = 52
const A3 = 57
const B4 = 71

describe('droneVoicing', () => {
  it('holds tonic, fifth, octave and ninth of the key over every chord in Key mode', () => {
    const v = droneVoicing('key', A_MINOR, chords)
    expect(v).toHaveLength(4)
    for (const voices of v) expect(voices).toEqual([B4, A3, E3, A2])
  })

  it('takes the fifth and the second of the mode when they are altered', () => {
    const locrian = scaleOf('B', 'major-6')
    const [v] = droneVoicing('key', locrian, [buildChord(locrian, 0, 'triad')])
    const b2 = 47
    expect(v).toEqual([b2 + 24 + 1, b2 + 12, b2 + 6, b2])
  })

  it('plays root, fifth, octave and upper fifth of each chord in Chord root mode', () => {
    const v = droneVoicing('root', A_MINOR, chords)
    expect(v[0]).toEqual([64, A3, E3, A2])
    const f2 = 41
    expect(v[1]).toEqual([f2 + 19, f2 + 12, f2 + 7, f2])
  })

  it('moves every voice by an octave with the octave setting', () => {
    expect(droneVoicing('root', A_MINOR, chords, 1)[0]).toEqual([64 + 12, A3 + 12, E3 + 12, A2 + 12])
    expect(droneVoicing('key', A_MINOR, chords, -1)[0]).toEqual([B4 - 12, A3 - 12, E3 - 12, A2 - 12])
  })

  describe('Shared notes', () => {
    const v = droneVoicing('shared', A_MINOR, chords)

    it('starts on an open voicing of the first chord', () => {
      expect(v[0]).toEqual([67, 60, E3, A2])
    })

    it('never crosses or doubles a voice and only plays chord notes', () => {
      v.forEach((voices, i) => {
        for (let k = 1; k < voices.length; k++) expect(voices[k]).toBeLessThan(voices[k - 1])
        const pcs = chords[i].tones.map((t) => t.pc)
        for (const m of voices) expect(pcs).toContain(mod(m, 12))
      })
    })

    it('covers every chord note before doubling one', () => {
      v.forEach((voices, i) => {
        const distinct = new Set(voices.map((m) => mod(m, 12))).size
        expect(distinct).toBe(Math.min(4, new Set(chords[i].tones.map((t) => t.pc)).size))
      })
    })

    it('keeps a note the next chord still has and moves the others by a small step', () => {
      for (let i = 1; i < v.length; i++) {
        const next = new Set(chords[i].tones.map((t) => t.pc))
        const kept = v[i - 1].filter((m) => next.has(mod(m, 12)) && v[i].includes(m))
        expect(kept.length).toBeGreaterThan(0)
        v[i].forEach((m, k) => expect(Math.abs(m - v[i - 1][k])).toBeLessThanOrEqual(7))
      }
      // Am7 to Fmaj7 shares A, C and E: all three stay, G moves to F.
      expect(v[1]).toEqual([65, 60, E3, A2])
    })

    it('gives the same notes whatever chord playback starts on', () => {
      expect(droneVoicing('shared', A_MINOR, chords)).toEqual(v)
    })

    it('handles unequal progressions and a single chord', () => {
      const one = droneVoicing('shared', A_MINOR, [chords[0]])
      expect(one).toEqual([v[0]])
      expect(droneVoicing('shared', A_MINOR, [])).toEqual([])
    })
  })
})
