import type { Direction, ImprovRhythm, LineNote, LineStep } from './improvLine'
import { rhythmLength } from './improvLine'
import { EPS, barBeats } from './time'
import { isStrongOnset, startsOf } from './timeline'

export const STEPS_PER_BEAT = 4

export type Articulation = 'legato' | 'staccato'

export const ARTICULATIONS: readonly Articulation[] = ['legato', 'staccato']

// A note with neither optional field plays as it always did: full level, the usual gap before the next note.
export interface MelodyNote {
  step: number
  length: number
  midi: number
  // 0 to 1, absent is 1.
  velocity?: number
  articulation?: Articulation
}

// Share of a staccato note's usual gate that sounds, and the shortest gate it is cut to, in beats.
export const STACCATO_SHARE = 0.5
export const STACCATO_MIN_BEATS = 0.125

// How long a written note sounds, in seconds. beats is its length capped at the end of the part and beat the length of a
// beat. A legato note holds to its written length, but stops where the same pitch is struck again.
export function noteGate(
  note: MelodyNote,
  beats: number,
  beat: number,
  usual: number,
  untilSamePitch = Infinity,
): number {
  if (note.articulation === 'legato') return Math.min(beats, untilSamePitch) * beat
  const gate = beats * beat * usual
  if (note.articulation === 'staccato')
    return Math.min(gate, Math.max(gate * STACCATO_SHARE, STACCATO_MIN_BEATS * beat))
  return gate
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

export type NextNote = (
  chordIndex: number,
  step: number,
  prev: LineNote | null,
  dir: Direction,
  strong: boolean,
) => LineStep | null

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
      })
    })
  }
  return notes
}

// Clicking a note gives it the chosen length, clicking it again with that length removes it.
export function toggleNote(notes: MelodyNote[], step: number, midi: number, length = 2): MelodyNote[] {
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
