// @vitest-environment jsdom
import { act, fireEvent } from '@testing-library/react'
import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { useFocusLayout } from './useFocusLayout'
import { useOverlay } from './useOverlay'

const seen: { layout: ReturnType<typeof useFocusLayout> | null } = { layout: null }
const current = () => seen.layout!

function Probe({ menu, onRemove = () => {} }: { menu: boolean; onRemove?: (key: string) => void }) {
  useOverlay(menu)
  const result = useFocusLayout(['chords', 'bass'], onRemove)
  useEffect(() => {
    seen.layout = result
  })
  return <div ref={result.layoutRef} />
}

// An overlay that closes itself on Escape and re-renders at once, as Mantine's dialogs do.
function ClosesOnEscape() {
  const [open, setOpen] = useState(true)
  useOverlay(open)
  const result = useFocusLayout(['chords', 'bass'], () => {})
  useEffect(() => {
    seen.layout = result
  })
  useEffect(() => {
    const close = (e: KeyboardEvent) => {
      if (e.key === 'Escape') flushSync(() => setOpen(false))
    }
    window.addEventListener('keydown', close, true)
    return () => window.removeEventListener('keydown', close, true)
  }, [])
  return null
}

const escape = () => fireEvent.keyDown(document.body, { key: 'Escape' })

describe('useFocusLayout', () => {
  it('leaves full screen on Escape', () => {
    renderUi(<Probe menu={false} />)
    act(() => current().setFocus('bass'))
    expect(current().focus).toBe('bass')
    act(escape)
    expect(current().focus).toBeNull()
  })

  it('leaves Escape to an open menu, list or dialog', () => {
    const view = renderUi(<Probe menu />)
    act(() => current().setFocus('bass'))
    act(escape)
    expect(current().focus).toBe('bass')
    view.rerender(<Probe menu={false} />)
    act(escape)
    expect(current().focus).toBeNull()
  })

  it('still leaves Escape to an overlay that closes itself on that same key press', () => {
    renderUi(<ClosesOnEscape />)
    act(() => current().setFocus('bass'))
    act(escape)
    expect(current().focus).toBe('bass')
    act(escape)
    expect(current().focus).toBeNull()
  })

  it('ignores a focus on a module that is not there', () => {
    renderUi(<Probe menu={false} />)
    act(() => current().setFocus('drums'))
    expect(current().focus).toBeNull()
  })

  it('opens modules in place, chords first, and toggles them', () => {
    renderUi(<Probe menu={false} />)
    expect([...current().layout.expanded]).toEqual(['chords'])
    act(() => current().open('bass'))
    expect(current().layout.expanded.has('bass')).toBe(true)
    act(() => current().layout.toggle('bass'))
    expect(current().layout.expanded.has('bass')).toBe(false)
  })

  it('leaves full screen when the focused module is removed', () => {
    const onRemove = vi.fn()
    renderUi(<Probe menu={false} onRemove={onRemove} />)
    act(() => current().setFocus('bass'))
    act(() => current().layout.remove('bass'))
    expect(onRemove).toHaveBeenCalledWith('bass')
    expect(current().focus).toBeNull()
  })
})
