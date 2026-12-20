import { EPS, barBeats } from '../../theory/time'
import { isOnBeat } from '../../theory/timeline'

// One column per chord, as wide as the chord lasts. The chords strip and the bass strip share it,
// so a bass segment sits exactly under its chord.
export const chordColumns = (lengths: number[], count: number, bar = barBeats()) =>
  Array.from({ length: count }, (_, i) => `minmax(0, ${lengths[i] ?? bar}fr)`).join(' ')

export interface Box {
  start: number
  end: number
}

// The bars of one chord: the chord is cut at every bar line, so each box is one bar or the part of a bar it covers.
export function boxesOf(start: number, end: number, bar = barBeats()): Box[] {
  const cuts = [start]
  for (let b = Math.floor(start / bar + EPS) * bar + bar; b < end - EPS; b += bar) cuts.push(b)
  cuts.push(end)
  return cuts.slice(0, -1).map((s, i) => ({ start: s, end: cuts[i + 1] }))
}

// Most chords on one row. A longer progression wraps into rows, each cut on a bar line.
export const MAX_ROW = 8

// The chords of one row, from the first to the one before `to`, and its columns.
export interface Row {
  from: number
  to: number
  columns: string
}

// Wraps the chords into the fewest rows of at most `max`, each cut on a bar line and as even as the bars allow. Every
// strip uses the same rows, so a bar stays under the same bar in the others. A row shorter than the longest is padded
// with an empty column, so a bar is as wide on every row.
export function rowsOf(lengths: number[], count: number, bar = barBeats(), max = MAX_ROW): Row[] {
  const beats = Array.from({ length: count }, (_, i) => lengths[i] ?? bar)
  const starts = beats.map((_, i) => beats.slice(0, i).reduce((a, b) => a + b, 0))
  const cuts: [number, number][] = []
  for (let from = 0; from < count;) {
    const left = count - from
    const rows = Math.ceil(left / max)
    let to = count
    if (rows > 1) {
      const goal = from + Math.ceil(left / rows)
      const spots = Array.from({ length: max }, (_, k) => from + 1 + k).filter(
        (i) => i < count && isOnBeat(starts[i] / bar),
      )
      to = spots.length ? spots.reduce((a, b) => (Math.abs(b - goal) <= Math.abs(a - goal) ? b : a)) : from + max
    }
    cuts.push([from, to])
    from = to
  }
  const span = (from: number, to: number) => beats.slice(from, to).reduce((a, b) => a + b, 0)
  const widest = Math.max(0, ...cuts.map(([from, to]) => span(from, to)))
  return cuts.map(([from, to]) => {
    const pad = widest - span(from, to)
    const tracks = beats.slice(from, to).map((b) => `minmax(0, ${b}fr)`)
    return { from, to, columns: (pad > EPS ? [...tracks, `minmax(0, ${pad}fr)`] : tracks).join(' ') }
  })
}

// On a phone, rows this long leave a chord too little room for its degree.
export const DENSE_ROW = 6

export const isDense = (rows: Row[]) => rows.some((r) => r.to - r.from > DENSE_ROW)
