// @vitest-environment jsdom
import { MantineProvider } from '@mantine/core'
import { act, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { HeardNote } from '../../hooks/usePlayback'
import { createSignal } from '../../util/signal'
import { scaleOf } from '../../test/helpers'
import { buildChord } from '../../theory/chords'
import type { ChordSpan } from '../../theory/comping'
import { renderUi } from '../../test/dom'
import { HeardStrip } from './HeardStrip'

const scale = scaleOf('C', 'major-0')
const chords = [buildChord(scale, 0), buildChord(scale, 3)]
const options = [{ label: 'Style', value: 'Root' }]

const mount = (playing: number | null, audible?: ChordSpan[]) => {
  const sounding = createSignal<HeardNote | null>(null)
  const strip = (on: number | null) => (
    <HeardStrip
      options={options}
      active={on !== null}
      sounding={sounding}
      chords={chords}
      lengths={[4, 4]}
      audible={audible}
      scaleNotes={scale}
    />
  )
  const view = renderUi(strip(playing))
  const hear = (
    loop: number,
    beat: number,
    midi: number,
    beats = 1,
    articulation?: HeardNote['articulation'],
    room?: number,
  ) => act(() => sounding.set({ loop, beat, midi, beats, articulation, room }))
  const chips = () => [...view.container.querySelectorAll('.cs-note-chip')].map((c) => c.getAttribute('title'))
  return {
    hear,
    chips,
    view,
    play: (on: number | null) => view.rerender(<MantineProvider env="test">{strip(on)}</MantineProvider>),
  }
}

describe('HeardStrip', () => {
  it('keeps the options line while stopped', () => {
    mount(null)
    expect(screen.getByText('Style')).toBeTruthy()
  })

  it('draws the notes heard in the chord sounding at their beat, with no playing state on any of them', () => {
    const { hear, chips, view } = mount(0)
    hear(1, 0, 36)
    hear(1, 4, 41)
    expect(chips()).toEqual(['C, root', 'F, root'])
    const all = [...view.container.querySelectorAll('.cs-note-chip')]
    expect(all.some((chip) => chip.classList.contains('current') || chip.classList.contains('playing'))).toBe(false)
    expect(all[1].getAttribute('data-tone')).toBe('s1')
  })

  it('draws only the note name on a chip, never its role, and puts the role in the tooltip', () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(400)
    const left = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(function (this: HTMLElement) {
      return [...(this.parentElement?.children ?? [])].indexOf(this) * 420
    })
    const { hear, view } = mount(0)
    hear(1, 0, 36, 4)
    hear(1, 4, 45, 4)
    const chips = [...view.container.querySelectorAll('.cs-note-chip')]
    expect(chips.map((c) => c.textContent)).toEqual(['C', 'A'])
    expect(chips.map((c) => c.getAttribute('title'))).toEqual(['C, root', 'A, 3rd'])
    expect(view.container.querySelector('.cs-note-chip [class], .cs-note-chip sub, .cs-note-chip sup')).toBeNull()
    width.mockRestore()
    left.mockRestore()
  })

  it('tones a note by the chord heard at its onset when a change is pushed, without moving its column', () => {
    const pushed = [
      { start: 0, length: 4 },
      { start: 3.5, length: 4.5 },
    ]
    const titles = (audible?: ChordSpan[]) => {
      const { hear, view } = mount(0, audible)
      hear(1, 3.75, 41, 0.25)
      return [...view.container.querySelectorAll('.cs-note-chip')].map((c) => [
        c.getAttribute('title'),
        c.getAttribute('data-tone'),
        c.closest('li')?.parentElement?.children.length,
        [...(c.closest('ol')?.children ?? [])].indexOf(c.closest('li')!),
      ])
    }
    expect(titles(pushed)).toEqual([['F, root', 's1', 2, 0]])
    expect(titles()).toEqual([['F, scale note, 4th', 'scale', 2, 0]])
  })

  it('gives a short note followed by a rest the whole height, on the same top and height as a long one, ghost notes included', () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(160)
    const left = vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(0)
    const { hear, view } = mount(0)
    hear(1, 0, 36, 0.25, undefined, 1.5)
    hear(1, 1.5, 38, 0.25, 'ghost', 1.5)
    hear(1, 3, 40, 1)
    const chips = [...view.container.querySelectorAll<HTMLElement>('.cs-note-chip')]
    expect(chips.map((c) => c.classList.contains('lane'))).toEqual([false, false, false])
    expect(new Set(chips.map((c) => `${c.style.top}/${c.style.height}`)).size).toBe(1)
    expect(chips.map((c) => c.style.width)).toEqual(['59px', '59px', '39px'])
    width.mockRestore()
    left.mockRestore()
  })

  it('keeps a note heard just before the strip was switched on', () => {
    const { hear, chips, play } = mount(null)
    hear(1, 0, 36)
    play(0)
    expect(chips()).toEqual(['C, root'])
  })

  it('empties when playback stops', () => {
    const { hear, chips, play } = mount(0)
    hear(1, 0, 36)
    play(null)
    play(0)
    expect(chips()).toEqual([])
  })

  it('marks ghost and approach notes without touching their tone', () => {
    const { hear, view } = mount(0)
    hear(1, 0, 36, 1, 'ghost')
    hear(1, 1, 35, 1, 'approach')
    hear(1, 2, 36)
    const [ghost, approach, plain] = [...view.container.querySelectorAll('.cs-note-chip')]
    expect(ghost.classList.contains('art-ghost')).toBe(true)
    expect(ghost.getAttribute('data-tone')).toBe('s1')
    expect(ghost.getAttribute('title')).toBe('C, root, ghost')
    expect(approach.classList.contains('art-approach')).toBe(true)
    expect(plain.className).not.toMatch(/art-/)
  })

  it('starts over with the first note of the next pass', () => {
    const { hear, chips } = mount(0)
    hear(1, 0, 36)
    hear(1, 4, 41)
    hear(2, 0, 36)
    expect(chips()).toEqual(['C, root'])
  })
})
