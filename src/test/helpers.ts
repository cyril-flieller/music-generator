import { buildChord, type ChordType } from '../theory/chords'
import { parseNote } from '../theory/notes'
import { getMode, scaleNotes } from '../theory/scales'

export const scaleOf = (key: string, mode: string) => scaleNotes(parseNote(key), getMode(mode))

export const diatonicChords = (key: string, mode: string, type: ChordType = 'triad') => {
  const scale = scaleOf(key, mode)
  return [0, 1, 2, 3, 4, 5, 6].map((d) => buildChord(scale, d, type))
}
