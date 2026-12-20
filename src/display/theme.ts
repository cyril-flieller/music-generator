import type { MantineColorSchemeManager } from '@mantine/core'
import { prefsStore } from './prefs'

// Mantine reads and writes the color scheme through this, so the choice lives with the other display preferences: on this
// device, apart from the song. Mantine puts the result on the root element, the one switch every token follows.
export function createThemeManager(store = prefsStore()): MantineColorSchemeManager {
  let stop: (() => void) | undefined
  return {
    get: () => store.get().theme,
    set: (theme) => store.set({ theme }),
    subscribe: (onUpdate) => {
      stop?.()
      stop = store.subscribe(() => onUpdate(store.get().theme))
    },
    unsubscribe: () => {
      stop?.()
      stop = undefined
    },
    clear: () => store.set({ theme: 'auto' }),
  }
}
