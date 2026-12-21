// @vitest-environment jsdom
import { useState } from 'react'
import { fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { prefsStore } from '../display/prefs'
import type { MelodyTrack } from '../hooks/usePlayback'
import { pianoRoll } from '../song/fixtures'
import { renderUi } from '../test/dom'
import { buildChord } from '../theory/chords'
import { scaleOf } from '../test/helpers'
import { STEPS_PER_BEAT } from '../theory/melody'
import { timelineOf } from '../theory/timeline'
import { ModuleLayoutContext, trackKey } from './moduleLayout'
import { SceneContext, type SceneContext as Scene } from './sceneContext'
import { TrackModule } from './TrackModule'

vi.mock('../audio', async (original) => ({ ...(await original<typeof import('../audio')>()), playMelody: vi.fn() }))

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

describe('the velocity, the length and the legato of a note', () => {
  const two = (): MelodyTrack => ({
    ...pianoRoll(1),
    notes: [
      { step: 0, length: 2, midi: 60 },
      { step: STEPS_PER_BEAT * 2, length: 2, midi: 64 },
    ],
  })

  function setup(track = two()) {
    const seen: MelodyTrack[] = []
    function Held() {
      const [held, setHeld] = useState(track)
      return (
        <Module
          track={held}
          open
          onChange={(t) => {
            seen.push(t)
            setHeld(t)
          }}
        />
      )
    }
    const { container } = renderUi(<Held />)
    const lane = () => within(container.querySelector<HTMLElement>('.roll-velocity')!).getAllByRole('slider')
    return { seen, container, lane }
  }

  it('has a level and a Legato button in the panel, and no articulation, accent, slur or hairpin', () => {
    setup()
    expect(screen.getByRole('textbox', { name: 'Note velocity' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Legato' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Note articulation' })).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
  })

  it('draws a note as long as it sounds: whole, or up to the next onset of its own pitch', () => {
    const track = {
      ...two(),
      notes: [
        { step: 0, length: STEPS_PER_BEAT * 2, midi: 60 },
        { step: STEPS_PER_BEAT, length: 2, midi: 60 },
        { step: STEPS_PER_BEAT * 4, length: 2, midi: 62 },
      ],
    }
    const { container } = setup(track)
    const bars = [...container.querySelectorAll<HTMLElement>('.roll-note-bar')].map((b) =>
      Number.parseFloat(b.style.width),
    )
    expect(bars).toEqual([50, 100, 100])
    const first = container.querySelectorAll<HTMLElement>('.roll-note')[0]
    expect(first.style.gridColumn).toBe(`2 / span ${STEPS_PER_BEAT * 2}`)
  })

  it('stretches the picked note with Legato, or every note when none is picked', async () => {
    const { seen, lane } = setup()
    const user = userEvent.setup()
    lane()[0].focus()
    await user.click(screen.getByRole('button', { name: 'Legato' }))
    expect(seen.at(-1)?.notes.map((n) => n.length)).toEqual([STEPS_PER_BEAT * 2, 2])

    lane()[0].focus()
    await user.keyboard('{Escape}')
    await user.click(screen.getByRole('button', { name: 'Legato' }))
    const total = 8 * STEPS_PER_BEAT
    expect(seen.at(-1)?.notes.map((n) => n.length)).toEqual([STEPS_PER_BEAT * 2, total - STEPS_PER_BEAT * 2])
  })

  it('has one slider per note in the velocity lane, which writes a level from the keys', async () => {
    const { seen, lane } = setup()
    const sliders = lane()
    expect(
      sliders.map((s) => [
        s.getAttribute('aria-label')?.replace(/^Velocity of \S+, /, ''),
        s.getAttribute('aria-valuenow'),
      ]),
    ).toEqual([
      ['step 1', '100'],
      [`step ${STEPS_PER_BEAT * 2 + 1}`, '100'],
    ])
    expect(sliders.map((s) => s.tabIndex)).toEqual([0, -1])

    const user = userEvent.setup()
    sliders[0].focus()
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(seen.at(-1)?.notes[0]).toEqual({ step: 0, length: 2, midi: 60, velocity: 0.9 })
    expect(screen.getByRole('textbox', { name: 'Note velocity' })).toHaveProperty('value', '90%')
    await user.keyboard('{Home}')
    expect(seen.at(-1)?.notes[0].velocity).toBe(0.01)
    await user.keyboard('{End}')
    expect(seen.at(-1)?.notes[0]).toEqual({ step: 0, length: 2, midi: 60 })
    await user.keyboard('{ArrowRight}')
    expect(sliders[1]).toBe(document.activeElement)
    expect(sliders.map((s) => s.tabIndex)).toEqual([-1, 0])
  })

  it('changes the length of the note of a line with Shift and the arrow keys by a grid cell, with Alt by a step, within the track', async () => {
    const { seen, lane, container } = setup()
    const user = userEvent.setup()
    const cell = STEPS_PER_BEAT / 4
    lane()[0].focus()
    await user.keyboard('{Shift>}{ArrowRight}{ArrowRight}{/Shift}')
    expect(seen.at(-1)?.notes[0].length).toBe(2 + 2 * cell)
    await user.keyboard('{Shift>}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{/Shift}')
    expect(seen.at(-1)?.notes[0].length).toBe(cell)
    await user.keyboard('{Alt>}{Shift>}{ArrowRight}{/Shift}{/Alt}')
    expect(seen.at(-1)?.notes[0].length).toBe(cell + 1)
    expect(container.querySelector<HTMLElement>('.roll-velocity-note')?.style.gridColumn).toBe(`2 / span ${cell + 1}`)
  })

  it('puts the velocity lane beside the grid in one stack, with no scroll container of its own', () => {
    const { container } = setup()
    const stack = container.querySelector('.roll-stack')!
    expect([...stack.children].map((c) => c.className)).toEqual(['roll', 'roll-velocity'])
    expect(container.querySelector('[role="grid"] .roll-velocity')).toBeNull()
  })

  it('has no New notes control in the toolbar', () => {
    setup()
    expect(screen.queryByText('New notes')).toBeNull()
    expect(screen.queryByRole('radio', { name: '1/16' })).toBeNull()
  })
})

describe('the gestures of the roll', () => {
  const track = (): MelodyTrack => ({ ...pianoRoll(1), notes: [{ step: 0, length: 4, midi: 60 }] })

  function setup() {
    const seen: MelodyTrack[] = []
    function Held() {
      const [held, setHeld] = useState(track())
      return (
        <Module
          track={held}
          open
          onChange={(t) => {
            seen.push(t)
            setHeld(t)
          }}
        />
      )
    }
    const { container } = renderUi(<Held />)
    const cell = (midi: number, step: number) =>
      container.querySelector<HTMLElement>(`[role="gridcell"][data-row="${127 - midi}"][data-col="${step}"]`)!
    const note = () => container.querySelector<HTMLElement>('.roll-note')!
    return { seen, container, cell, note, user: userEvent.setup() }
  }

  it('picks a note with a click and leaves it as it is, and clears the pick with a click on empty space', async () => {
    const { seen, cell, note, user } = setup()
    await user.click(note())
    expect(note().classList.contains('picked')).toBe(true)
    await user.click(cell(70, 40))
    expect(note().classList.contains('picked')).toBe(false)
    expect(seen).toHaveLength(0)
  })

  it('adds a note of the new notes length with a double click on empty space, snapped to a 16th', async () => {
    const { seen, cell, container, user } = setup()
    await user.click(cell(70, 41))
    expect(seen).toHaveLength(0)
    await user.dblClick(cell(70, 41))
    expect(seen.at(-1)?.notes.at(-1)).toEqual({ step: 40, length: STEPS_PER_BEAT / 4, midi: 70 })
    expect(container.querySelectorAll('.roll-note')).toHaveLength(2)
  })

  it('deletes a note with a double click on it', async () => {
    const { seen, note, user } = setup()
    await user.dblClick(note())
    expect(seen.at(-1)?.notes).toEqual([])
  })

  it('adds with one click on empty space and deletes with one click on a note in draw mode, which the B key toggles', async () => {
    const { seen, cell, note, user } = setup()
    const draw = screen.getByRole('button', { name: 'Draw mode' })
    expect(draw.getAttribute('aria-pressed')).toBe('false')
    await user.click(draw)
    expect(draw.getAttribute('aria-pressed')).toBe('true')
    await user.click(cell(70, 40))
    expect(seen.at(-1)?.notes).toHaveLength(2)
    await user.click(note())
    expect(seen.at(-1)?.notes).toEqual([{ step: 40, length: STEPS_PER_BEAT / 4, midi: 70 }])

    cell(70, 3).focus()
    await user.keyboard('b')
    expect(draw.getAttribute('aria-pressed')).toBe('false')
    await user.keyboard('b')
    expect(draw.getAttribute('aria-pressed')).toBe('true')
  })

  it('ignores a press that travels, so a pan or a drag never adds or deletes a note', () => {
    const { seen, cell } = setup()
    for (let k = 0; k < 2; k++) {
      fireEvent.pointerDown(cell(70, 40), { pointerId: 1, button: 0, clientX: 10, clientY: 10 })
      fireEvent.pointerUp(cell(70, 40), { pointerId: 1, button: 0, clientX: 80, clientY: 10 })
    }
    fireEvent.pointerDown(cell(70, 40), { pointerId: 2, button: 0, clientX: 10, clientY: 10 })
    fireEvent.pointerCancel(cell(70, 40), { pointerId: 2 })
    fireEvent.pointerUp(cell(70, 40), { pointerId: 2, button: 0, clientX: 10, clientY: 10 })
    expect(seen).toHaveLength(0)
  })

  it('adds and deletes with Enter on the keyboard, with no snapping', async () => {
    const { seen, cell, user } = setup()
    cell(70, 41).focus()
    await user.keyboard('{Enter}')
    expect(seen.at(-1)?.notes.at(-1)).toEqual({ step: 41, length: STEPS_PER_BEAT / 4, midi: 70 })
    cell(70, 41).focus()
    await user.keyboard('{Enter}')
    expect(seen.at(-1)?.notes).toHaveLength(1)
  })

  async function chooseGrid(user: ReturnType<typeof userEvent.setup>, label: string) {
    if (!screen.queryByRole('dialog', { name: 'More' }))
      await user.click(screen.getAllByRole('button', { hidden: true }).find((b) => b.textContent === 'More')!)
    const menu = await screen.findByRole('dialog', { name: 'More' })
    const grid = within(menu).getByRole('combobox', { name: 'Grid' })
    await user.click(grid)
    await user.click(within(menu).getByRole('option', { name: label }))
    return menu
  }

  it('keeps the Grid in the More menu, 1/16 to begin with, and offers 1/32 only where a step can hold it', async () => {
    const { user } = setup()
    await user.click(screen.getAllByRole('button', { hidden: true }).find((b) => b.textContent === 'More')!)
    const menu = await screen.findByRole('dialog', { name: 'More' })
    const grid = within(menu).getByRole('combobox', { name: 'Grid' })
    expect(grid).toHaveProperty('value', '1/16')
    await user.click(grid)
    const options = within(menu)
      .getAllByRole('option')
      .map((o) => o.textContent)
    expect(options).toEqual(STEPS_PER_BEAT >= 8 ? ['1/4', '1/8', '1/16', '1/32'] : ['1/4', '1/8', '1/16'])
  })

  it('writes the grid on the track, and nothing for the default sixteenth', async () => {
    const { seen, user } = setup()
    await chooseGrid(user, '1/8')
    expect(seen.at(-1)?.grid).toBe(0.5)
    await chooseGrid(user, '1/32')
    expect(seen.at(-1)?.grid).toBe(0.125)
    await chooseGrid(user, '1/16')
    expect(seen.at(-1)).not.toHaveProperty('grid')
  })

  it('adds a note one grid cell long from the grid line at or before the click, whatever the grid', async () => {
    const { seen, cell, user } = setup()
    await chooseGrid(user, '1/8')
    await user.dblClick(cell(70, 45))
    expect(seen.at(-1)?.notes.at(-1)).toEqual({ step: 44, length: STEPS_PER_BEAT / 2, midi: 70 })
    await chooseGrid(user, '1/4')
    await user.dblClick(cell(72, 45))
    expect(seen.at(-1)?.notes.find((n) => n.midi === 72)).toEqual({ step: 40, length: STEPS_PER_BEAT, midi: 72 })
  })

  it('clamps a new note to the end of the track', async () => {
    const { seen, cell, user } = setup()
    await chooseGrid(user, '1/4')
    const last = 8 * STEPS_PER_BEAT - 1
    await user.dblClick(cell(70, last))
    const added = seen.at(-1)?.notes.at(-1)
    expect(added?.step).toBe(8 * STEPS_PER_BEAT - STEPS_PER_BEAT)
    expect((added?.step ?? 0) + (added?.length ?? 0)).toBeLessThanOrEqual(8 * STEPS_PER_BEAT)
  })
})
