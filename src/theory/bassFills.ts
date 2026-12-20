import { roleOfPc } from './chords'
import { mod } from './notes'
import { chordPitches, note, scalePitches, scaleStep } from './bassCore'
import type { BarContext, Draft } from './bassCore'
import type { BassStyle } from './bassTypes'
import { pick, type Rng } from './random'

type Cell = [number, number][]

const S = 0.25
const TR = 1 / 3
const BEAT_CELLS: Cell[] = [
  [
    [0, S],
    [S, S],
    [2 * S, S],
    [3 * S, S],
  ],
  [
    [0, 0.5],
    [0.5, S],
    [0.75, S],
  ],
  [
    [0, S],
    [S, S],
    [0.5, 0.5],
  ],
  [
    [0, TR],
    [TR, TR],
    [2 * TR, TR],
  ],
  [
    [0, 0.75],
    [0.75, S],
  ],
  [
    [0, S],
    [S, S],
    [0.5, S],
  ],
  [[0, 0.5]],
]
const HALF_CELLS: Cell[] = [
  [
    [0, S],
    [S, S],
  ],
  [
    [0, 1 / 6],
    [1 / 6, 1 / 6],
    [2 / 6, 1 / 6],
  ],
]

type Contour = 'down' | 'up' | 'arch' | 'valley' | 'leap'

function fillOnsets(rng: Rng, bar: number): { start: number; onsets: [number, number][] } {
  const length = Math.min(pick([0.5, 1, 1, 1, 2, 2, 4], rng), bar)
  const start = bar - length
  if (length === 0.5) return { start, onsets: pick(HALF_CELLS, rng).map(([o, d]) => [start + o, d]) }
  const onsets: [number, number][] = []
  for (let b = start; b < bar; b++) {
    const cell: Cell = length === bar && b === 0 ? [[0, 1]] : pick(BEAT_CELLS, rng)
    for (const [o, d] of cell) onsets.push([b + o, d])
  }
  return { start, onsets }
}

function contourPath(contour: Contour, n: number, pool: number[], target: number, rng: Rng): number[] {
  const t = pool.reduce((best, m, i) => (Math.abs(m - target) < Math.abs(pool[best] - target) ? i : best), 0)
  const step = pick([1, 1, 2], rng)
  const clamp = (i: number) => Math.max(0, Math.min(pool.length - 1, i))
  let idx: number[]
  if (contour === 'down') idx = Array.from({ length: n }, (_, k) => t + 1 + (n - 1 - k) * step)
  else if (contour === 'up') idx = Array.from({ length: n }, (_, k) => t - 1 - (n - 1 - k) * step)
  else if (contour === 'arch') {
    const peak = Math.ceil(n / 2)
    idx = Array.from({ length: n }, (_, k) => (k < peak ? t + 1 + k * step : t + 1 + (n - 1 - k) * step))
  } else if (contour === 'valley') {
    const low = Math.ceil(n / 2)
    idx = Array.from({ length: n }, (_, k) => (k < low ? t - 1 - k * step : t - 1 - (n - 1 - k) * step))
  } else {
    const base = pool[clamp(t + pick([1, -1], rng))]
    return Array.from({ length: n }, (_, k) => ((n - 1 - k) % 2 === 1 ? base + 12 : base))
  }
  return idx.map((i) => pool[clamp(i)])
}

export function endingFill(notes: Draft[], ctx: BarContext, target: number, style: BassStyle): Draft[] {
  const { scale, chord, root, rng, opts, range, lean } = ctx
  const { start, onsets } = fillOnsets(rng, ctx.bar)
  const n = onsets.length
  const lo = Math.max(range.playableLow, target - 12)
  const hi = Math.min(range.high, target + 14)
  const roleFor = (midi: number) => roleOfPc(chord, midi) ?? 'approach'

  let midis: number[]
  let ghosts = new Set<number>()
  if (style === 'funk') {
    const kinds = onsets.map((_, k) => (k === n - 1 ? pick(['R', '8'], rng) : pick(['R', '8', 'G', 'G', '7'], rng)))
    const seventh = mod(scale[(chord.degree + 6) % 7].pc - chord.root.pc, 12)
    const down = lean < 0
    const octave = down && root - 12 >= range.low ? root - 12 : root + 12
    const sev = down && root + seventh - 12 >= range.low ? root + seventh - 12 : root + seventh
    midis = kinds.map((k) => (k === '8' ? octave : k === '7' ? sev : root))
    ghosts = new Set(kinds.flatMap((k, i) => (k === 'G' ? [i] : [])))
  } else if ((style === 'walking' || style === 'two-feel') && n >= 2 && rng() < 0.6) {
    const above = scaleStep(target, 1, scale)
    const below = opts.jazz ? target - 1 : scaleStep(target, -1, scale)
    const lead = chordPitches(chord, lo, hi)
      .map((p) => p.midi)
      .filter((m) => m > above)
      .slice(0, Math.max(0, n - 2))
      .reverse()
    midis = [...Array.from({ length: n - 2 - lead.length }, () => root), ...lead, above, below]
  } else if (['pedal', 'octave', 'root-fifth'].includes(style) && rng() < 0.4) {
    const climb =
      lean > 0
        ? chordPitches(chord, root, root + 12).map((p) => p.midi)
        : chordPitches(chord, Math.max(range.low, root - 12), root)
            .map((p) => p.midi)
            .reverse()
    midis = onsets.map((_, k) => (k < n - climb.length ? root : climb[k - (n - climb.length)]))
  } else {
    const pool =
      style === 'boogie'
        ? Array.from({ length: hi - lo + 1 }, (_, k) => lo + k).filter((m) =>
            [0, 3, 5, 6, 7, 10].includes(mod(m - chord.root.pc, 12)),
          )
        : style === 'arpeggio' || style === 'smooth'
          ? chordPitches(chord, lo, hi).map((p) => p.midi)
          : scalePitches(scale, chord, lo, hi).map((p) => p.midi)
    const contour = pick<Contour>(['down', 'down', 'up', 'arch', 'valley', 'leap'], rng)
    midis = contourPath(contour, n, pool, target, rng)
    if (rng() < 0.3 && midis.every((m) => m + 12 <= range.high)) midis = midis.map((m) => m + 12)
  }

  const fill = onsets.map(([beat, beats], k) => {
    const midi = midis[k] > range.high ? midis[k] - 12 : midis[k] < range.playableLow ? midis[k] + 12 : midis[k]
    const ghost = ghosts.has(k)
    return note({ midi, role: ghost ? 'ghost' : roleFor(midi) }, beat, beats, ghost ? 0.3 : k === 0 ? 0.95 : 0.85)
  })
  if (style === 'anticipation') {
    const last = fill[fill.length - 1]
    fill[fill.length - 1] = { ...last, midi: target, role: 'R', hold: last.beats + 1.5 }
  }
  const kept =
    start === 0
      ? []
      : notes.filter((n2) => n2.beat < start).map((n2) => ({ ...n2, beats: Math.min(n2.beats, start - n2.beat) }))
  if (start === 0 && notes[0]) fill[0] = { ...fill[0], midi: notes[0].midi, role: notes[0].role }
  return [...kept, ...fill]
}
