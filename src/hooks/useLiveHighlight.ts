import { useEffect, type RefObject } from 'react'
import type { Position } from './usePlayhead'

// Lights the notes under the playhead straight in the DOM, once per frame, without React renders.
// Notes carry data-start and data-end, in beats from the start of the progression.
export function useLiveHighlight(
  root: RefObject<HTMLElement | null>,
  position: Position | undefined,
  className: string,
) {
  useEffect(() => {
    if (!position) return
    let frame = 0
    let lit: Element[] = []
    const tick = () => {
      const el = root.current
      const p = position()
      const next: Element[] = []
      if (el && p !== null) {
        for (const note of el.querySelectorAll<HTMLElement | SVGElement>('[data-start]')) {
          const start = Number(note.dataset.start)
          const end = Number(note.dataset.end)
          if (p >= start - 1e-6 && p < end - 1e-6) next.push(note)
        }
      }
      for (const n of lit) if (!next.includes(n)) n.classList.remove(className)
      for (const n of next) n.classList.add(className)
      lit = next
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      for (const n of lit) n.classList.remove(className)
    }
  }, [root, position, className])
}
