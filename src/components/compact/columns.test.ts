import { describe, expect, it } from 'vitest'
import { boxesOf, chordColumns, rowsOf } from './columns'
import { spansOf } from './stripLayout'

describe('strip columns', () => {
  it('cuts a chord at every bar line of the bar', () => {
    expect(boxesOf(0, 8)).toEqual([
      { start: 0, end: 4 },
      { start: 4, end: 8 },
    ])
    expect(boxesOf(0, 6, 3)).toEqual([
      { start: 0, end: 3 },
      { start: 3, end: 6 },
    ])
    expect(boxesOf(1.5, 4.5, 3)).toEqual([
      { start: 1.5, end: 3 },
      { start: 3, end: 4.5 },
    ])
  })

  it('gives each chord a column as wide as it lasts', () => {
    expect(chordColumns([3, 6], 2, 3)).toBe('minmax(0, 3fr) minmax(0, 6fr)')
    expect(chordColumns([3], 2, 3)).toBe('minmax(0, 3fr) minmax(0, 3fr)')
    expect(chordColumns([3], 2)).toBe('minmax(0, 3fr) minmax(0, 4fr)')
  })

  it('lays the spans out on the bars of the meter', () => {
    expect(spansOf([3, 6], 3).map((s) => s.bars.length)).toEqual([1, 2])
    expect(spansOf([4, 8]).map((s) => s.bars.length)).toEqual([1, 2])
  })

  describe('rowsOf', () => {
    const span = (rows: ReturnType<typeof rowsOf>) => rows.map((r) => [r.from, r.to])
    const even = (count: number, beats: number) => Array.from({ length: count }, () => beats)

    it('keeps up to 8 chords on one row, as plain columns', () => {
      expect(rowsOf(even(8, 2), 8)).toEqual([{ from: 0, to: 8, columns: chordColumns(even(8, 2), 8) }])
      expect(rowsOf(even(3, 4), 3)).toHaveLength(1)
      expect(rowsOf([], 0)).toEqual([])
    })

    it('wraps 16 chords of half a bar into two rows of four bars', () => {
      expect(span(rowsOf(even(16, 2), 16))).toEqual([
        [0, 8],
        [8, 16],
      ])
    })

    it('cuts on a bar line, never inside a bar', () => {
      for (const count of [9, 10, 11, 13, 15]) {
        for (const { from } of rowsOf(even(count, 2), count).slice(1)) expect(from % 2).toBe(0)
      }
      expect(span(rowsOf(even(9, 2), 9))).toEqual([
        [0, 6],
        [6, 9],
      ])
    })

    it('shares the chords between the rows as evenly as the bars allow', () => {
      expect(span(rowsOf(even(9, 4), 9))).toEqual([
        [0, 5],
        [5, 9],
      ])
      expect(span(rowsOf(even(10, 2), 10))).toEqual([
        [0, 6],
        [6, 10],
      ])
    })

    it('never puts more than 8 chords on a row', () => {
      for (const count of [9, 12, 16, 17, 24, 40]) {
        for (const r of rowsOf(even(count, 2), count)) expect(r.to - r.from).toBeLessThanOrEqual(8)
      }
    })

    it('covers every chord once, in order', () => {
      const rows = rowsOf(even(23, 2), 23)
      expect(rows[0].from).toBe(0)
      expect(rows.at(-1)?.to).toBe(23)
      rows.slice(1).forEach((r, i) => expect(r.from).toBe(rows[i].to))
    })

    it('pads a short row so a bar is as wide on every row', () => {
      const [first, last] = rowsOf(even(9, 4), 9)
      expect(first.columns.split(' ')).toHaveLength(10)
      expect(last.columns.endsWith('minmax(0, 4fr)')).toBe(true)
      expect(first.columns).not.toContain('fr) minmax(0, 0')
    })

    it('reads the bar lines in the meter of the scene', () => {
      expect(span(rowsOf(even(12, 1.5), 12, 3))).toEqual([
        [0, 6],
        [6, 12],
      ])
      expect(span(rowsOf(even(10, 3), 10, 3))).toEqual([
        [0, 5],
        [5, 10],
      ])
    })

    it('cuts a row at the maximum when no bar line is in reach', () => {
      expect(span(rowsOf(even(12, 5), 12, 100))).toEqual([
        [0, 8],
        [8, 12],
      ])
    })

    it('gives a chord without a length the length of a bar', () => {
      expect(rowsOf([2], 3, 4)[0].columns).toBe('minmax(0, 2fr) minmax(0, 4fr) minmax(0, 4fr)')
    })
  })
})
