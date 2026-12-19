// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useChordSelection } from './useChordSelection'

const mount = (count: number) => renderHook((n: number) => useChordSelection(n), { initialProps: count })

describe('the chord selection', () => {
  it('starts with nothing selected and holds the chord picked', () => {
    const view = mount(4)
    expect(view.result.current[0]).toBeNull()
    act(() => view.result.current[1](2))
    expect(view.result.current[0]).toBe(2)
  })

  it('clears with a null, which is what a second click on the selected chord sends', () => {
    const view = mount(4)
    act(() => view.result.current[1](2))
    act(() => view.result.current[1](null))
    expect(view.result.current[0]).toBeNull()
  })

  it('keeps a chord that is still in a shorter progression', () => {
    const view = mount(6)
    act(() => view.result.current[1](2))
    view.rerender(4)
    expect(view.result.current[0]).toBe(2)
  })

  it('clears when the progression gets shorter than the chord, and stays cleared when it grows back', () => {
    const view = mount(6)
    act(() => view.result.current[1](4))
    view.rerender(4)
    expect(view.result.current[0]).toBeNull()
    view.rerender(8)
    expect(view.result.current[0]).toBeNull()
  })
})
