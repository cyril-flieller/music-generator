import { CHANGE_PATTERNS, chordLengths, chordSpans, type ChangePattern, type ChordSpan } from './comping'
import { EPS, barBeats, type Meter } from './time'

export interface ChordTimeline {
  lengths: number[]
  starts: number[]
  spans: ChordSpan[]
  total: number
  bar: number
}

export const startsOf = (lengths: number[]): number[] =>
  lengths.map((_, i) => lengths.slice(0, i).reduce((a, b) => a + b, 0))

export const isOnBeat = (onset: number): boolean => Math.abs(onset - Math.round(onset)) < EPS

export const isStrongOnset = (onset: number): boolean => isOnBeat(onset) && Math.round(onset) % 2 === 0

export function chordTimeline(count: number, pattern: ChangePattern, bar = 4): ChordTimeline {
  const lengths = chordLengths(count, pattern, bar)
  return {
    lengths,
    starts: startsOf(lengths),
    spans: chordSpans(count, pattern, bar),
    total: lengths.reduce((a, b) => a + b, 0),
    bar,
  }
}

export const timelineOf = (count: number, changes = 'bar', meter?: Meter): ChordTimeline =>
  chordTimeline(count, CHANGE_PATTERNS[changes] ?? CHANGE_PATTERNS.bar, barBeats(meter))
