import type { Chord } from '../theory/chords'
import { mod } from '../theory/notes'
import { forcedOf, type Choices } from '../voicing/choices'
import { TUNINGS, findShapes, voiceGuitar } from '../voicing/guitar'
import { pianoVoicings, voicePiano } from '../voicing/piano'

export const sameNotes = (a: readonly (number | null)[] | undefined, b: readonly (number | null)[]) =>
  a !== undefined && a.join() === b.join()

export const pianoKeysOf = (chords: Chord[]) => chords.map((c) => c.symbol)
export const shapeKeysOf = (chords: Chord[], tuningId: string) => chords.map((c) => `${tuningId}:${c.symbol}`)
export const tuningOf = (tuningId: string) => (TUNINGS[tuningId] ?? TUNINGS.standard).notes

const cycle = (count: number, current: number, dir: 1 | -1) => mod(Math.max(0, current) + dir, count)

// The next forced piano voicing of chord i, or null when the chord has a single voicing.
export function cyclePianoChoices(chords: Chord[], choices: Choices, i: number, dir: 1 | -1): Choices | null {
  if (!chords[i]) return null
  const keys = pianoKeysOf(chords)
  const piano = voicePiano(chords, forcedOf(choices, keys))
  const options = pianoVoicings(chords[i])
  if (options.length < 2) return null
  const at = options.findIndex((o) => sameNotes(o.notes, piano[i]))
  return { ...choices, [i]: { key: keys[i], index: cycle(options.length, at, dir) } }
}

export function cycleShapeChoices(
  chords: Chord[],
  tuningId: string,
  choices: Choices,
  i: number,
  dir: 1 | -1,
): Choices | null {
  if (!chords[i]) return null
  const tuning = tuningOf(tuningId)
  const keys = shapeKeysOf(chords, tuningId)
  const shapes = voiceGuitar(chords, forcedOf(choices, keys), tuning)
  const options = findShapes(chords[i], tuning)
  if (options.length < 2) return null
  const at = options.findIndex((s) => sameNotes(shapes[i]?.frets, s.frets))
  return { ...choices, [i]: { key: keys[i], index: cycle(options.length, at, dir) } }
}
