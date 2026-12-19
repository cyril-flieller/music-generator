import type { Chord } from './chords'
import { mod } from './notes'

export type ArpKind = 'line' | 'inversions' | 'pattern'

export interface ArpPattern {
  name: string
  kind: ArpKind
  steps?: (n: number) => number[]
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k)

// Steps index the chord tones stacked upward: 0 root, then each chord tone, n is the root an octave up.
export const ARP_PATTERNS: Record<string, ArpPattern> = {
  line: { name: 'Scale line', kind: 'line' },
  inversions: { name: 'Through the inversions', kind: 'inversions' },
  up: { name: 'Arpeggio up', kind: 'pattern', steps: (n) => range(0, n) },
  down: { name: 'Arpeggio down', kind: 'pattern', steps: (n) => range(0, n).reverse() },
  upDown: { name: 'Up and down', kind: 'pattern', steps: (n) => [...range(0, n), ...range(1, n - 1).reverse()] },
  alberti: { name: 'Alberti', kind: 'pattern', steps: () => [0, 2, 1, 2] },
  broken: { name: 'Broken (1 5 3 8)', kind: 'pattern', steps: (n) => [0, 2, 1, n] },
  rootFifth: { name: 'Root-fifth roll', kind: 'pattern', steps: (n) => [0, 2, n, 2] },
  open: { name: 'Open (1 5 10)', kind: 'pattern', steps: (n) => [0, 2, n + 1, 2] },
  pedal: { name: 'Root pedal', kind: 'pattern', steps: () => [0, 1, 0, 2] },
  twoOctaves: {
    name: 'Two octaves',
    kind: 'pattern',
    steps: (n) => [...range(0, 2 * n), ...range(1, 2 * n - 1).reverse()],
  },
}

export const chordStack = (chord: Chord) => [...new Set(chord.intervals.map((i) => mod(i, 12)))].sort((a, b) => a - b)

export const stackInterval = (chord: Chord, step: number) => {
  const stack = chordStack(chord)
  return stack[mod(step, stack.length)] + 12 * Math.floor(step / stack.length)
}

export const patternSteps = (chord: Chord, pattern: ArpPattern) => pattern.steps?.(chordStack(chord).length) ?? []

const rootNear = (pc: number, target: number, low: number, high: number) => {
  let best = low + mod(pc - low, 12)
  for (let m = best; m <= high; m += 12) if (Math.abs(m - target) < Math.abs(best - target)) best = m
  return best
}

// Picks a root register per chord, moving as little as possible from one chord to the next.
export function voiceLedRoots(chords: Chord[], low: number, high: number, start = (low + high) / 2): number[] {
  const roots: number[] = []
  let prev = start
  for (const c of chords) {
    const r = rootNear(c.root.pc, prev, low, high)
    roots.push(r)
    prev = r
  }
  return roots
}

// Roots low enough for the whole pattern to stay under `top`, but never under `bottom`.
export function patternRoots(chords: Chord[], pattern: ArpPattern, bottom: number, top: number): number[] {
  const span = Math.max(0, ...chords.flatMap((c) => patternSteps(c, pattern).map((s) => stackInterval(c, s))))
  const high = Math.max(top - span, bottom + 11)
  return voiceLedRoots(chords, Math.max(high - 11, bottom), high)
}

export function arpMidi(chord: Chord, root: number, pattern: ArpPattern, step: number): number | null {
  const steps = patternSteps(chord, pattern)
  if (steps.length === 0) return null
  return root + stackInterval(chord, steps[step % steps.length])
}

// Same pattern, but only on chord tones already in a box, folding octaves back inside it.
export function arpInBox<T extends { midi: number }>(boxTones: T[], chord: Chord, pattern: ArpPattern, step: number) {
  const steps = patternSteps(chord, pattern)
  const n = chordStack(chord).length
  if (steps.length === 0 || boxTones.length === 0) return null
  const base = Math.max(
    0,
    boxTones.findIndex((t) => mod(t.midi, 12) === chord.root.pc),
  )
  let i = base + steps[step % steps.length]
  while (i >= boxTones.length && i - n >= 0) i -= n
  while (i < 0) i += n
  return boxTones[Math.min(i, boxTones.length - 1)]
}
