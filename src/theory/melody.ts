import type { Direction, ImprovRhythm, LineNote, LineStep } from './improvLine'
import { rhythmLength } from './improvLine'
import { EPS, barBeats } from './time'
import { isOnBeat, isStrongOnset, startsOf } from './timeline'

// A step is a 32nd.
export const STEPS_PER_BEAT = 8

// A note plays for exactly its written length. A short note is a short length, not a mark.
export interface MelodyNote {
  step: number
  length: number
  midi: number
  // 0 to 1, absent is 1.
  velocity?: number
}

// How long a written note sounds, in seconds: its length capped at the end of the part (beats), and at the next onset of
// the same pitch on the track, so that a note never runs into the restrike of its own pitch. beat is the length of a beat.
export function noteGate(notes: MelodyNote[], note: MelodyNote, beats: number, beat: number): number {
  return Math.min(beats, untilSamePitch(notes, note)) * beat
}

// The distance in beats from a note to the next onset of the same pitch on its track, Infinity when there is none.
export function untilSamePitch(notes: MelodyNote[], note: MelodyNote): number {
  let next = Infinity
  for (const n of notes) if (n.midi === note.midi && n.step > note.step && n.step < next) next = n.step
  return (next - note.step) / STEPS_PER_BEAT
}

// The silence in steps between the end of a note and the start of the next note of its track, whatever its pitch. Zero
// when the next note is already there, comes later than the cap or does not exist.
export function gapToNext(notes: MelodyNote[], note: MelodyNote, cap: number): number {
  let next = Infinity
  for (const n of notes) if (n.step > note.step && n.step < next) next = n.step
  const gap = next - (note.step + note.length)
  return gap > 0 && gap <= cap ? gap : 0
}

// Stretches notes up to the next onset on their track, whatever its pitch: the one given, or every note. The last note
// goes to `end`, the end of the track in steps. A note is never shortened.
export function legatoNotes(notes: MelodyNote[], end: number, only?: MelodyNote): MelodyNote[] {
  return notes.map((n) => {
    if (only && n !== only) return n
    let next = end
    for (const m of notes) if (m.step > n.step && m.step < next) next = m.step
    return next - n.step > n.length ? { ...n, length: next - n.step } : n
  })
}

export type NextNote = (
  chordIndex: number,
  step: number,
  prev: LineNote | null,
  dir: Direction,
  strong: boolean,
) => LineStep | null

// The level of a note the improv line plays off the beat, the ones on the beat are at full level.
export const IMPROV_OFFBEAT_LEVEL = 0.8

// Runs the improv line over the whole progression and writes it down on a sixteenth grid.
export function generateMelody(
  lengths: number[],
  rhythm: ImprovRhythm,
  next: NextNote,
  bar = barBeats(),
): MelodyNote[] {
  const notes: MelodyNote[] = []
  const total = lengths.reduce((a, b) => a + b, 0)
  const starts = startsOf(lengths)
  let prev: LineNote | null = null
  let dir: Direction = 1
  let chord = -1
  let step = 0
  for (let from = 0; from < total; from += bar) {
    rhythm.onsets.forEach((onset, k) => {
      const at = from + onset
      if (onset >= bar - EPS || at >= total - EPS) return
      const index = starts.findLastIndex((s) => s <= at + EPS)
      if (index !== chord) {
        chord = index
        step = 0
      }
      const result = next(index, step, prev, dir, isStrongOnset(onset) || step === 0)
      step++
      if (!result) return
      prev = result.note
      dir = result.dir
      const end = Math.min(at + rhythmLength(rhythm, k, bar), starts[index] + lengths[index], total)
      notes.push({
        step: Math.round(at * STEPS_PER_BEAT),
        length: Math.max(1, Math.round((end - at) * STEPS_PER_BEAT)),
        midi: result.note.midi,
        ...(isOnBeat(onset) ? {} : { velocity: IMPROV_OFFBEAT_LEVEL }),
      })
    })
  }
  return notes
}

// Clicking a note gives it the chosen length, clicking it again with that length removes it.
export function toggleNote(notes: MelodyNote[], step: number, midi: number, length = STEPS_PER_BEAT / 2): MelodyNote[] {
  const hit = notes.findIndex((n) => n.midi === midi && step >= n.step && step < n.step + n.length)
  if (hit >= 0 && notes[hit].length !== length) return notes.map((n, i) => (i === hit ? { ...n, length } : n))
  if (hit >= 0) return notes.filter((_, i) => i !== hit)
  return [...notes, { step, length, midi }].sort((a, b) => a.step - b.step || a.midi - b.midi)
}

export function rollRange(notes: MelodyNote[], span = 24): [number, number] {
  if (notes.length === 0) return [60, 60 + span]
  const lo = Math.min(...notes.map((n) => n.midi))
  const hi = Math.max(...notes.map((n) => n.midi))
  const low = Math.min(lo - 2, Math.floor((lo + hi) / 2 - span / 2))
  return [low, Math.max(hi + 2, low + span)]
}
