import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { buildChord } from './chords'
import { nameOfNote } from './noteNames'

describe('nameOfNote', () => {
  const scale = scaleOf('F#', 'major-0')
  const chord = buildChord(scale, 0)

  it('names a chord tone as the chord spells it', () => {
    expect(nameOfNote(66, chord, scale)).toBe('F♯')
    expect(nameOfNote(70, chord, scale)).toBe('A♯')
  })

  it('names a scale note that is not in the chord as the scale does', () => {
    expect(nameOfNote(71, chord, scale)).toBe('B')
  })

  it('spells a chromatic note from the scale degree just below it', () => {
    expect(nameOfNote(67, chord, scale)).toBe('F𝄪')
  })
})
