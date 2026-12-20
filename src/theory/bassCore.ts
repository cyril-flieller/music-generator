import { roleOfPc, type Chord } from './chords'
import { mod, type SpelledNote } from './notes'
import type { Rng } from './random'
import type { Meter } from './time'
import type { BassNote, BassOptions, BassRole, Rhythm } from './bassTypes'

export type Draft = Omit<BassNote, 'string' | 'fret'>

export type Pitch = { midi: number; role: BassRole }

export interface BassRange {
  readonly tuning: readonly number[]
  readonly low: number
  readonly high: number
  readonly playableLow: number
  // The band the roots move in: room above for the octave and room below for the 5th.
  readonly rootFloor: number
  readonly rootCeiling: number
}

export interface BarContext {
  chord: Chord
  root: number
  target: number
  // Which way the bar goes: up when the next root is higher, down when it is lower, either way when it is the same.
  lean: 1 | -1
  scale: SpelledNote[]
  rng: Rng
  opts: BassOptions
  rhythm: Rhythm
  smoothBass: number
  range: BassRange
  // The length of the bar in beats.
  bar: number
  meter: Meter
}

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
    const role = roleOfPc(chord, m)
    if (role) out.push({ midi: m, role })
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
