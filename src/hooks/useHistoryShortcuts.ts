import { useEffect } from 'react'
import { useLatest } from './useLatest'

const TEXT_FIELD = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]'

export function historyShortcut(e: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey'>) {
  if (e.altKey) return null
  const key = e.key.toLowerCase()
  if ((e.metaKey || e.ctrlKey) && key === 'z') return e.shiftKey ? 'redo' : 'undo'
  if (e.ctrlKey && !e.metaKey && !e.shiftKey && key === 'y') return 'redo'
  return null
}

// Inside a text field the browser keeps its own undo.
export function useHistoryShortcuts(undo: () => void, redo: () => void) {
  const handlers = useLatest({ undo, redo })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const which = historyShortcut(e)
      if (!which || e.defaultPrevented) return
      if (e.target instanceof Element && e.target.closest(TEXT_FIELD)) return
      e.preventDefault()
      handlers.current[which]()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [handlers])
}
