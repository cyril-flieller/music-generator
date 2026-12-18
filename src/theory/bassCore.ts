import { mod } from './notes'
import type { SpelledNote } from './notes'
import type { Chord } from './chords'
import type { BassNote, BassOptions, BassRole } from './bass'
import type { Rhythm } from './bassRhythms'

export type Rng = () => number

export type Draft = Omit<BassNote, 'string' | 'fret'>

export type Pitch = { midi: number; role: BassRole }

export interface BassRange {
  readonly tuning: readonly number[]
  readonly low: number
  readonly high: number
  readonly playableLow: number
  readonly rootCeiling: number
}

export interface BarContext {
  chord: Chord
  root: number
  target: number
  scale: SpelledNote[]
  rng: Rng
  opts: BassOptions
  rhythm: Rhythm
  smoothBass: number
  range: BassRange
}

export const choose = <T>(items: T[], rng: Rng): T => items[Math.floor(rng() * items.length)]

export function scaleStep(from: number, step: 1 | -1, scale: SpelledNote[]) {
  const pcs = new Set(scale.map((s) => s.pc))
  let m = from + step
  while (!pcs.has(mod(m, 12))) m += step
  return m
}

export const note = (p: Pitch, beat: number, beats: number, velocity = 1): Draft => ({ ...p, beat, beats, velocity })

export function chordPitches(chord: Chord, lo: number, hi: number): Pitch[] {
  const out: Pitch[] = []
  for (let m = lo; m <= hi; m++) {
    const i = chord.tones.findIndex((t) => t.pc === mod(m, 12))
    if (i >= 0) out.push({ midi: m, role: chord.roles[i] })
  }
  return out
}

export function scalePitches(scale: SpelledNote[], chord: Chord, lo: number, hi: number): Pitch[] {
  const pcs = new Set(scale.map((s) => s.pc))
  const tones = chordPitches(chord, lo, hi)
  const out: Pitch[] = []
  for (let m = lo; m <= hi; m++) {
    if (!pcs.has(mod(m, 12))) continue
    out.push(tones.find((t) => t.midi === m) ?? { midi: m, role: 'approach' })
  }
  return out
}
