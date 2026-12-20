import { describe, expect, it } from 'vitest'
import { boxesOf, chordColumns } from './columns'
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
})
