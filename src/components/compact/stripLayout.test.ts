import { describe, expect, it } from 'vitest'
import type { HeardNote } from '../../hooks/usePlayback'
import { IMPROV_RHYTHMS, rhythmLength } from '../../theory/improvLine'
import { scaleOf } from '../../test/helpers'
import { bassLine } from '../../theory/bass'
import { RHYTHMS } from '../../theory/bassRhythms'
import { buildChord } from '../../theory/chords'
import { fitToLength } from '../../theory/comping'
import { seededRng } from '../../theory/random'
import { extendLayout, laneNotes, showNote, spanOf, spansOf, type Column, type StripLayout } from './stripLayout'
import { layoutNotes } from './noteLanes'

const measure = (text: string, font: number) => text.length * font * 0.7

// The notes the scheduler signals for a rhythm played over every bar of a progression, one pass after the other.
function pass(rhythm: string, bars: number, loop: number): HeardNote[] {
  const r = IMPROV_RHYTHMS[rhythm]
  return Array.from({ length: bars }, (_, bar) =>
    r.onsets.map((onset, k) => ({ midi: 60 + k, loop, beat: bar * 4 + onset, beats: rhythmLength(r, k) })),
  ).flat()
}

// Four chords of one bar each, 100px a beat.
const lengths = [4, 4, 4, 4]
const spans = spansOf(lengths)
const columnsOf = (width: number): Column[] => lengths.map((_, i) => ({ left: i * (width + 20), width }))
const columns = columnsOf(400)
const labelsOf = (notes: HeardNote[]) => notes.map((_, k) => (k % 2 ? 'F♯' : 'C'))

describe('showNote', () => {
  it('piles up the notes of one pass', () => {
    const [a, b, c] = pass('quarters', 1, 7)
    expect(showNote(showNote(showNote([], a), b), c)).toEqual([a, b, c])
  })

  it('clears the strip when a note of the next pass arrives, and keeps that note', () => {
    const old = pass('eighths', 2, 7)
    const first = pass('eighths', 1, 8)[0]
    expect(showNote(old, first)).toEqual([first])
  })
})

describe('laneNotes', () => {
  it('puts the first note of every bar and of the loop on the edge of its column', () => {
    const notes = pass('tresillo', 4, 1)
    const placed = laneNotes(notes, spans, columns, labelsOf(notes))
    ;[0, 3, 6, 9].forEach((k, bar) => expect(placed[k].x).toBe(columns[bar].left))
  })

  it('finds the column of a note from its beat, including the first note of each chord', () => {
    expect([0, 3.99, 4, 8, 12, 15.5].map((b) => spanOf(spans, b))).toEqual([0, 0, 1, 2, 3, 3])
  })

  it('cuts a note at the end of its bar', () => {
    const odd = spansOf([6, 2])
    const odds: Column[] = [
      { left: 0, width: 600 },
      { left: 620, width: 200 },
    ]
    const [crossing] = laneNotes([{ midi: 60, loop: 0, beat: 3, beats: 2 }], odd, odds, ['C'])
    expect(crossing.dur).toBe(100 - 1)
    expect(crossing.limit).toBe(400 - 1)
  })

  it('draws a note over its rhythm slot whatever follows it, so uneven rhythms keep their lengths', () => {
    const notes = pass('tresillo', 1, 1)
    expect(laneNotes(notes, spans, columns, ['C', 'C', 'C']).map((n) => n.dur)).toEqual([149, 149, 99])
  })

  it('gives a note the room up to the next one, not its own length, and cuts it at its bar', () => {
    const short: HeardNote = { midi: 60, loop: 0, beat: 1, beats: 0.25, room: 2 }
    expect(laneNotes([short], spans, columns, ['C'])[0].dur).toBe(199)
    expect(laneNotes([{ ...short, beat: 3.5, room: 2 }], spans, columns, ['C'])[0].dur).toBe(49)
  })

  it('returns nothing before the columns are measured', () => {
    expect(laneNotes(pass('eighths', 1, 1), spans, [], ['C'])).toEqual([])
  })
})

describe.each(['tresillo', 'eighths', 'sixteenths'].flatMap((r) => [400, 80].map((w) => [r, w] as const)))(
  'the strip over %s in columns of %spx',
  (rhythm, width) => {
    const notes = pass(rhythm, 4, 1)
    const layout = (shown: HeardNote[]) =>
      layoutNotes(laneNotes(shown, spans, columnsOf(width), labelsOf(shown)), measure)
    const final = layout(notes)

    it('draws a chip at the width it keeps once the next note has come', () => {
      notes.forEach((_, k) => {
        const seen = layout(notes.slice(0, k + 1))[k]
        expect(seen.width).toBe(final[k].width)
        expect(seen.kind).toBe(final[k].kind)
      })
    })

    it('shows the first note of every bar like the other notes of the same length', () => {
      const shape = (k: number) => `${final[k].kind}:${final[k].width}`
      const firsts = notes.flatMap((n, k) => (n.beat % 4 === 0 ? [k] : []))
      expect(firsts).toHaveLength(4)
      expect(new Set(firsts.map(shape)).size).toBe(1)
      firsts.forEach((k) => {
        if (notes[k + 1].beats === notes[k].beats) expect(shape(k + 1)).toBe(shape(k))
      })
      expect(final).toHaveLength(notes.length)
    })

    it('shows the whole pass, and only that pass, once the next one starts', () => {
      const next = pass(rhythm, 4, 2)
      const shown = next.reduce(showNote, notes)
      expect(shown).toEqual(next)
    })
  },
)

// A strip is only ever appended to: what a chip looked like when it was drawn is what it keeps looking like.
describe('an append-only layout', () => {
  const same = (a: unknown, b: unknown) => expect(JSON.stringify(a)).toBe(JSON.stringify(b))

  // What the scheduler signals for a bass line, in time order.
  function bassNotes(style: 'funk' | 'walking' | 'anticipation', seed: number): HeardNote[] {
    const scale = scaleOf('C', 'major-0')
    const chords = [0, 3, 4, 0].map((d) => buildChord(scale, d))
    const line = bassLine(chords, style, scale, (bar) => seededRng(seed * 31 + bar + 1), RHYTHMS.quarters, {
      jazz: true,
      fill: true,
    })
    const out: HeardNote[] = []
    line.forEach((bar, i) =>
      fitToLength(bar, 4).forEach((n) =>
        out.push({
          midi: n.midi,
          loop: 1,
          beat: i * 4 + n.beat,
          beats: n.hold ?? n.beats,
          articulation: n.role === 'ghost' || n.role === 'approach' ? n.role : undefined,
        }),
      ),
    )
    return out
  }

  // Short notes, ghosts, long notes and the odd note out of order, at random.
  function randomNotes(seed: number, count: number): HeardNote[] {
    const rng = seededRng(seed)
    let beat = 0
    return Array.from({ length: count }, () => {
      const beats = [0.25, 0.25, 0.5, 0.5, 1, 1.5, 2, 3, 4][Math.floor(rng() * 9)]
      const note: HeardNote = { midi: 36 + Math.floor(rng() * 12), loop: 1, beat: Math.min(15.75, beat), beats }
      if (rng() < 0.2) note.articulation = rng() < 0.5 ? 'ghost' : 'approach'
      beat += rng() < 0.15 ? 0 : [0.25, 0.5, 0.5, 1][Math.floor(rng() * 4)]
      return note
    })
  }

  const names = ['C', 'F♯', 'B♭', 'G', 'E♭', 'A', 'D♯', 'B']
  const sequences: [string, HeardNote[]][] = [
    ...[1, 2, 3, 4, 5].map((seed) => [`funk bass ${seed}`, bassNotes('funk', seed)] as [string, HeardNote[]]),
    ['walking bass', bassNotes('walking', 1)],
    ['anticipation bass', bassNotes('anticipation', 1)],
    ...[11, 12, 13, 14, 15, 16].map((seed) => [`random ${seed}`, randomNotes(seed, 60)] as [string, HeardNote[]]),
  ]
  const measures = [measure, (text: string, font: number) => text.length * font * 0.55 + 1]

  describe.each(sequences)('%s', (_, notes) => {
    it.each([400, 150, 60])('lays out every prefix as the first notes of the whole in columns of %spx', (width) => {
      const labels = notes.map((_, k) => names[k % names.length])
      for (const m of measures) {
        const full = layoutNotes(laneNotes(notes, spans, columnsOf(width), labels), m)
        expect(full).toHaveLength(notes.length)
        for (let k = 1; k < notes.length; k++) {
          const prefix = layoutNotes(laneNotes(notes.slice(0, k), spans, columnsOf(width), labels.slice(0, k)), m)
          same(prefix, full.slice(0, k))
        }
      }
    })

    it('extends the chips already placed without touching them', () => {
      const labels = notes.map((_, k) => names[k % names.length])
      const lane = laneNotes(notes, spans, columnsOf(150), labels)
      let layout: StripLayout | null = null
      lane.forEach((_, k) => {
        const before = layout?.placed ?? []
        layout = extendLayout(layout, lane.slice(0, k + 1), measure)
        before.forEach((placed, i) => expect(layout!.placed[i]).toBe(placed))
      })
      same(layout!.placed, layoutNotes(lane, measure))
    })
  })

  it('places everything again when the width of the strip changes, and only then', () => {
    const notes = pass('eighths', 4, 1)
    const labels = labelsOf(notes)
    const wide = laneNotes(notes, spans, columnsOf(400), labels)
    const first = extendLayout(null, wide, measure)
    const again = extendLayout(first, wide, measure)
    expect(again.placed).toEqual(first.placed)
    expect(again.placed[0]).toBe(first.placed[0])
    const narrow = laneNotes(notes, spans, columnsOf(80), labels)
    same(extendLayout(first, narrow, measure).placed, layoutNotes(narrow, measure))
  })

  it('places everything again when a new pass starts', () => {
    const one = laneNotes(pass('eighths', 4, 1).slice(0, 5), spans, columns, ['C', 'C', 'C', 'C', 'C'])
    const next = laneNotes(pass('quarters', 4, 2).slice(0, 2), spans, columns, ['C', 'C'])
    same(extendLayout(extendLayout(null, one, measure), next, measure).placed, layoutNotes(next, measure))
  })
})
