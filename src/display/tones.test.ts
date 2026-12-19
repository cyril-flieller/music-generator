import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { buildChord, type ChordType } from '../theory/chords'
import { SLOTS, toneOfDegree, toneOfNote, toneOfRole, type NoteColors } from './tones'

const C = scaleOf('C', 'major-0')
const g7 = buildChord(C, 4, '7')
const at = (midi: number, noteColors: NoteColors, chord = g7, scale = C) => {
  const { tone, label } = toneOfNote({ midi, chord, scale, noteColors })
  return `${tone}:${label}`
}

describe('toneOfNote over G7 in C major', () => {
  const G = 55
  const cases: [string, number, string, string][] = [
    ['G', G, 's1:R', 's5:5'],
    ['B', G + 4, 's3:3', 's7:7'],
    ['D', G + 7, 's5:5', 's2:2'],
    ['F', G + 10, 's7:7', 's4:4'],
    ['A', G + 2, 'scale:2', 's6:6'],
    ['C#', G + 6, 'out:', 'out:'],
  ]
  it.each(cases)('%s by chord and by key', (_, midi, byChord, byKey) => {
    expect(at(midi, 'chord')).toBe(byChord)
    expect(at(midi, 'key')).toBe(byKey)
  })

  it('does not care about the octave', () => {
    for (const octave of [-24, -12, 12, 24]) expect(at(G + 4 + octave, 'chord')).toBe('s3:3')
  })

  it('tells chord tones from the rest whatever the reference', () => {
    const info = (midi: number, noteColors: NoteColors) => toneOfNote({ midi, chord: g7, scale: C, noteColors })
    for (const noteColors of ['chord', 'key'] as const) {
      expect([G, G + 4, G + 7, G + 10].every((m) => info(m, noteColors).chordTone)).toBe(true)
      expect([G + 2, G + 6, G + 5].some((m) => info(m, noteColors).chordTone)).toBe(false)
    }
    expect(info(G + 6, 'key').inScale).toBe(false)
    expect(info(G + 2, 'key').inScale).toBe(true)
  })
})

describe('toneOfNote in every key', () => {
  it('gives the same tones to the same degrees, whatever the tonic', () => {
    const base = Array.from({ length: 12 }, (_, pc) => [at(48 + pc, 'chord'), at(48 + pc, 'key')])
    for (let shift = 1; shift < 12; shift++) {
      const key = scaleOf(['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][shift], 'major-0')
      const chord = buildChord(key, 4, '7')
      const moved = Array.from({ length: 12 }, (_, pc) => [
        at(48 + shift + pc, 'chord', chord, key),
        at(48 + shift + pc, 'key', chord, key),
      ])
      expect(moved, `shift ${shift}`).toEqual(base)
    }
  })
})

describe('roles of the chord shapes', () => {
  const of = (type: ChordType, degree = 0) => {
    const chord = buildChord(C, degree, type)
    return chord.tones.map((t) => at(60 + ((t.pc - 0 + 12) % 12), 'chord', chord))
  }

  it('puts the 2nd of a sus2 chord and the 9th of an add9 chord on the same slot with two labels', () => {
    expect(of('sus2')).toEqual(['s1:R', 's2:2', 's5:5'])
    expect(of('add9')).toEqual(['s1:R', 's3:3', 's5:5', 's2:9'])
    expect(toneOfRole('2')).toBe(toneOfRole('9'))
  })

  it('names the 4th of a sus4 chord, the 6th of a 6 chord and the 7th of a 7sus4 chord', () => {
    expect(of('sus4')).toEqual(['s1:R', 's4:4', 's5:5'])
    expect(of('6')).toEqual(['s1:R', 's3:3', 's5:5', 's6:6'])
    expect(of('7sus4', 4)).toEqual(['s1:R', 's4:4', 's5:5', 's7:7'])
  })

  it('lets a 9 chord use every slot of its shape', () => {
    expect(of('9', 4)).toEqual(['s1:R', 's3:3', 's5:5', 's7:7', 's2:9'])
  })

  it('counts the in-scale notes outside the chord from the chord root', () => {
    const d = buildChord(C, 1)
    const labels = [62, 64, 65, 67, 69, 71, 72].map((m) => at(m, 'chord', d))
    expect(labels).toEqual(['s1:R', 'scale:2', 's3:3', 'scale:4', 's5:5', 'scale:6', 'scale:7'])
  })
})

describe('accidentals and spelling', () => {
  it('reads the degree from the spelled scale, not from semitones above a major tonic', () => {
    const db = scaleOf('Db', 'major-0')
    const chord = buildChord(db, 0)
    expect(at(61, 'key', chord, db)).toBe('s1:1')
    expect(at(60, 'key', chord, db)).toBe('s7:7')
    expect(at(62, 'key', chord, db)).toBe('out:')
    const fs = scaleOf('F#', 'major-0')
    expect(at(65, 'key', buildChord(fs, 0), fs)).toBe('s7:7')
  })

  it('follows the mode: the tonic of the mode is slot 1', () => {
    const dorian = scaleOf('D', 'major-1')
    const chord = buildChord(dorian, 0)
    expect(at(62, 'key', chord, dorian)).toBe('s1:1')
    expect(at(60, 'key', chord, dorian)).toBe('s7:7')
    expect(at(71, 'key', chord, dorian)).toBe('s6:6')
  })

  it('counts the raised note of a harmonic minor scale as a degree', () => {
    const am = scaleOf('A', 'harmonic-0')
    expect(at(68, 'key', buildChord(am, 0), am)).toBe('s7:7')
    expect(at(67, 'key', buildChord(am, 0), am)).toBe('out:')
  })
})

describe('without a chord', () => {
  it('shows the scale as plain scale tones counted from the tonic, and the rest as out', () => {
    const none = (midi: number, noteColors: NoteColors) => {
      const { tone, label, chordTone } = toneOfNote({ midi, scale: C, noteColors })
      return `${tone}:${label}:${chordTone}`
    }
    expect(none(60, 'chord')).toBe('scale:1:false')
    expect(none(64, 'chord')).toBe('scale:3:false')
    expect(none(61, 'chord')).toBe('out::false')
    expect(none(64, 'key')).toBe('s3:3:false')
    expect(none(61, 'key')).toBe('out::false')
  })
})

describe('toneOfDegree', () => {
  it('maps the degrees of the scale counted from 0 onto the seven slots', () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(toneOfDegree)).toEqual([...SLOTS])
    expect(toneOfDegree(7)).toBe('s1')
    expect(toneOfDegree(-1)).toBe('s7')
  })
})
