// @vitest-environment jsdom
import { act, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderUi } from '../../test/dom'
import { scaleOf } from '../../test/helpers'
import { buildChord } from '../../theory/chords'
import type { ChordSpan } from '../../theory/comping'
import { ChordsSummary } from './ChordsSummary'

const scale = scaleOf('C', 'major-0')
const chords = [buildChord(scale, 0), buildChord(scale, 3), buildChord(scale, 4)]
const lengths = [4, 4, 4]

const frame = () =>
  act(() => {
    vi.advanceTimersToNextFrame()
  })

describe('ChordsSummary', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const mount = (beat: number | null, playing: number | null = 0, audible?: ChordSpan[]) => {
    const onToggleLock = vi.fn()
    const position = vi.fn(() => beat)
    const view = renderUi(
      <ChordsSummary
        chords={chords}
        lengths={lengths}
        locked={[false, false, false]}
        playing={playing}
        position={position}
        audible={audible}
        options={[{ label: 'Style', value: 'Pop' }]}
        onToggleLock={onToggleLock}
      />,
    )
    const shown = () =>
      [...view.container.querySelectorAll('.cs-chord.cs-reveal.on')].map((n) => n.getAttribute('data-start'))
    return { view, position, shown, onToggleLock }
  }

  it('shows the chords the playhead has reached, one after the other, and keeps them', () => {
    const { shown, position } = mount(0.5)
    frame()
    expect(shown()).toEqual(['0'])
    position.mockReturnValue(4.5)
    frame()
    expect(shown()).toEqual(['0', '4'])
    position.mockReturnValue(11.9)
    frame()
    expect(shown()).toEqual(['0', '4', '8'])
  })

  it('clears when the playhead wraps to the start of the progression', () => {
    const { shown, position } = mount(9)
    frame()
    expect(shown()).toEqual(['0', '4', '8'])
    position.mockReturnValue(0.25)
    frame()
    expect(shown()).toEqual(['0'])
    position.mockReturnValue(null)
    frame()
    expect(shown()).toEqual([])
  })

  it('shows a pushed change as soon as it is heard, before its bar', () => {
    const audible = [
      { start: 0, length: 4 },
      { start: 3.5, length: 4.5 },
      { start: 7.5, length: 4.5 },
    ]
    const { shown, position } = mount(3.6, 1, audible)
    frame()
    expect(shown()).toEqual(['0', '3.5'])
    position.mockReturnValue(3.4)
    frame()
    expect(shown()).toEqual(['0'])
  })

  it('leaves a chord that is not shown yet out of reach, and locks a shown one on a click', () => {
    const { view, position, shown, onToggleLock } = mount(4.5)
    frame()
    const chip = (i: number) => view.container.querySelectorAll<HTMLElement>('.cs-rows .cs-chord')[i]
    const button = (i: number) => chip(i).querySelector('button')!

    expect(shown()).toEqual(['0', '4'])
    expect(chip(2).getAttribute('aria-hidden')).toBe('true')
    expect(button(2).disabled).toBe(true)
    expect(button(2).tabIndex).toBe(-1)
    fireEvent.click(button(2))
    expect(onToggleLock).not.toHaveBeenCalled()
    button(2).focus()
    expect(document.activeElement).not.toBe(button(2))

    expect(chip(1).getAttribute('aria-hidden')).toBeNull()
    expect(button(1).disabled).toBe(false)
    fireEvent.click(button(1))
    expect(onToggleLock).toHaveBeenCalledExactlyOnceWith(1)

    position.mockReturnValue(8.5)
    frame()
    expect(button(2).disabled).toBe(false)
    fireEvent.click(button(2))
    expect(onToggleLock).toHaveBeenLastCalledWith(2)

    position.mockReturnValue(0.25)
    frame()
    expect(button(2).disabled).toBe(true)
    expect(chip(2).getAttribute('aria-hidden')).toBe('true')
  })

  it('draws every chord in the chip stack while stopped, with no reveal on any of them', () => {
    const { view } = mount(5, null)
    frame()
    expect(view.container.querySelectorAll('.cs-chord')).toHaveLength(3)
    expect(view.container.querySelector('.cs-reveal')).toBeNull()
    expect(view.container.querySelector('.cs-rows')).toBeNull()
    expect(view.container.querySelector('.cs-chord[aria-hidden]')).toBeNull()
    expect(view.container.querySelector<HTMLButtonElement>('.cs-chord button:disabled')).toBeNull()
  })
})
