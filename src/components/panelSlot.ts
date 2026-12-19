import { useSyncExternalStore } from 'react'

// The two panels that grow into the strip. At most one is open.
export type Panel = 'settings' | 'mixer'

// The strip under the global bar that the settings and mixer panels grow into.
let slot: HTMLElement | null = null
const listeners = new Set<() => void>()

export function setPanelSlot(el: HTMLElement | null) {
  slot = el
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const usePanelSlot = () => useSyncExternalStore(subscribe, () => slot)
