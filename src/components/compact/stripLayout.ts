import type { HeardNote } from '../../hooks/usePlayback'
import { EPS, barBeats } from '../../theory/time'
import { boxesOf, type Box } from './columns'
import { SEAM, emptyLanes, stepper, type LaneNote, type LaneState, type Measure, type Placed } from './noteLanes'

// What the strip shows is the notes of the pass being played: a note of another pass replaces them all.
export const showNote = (shown: HeardNote[], note: HeardNote): HeardNote[] => [
  ...shown.filter((n) => n.loop === note.loop),
  note,
]

// A chord's column, in beats, and the bars it is cut into.
export interface Span {
  start: number
  length: number
  bars: Box[]
}

export const spansOf = (lengths: number[], bar = barBeats()): Span[] => {
  let start = 0
  return lengths.map((length) => {
    const span = { start, length, bars: boxesOf(start, start + length, bar) }
    start += length
    return span
  })
}

export const spanOf = (spans: { start: number }[], beat: number) =>
  Math.max(
    0,
    spans.findLastIndex((s) => s.start <= beat + EPS),
  )

// Where a chord column sits in the strip, in px.
export interface Column {
  left: number
  width: number
}

// Every note as the layout wants it: its onset, the room it has up to the next note, cut at the end of its bar, and the
// right edge of that bar.
export function laneNotes(notes: HeardNote[], spans: Span[], columns: Column[], labels: string[]): LaneNote[] {
  if (columns.length !== spans.length) return []
  return notes.map((note, k) => {
    const span = spans[spanOf(spans, note.beat)]
    const { left, width } = columns[spanOf(spans, note.beat)]
    const perBeat = width / span.length
    const bar = span.bars.findLast((b) => b.start <= note.beat + EPS) ?? span.bars[0]
    return {
      x: left + (note.beat - span.start) * perBeat,
      dur: Math.max(0, Math.min(note.room ?? note.beats, bar.end - note.beat)) * perBeat - SEAM,
      label: labels[k],
      limit: left + (bar.end - span.start) * perBeat - SEAM,
    }
  })
}

// The placed chips and what the rows remember of them, kept from one render to the next.
export interface StripLayout {
  notes: LaneNote[]
  state: LaneState
  placed: Placed[]
}

const same = (a: LaneNote, b: LaneNote) => a.x === b.x && a.dur === b.dur && a.label === b.label && a.limit === b.limit

// Lays out only the notes that came since the last call. The chips already placed are kept as they are, so a new note,
// however long, cannot move or resize an earlier one. They are placed again from the start only when something they
// were placed from changed: the width of the strip, the chords, or the pass.
export function extendLayout(previous: StripLayout | null, notes: LaneNote[], measure: Measure): StripLayout {
  const intact = previous && previous.notes.length <= notes.length && previous.notes.every((n, k) => same(n, notes[k]))
  if (intact && previous.notes.length === notes.length) return previous
  const kept = intact ? previous : { notes: [], state: emptyLanes(), placed: [] }
  const step = stepper(measure)
  let state = kept.state
  const placed = [...kept.placed]
  for (const note of notes.slice(kept.notes.length)) {
    const next = step(state, note)
    state = next.state
    placed.push(next.placed)
  }
  return { notes, state, placed }
}
