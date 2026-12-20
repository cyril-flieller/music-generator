// Rhythm notation for one chord: quantised onsets, written lengths, rests, and values split on the
// beat structure of the bar (in 4/4 no value hides the middle of the bar, short values stay inside their beat).

import { EPS, barBeats } from './time'

export interface NoteValue {
  beats: number
  flags: number
  hollow: boolean
  stem: boolean
  dotted: boolean
  triplet: boolean
}

const v = (beats: number, flags: number, extra: Partial<NoteValue> = {}): NoteValue => ({
  beats,
  flags,
  hollow: false,
  stem: true,
  dotted: false,
  triplet: false,
  ...extra,
})

const NOTE_VALUES: NoteValue[] = [
  v(4, 0, { hollow: true, stem: false }),
  v(3, 0, { hollow: true, dotted: true }),
  v(2, 0, { hollow: true }),
  v(1.5, 0, { dotted: true }),
  v(1, 0),
  v(0.75, 1, { dotted: true }),
  v(2 / 3, 0, { triplet: true }),
  v(0.5, 1),
  v(1 / 3, 1, { triplet: true }),
  v(0.25, 2),
]

export interface RhythmSymbol {
  beat: number
  value: NoteValue
  rest: boolean
  tie: boolean
}

export interface RhythmInput {
  beat: number
  beats: number
}

const near = (a: number, b: number) => Math.abs(a - b) < EPS
const frac = (x: number) => x - Math.floor(x + EPS)
const onGrid = (x: number, step: number) => near(x / step, Math.round(x / step))

// In a compound bar (6/8) the felt beat is longer than a quarter: a value either is a whole number of them starting on
// one, or stays inside one.
function fitsPulse(value: NoteValue, at: number, pulse: number): boolean {
  const ratio = value.beats / pulse
  if (ratio >= 1 - EPS) return near(ratio, Math.round(ratio)) && onGrid(at, pulse)
  const from = Math.floor(at / pulse + EPS) * pulse
  if (at + value.beats > from + pulse + EPS) return false
  return onGrid(at, value.dotted || value.beats >= 0.5 ? 0.5 : value.beats)
}

// A value may start at `at` (position inside its measure) when it respects the beat structure.
function fits(value: NoteValue, at: number, rest: boolean, bar: number, pulse: number): boolean {
  const end = at + value.beats
  if (end > bar + EPS) return false
  if (value.triplet) return Math.floor(at + EPS) === Math.floor(end - EPS)
  if (pulse !== 1) return fitsPulse(value, at, pulse)
  if (rest) {
    if (value.dotted) return false
    if (value.beats === 4) return near(at, 0)
    return onGrid(at, value.beats)
  }
  const crossesMiddle = bar === 4 && at < 2 - EPS && end > 2 + EPS
  if (value.beats === 4) return near(at, 0)
  if (value.beats === 3) return near(at, 0) || near(at, 1)
  if (value.beats === 2) return bar === 4 ? onGrid(at, 1) : near(at, 0)
  if (value.beats >= 1) {
    if (bar !== 4 && value.beats > 1 && !near(at, 0)) return false
    if (crossesMiddle && !(near(at, 1) && value.beats === 2)) return false
    return onGrid(at, 1) || (onGrid(at, 0.5) && !crossesMiddle)
  }
  return Math.floor(at + EPS) === Math.floor(end - EPS) && (value.dotted ? onGrid(at, 1) : onGrid(at, value.beats))
}

function split(
  start: number,
  length: number,
  rest: boolean,
  triplets: boolean,
  offset: number,
  bar: number,
  pulse: number,
): RhythmSymbol[] {
  const out: RhythmSymbol[] = []
  let at = start
  let left = length
  while (left > EPS) {
    const abs = at + offset
    const pos = abs - Math.floor(abs / bar + EPS) * bar
    const candidates = triplets
      ? NOTE_VALUES.filter((n) => n.triplet || n.beats >= 1)
      : NOTE_VALUES.filter((n) => !n.triplet)
    const value =
      candidates.find((n) => n.beats <= left + EPS && fits(n, pos, rest, bar, pulse)) ??
      NOTE_VALUES.filter((n) => n.beats <= left + EPS).at(-1) ??
      NOTE_VALUES.at(-1)!
    out.push({ beat: at, value, rest, tie: false })
    at += value.beats
    left -= value.beats
  }
  if (!rest) out.slice(0, -1).forEach((s) => (s.tie = true))
  return out
}

// `offset` is where the chord starts in the progression, so bar lines fall every `bar` beats from the top.
export function notate(events: RhythmInput[], length: number, offset = 0, bar = barBeats(), pulse = 1): RhythmSymbol[] {
  const triplets = events.some((e) => !onGrid(e.beat, 0.25) && onGrid(e.beat * 3, 1))
  const step = triplets ? 1 / 3 : 0.25
  const quantise = (x: number) => (triplets && onGrid(x, 0.5) ? x : Math.round(x / step) * step)
  const byOnset = new Map<number, number>()
  for (const e of events) {
    const at = quantise(e.beat)
    if (at >= length - EPS) continue
    const key = Math.round(at * 1e6) / 1e6
    byOnset.set(key, Math.max(byOnset.get(key) ?? 0, e.beats))
  }
  const onsets = [...byOnset.keys()].sort((a, b) => a - b)
  const out: RhythmSymbol[] = []
  let cursor = 0
  onsets.forEach((at, k) => {
    if (at > cursor + EPS) out.push(...split(cursor, at - cursor, true, triplets, offset, bar, pulse))
    const gap = (onsets[k + 1] ?? length) - at
    const sounding = byOnset.get(at)!
    const shortest = Math.min(gap, triplets ? 1 / 3 : 0.5)
    const written = sounding >= gap * 0.75 ? gap : Math.min(gap, Math.max(shortest, quantise(sounding)))
    out.push(...split(at, written, false, triplets, offset, bar, pulse))
    cursor = at + written
  })
  if (length > cursor + EPS) out.push(...split(cursor, length - cursor, true, triplets, offset, bar, pulse))
  return out
}

// Consecutive notes with flags inside the same felt beat are beamed together.
export function beamGroups(symbols: RhythmSymbol[], pulse = 1): number[][] {
  const groups: number[][] = []
  let current: number[] = []
  const flush = () => {
    if (current.length > 1) groups.push(current)
    current = []
  }
  symbols.forEach((s, i) => {
    const beamable = !s.rest && s.value.flags > 0
    const prev = current.length > 0 ? symbols[current[current.length - 1]] : null
    if (!beamable) return flush()
    if (prev && Math.floor(prev.beat / pulse + EPS) !== Math.floor(s.beat / pulse + EPS)) flush()
    current.push(i)
  })
  flush()
  return groups
}

export const isTripletStart = (s: RhythmSymbol) => s.value.triplet && near(frac(s.beat), 0)
