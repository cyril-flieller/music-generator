import { describe, expect, it } from 'vitest'
import { historyShortcut } from './useHistoryShortcuts'

const key = (k: string, mods: Partial<Record<'metaKey' | 'ctrlKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({
  key: k,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
})

describe('historyShortcut', () => {
  it('maps Cmd or Ctrl+Z to undo', () => {
    expect(historyShortcut(key('z', { metaKey: true }))).toBe('undo')
    expect(historyShortcut(key('z', { ctrlKey: true }))).toBe('undo')
  })

  it('maps Cmd or Ctrl+Shift+Z and Ctrl+Y to redo', () => {
    expect(historyShortcut(key('Z', { metaKey: true, shiftKey: true }))).toBe('redo')
    expect(historyShortcut(key('z', { ctrlKey: true, shiftKey: true }))).toBe('redo')
    expect(historyShortcut(key('y', { ctrlKey: true }))).toBe('redo')
  })

  it('ignores plain keys and other chords', () => {
    expect(historyShortcut(key('z'))).toBeNull()
    expect(historyShortcut(key('y', { metaKey: true }))).toBeNull()
    expect(historyShortcut(key('z', { metaKey: true, altKey: true }))).toBeNull()
  })
})
