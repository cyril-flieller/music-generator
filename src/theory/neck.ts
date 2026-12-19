import type { Chord } from './chords'
import { mod, type SpelledNote } from './notes'

export const GUITAR_TUNING = [40, 45, 50, 55, 59, 64]
export const BASS_TUNING = [28, 33, 38, 43]
export const NECK_FRETS = 15

export function pentatonic(scale: SpelledNote[], tonic: Chord): SpelledNote[] | null {
  const [, third, fifth] = tonic.intervals
  if (fifth !== 7) return null
  if (third === 4) return [0, 1, 2, 4, 5].map((d) => scale[d])
  if (third === 3) return [0, 2, 3, 4, 6].map((d) => scale[d])
  return null
}

export function positionAnchors(scale: SpelledNote[], tonic: Chord): Set<number> {
  const tones = pentatonic(scale, tonic) ?? [0, 1, 2, 4, 5].map((d) => scale[d])
  return new Set(tones.map((t) => t.pc))
}

export interface NeckPosition {
  start: number
  notes: Set<string>
}

const cell = (string: number, fret: number) => `${string}:${fret}`

// Numbered from the box whose low-string note is the tonic, like most charts. A box that would run
// past the last fret is moved down an octave. Each box walks the scale upward string by string.
export function positions(
  pcs: Set<number>,
  anchors: Set<number>,
  tuning = GUITAR_TUNING,
  tonic?: number,
  frets = NECK_FRETS,
): NeckPosition[] {
  const span = pcs.size <= 5 ? 3 : 4
  const low = tuning[0]
  const first = tonic !== undefined && anchors.has(tonic) ? mod(tonic - low, 12) : 0
  const starts = Array.from({ length: 12 }, (_, k) => first + k)
    .filter((f) => anchors.has(mod(low + f, 12)))
    .map((f) => (f + span > frets ? f - 12 : f))
  return starts.map((start) => {
    const notes = new Set<string>()
    let s = 0
    for (let midi = low + start; s < tuning.length; midi++) {
      if (!pcs.has(mod(midi, 12))) continue
      let fret = midi - tuning[s]
      while (fret > start + span && s + 1 < tuning.length && midi - tuning[s + 1] >= Math.max(0, start - 1)) {
        s++
        fret = midi - tuning[s]
      }
      if (fret > start + span) break
      notes.add(cell(s, fret))
    }
    return { start, notes }
  })
}

export const inPosition = (pos: NeckPosition, string: number, fret: number) => pos.notes.has(cell(string, fret))

export interface TriadShape {
  strings: number[]
  frets: number[]
  inversion: number
}

export const STRING_SETS = [
  [0, 1, 2],
  [1, 2, 3],
  [2, 3, 4],
  [3, 4, 5],
]

export function triadShapes(triad: number[], strings: number[], tuning = GUITAR_TUNING, maxFret = NECK_FRETS) {
  const shapes: TriadShape[] = []
  for (let f0 = 0; f0 <= maxFret; f0++) {
    const first = tuning[strings[0]] + f0
    const inversion = triad.indexOf(mod(first, 12))
    if (inversion < 0) continue
    const frets = [f0]
    let prev = first
    for (let k = 1; k < strings.length; k++) {
      const pc = triad[(inversion + k) % triad.length]
      let next = prev + 1
      while (mod(next, 12) !== pc) next++
      frets.push(next - tuning[strings[k]])
      prev = next
    }
    if (frets.some((f) => f < 0 || f > maxFret)) continue
    if (Math.max(...frets) - Math.min(...frets) > 4) continue
    shapes.push({ strings, frets, inversion })
  }
  return shapes
}
