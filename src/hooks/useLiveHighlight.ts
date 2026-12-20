import { useEffect, useRef, type RefObject } from 'react'
import { EPS } from '../theory/time'
import type { Position } from '../types'
import { useFrame } from './useFrame'

type Reached = (position: number, start: number, end: number) => boolean

const under: Reached = (position, start, end) => position >= start - EPS && position < end - EPS

// The notes the playhead has reached, whether it is still inside them or not: a strip that builds up as it plays, until the
// position goes back to the start and it clears.
export const since = (position: number, start: number) => start <= position + EPS

// Lights the notes under the playhead straight in the DOM, once per frame, without React renders.
// Notes carry data-start and data-end, in beats from the start of the progression. `reached` tells which ones are lit
// at a position: by default the ones the playhead is inside of.
export function useLiveHighlight(
  root: RefObject<HTMLElement | null>,
  position: Position | undefined,
  className: string,
  reached: Reached = under,
) {
  const lit = useRef<Element[]>([])

  useFrame(() => {
    const el = root.current
    const p = position?.() ?? null
    const next: Element[] = []
    if (el && p !== null) {
      for (const note of el.querySelectorAll<HTMLElement | SVGElement>('[data-start]')) {
        if (reached(p, Number(note.dataset.start), Number(note.dataset.end))) next.push(note)
      }
    }
    for (const n of lit.current) if (!next.includes(n)) n.classList.remove(className)
    for (const n of next) n.classList.add(className)
    lit.current = next
  }, position !== undefined)

  useEffect(
    () => () => {
      for (const n of lit.current) n.classList.remove(className)
      lit.current = []
    },
    [position, className],
  )
}
