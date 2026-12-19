import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type ModuleKey, type ModuleLayout } from '../components/moduleLayout'
import { claimedByOverlay } from './useOverlay'
import { useLatest } from './useLatest'

// Which module owns the page, which ones are open in place, and what Escape does. `present` lists the modules of
// the scene, `onRemove` removes one of them.
export function useFocusLayout(present: ModuleKey[], onRemove: (key: ModuleKey) => void) {
  const [focusKey, setFocusKey] = useState<ModuleKey | null>(null)
  // Chords stay open because they are the editor, the other modules start as one line strips.
  const [expanded, setExpanded] = useState<ReadonlySet<ModuleKey>>(() => new Set<ModuleKey>(['chords']))
  const layoutRef = useRef<HTMLDivElement>(null)
  const remove = useLatest(onRemove)
  const focus = focusKey && present.includes(focusKey) ? focusKey : null

  const open = useCallback((key: ModuleKey) => setExpanded((e) => new Set(e).add(key)), [])

  const layout = useMemo<ModuleLayout>(
    () => ({
      focus,
      setFocus: setFocusKey,
      expanded,
      toggle: (key) =>
        setExpanded((e) => {
          const next = new Set(e)
          if (!next.delete(key)) next.add(key)
          return next
        }),
      remove: (key) => {
        setFocusKey((f) => (f === key ? null : f))
        remove.current(key)
      },
    }),
    [focus, expanded, remove],
  )

  // Escape leaves full screen, unless an open menu, list or dialog is there to be closed first.
  useEffect(() => {
    if (!focus) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !claimedByOverlay(e)) setFocusKey(null)
    }
    document.addEventListener('keydown', onKey, true)
    return () => document.removeEventListener('keydown', onKey, true)
  }, [focus])

  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    layoutRef.current?.scrollIntoView({ block: 'start' })
  }, [focus])

  return { focus, setFocus: setFocusKey, open, layout, layoutRef }
}
