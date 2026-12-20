// @vitest-environment jsdom
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { diatonicChords, scaleOf } from '../test/helpers'
import { renderUi } from '../test/dom'
import { BassTab } from './BassTab'

const scale = scaleOf('C', 'major-0')
const chords = [0, 3, 4, 5].map((d) => diatonicChords('C', 'major-0')[d])
const noop = () => {}

const marked = (active: number | null, onSelect: (b: number) => void = noop, selected: number | null = null) => {
  const { container } = renderUi(
    <BassTab
      strings={['G', 'D', 'A', 'E']}
      labels={['G', 'D', 'A', 'E']}
      scale={scale}
      chords={chords}
      line={chords.map(() => [])}
      active={active}
      locks={chords.map(() => false)}
      onToggleLock={noop}
      onRegenerateBar={noop}
      lengths={[4, 4, 4, 4]}
      position={() => null}
      onSelect={onSelect}
      selected={selected}
    />,
  )
  return [...container.querySelectorAll('svg[aria-label="Bass tab"] rect')]
    .filter((r) => r.classList.contains('tab-playing') || r.classList.contains('tab-idle'))
    .map((r) => r.classList.contains('tab-playing'))
}

describe('the bass tab', () => {
  it('marks no bar with nothing to show', () => {
    expect(marked(null)).toEqual([false, false, false, false])
  })

  it('marks the bar of the active chord, with the state of the playing bar', () => {
    expect(marked(2)).toEqual([false, false, true, false])
  })

  it('picks the chord of a bar from the bar, from the keyboard and from the header', async () => {
    const onSelect = vi.fn()
    marked(null, onSelect)
    const bars = [...document.querySelectorAll<SVGRectElement>('svg[aria-label="Bass tab"] rect[role="button"]')]
    expect(bars.map((r) => r.getAttribute('aria-label'))).toEqual(['Select C', 'Select F', 'Select G', 'Select Am'])
    await userEvent.click(bars[1])
    bars[3].focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.click(document.querySelectorAll('.tab-bar-head')[2])
    expect(onSelect.mock.calls).toEqual([[1], [3], [2]])
  })

  it('does not pick a chord when the lock of a bar is used', async () => {
    const onSelect = vi.fn()
    marked(null, onSelect)
    await userEvent.click(document.querySelector<HTMLButtonElement>('.tab-bar-head button')!)
    expect(onSelect).not.toHaveBeenCalled()
  })
})

describe('the bass tab in 3/4', () => {
  const tab = (lengths: number[], bar?: number, pulse?: number) => {
    const { container } = renderUi(
      <BassTab
        strings={['G', 'D', 'A', 'E']}
        labels={lengths.map(() => 'C')}
        scale={scale}
        chords={lengths.map((_, i) => chords[i % chords.length])}
        line={lengths.map(() => [])}
        active={null}
        locks={lengths.map(() => false)}
        onToggleLock={noop}
        onRegenerateBar={noop}
        lengths={lengths}
        bar={bar}
        pulse={pulse}
        position={() => null}
        onSelect={noop}
        selected={null}
      />,
    )
    const lines = [...container.querySelectorAll('svg[aria-label="Bass tab"] line')]
    return {
      beat: lines.filter((l) => l.classList.contains('tab-beat')).length,
      barline: lines.filter((l) => l.classList.contains('tab-bar') && !l.classList.contains('open')).length,
      open: lines.filter((l) => l.classList.contains('open')).length,
    }
  }

  it('draws 2 beat lines in a bar of 3 beats and 3 in a bar of 4', () => {
    expect(tab([3, 3], 3)).toEqual({ beat: 4, barline: 4, open: 0 })
    expect(tab([4, 4])).toEqual({ beat: 6, barline: 4, open: 0 })
  })

  it('opens the edges of a chord that does not end on a bar line', () => {
    expect(tab([1.5, 1.5, 3], 3)).toEqual({ beat: 2, barline: 4, open: 2 })
  })
})

describe('the bass tab in 6/8', () => {
  it('draws one beat line at the second pulse of a bar and none inside a half bar', () => {
    const lines = (lengths: number[]) => {
      const { container } = renderUi(
        <BassTab
          strings={['G', 'D', 'A', 'E']}
          labels={lengths.map(() => 'C')}
          scale={scale}
          chords={lengths.map((_, i) => chords[i % chords.length])}
          line={lengths.map(() => [])}
          active={null}
          locks={lengths.map(() => false)}
          onToggleLock={noop}
          onRegenerateBar={noop}
          lengths={lengths}
          bar={3}
          pulse={1.5}
          position={() => null}
          onSelect={noop}
          selected={null}
        />,
      )
      const beats = [...container.querySelectorAll('svg[aria-label="Bass tab"] line.tab-beat')]
      return beats.length
    }
    expect(lines([3, 3])).toBe(2)
    expect(lines([1.5, 1.5, 3])).toBe(1)
    expect(lines([6])).toBe(2)
  })
})
