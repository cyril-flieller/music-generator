import { describe, expect, it } from 'vitest'
import { LANE_COUNT, LEVELS, layoutNotes, type LaneNote } from './noteLanes'

const measure = (text: string, font: number) => text.length * font * 0.7

const run = (gap: number, count: number, dur: number): LaneNote[] =>
  Array.from({ length: count }, (_, k) => ({ x: k * gap, dur, label: 'F♯', limit: Infinity }))

describe('layoutNotes', () => {
  it('gives a long note a full height chip', () => {
    expect(layoutNotes([{ x: 0, dur: 40, label: 'C', limit: 100 }], measure)[0].kind).toBe('wide')
  })

  describe('a note with a free run to the next one', () => {
    const sparse = (dur: number, label = 'F♯') => layoutNotes([{ x: 0, dur, label, limit: 400 }], measure)[0]

    it('takes the whole height as soon as a letter fits, whatever its length, and never sits on a row', () => {
      for (const dur of [9, 12, 16, 23, 24, 60]) {
        const p = sparse(dur)
        expect(p.kind, `${dur}px`).not.toBe('lane')
        expect(p.width).toBe(dur)
      }
    })

    it('has a name of its own size that grows with the room, a letter first', () => {
      expect([9, 14, 20].map((dur) => sparse(dur).level)).toEqual([2, 1, 0])
    })

    it('gives the same shape to every name', () => {
      for (const dur of [9, 14, 20, 30]) expect(sparse(dur, 'C')).toEqual(sparse(dur, 'B♭'))
    })

    it('goes on a row only when the room is under a letter', () => {
      expect(sparse(8).kind).toBe('lane')
    })

    it('keeps the last note of a bar full height up to the edge of the bar', () => {
      const [p] = layoutNotes([{ x: 380, dur: 12, label: 'E', limit: 399 }], measure)
      expect(p.kind).toBe('tall')
      expect(380 + p.width).toBeLessThanOrEqual(399.01)
    })

    it('keeps a spaced line of short notes on the full height, none on the top row', () => {
      const notes = Array.from({ length: 6 }, (_, k) => ({ x: k * 40, dur: 14, label: 'A', limit: Infinity }))
      expect(new Set(layoutNotes(notes, measure).map((p) => p.kind))).toEqual(new Set(['tall']))
    })

    it('still stacks a dense passage on rows', () => {
      expect(layoutNotes(run(5, 12, 4), measure).every((p) => p.kind === 'lane')).toBe(true)
    })
  })

  it('keeps every label clear of the previous ones in its row', () => {
    const notes = run(6, 24, 4)
    const placed = layoutNotes(notes, measure)
    for (let lane = 0; lane < LANE_COUNT; lane++) {
      const row = placed
        .map((p, k) => ({ ...p, x: notes[k].x }))
        .filter((p) => p.kind === 'lane' && p.lane === lane && p.level < 3)
      row.slice(1).forEach((p, k) => expect(p.x).toBeGreaterThanOrEqual(row[k].x + row[k].width))
    }
  })

  it('shrinks every label before dropping any', () => {
    const placed = layoutNotes(run(5, 24, 3), measure)
    expect(placed.every((p) => p.level > 0 && p.level < LEVELS.length)).toBe(true)
  })

  it('drops the label only when even a letter does not fit', () => {
    const placed = layoutNotes(run(1, 24, 1), measure)
    expect(placed.some((p) => p.level === LEVELS.length)).toBe(true)
  })

  it('starts on the top row and alternates when there is room', () => {
    const placed = layoutNotes(run(30, 4, 5), measure)
    expect(placed.map((p) => p.lane)).toEqual([0, 1, 2, 0])
  })

  it('never lets a chip past the edge of its bar', () => {
    const notes: LaneNote[] = [0, 5, 10, 15, 20, 25].map((x) => ({ x, dur: 20, label: 'B♭', limit: 30 }))
    layoutNotes(notes, measure).forEach((p, k) => expect(notes[k].x + p.width).toBeLessThanOrEqual(30.01))
  })

  it('drops the name of a note that starts at the very edge of its bar', () => {
    const [p] = layoutNotes([{ x: 28, dur: 5, label: 'B♭', limit: 30 }], measure)
    expect(p.level).toBe(LEVELS.length)
    expect(p.width).toBeLessThanOrEqual(2.01)
  })

  it('gives notes of equal length the same shape, the first one included', () => {
    const notes: LaneNote[] = Array.from({ length: 8 }, (_, k) => ({ x: k * 27, dur: 26, label: 'C♯', limit: 300 }))
    const placed = layoutNotes(notes, measure)
    expect(new Set(placed.map((p) => `${p.kind}:${p.level}:${p.width}`)).size).toBe(1)
  })

  it('gives natural and altered notes of the same length the same width and the same rows', () => {
    const names = ['C', 'F♯', 'B♭', 'G', 'E♭', 'A', 'D♯', 'B']
    for (const [gap, dur] of [
      [30, 12],
      [12, 10],
      [7, 5],
      [5, 4],
    ]) {
      const mixed = names.map((label, k) => ({ x: k * gap, dur, label, limit: Infinity }))
      const naturals = mixed.map((n) => ({ ...n, label: 'C' }))
      const altered = mixed.map((n) => ({ ...n, label: 'F♯' }))
      const a = layoutNotes(mixed, measure)
      const b = layoutNotes(naturals, measure)
      const c = layoutNotes(altered, measure)
      expect(new Set(a.map((p) => p.width)).size).toBe(1)
      expect(a).toEqual(b)
      expect(a).toEqual(c)
    }
  })

  it('does not let an accidental push the notes after it into another row', () => {
    const at = (label: string) =>
      layoutNotes(
        [
          { x: 0, dur: 8, label, limit: Infinity },
          { x: 14, dur: 8, label: 'C', limit: Infinity },
        ],
        measure,
      ).map((p) => p.lane)
    expect(at('F♯')).toEqual(at('C'))
  })
})
