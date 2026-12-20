import { describe, expect, it } from 'vitest'
import { toneOfNote } from '../../display/tones'
import { scaleOf } from '../../test/helpers'
import { buildChord } from '../../theory/chords'
import { chordNoteTags } from './noteTags'

const C = scaleOf('C', 'major-0')
const chords = [buildChord(C, 0, 'triad'), buildChord(C, 4, '7')]

describe('chordNoteTags', () => {
  it('names each note with its octave, once, in the order it first comes', () => {
    const tags = chordNoteTags(
      [
        [36, 43, 36],
        [43, 31],
      ],
      chords,
      C,
      'chord',
    )
    expect(tags.map((t) => t.name)).toEqual(['C2', 'G2', 'G1'])
  })

  it('gives each note the tone the app gives it, by chord or by key', () => {
    for (const noteColors of ['chord', 'key'] as const) {
      const tags = chordNoteTags([[36], [31]], chords, C, noteColors)
      expect(tags[0].tone).toBe(toneOfNote({ midi: 36, chord: chords[0], scale: C, noteColors }).tone)
      expect(tags[1].tone).toBe(toneOfNote({ midi: 31, chord: chords[1], scale: C, noteColors }).tone)
    }
    expect(chordNoteTags([[38]], chords, C, 'key')[0].tone).not.toBe(chordNoteTags([[38]], chords, C, 'chord')[0].tone)
  })

  it('has nothing for a chord that is not there', () => {
    expect(chordNoteTags([[36], [40]], [chords[0]], C, 'chord')).toHaveLength(1)
    expect(chordNoteTags([], chords, C, 'chord')).toEqual([])
  })
})
