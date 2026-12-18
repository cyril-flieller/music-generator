import { useEffect, useRef, useState, type RefObject } from 'react'

const HOLD_MS = 350
const MOVE_TOLERANCE = 10

const indexAt = (x: number, y: number) => {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-reorder-index]')
  return el ? Number(el.dataset.reorderIndex) : null
}

export function useTouchReorder(container: RefObject<HTMLElement | null>, onSwap: (from: number, to: number) => void) {
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const swap = useRef(onSwap)
  useEffect(() => {
    swap.current = onSwap
  })

  useEffect(() => {
    const root = container.current
    if (!root) return
    let timer: number | undefined
    let from: number | null = null
    let target: number | null = null
    let active = false
    let startX = 0
    let startY = 0

    const reset = () => {
      window.clearTimeout(timer)
      from = null
      target = null
      active = false
      setDragging(null)
      setOver(null)
    }

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1) return
      const t = e.touches[0]
      if ((e.target as HTMLElement).closest('.hover-tools, .shape-picker > button, input, [role="option"]')) return
      from = indexAt(t.clientX, t.clientY)
      if (from === null) return
      startX = t.clientX
      startY = t.clientY
      timer = window.setTimeout(() => {
        active = true
        target = from
        setDragging(from)
        setOver(from)
        navigator.vibrate?.(10)
      }, HOLD_MS)
    }

    const onMove = (e: TouchEvent) => {
      if (from === null) return
      const t = e.touches[0]
      if (!active) {
        if (Math.hypot(t.clientX - startX, t.clientY - startY) > MOVE_TOLERANCE) reset()
        return
      }
      e.preventDefault()
      const at = indexAt(t.clientX, t.clientY)
      if (at !== null && at !== target) {
        target = at
        setOver(at)
      }
    }

    const onEnd = (e: TouchEvent) => {
      if (active) {
        e.preventDefault()
        if (from !== null && target !== null && target !== from) swap.current(from, target)
      }
      reset()
    }

    root.addEventListener('touchstart', onStart, { passive: true })
    root.addEventListener('touchmove', onMove, { passive: false })
    root.addEventListener('touchend', onEnd)
    root.addEventListener('touchcancel', reset)
    return () => {
      window.clearTimeout(timer)
      root.removeEventListener('touchstart', onStart)
      root.removeEventListener('touchmove', onMove)
      root.removeEventListener('touchend', onEnd)
      root.removeEventListener('touchcancel', reset)
    }
  }, [container])

  return { dragging, over }
}
