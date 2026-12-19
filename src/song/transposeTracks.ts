import type { MelodyTrack } from '../audio/transport'
import { mod, parseNote } from '../theory/notes'
import { getMode } from '../theory/scales'

export interface KeyMode {
  key: string
  mode: string
}

const clampMidi = (n: number) => Math.min(127, Math.max(0, n))

// Shortest way from one tonic to the other, in -6..5 semitones. A tritone goes down.
const nearestShift = (from: number, to: number) => mod(to - from + 6, 12) - 6

// Each note is placed by its degree above the old tonic, and the same degree is written above the new tonic. A note off
// the scale keeps its distance above the degree below it. When the scales differ in size, the degree index is
// scaled to the new size and rounded, so a degree keeps its relative place in the octave.
export const remapNote = (midi: number, from: KeyMode, to: KeyMode): number =>
  remapDegree(
    midi,
    parseNote(from.key).pc,
    getMode(from.mode).intervals,
    parseNote(to.key).pc,
    getMode(to.mode).intervals,
  )

export function remapDegree(
  midi: number,
  oldTonic: number,
  oldScale: number[],
  newTonic: number,
  newScale: number[],
): number {
  const base = oldTonic + nearestShift(oldTonic, newTonic)

  const rel = midi - oldTonic
  const octave = Math.floor(rel / 12)
  const within = mod(rel, 12)
  let degree = 0
  for (let i = 0; i < oldScale.length; i++) if (oldScale[i] <= within) degree = i
  const extra = within - oldScale[degree]

  const scaled = oldScale.length === newScale.length ? degree : Math.round((degree * newScale.length) / oldScale.length)
  const wrapped = scaled >= newScale.length
  const target = wrapped ? 0 : scaled
  return clampMidi(base + 12 * (octave + (wrapped ? 1 : 0)) + newScale[target] + extra)
}

export function remapTracks(tracks: MelodyTrack[], from: KeyMode, to: KeyMode): MelodyTrack[] {
  if (from.key === to.key && from.mode === to.mode) return tracks
  return tracks.map((t) => ({ ...t, notes: t.notes.map((n) => ({ ...n, midi: remapNote(n.midi, from, to) })) }))
}
