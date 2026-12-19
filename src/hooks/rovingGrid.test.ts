import { describe, expect, it } from 'vitest'
import { clampCell, moveFocus, sameCell, type Bounds } from './rovingGrid'

const b: Bounds = { rowMin: 10, rowMax: 14, colMin: 0, colMax: 3 }

describe('moveFocus', () => {
  it('moves one cell with the arrow keys', () => {
    const at = { row: 12, col: 1 }
    expect(moveFocus('ArrowUp', at, b)).toEqual({ row: 11, col: 1 })
    expect(moveFocus('ArrowDown', at, b)).toEqual({ row: 13, col: 1 })
    expect(moveFocus('ArrowLeft', at, b)).toEqual({ row: 12, col: 0 })
    expect(moveFocus('ArrowRight', at, b)).toEqual({ row: 12, col: 2 })
  })

  it('stops at the edges instead of wrapping', () => {
    expect(moveFocus('ArrowUp', { row: 10, col: 0 }, b)).toEqual({ row: 10, col: 0 })
    expect(moveFocus('ArrowLeft', { row: 10, col: 0 }, b)).toEqual({ row: 10, col: 0 })
    expect(moveFocus('ArrowDown', { row: 14, col: 3 }, b)).toEqual({ row: 14, col: 3 })
    expect(moveFocus('ArrowRight', { row: 14, col: 3 }, b)).toEqual({ row: 14, col: 3 })
  })

  it('jumps to the row edges with Home and End', () => {
    expect(moveFocus('Home', { row: 12, col: 2 }, b)).toEqual({ row: 12, col: 0 })
    expect(moveFocus('End', { row: 12, col: 1 }, b)).toEqual({ row: 12, col: 3 })
  })

  it('jumps to the grid corners with Ctrl+Home and Ctrl+End', () => {
    expect(moveFocus('Home', { row: 12, col: 2 }, b, { ctrl: true })).toEqual({ row: 10, col: 0 })
    expect(moveFocus('End', { row: 12, col: 1 }, b, { ctrl: true })).toEqual({ row: 14, col: 3 })
  })

  it('pages by the given number of rows and clamps', () => {
    expect(moveFocus('PageDown', { row: 11, col: 2 }, b, { pageRows: 2 })).toEqual({ row: 13, col: 2 })
    expect(moveFocus('PageDown', { row: 13, col: 2 }, b, { pageRows: 12 })).toEqual({ row: 14, col: 2 })
    expect(moveFocus('PageUp', { row: 11, col: 2 }, b, { pageRows: 12 })).toEqual({ row: 10, col: 2 })
  })

  it('ignores keys that do not navigate', () => {
    expect(moveFocus('Enter', { row: 12, col: 1 }, b)).toBeNull()
    expect(moveFocus('a', { row: 12, col: 1 }, b)).toBeNull()
  })

  it('handles a single cell grid', () => {
    const one: Bounds = { rowMin: 5, rowMax: 5, colMin: 2, colMax: 2 }
    expect(moveFocus('ArrowDown', { row: 5, col: 2 }, one)).toEqual({ row: 5, col: 2 })
    expect(moveFocus('End', { row: 5, col: 2 }, one, { ctrl: true })).toEqual({ row: 5, col: 2 })
  })
})

describe('clampCell', () => {
  it('pulls a stale cell back inside the bounds', () => {
    expect(clampCell({ row: 99, col: -4 }, b)).toEqual({ row: 14, col: 0 })
    expect(clampCell({ row: 1, col: 9 }, b)).toEqual({ row: 10, col: 3 })
    expect(clampCell({ row: 12, col: 2 }, b)).toEqual({ row: 12, col: 2 })
  })
})

describe('sameCell', () => {
  it('compares row and col', () => {
    expect(sameCell({ row: 1, col: 2 }, { row: 1, col: 2 })).toBe(true)
    expect(sameCell({ row: 1, col: 2 }, { row: 2, col: 1 })).toBe(false)
  })
})
