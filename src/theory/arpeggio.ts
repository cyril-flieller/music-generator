import type { Chord } from './chords'
import { mod } from './notes'

export type ArpKind = 'line' | 'inversions' | 'pattern' | 'random'

export interface ArpPattern {
  name: string
  group: string
  kind: ArpKind
  steps?: (n: number) => number[]
}

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, k) => from + k)

// Overlapping groups climbing (size 3: 1 3 5, 3 5 8, 5 8 10...) or falling from the top.
const groups = (size: number, count: number, down = false) =>
  Array.from({ length: count }, (_, g) => {
    const top = count + size - 2 - g
    return down ? range(top - size + 1, top).reverse() : range(g, g + size - 1)
  }).flat()

// Outside in: lowest, highest, second lowest, second highest...
const converge = (lo: number, hi: number) => {
  const out: number[] = []
  for (let a = lo, b = hi; a <= b; a++, b--) out.push(...(a === b ? [a] : [a, b]))
  return out
}

// A fixed pseudo-random walk over the chord tones, so the same chord always gets the same line.
const wander = (n: number) => {
  const out = [0]
  let seed = 7 + n
  for (let k = 1; k < 16; k++) {
    seed = (seed * 1103515245 + 12345) % 2147483648
    const move = [-2, -1, 1, 2][seed % 4]
    out.push(Math.max(0, Math.min(2 * n, out[k - 1] + move)))
  }
  return out
}

const p = (group: string, name: string, steps: (n: number) => number[]): ArpPattern => ({
  name,
  group,
  kind: 'pattern',
  steps,
})

// Steps index the chord tones stacked upward: 0 root, then each chord tone, n is the root an octave up.
export const ARP_PATTERNS: Record<string, ArpPattern> = {
  line: { name: 'Scale line', group: 'Lines', kind: 'line' },
  inversions: { name: 'Through the inversions', group: 'Lines', kind: 'inversions' },
  random: { name: 'Random', group: 'Lines', kind: 'random' },

  up: p('Straight', 'Arpeggio up', (n) => range(0, n)),
  down: p('Straight', 'Arpeggio down', (n) => range(0, n).reverse()),
  upDown: p('Straight', 'Up and down', (n) => [...range(0, n), ...range(1, n - 1).reverse()]),
  downUp: p('Straight', 'Down and up', (n) => [...range(0, n).reverse(), ...range(1, n - 1)]),
  twoOctaves: p('Straight', 'Two octaves', (n) => [...range(0, 2 * n), ...range(1, 2 * n - 1).reverse()]),
  sweepDown: p('Straight', 'Two octaves down', (n) => range(0, 2 * n).reverse()),

  alberti: p('Broken', 'Alberti', () => [0, 2, 1, 2]),
  broken: p('Broken', 'Broken (1 5 3 8)', (n) => [0, 2, 1, n]),
  thirds: p('Broken', 'Broken thirds up', (n) => range(0, n - 1).flatMap((k) => [k, k + 2])),
  thirdsDown: p('Broken', 'Broken thirds down', (n) => range(0, n - 1).flatMap((k) => [n + 1 - k, n - 1 - k])),
  waltz: p('Broken', 'Waltz (1 5 8 5 3 5)', (n) => [0, 2, n, 2, 1, 2]),
  travis: p('Broken', 'Travis picking', (n) => [0, n, 1, n + 1, 0, n + 2, 1, n]),
  pinch: p('Broken', 'Pinch (1+8, 3, 5, 3)', (n) => [0, n, 1, 2, 1, n]),

  pedal: p('Pedals', 'Root pedal', () => [0, 1, 0, 2]),
  pedalClimb: p('Pedals', 'Root pedal climbing', (n) => range(1, n + 1).flatMap((k) => [0, k])),
  topPedal: p('Pedals', 'Top pedal', (n) => range(0, n - 1).flatMap((k) => [n, k])),
  repeated: p('Pedals', 'Repeated pairs', () => [0, 0, 2, 2, 1, 1, 2, 2]),
  pendulum: p('Pedals', 'Pendulum', (n) => [0, 1, 0, 2, 0, n, 0, 2]),

  groups3: p('Sequences', 'Groups of 3 up', (n) => groups(3, n + 1)),
  groups3Down: p('Sequences', 'Groups of 3 down', (n) => groups(3, n + 1, true)),
  groups4: p('Sequences', 'Groups of 4 up', (n) => groups(4, n + 1)),
  groups4Down: p('Sequences', 'Groups of 4 down', (n) => groups(4, n + 1, true)),
  converge: p('Sequences', 'Outside in', (n) => converge(0, n)),
  diverge: p('Sequences', 'Inside out', (n) => converge(0, n).reverse()),
  wander: p('Sequences', 'Wandering', wander),

  rootFifth: p('Wide', 'Root-fifth roll', (n) => [0, 2, n, 2]),
  open: p('Wide', 'Open (1 5 10)', (n) => [0, 2, n + 1, 2]),
  spread: p('Wide', 'Spread (1 5 10 12)', (n) => [0, 2, n + 1, n + 2, n + 1, 2]),
  octaves: p('Wide', 'Octave jumps', (n) => range(0, n - 1).flatMap((k) => [k, k + n])),
  rolling: p('Wide', 'Rolling (1 5 8 10)', (n) => [0, 2, n, n + 1]),
  rollingDown: p('Wide', 'Rolling down (10 8 5 1)', (n) => [n + 1, n, 2, 0]),
  dropOctave: p('Wide', 'Octave drop', (n) => [n, 0, 1, 2]),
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

const PATTERN_IDS = () => Object.keys(ARP_PATTERNS).filter((id) => ARP_PATTERNS[id].kind === 'pattern')

// A different arpeggio from the last one.
export function randomPattern(previous: string | null, rng: () => number = Math.random): string {
  const ids = PATTERN_IDS().filter((id) => id !== previous)
  return ids[Math.floor(rng() * ids.length)]
}
