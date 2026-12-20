// @vitest-environment jsdom
import { useState } from 'react'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { prefsStore } from '../display/prefs'
import type { MelodyTrack } from '../hooks/usePlayback'
import { pianoRoll } from '../song/fixtures'
import { renderUi } from '../test/dom'
import { buildChord } from '../theory/chords'
import { scaleOf } from '../test/helpers'
import { timelineOf } from '../theory/timeline'
import { ModuleLayoutContext, trackKey } from './moduleLayout'
import { SceneContext, type SceneContext as Scene } from './sceneContext'
import { TrackModule } from './TrackModule'

const noop = () => {}
const scale = scaleOf('C', 'major-0')

function Module({ track, open, onChange }: { track: MelodyTrack; open: boolean; onChange: (t: MelodyTrack) => void }) {
  const timeline = timelineOf(2, 'bar', '4/4')
  const scene = {
    chords: [buildChord(scale, 0), buildChord(scale, 3)],
    scale,
    chordLengths: timeline.lengths,
    derived: { timeline },
    bar: 4,
    mainPlaying: null,
    position: () => null,
  } as unknown as Scene
  return (
    <ModuleLayoutContext
      value={{
        focus: null,
        setFocus: noop,
        expanded: new Set(open ? [trackKey(track.id)] : []),
        toggle: noop,
        remove: noop,
      }}
    >
      <SceneContext value={scene}>
        <TrackModule track={track} onChange={onChange} />
      </SceneContext>
    </ModuleLayoutContext>
  )
}

const openMore = async () => {
  const more = screen.getAllByRole('button', { hidden: true }).find((b) => b.textContent === 'More')!
  await userEvent.click(more)
  return within(await screen.findByRole('dialog', { name: 'More' })).getByRole('radiogroup', { name: /compact view/i })
}

const viewChip = (container: HTMLElement) =>
  [...container.querySelectorAll('.cs-opt')]
    .find((o) => o.querySelector('.cs-opt-label')?.textContent === 'View')!
    .querySelector('.cs-opt-value')!.textContent

describe('the compact view of a track in its module', () => {
  afterEach(() => prefsStore().set({ rollView: 'roll' }))

  it('is chosen in the More menu between Default, Roll and Notes, on Default for a track with no choice', async () => {
    renderUi(<Module track={pianoRoll(1)} open onChange={vi.fn()} />)
    const group = await openMore()
    expect(
      within(group)
        .getAllByRole('radio')
        .map((r) => r.getAttribute('value')),
    ).toEqual(['default', 'roll', 'notes'])
    expect(within(group).getByRole('radio', { name: 'Default' })).toHaveProperty('checked', true)
  })

  it('writes the roll or the notes as a choice of the track, and nothing at all for Default', async () => {
    const seen: MelodyTrack[] = []
    function Held() {
      const [track, setTrack] = useState(pianoRoll(1))
      return (
        <Module
          track={track}
          open
          onChange={(t) => {
            seen.push(t)
            setTrack(t)
          }}
        />
      )
    }
    renderUi(<Held />)
    const group = await openMore()
    await userEvent.click(within(group).getByText('Notes'))
    expect(seen.at(-1)?.compactView).toBe('notes')
    await userEvent.click(within(group).getByText('Roll'))
    expect(seen.at(-1)?.compactView).toBe('roll')
    await userEvent.click(within(group).getByText('Default'))
    expect(seen.at(-1)).not.toHaveProperty('compactView')
  })

  it('shows the view it draws in its collapsed chip: its own choice, else the display preference', () => {
    const { container, unmount } = renderUi(<Module track={pianoRoll(1)} open={false} onChange={noop} />)
    expect(viewChip(container)).toBe('Roll')
    unmount()
    prefsStore().set({ rollView: 'notes' })
    const follows = renderUi(<Module track={pianoRoll(1)} open={false} onChange={noop} />)
    expect(viewChip(follows.container)).toBe('Notes')
    follows.unmount()
    const own = renderUi(<Module track={{ ...pianoRoll(1), compactView: 'roll' }} open={false} onChange={noop} />)
    expect(viewChip(own.container)).toBe('Roll')
  })
})
