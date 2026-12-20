// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { MelodyTrack } from '../../hooks/usePlayback'
import { renderUi } from '../../test/dom'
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
    { step: 0, length: 4, midi: 60 },
    { step: 2 * STEPS_PER_BEAT, length: 4, midi: 64 },
  ],
}
const heard = track.notes.map(() => ({ tone: 's1' as const, title: 'C' }))

const frame = () => vi.advanceTimersToNextFrame()

describe('TrackSummary', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  const mount = (beat: number | null, live = true) => {
    const position = vi.fn(() => beat)
    const view = renderUi(
      <TrackSummary track={track} heard={heard} lengths={[4, 4]} position={position} live={live} options={[]} />,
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
})
