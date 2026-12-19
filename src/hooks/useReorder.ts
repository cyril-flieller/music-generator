import { useEffect, useRef, useState, type DragEventHandler, type KeyboardEventHandler, type RefObject } from 'react'
import { useLatest } from './useLatest'

const HOLD_MS = 350
const MOVE_TOLERANCE = 10

export interface ReorderDrag {
  onDragStart: DragEventHandler
  onDragOver: DragEventHandler
  onDragLeave: DragEventHandler
  onDrop: DragEventHandler
  onDragEnd: DragEventHandler
  // Alt and an arrow key move the item one place, for whoever cannot drag.
  onKeyDown: KeyboardEventHandler
}

interface Options {
  // The element that holds the items. Each item carries `data-reorder-index`.
  container: RefObject<HTMLElement | null>
  onMove: (from: number, to: number) => void
  // A touch that starts on one of these keeps its own meaning instead of lifting an item.
  ignoreTouch: string
}

const indexAt = (x: number, y: number) => {
  const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-reorder-index]')
  return el ? Number(el.dataset.reorderIndex) : null
}

// Reordering by drag with a mouse, by a long press then a slide with a finger, and by Alt and the arrow keys.
export function useReorder({ container, onMove, ignoreTouch }: Options) {
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [dropOver, setDropOver] = useState<number | null>(null)
  const dragFrom = useRef<number | null>(null)
  const move = useLatest(onMove)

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
      if ((e.target as HTMLElement).closest(ignoreTouch)) return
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

    const onTouchMove = (e: TouchEvent) => {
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
        if (from !== null && target !== null && target !== from) move.current(from, target)
      }
      reset()
    }

    root.addEventListener('touchstart', onStart, { passive: true })
    root.addEventListener('touchmove', onTouchMove, { passive: false })
    root.addEventListener('touchend', onEnd)
    root.addEventListener('touchcancel', reset)
    return () => {
      window.clearTimeout(timer)
      root.removeEventListener('touchstart', onStart)
      root.removeEventListener('touchmove', onTouchMove)
      root.removeEventListener('touchend', onEnd)
      root.removeEventListener('touchcancel', reset)
    }
  }, [container, ignoreTouch, move])

  const endDrag = () => {
    dragFrom.current = null
    setDropOver(null)
  }

  // What an item needs: whether it is the drop target or lifted, and the mouse handlers to spread on it.
  const item = (i: number) => ({
    dragOver: dropOver === i || (dragging !== null && over === i && over !== dragging),
    lifted: dragging === i,
    drag: {
      onDragStart: (e) => {
        dragFrom.current = i
        e.dataTransfer.effectAllowed = 'move'
        const card = (e.currentTarget as HTMLElement).closest('[data-reorder-index]')
        if (card && card !== e.currentTarget) e.dataTransfer.setDragImage(card, 12, 12)
      },
      onDragOver: (e) => {
        if (dragFrom.current === null) return
        e.preventDefault()
        setDropOver(i)
      },
      onDragLeave: () => setDropOver((d) => (d === i ? null : d)),
      onDrop: (e) => {
        e.preventDefault()
        if (dragFrom.current !== null && dragFrom.current !== i) move.current(dragFrom.current, i)
        endDrag()
      },
      onDragEnd: endDrag,
      onKeyDown: (e) => {
        if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
        if ((e.target as HTMLElement).closest('input, textarea')) return
        e.preventDefault()
        const to = i + (e.key === 'ArrowLeft' ? -1 : 1)
        const count = container.current?.querySelectorAll('[data-reorder-index]').length ?? 0
        if (to < 0 || to >= count) return
        const focused = document.activeElement
        move.current(i, to)
        // The item is re-inserted at its new place, which drops the focus.
        requestAnimationFrame(() => {
          if (focused instanceof HTMLElement && focused.isConnected) focused.focus()
        })
      },
    } satisfies ReorderDrag,
  })

  return { item }
}
