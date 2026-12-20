import { describe, expect, it, vi } from 'vitest'
import { FakeStorage } from '../test/fakeStorage'
import { createPrefsStore } from './prefs'
import { createThemeManager } from './theme'

describe('the color scheme manager', () => {
  it('reads and writes the theme preference of the device', () => {
    const store = createPrefsStore(new FakeStorage())
    const manager = createThemeManager(store)
    expect(manager.get('light')).toBe('auto')
    manager.set('dark')
    expect(store.get().theme).toBe('dark')
    expect(manager.get('light')).toBe('dark')
    manager.clear()
    expect(store.get().theme).toBe('auto')
  })

  it('tells Mantine when the preference changes, and stops when asked', () => {
    const store = createPrefsStore(new FakeStorage())
    const manager = createThemeManager(store)
    const seen = vi.fn()
    manager.subscribe(seen)
    store.set({ theme: 'light' })
    expect(seen).toHaveBeenCalledExactlyOnceWith('light')
    manager.unsubscribe()
    store.set({ theme: 'dark' })
    expect(seen).toHaveBeenCalledTimes(1)
  })
})
