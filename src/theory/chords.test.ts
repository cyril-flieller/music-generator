import { describe, expect, it } from 'vitest'
import { chordsOf, scaleOf } from '../test/helpers'
import { CHORD_TYPES, buildChord, validTypes } from './chords'
import { ALL_MODES } from './scales'

describe('chords', () => {
  it('builds diatonic triads and numerals', () => {
    expect(chordsOf('C', 'major-0').map((c) => c.symbol)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°'])
    expect(chordsOf('A', 'major-5').map((c) => c.roman)).toEqual(['i', 'ii°', '♭III', 'iv', 'v', '♭VI', '♭VII'])
    expect(chordsOf('A', 'harmonic-0').map((c) => c.roman)).toEqual(['i', 'ii°', '♭III+', 'iv', 'V', '♭VI', 'vii°'])
  })

  it('builds sevenths', () => {
    expect(chordsOf('C', 'major-0', '7').map((c) => c.symbol)).toEqual([
      'Cmaj7',
      'Dm7',
      'Em7',
      'Fmaj7',
      'G7',
      'Am7',
      'Bm7♭5',
    ])
    expect(chordsOf('A', 'harmonic-0', '7')[6].symbol).toBe('G♯°7')
  })

  it('builds other qualities', () => {
    expect(chordsOf('C', 'major-0', '9').map((c) => c.symbol)).toEqual([
      'Cmaj9',
      'Dm9',
      'Em7',
      'Fmaj9',
      'G9',
      'Am9',
      'Bm7♭5',
    ])
    expect(chordsOf('C', 'major-0', 'sus4').map((c) => c.symbol)).toEqual([
      'Csus4',
      'Dsus4',
      'Esus4',
      'F',
      'Gsus4',
      'Asus4',
      'B°',
    ])
    expect(buildChord(scaleOf('C', 'major-0'), 4, '7sus4').roman).toBe('V7sus4')
    expect(buildChord(scaleOf('A', 'major-5'), 0, 'add9').symbol).toBe('Am(add9)')
    expect(buildChord(scaleOf('E', 'harmonic-4'), 0, '9').symbol).toBe('E7♭9')
    expect(validTypes(scaleOf('C', 'major-0'), 6)).toEqual(['triad', '7'])
  })

  it('always builds a known chord, with fallback', () => {
    for (const mode of ALL_MODES) {
      for (const type of CHORD_TYPES) {
        for (const c of chordsOf('C', mode.id, type)) expect(c.symbol).toBeTruthy()
      }
    }
  })
})
