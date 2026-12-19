import { BEATS_PER_BAR } from '../theory/time'

export const TAB_PAD = 18

export interface TabRow {
  bars: number[]
  beat: Map<number, number>
  start: Map<number, number>
  width: number
}

export const GRID_COLS = { base: 1, xs: 2, md: 3, lg: 4 }
export const GRID_GAP = 16

export function layoutGridRows(count: number, cols: number, available: number, gap = GRID_GAP): TabRow[] {
  const width = available > 0 ? available : 1200
  const colW = (width - (cols - 1) * gap) / cols
  const rows: TabRow[] = []
  for (let i = 0; i < count; i += cols) {
    const bars = Array.from({ length: Math.min(cols, count - i) }, (_, k) => i + k)
    rows.push({
      bars,
      beat: new Map(bars.map((b) => [b, (colW - TAB_PAD) / BEATS_PER_BAR])),
      start: new Map(bars.map((b, k) => [b, k * (colW + gap)])),
      width,
    })
  }
  return rows
}
