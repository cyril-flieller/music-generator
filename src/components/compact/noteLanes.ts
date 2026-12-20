// How many rows of labels fit in the strip.
export const LANE_COUNT = 3
// A note with at least this much room (px) gets a full height chip with a big name. With less, down to the width of a lone
// letter, it is still full height, with a smaller name. Only below that does it become a label on one of the rows.
export const WIDE_MIN = 24

// From a roomy label down to a lone letter.
export const LEVELS = [
  { font: 9, pad: 3, letterOnly: false },
  { font: 8, pad: 1.5, letterOnly: false },
  { font: 8, pad: 1.5, letterOnly: true },
] as const

const DOT = 7

// Clear space between a chip and the next one, and between a chip and the edge of its bar, in px.
export const SEAM = 1

export interface LaneNote {
  // Onset, in px from the left of the strip.
  x: number
  // The room the note has, in px: from its onset to the next note, or to the end of its bar when none follows.
  dur: number
  label: string
  // Right edge, in px, of the bar box the note starts in. The chip never goes past it.
  limit: number
}

export interface Placed {
  kind: 'wide' | 'tall' | 'lane'
  lane: number
  // Index in LEVELS, or LEVELS.length when the label had to be dropped.
  level: number
  // Width of the chip: the room it has, or the label when it is longer, never more than the room left in the bar.
  width: number
}

export type Measure = (text: string, font: number) => number

// The sharp or flat is drawn at this share of the letter's size.
export const ACC_SCALE = 0.75

const labelOf = (label: string, letterOnly: boolean) => (letterOnly ? label.slice(0, 1) : label)

// A name is a letter followed by its accidentals, the accidentals set smaller.
const textWidth = (label: string, font: number, measure: Measure) =>
  measure(label.slice(0, 1), font) + (label.length > 1 ? measure(label.slice(1), font * ACC_SCALE) : 0)

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G']
const ACCIDENTALS = ['', '♯', '♭']

// Every chip of a level is as wide as the widest name of that level, so an altered note never takes more room than
// a natural one.
function slots(measure: Measure): number[] {
  return LEVELS.map((spec) => {
    const names = LETTERS.flatMap((l) => (spec.letterOnly ? [l] : ACCIDENTALS.map((a) => l + a)))
    return Math.max(...names.map((n) => textWidth(n, spec.font, measure))) + spec.pad * 2
  })
}

// The label size a note starts with: the largest whose name fits in the width the rows give it, which is the time the
// three rows take to come back to it. Only that note and the ones before it matter, so a chip never changes once drawn.
const startLevel = (dur: number, slot: number[]) => {
  const level = slot.findIndex((w) => w <= LANE_COUNT * (dur + SEAM))
  return level === -1 ? slot.length - 1 : level
}

// What the rows remember of the notes already placed: where each one is free again, and which one the last note took.
export interface LaneState {
  ends: number[]
  previous: number
}

export const emptyLanes = (): LaneState => ({
  ends: Array.from({ length: LANE_COUNT }, () => -Infinity),
  previous: LANE_COUNT - 1,
})

const crowdedOf = (order: number[], ends: number[]) => order.reduce((a, b) => (ends[b] < ends[a] ? b : a))

// Places one note from the state the notes before it left, and gives the state the next note starts from. A note never
// sees a later one: the layout only ever grows at its end, and a chip is never moved, resized or relabelled once placed.
export function stepper(measure: Measure) {
  const slot = slots(measure)
  return (state: LaneState, note: LaneNote): { placed: Placed; state: LaneState } => {
    const ends = [...state.ends]
    const room = Math.max(1, note.limit - note.x)
    const done = (placed: Placed, previous: number) => ({ placed, state: { ends, previous } })
    if (note.x >= Math.max(...ends)) {
      const width = Math.min(note.dur, room)
      const level = slot.findIndex((w) => w <= width + 0.01)
      if (width >= WIDE_MIN || level !== -1) {
        ends.fill(note.x + width)
        const kind = width >= WIDE_MIN ? 'wide' : 'tall'
        return done({ kind, lane: 0, level: kind === 'wide' ? 0 : level, width }, state.previous)
      }
    }
    const order = Array.from({ length: LANE_COUNT }, (_, k) => (state.previous + 1 + k) % LANE_COUNT)
    for (let level = startLevel(note.dur, slot); level <= LEVELS.length; level++) {
      const spec = LEVELS[level]
      const need = spec
        ? Math.max(slot[level], textWidth(labelOf(note.label, spec.letterOnly), spec.font, measure) + spec.pad * 2)
        : Math.min(DOT, room)
      if (need > room + 0.01) continue
      const width = Math.min(Math.max(note.dur, need), room)
      const lane = order.find((l) => note.x >= ends[l])
      if (lane !== undefined) {
        ends[lane] = note.x + width
        return done({ kind: 'lane', lane, level, width }, lane)
      }
      if (!spec) {
        const crowded = crowdedOf(order, ends)
        ends[crowded] = Math.max(ends[crowded], note.x + width)
        return done({ kind: 'lane', lane: crowded, level, width }, crowded)
      }
    }
    const crowded = crowdedOf(order, ends)
    const width = Math.min(DOT, room)
    ends[crowded] = Math.max(ends[crowded], note.x + width)
    return done({ kind: 'lane', lane: crowded, level: LEVELS.length, width }, crowded)
  }
}

// Puts every note on the first row where its label does not run into the previous notes of that row, and keeps
// every chip inside its own bar. Notes come in time order: its label gets smaller, then a lone letter, then is dropped,
// when the rows before it are too busy. The first k results do not depend on the notes after k.
export function layoutNotes(notes: LaneNote[], measure: Measure): Placed[] {
  const step = stepper(measure)
  let state = emptyLanes()
  return notes.map((note) => {
    const next = step(state, note)
    state = next.state
    return next.placed
  })
}
