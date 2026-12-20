import { mod } from './notes'
import { barBeats } from './time'

export interface LineNote {
  midi: number
  cell?: string
}

export type Direction = 1 | -1

export interface LineStep {
  note: LineNote
  dir: Direction
}

const nearestIndex = (pool: LineNote[], midi: number) =>
  pool.reduce((best, n, i) => (Math.abs(n.midi - midi) < Math.abs(pool[best].midi - midi) ? i : best), 0)

const isChordTone = (n: LineNote, chordPcs: Set<number>) => chordPcs.has(mod(n.midi, 12))

// Walks the pool stepwise and lands on a chord tone on every strong eighth (beats 1 and 3),
// so the line outlines each chord while staying in the scale.
export function nextLineNote(
  pool: LineNote[],
  chordPcs: Set<number>,
  rootPc: number,
  step: number,
  prev: LineNote | null,
  dir: Direction,
  strong = step % 4 === 0,
): LineStep | null {
  if (pool.length === 0) return null
  if (!prev) {
    const root = pool.find((n) => mod(n.midi, 12) === rootPc) ?? pool[0]
    return { note: root, dir: 1 }
  }
  const at = nearestIndex(pool, prev.midi)
  if (strong) {
    const targets = pool.filter((n) => isChordTone(n, chordPcs) && n.midi !== prev.midi)
    if (targets.length > 0) {
      const ahead = targets.filter((n) => (n.midi - prev.midi) * dir > 0)
      const pickFrom = ahead.length > 0 ? ahead : targets
      const target = pickFrom.reduce((a, b) => (Math.abs(b.midi - prev.midi) < Math.abs(a.midi - prev.midi) ? b : a))
      return { note: target, dir: ahead.length > 0 ? dir : (-dir as Direction) }
    }
  }
  let next = at + dir
  let nextDir = dir
  if (next < 0 || next >= pool.length) {
    nextDir = -dir as Direction
    next = at + nextDir
  }
  return { note: pool[Math.max(0, Math.min(pool.length - 1, next))], dir: nextDir }
}

export interface ImprovRhythm {
  name: string
  onsets: number[]
}

const T = 1 / 3

// One bar of onsets; each note lasts until the next onset.
export const IMPROV_RHYTHMS: Record<string, ImprovRhythm> = {
  halves: { name: 'Half notes', onsets: [0, 2] },
  quarters: { name: 'Quarter notes', onsets: [0, 1, 2, 3] },
  eighths: { name: 'Eighth notes', onsets: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] },
  swing: { name: 'Swing eighths', onsets: [0, 2 * T, 1, 1 + 2 * T, 2, 2 + 2 * T, 3, 3 + 2 * T] },
  triplets: { name: 'Eighth triplets', onsets: Array.from({ length: 12 }, (_, k) => k * T) },
  sixteenths: { name: 'Sixteenth notes', onsets: Array.from({ length: 16 }, (_, k) => k / 4) },
  dotted: { name: 'Dotted eighth + sixteenth', onsets: [0, 0.75, 1, 1.75, 2, 2.75, 3, 3.75] },
  charleston: { name: 'Charleston', onsets: [0, 1.5, 2, 3.5] },
  tresillo: { name: 'Tresillo 3-3-2', onsets: [0, 1.5, 3] },
  offbeats: { name: 'Off-beat eighths', onsets: [0.5, 1.5, 2.5, 3.5] },
  syncopated: { name: 'Syncopated', onsets: [0, 0.5, 1.5, 2, 2.75, 3.5] },
  anticipation: { name: 'Anticipations', onsets: [0, 1, 1.5, 2.5, 3.5] },
}

export const DEFAULT_IMPROV_RHYTHM = IMPROV_RHYTHMS.eighths

// A note lasts until the next onset or the end of the bar, and an onset past the end of a shorter bar is not played.
export const rhythmLength = (r: ImprovRhythm, k: number, bar = barBeats()) =>
  Math.min(r.onsets[k + 1] ?? bar, bar) - r.onsets[k]
