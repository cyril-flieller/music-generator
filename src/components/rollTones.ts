import { describeTone, toneOfNote, type NoteColors, type Tone } from '../display/tones'
import type { Chord } from '../theory/chords'
import { STEPS_PER_BEAT } from '../theory/melody'
import { midiName, mod, noteName, octaveOf, type SpelledNote } from '../theory/notes'
import { EPS } from '../theory/time'
import { startsOf } from '../theory/timeline'

const FLATS = [3, 8, 10]

export const pitchName = (midi: number, scale: SpelledNote[]) => {
  const tone = scale.find((t) => t.pc === mod(midi, 12))
  return `${tone ? noteName(tone) : midiName(midi, { flats: FLATS })}${octaveOf(midi)}`
}

export interface RollNote {
  tone: Tone
  // The note and its role in words, for the tooltip. The roll draws no label.
  title: string
}

interface Placed {
  step: number
  midi: number
}

// A note takes its tone from the chord sounding at its onset (By chord) or from the key (By key), like a note anywhere else.
// The melody follows the nominal chord columns, so a pushed change does not move the chord a note is read against.
export function rollNotes(
  notes: Placed[],
  chords: Chord[],
  lengths: number[],
  scale: SpelledNote[],
  noteColors: NoteColors,
): RollNote[] {
  const starts = startsOf(lengths)
  const chordAt = (step: number): Chord | undefined => {
    const beat = step / STEPS_PER_BEAT + EPS
    let at = -1
    starts.forEach((start, i) => {
      if (start <= beat) at = i
    })
    return chords[at]
  }
  return notes.map(({ step, midi }) => {
    const info = toneOfNote({ midi, chord: chordAt(step), scale, noteColors })
    return { tone: info.tone, title: `${pitchName(midi, scale)}, ${describeTone(info, noteColors)}` }
  })
}
