import { useEffect, useId, useState } from 'react'

const open = new Set<string>()

const claimed = new WeakSet<Event>()

// A key press that arrives while an overlay is open is the overlay's. This listener runs before any other window
// listener (it is added when the module loads), so it sees the overlay still open even when the overlay's own
// handler closes it and the page re-renders before the other handlers run.
if (typeof window !== 'undefined') {
  window.addEventListener(
    'keydown',
    (e) => {
      if (open.size > 0) claimed.add(e)
    },
    true,
  )
}

export const claimedByOverlay = (e: Event) => claimed.has(e)

// A menu, list or dialog says it is open here, so a key handler elsewhere can leave the Escape key to it.

export function useOverlay(opened: boolean) {
  const id = useId()
  useEffect(() => {
    if (!opened) return
    open.add(id)
    return () => {
      open.delete(id)
    }
  }, [opened, id])
}

// The open state of a menu or a list that registers itself.
export function useOverlayState() {
  const state = useState(false)
  useOverlay(state[0])
  return state
}
