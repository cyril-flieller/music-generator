import { toneOfNote, type NoteColors, type Tone } from '../../display/tones'
import type { Chord } from '../../theory/chords'
import type { DrumVoice } from '../../theory/drums'
import { nameOfNote } from '../../theory/noteNames'
import { octaveOf, type SpelledNote } from '../../theory/notes'

// A note, or a drum voice, as the tag the second line of a module shows. A note takes the tone the app gives it everywhere
// else, by chord or by key as the setting says.
export interface NoteTag {
  name: string
  tone?: Tone
  voice?: DrumVoice
  // The full name of a tag that is short, for the tooltip and for a screen reader.
  title?: string
}

// The notes a module plays, each once and in the order they first come, named and toned over the chord they first sound
// under. `midis` is indexed by chord.
export function chordNoteTags(
  midis: number[][],
  chords: Chord[],
  scale: SpelledNote[],
  noteColors: NoteColors,
): NoteTag[] {
  const seen = new Set<number>()
  return midis.flatMap((notes, i) => {
    const chord = chords[i]
    if (!chord) return []
    return notes.flatMap((midi) => {
      if (seen.has(midi)) return []
      seen.add(midi)
      return [
        {
          name: `${nameOfNote(midi, chord, scale)}${octaveOf(midi)}`,
          tone: toneOfNote({ midi, chord, scale, noteColors }).tone,
        },
      ]
    })
  })
}
