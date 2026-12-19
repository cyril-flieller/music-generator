import { useMemo, useSyncExternalStore } from 'react'
import { prefsStore, type Prefs } from '../display/prefs'
import type { ToneContext } from '../theory/marks'
import type { SpelledNote } from '../theory/notes'

export function usePrefs(): Prefs & { set: (patch: Partial<Prefs>) => void } {
  const store = prefsStore()
  const prefs = useSyncExternalStore(store.subscribe, store.get)
  return { ...prefs, set: store.set }
}

// What a surface needs to give a note its tone: the key's scale and the chosen reference.
export function useToneContext(scale: SpelledNote[]): ToneContext {
  const { noteColors } = usePrefs()
  return useMemo(() => ({ scale, noteColors }), [scale, noteColors])
}
