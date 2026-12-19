export interface Cell {
  row: number
  col: number
}

export interface Bounds {
  rowMin: number
  rowMax: number
  colMin: number
  colMax: number
}

export interface MoveOptions {
  ctrl?: boolean
  pageRows?: number
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

export const clampCell = (cell: Cell, b: Bounds): Cell => ({
  row: clamp(cell.row, b.rowMin, b.rowMax),
  col: clamp(cell.col, b.colMin, b.colMax),
})

export const sameCell = (a: Cell, b: Cell) => a.row === b.row && a.col === b.col

// Returns the cell a navigation key lands on, or null when the key does not navigate. Moves stop at the edges.
export function moveFocus(
  key: string,
  at: Cell,
  b: Bounds,
  { ctrl = false, pageRows = 8 }: MoveOptions = {},
): Cell | null {
  const to = (row: number, col: number) => clampCell({ row, col }, b)
  switch (key) {
    case 'ArrowUp':
      return to(at.row - 1, at.col)
    case 'ArrowDown':
      return to(at.row + 1, at.col)
    case 'ArrowLeft':
      return to(at.row, at.col - 1)
    case 'ArrowRight':
      return to(at.row, at.col + 1)
    case 'PageUp':
      return to(at.row - pageRows, at.col)
    case 'PageDown':
      return to(at.row + pageRows, at.col)
    case 'Home':
      return ctrl ? to(b.rowMin, b.colMin) : to(at.row, b.colMin)
    case 'End':
      return ctrl ? to(b.rowMax, b.colMax) : to(at.row, b.colMax)
    default:
      return null
  }
}
