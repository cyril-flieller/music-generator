import { describe, expect, it } from 'vitest'
import { scaleOf } from '../test/helpers'
import { buildChord } from '../theory/chords'
import { STEPS_PER_BEAT } from '../theory/melody'
import { rollNotes } from './rollTones'

const C = scaleOf('C', 'major-0')
const chords = [0, 4].map((d) => buildChord(C, d))
const lengths = [4, 4]
const at = (step: number, midi: number) => ({ step, midi })
const beats = (n: number) => n * STEPS_PER_BEAT

describe('rollNotes', () => {
  it('reads a note against the chord sounding at its onset, not the one it ends in', () => {
    const [a, b] = rollNotes([at(beats(3.5), 59), at(beats(4), 59)], chords, lengths, C, 'chord')
    expect(a.tone).toBe('scale')
    expect(b.tone).toBe('s3')
  })

  it('reads every note against the key whatever the chord, in By key', () => {
    const notes = rollNotes([at(0, 60), at(beats(4), 60), at(0, 67), at(0, 61)], chords, lengths, C, 'key')
    expect(notes.map((n) => n.tone)).toEqual(['s1', 's1', 's5', 'out'])
  })

  it('tones a note out of the scale as out in both modes', () => {
    for (const mode of ['chord', 'key'] as const)
      expect(rollNotes([at(0, 61)], chords, lengths, C, mode)[0].tone).toBe('out')
  })

  it('names the note and its role in the tooltip', () => {
    const notes = rollNotes([at(0, 60), at(0, 64), at(0, 62), at(0, 61)], chords, lengths, C, 'chord')
    expect(notes.map((n) => n.title)).toEqual(['C4, root', 'E4, 3rd', 'D4, scale note, 2nd', 'C♯4, outside the scale'])
  })

  it('follows the transposed pitch it is given', () => {
    expect(rollNotes([at(0, 62)], chords, lengths, C, 'key')[0].tone).toBe('s2')
  })

  it('has no chord to read against when there are none', () => {
    expect(rollNotes([at(0, 60)], [], [], C, 'chord')[0].tone).toBe('scale')
  })
})
