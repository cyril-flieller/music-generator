import { useState, type FocusEvent, type KeyboardEvent } from 'react'
import { useLatest } from './useLatest'
import { clampCell, moveFocus, sameCell, type Bounds, type Cell } from './rovingGrid'

interface Options {
  bounds: Bounds
  initial: Cell
  pageRows?: number
  onActivate?: (cell: Cell) => void
  onRemove?: (cell: Cell) => void
}

const CELL = '[data-row][data-col]'

// One tab stop for a whole grid: only the active cell is tabbable, arrow keys move focus between cells.
// Cells carry data-row and data-col, spread cellProps on each of them and gridProps on the grid element.
export function useRovingGrid({ bounds, initial, pageRows, onActivate, onRemove }: Options) {
  const [stored, setActive] = useState(initial)
  const active = clampCell(stored, bounds)
  const handlers = useLatest({ onActivate, onRemove })

  const cellOf = (el: EventTarget | null): Cell | null => {
    const cell = el instanceof Element ? el.closest<HTMLElement>(CELL) : null
    return cell ? { row: Number(cell.dataset.row), col: Number(cell.dataset.col) } : null
  }

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const at = cellOf(e.target)
    if (!at || e.altKey || e.metaKey) return
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      handlers.current.onActivate?.(at)
      return
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && handlers.current.onRemove) {
      e.preventDefault()
      handlers.current.onRemove(at)
      return
    }
    const next = moveFocus(e.key, at, bounds, { ctrl: e.ctrlKey, pageRows })
    if (!next) return
    e.preventDefault()
    if (sameCell(next, at)) return
    e.currentTarget.querySelector<HTMLElement>(`[data-row="${next.row}"][data-col="${next.col}"]`)?.focus()
  }

  const onFocus = (e: FocusEvent<HTMLElement>) => {
    const at = cellOf(e.target)
    if (at && !sameCell(at, active)) setActive(at)
  }

  return {
    active,
    gridProps: { onKeyDown, onFocus },
    cellProps: (row: number, col: number) => ({
      'data-row': row,
      'data-col': col,
      tabIndex: row === active.row && col === active.col ? 0 : -1,
    }),
  }
}
