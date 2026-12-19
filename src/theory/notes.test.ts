import { describe, expect, it } from 'vitest'
import { midiName, octaveOf } from './notes'

describe('midiName', () => {
  it('spells sharps except E♭ and B♭ by default', () => {
    expect(Array.from({ length: 12 }, (_, k) => midiName(60 + k))).toEqual([
      'C',
      'C♯',
      'D',
      'E♭',
      'E',
      'F',
      'F♯',
      'G',
      'G♯',
      'A',
      'B♭',
      'B',
    ])
  })

  it('takes the flat pitch classes as an option', () => {
    const roll = Array.from({ length: 12 }, (_, k) => midiName(60 + k, { flats: [3, 8, 10] }))
    expect(roll).toEqual(['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'])
  })

  it('appends the octave with middle C as 4', () => {
    expect(octaveOf(60)).toBe(4)
    expect(octaveOf(59)).toBe(3)
    expect(midiName(61, { octave: true })).toBe('C♯4')
    expect(midiName(36, { octave: true, flats: [1] })).toBe('C2')
    expect(midiName(25, { octave: true, flats: [1] })).toBe('D♭1')
  })
})
