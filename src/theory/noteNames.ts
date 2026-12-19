import { toneOfPc, type Chord } from './chords'
import { mod, noteName, spell, type SpelledNote } from './notes'

// The name of a sounding pitch in the key: as the chord spells it, else as the scale does, else a chromatic note
// spelled from the scale degree just below it.
export function nameOfNote(midi: number, chord: Chord, scale: SpelledNote[]) {
  const tone = toneOfPc(chord, midi) ?? scale.find((t) => t.pc === mod(midi, 12))
  if (tone) return noteName(tone)
  const below = scale.find((t) => t.pc === mod(midi - 1, 12))
  return noteName(below ? spell(below.letter, midi) : spell(chord.root.letter, midi))
}
