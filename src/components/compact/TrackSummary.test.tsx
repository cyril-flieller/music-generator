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
    const lit = () =>
      [...view.container.querySelectorAll('.cs-roll-note.playing')].map((n) => n.getAttribute('data-start'))
    return { view, lit }
  }

  it('lights the notes under the playhead with the playing class', () => {
    const { lit } = mount(2.5)
    frame()
    expect(lit()).toEqual(['2'])
  })

  it('lights nothing before the first note has started', () => {
    const { lit } = mount(null)
    frame()
    expect(lit()).toEqual([])
  })

  it('draws no notes while stopped', () => {
    const { view } = mount(1, false)
    frame()
    expect(view.container.querySelector('.cs-roll-note')).toBeNull()
  })
})
