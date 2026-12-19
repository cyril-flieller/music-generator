import { describe, expect, it } from 'vitest'
import { diatonicChords, scaleOf } from '../test/helpers'
import { buildChord } from '../theory/chords'
import { pianoVoicings, voicePiano } from './piano'

describe('piano', () => {
  it('keeps common tones and moves little', () => {
    const chords = diatonicChords('C', 'major-0')
    const [c, f, g] = voicePiano([chords[0], chords[3], chords[4]])
    expect(c).toEqual([60, 64, 67])
    expect(f).toEqual([60, 65, 69])
    expect(g).toEqual([59, 62, 67])
  })
})

describe('piano voicing choice', () => {
  const scale = scaleOf('C', 'major-0')

  it('offers inversions, a spread voicing and drop 2 for sevenths', () => {
    const labels = pianoVoicings(buildChord(scale, 4, '7')).map((v) => v.label)
    expect(labels.some((l) => l.startsWith('Root position'))).toBe(true)
    expect(labels.some((l) => l.startsWith('3rd inversion'))).toBe(true)
    expect(labels).toContain('Spread (root in the left hand)')
    expect(labels.some((l) => l.startsWith('Drop 2'))).toBe(true)
  })

  it('forces the chosen voicing and keeps leading the next chords', () => {
    const chords = [0, 3, 4].map((d) => buildChord(scale, d))
    const spread = pianoVoicings(chords[0]).findIndex((v) => v.label.startsWith('Spread'))
    const forced = voicePiano(chords, [spread])
    expect(forced[0]).toEqual(pianoVoicings(chords[0])[spread].notes)
    expect(forced[1]).toHaveLength(3)
  })
})
