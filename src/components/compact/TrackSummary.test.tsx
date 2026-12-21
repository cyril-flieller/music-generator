// @vitest-environment jsdom
import { act } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MelodyTrack } from '../../hooks/usePlayback'
import { prefsStore } from '../../display/prefs'
import { renderUi } from '../../test/dom'
import { scaleOf } from '../../test/helpers'
import { buildChord } from '../../theory/chords'
import { STEPS_PER_BEAT } from '../../theory/melody'
import { TrackSummary } from './TrackSummary'

const track: MelodyTrack = {
  kind: 'pianoRoll',
  id: 1,
  name: 'Lead',
  sound: 'lead',
  on: true,
  transpose: 0,
  notes: [
    { step: 0, length: STEPS_PER_BEAT, midi: 60 },
    { step: 2 * STEPS_PER_BEAT, length: STEPS_PER_BEAT, midi: 64 },
  ],
}
const heard = track.notes.map(() => ({ tone: 's1' as const, title: 'C' }))

const scale = scaleOf('C', 'major-0')
const chords = [buildChord(scale, 0), buildChord(scale, 3)]

const frame = () => act(() => vi.advanceTimersToNextFrame())

describe('TrackSummary', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
  })
  afterEach(() => {
    vi.useRealTimers()
    prefsStore().set({ rollView: 'roll' })
  })

  const mount = (beat: number | null, live = true, played: MelodyTrack = track) => {
    const position = vi.fn(() => beat)
    const view = renderUi(
      <TrackSummary
        track={played}
        heard={heard}
        chords={chords}
        scale={scale}
        lengths={[4, 4]}
        position={position}
        live={live}
        options={[]}
      />,
    )
    const shown = () =>
      [...view.container.querySelectorAll('.cs-roll-note.on')].map((n) => n.getAttribute('data-start'))
    return { view, position, shown }
  }

  it('shows the notes the playhead has reached, one after the other, and keeps them', () => {
    const { shown, position } = mount(0.5)
    frame()
    expect(shown()).toEqual(['0'])
    position.mockReturnValue(2.5)
    frame()
    expect(shown()).toEqual(['0', '2'])
    position.mockReturnValue(3.9)
    frame()
    expect(shown()).toEqual(['0', '2'])
  })

  it('clears when the playhead wraps to the start of the loop or of the part', () => {
    const { shown, position } = mount(3)
    frame()
    expect(shown()).toEqual(['0', '2'])
    position.mockReturnValue(0.25)
    frame()
    expect(shown()).toEqual(['0'])
    position.mockReturnValue(null)
    frame()
    expect(shown()).toEqual([])
  })

  it('shows nothing before the first note has started', () => {
    const { shown } = mount(null)
    frame()
    expect(shown()).toEqual([])
  })

  it('names the notes while stopped, draws none of them, and has no playing ring on any note', () => {
    const { view } = mount(1, false)
    frame()
    expect(view.container.querySelector('.cs-roll-note')).toBeNull()
    expect([...view.container.querySelectorAll('.cs-tag')].map((t) => t.getAttribute('data-tone'))).toEqual([
      's1',
      's1',
    ])
    const playing = mount(2.5)
    frame()
    expect(playing.view.container.querySelector('.cs-roll-note.playing')).toBeNull()
  })

  describe('as notes', () => {
    const named: MelodyTrack = { ...track, compactView: 'notes' }
    const chips = (view: ReturnType<typeof mount>['view']) =>
      [...view.container.querySelectorAll('.cs-note-chip')].map((c) => ({
        title: c.getAttribute('title'),
        tone: c.getAttribute('data-tone'),
      }))

    it('draws the notes on the chords columns as the playhead reaches them, and not the roll', () => {
      const { view, position } = mount(0.5, true, named)
      frame()
      expect(view.container.querySelector('.cs-roll-note')).toBeNull()
      expect(chips(view)).toEqual([{ title: 'C, root', tone: 's1' }])
      position.mockReturnValue(2.5)
      frame()
      expect(chips(view).map((c) => c.title)).toEqual(['C, root', 'E, 3rd'])
      position.mockReturnValue(3.9)
      frame()
      expect(chips(view)).toHaveLength(2)
    })

    it('clears when the playhead wraps, and draws nothing before the first note', () => {
      const { view, position } = mount(3, true, named)
      frame()
      expect(chips(view)).toHaveLength(2)
      position.mockReturnValue(0.25)
      frame()
      expect(chips(view)).toHaveLength(1)
      position.mockReturnValue(null)
      frame()
      expect(chips(view)).toHaveLength(0)
    })

    it('names the notes of the track while stopped, the same as the roll does', () => {
      const { view } = mount(1, false, named)
      frame()
      expect(view.container.querySelector('.cs-note-chip')).toBeNull()
      expect([...view.container.querySelectorAll('.cs-tag')].map((t) => t.getAttribute('data-tone'))).toEqual([
        's1',
        's1',
      ])
    })

    it('follows the transpose of the track', () => {
      const { view } = mount(3, true, { ...named, transpose: 12 })
      frame()
      expect(chips(view).map((c) => c.title)).toEqual(['C, root', 'E, 3rd'])
    })
  })
  describe('with the display preference', () => {
    it('draws the notes of a track that has no choice when the preference is the notes, and the roll when it is the roll', () => {
      prefsStore().set({ rollView: 'notes' })
      const { view } = mount(3)
      frame()
      expect(view.container.querySelectorAll('.cs-note-chip')).toHaveLength(2)
      expect(view.container.querySelector('.cs-roll-note')).toBeNull()
      act(() => prefsStore().set({ rollView: 'roll' }))
      frame()
      expect(view.container.querySelector('.cs-note-chip')).toBeNull()
      expect(view.container.querySelectorAll('.cs-roll-note.on')).toHaveLength(2)
    })

    it('keeps the roll of a track that chose it, and the notes of one that chose them', () => {
      prefsStore().set({ rollView: 'notes' })
      const roll = mount(3, true, { ...track, compactView: 'roll' })
      frame()
      expect(roll.view.container.querySelector('.cs-note-chip')).toBeNull()
      expect(roll.view.container.querySelectorAll('.cs-roll-note.on')).toHaveLength(2)
      prefsStore().set({ rollView: 'roll' })
      const notes = mount(3, true, { ...track, compactView: 'notes' })
      frame()
      expect(notes.view.container.querySelectorAll('.cs-note-chip')).toHaveLength(2)
    })
  })
})
