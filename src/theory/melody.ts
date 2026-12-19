import type { Direction, ImprovRhythm, LineNote, LineStep } from './improvLine'
import { rhythmLength } from './improvLine'

export const STEPS_PER_BEAT = 4

export interface MelodyNote {
  step: number
  length: number
  midi: number
}

export type NextNote = (
  chordIndex: number,
  step: number,
  prev: LineNote | null,
  dir: Direction,
  strong: boolean,
) => LineStep | null

// Runs the improv line over the whole progression and writes it down on a sixteenth grid.
export function generateMelody(lengths: number[], rhythm: ImprovRhythm, next: NextNote): MelodyNote[] {
  const notes: MelodyNote[] = []
  const total = lengths.reduce((a, b) => a + b, 0)
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0))
  let prev: LineNote | null = null
  let dir: Direction = 1
  let chord = -1
  let step = 0
  for (let bar = 0; bar < total; bar += 4) {
    rhythm.onsets.forEach((onset, k) => {
      const at = bar + onset
      if (at >= total - 1e-6) return
      const index = starts.findLastIndex((s) => s <= at + 1e-6)
      if (index !== chord) {
        chord = index
        step = 0
      }
      const strong = Math.abs(onset - Math.round(onset)) < 1e-6 && Math.round(onset) % 2 === 0
      const result = next(index, step, prev, dir, strong || step === 0)
      step++
      if (!result) return
      prev = result.note
      dir = result.dir
      const end = Math.min(at + rhythmLength(rhythm, k), starts[index] + lengths[index], total)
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
