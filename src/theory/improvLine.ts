import { mod } from './notes'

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
): LineStep | null {
  if (pool.length === 0) return null
  if (!prev) {
    const root = pool.find((n) => mod(n.midi, 12) === rootPc) ?? pool[0]
    return { note: root, dir: 1 }
  }
  const at = nearestIndex(pool, prev.midi)
  if (step % 4 === 0) {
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
