// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { beforeEach, describe, expect, it } from 'vitest'
import {
  FX_PRESETS,
  MAX_FX,
  channelOf,
  getSolo,
  newSlot,
  resetMix,
  setChannel,
  setSolo,
  type Bus,
  type FxSlot,
  type FxType,
} from '../../audio'
import { songWith } from '../../song/fixtures'
import type { PartId } from '../../song/types'
import { renderUi } from '../../test/dom'
import { MoreMenu } from '../MoreMenu'
import { setPanelSlot } from '../panelSlot'
import { ModuleChannelContext, OpenInMixerContext } from './MixerContext'
import { MixerPanel, type MixerTrackInfo } from './MixerPanel'

interface HarnessProps {
  page?: 'scene' | 'song'
  compact?: boolean
  tracks?: MixerTrackInfo[]
  song?: ReturnType<typeof songWith>
  playingPartId?: PartId | null
  initial?: Bus | null
}

function Harness({
  page = 'scene',
  compact = false,
  tracks = [],
  song = songWith([]),
  playingPartId = null,
  initial = null,
}: HarnessProps) {
  const [pick, setPick] = useState<{ bus: Bus | null; slot: number | null }>({ bus: initial, slot: null })
  const [inspecting, setInspecting] = useState(false)
  return (
    <OpenInMixerContext
      value={(bus) => {
        setPick({ bus, slot: 0 })
        setInspecting(true)
      }}
    >
      <ModuleChannelContext value={{ bus: 'drums', label: 'Drums' }}>
        <MoreMenu>
          <span>Drum options</span>
        </MoreMenu>
      </ModuleChannelContext>
      <MixerPanel
        open
        compact={compact}
        page={page}
        modules={['bass', 'drums', 'melody']}
        tracks={tracks}
        song={song}
        playingPartId={playingPartId}
        selected={pick.bus}
        slot={pick.slot}
        inspecting={inspecting}
        onSelect={(bus, slot) => setPick({ bus, slot })}
        onInspect={setInspecting}
        onClose={() => {}}
        transport={{ playing: false, onPlay: () => {}, onStop: () => {} }}
      />
    </OpenInMixerContext>
  )
}

beforeEach(() => {
  resetMix()
  const slot = document.createElement('div')
  document.body.append(slot)
  setPanelSlot(slot)
})

const strip = (name: string) => screen.getByRole('group', { name })
const addAll = (types: FxType[]): FxSlot[] => types.map((t, i) => newSlot(t, i + 1))
const fxTypes = (bus: Bus) => channelOf(bus).fx.map((s) => s.type)

describe('solo', () => {
  it('lets several channels play alone and offers Clear solo while any is soloed', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    expect(screen.queryByRole('button', { name: 'Clear solo' })).toBeNull()

    await user.click(within(strip('Bass')).getByRole('button', { name: 'Solo Bass' }))
    await user.click(within(strip('Drums')).getByRole('button', { name: 'Solo Drums' }))
    expect([...getSolo()].sort()).toEqual(['bass', 'drums'])
    expect(within(strip('Bass')).getByRole('button', { name: 'Solo Bass' }).getAttribute('aria-pressed')).toBe('true')

    await user.click(within(strip('Bass')).getByRole('button', { name: 'Solo Bass' }))
    expect([...getSolo()]).toEqual(['drums'])

    await user.click(screen.getByRole('button', { name: 'Clear solo' }))
    expect(getSolo().size).toBe(0)
    expect(screen.queryByRole('button', { name: 'Clear solo' })).toBeNull()
  })

  it('shows Clear solo when a channel was soloed from elsewhere', () => {
    setSolo('chords', true)
    renderUi(<Harness />)
    expect(screen.getByRole('button', { name: 'Clear solo' })).toBeTruthy()
  })
})

describe('reset mixer', () => {
  it('asks first, then resets the mix and clears solo', async () => {
    const user = userEvent.setup()
    setChannel('bass', { volume: 0.4, muted: true })
    setSolo('drums', true)
    renderUi(<Harness />)

    await user.click(screen.getByRole('button', { name: 'Mixer options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Reset mixer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reset the mixer?' })
    expect(channelOf('bass').volume).toBe(0.4)

    await user.click(within(dialog).getByRole('button', { name: 'Reset mixer' }))
    expect(channelOf('bass')).toMatchObject({ volume: 1, muted: false })
    expect(getSolo().size).toBe(0)
  })

  it('does nothing when the confirmation is cancelled', async () => {
    const user = userEvent.setup()
    setChannel('bass', { volume: 0.4 })
    renderUi(<Harness />)
    await user.click(screen.getByRole('button', { name: 'Mixer options' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Reset mixer' }))
    const dialog = await screen.findByRole('dialog', { name: 'Reset the mixer?' })
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(channelOf('bass').volume).toBe(0.4)
  })
})

describe('slot buttons', () => {
  const slots = (name: string) => within(strip(name)).getAllByRole('button', { name: /^Slot \d/ })
  const slot = (name: string, n: number) => slots(name)[n - 1]
  const iconOf = (el: HTMLElement) => el.querySelector('svg')?.getAttribute('class') ?? ''

  it('shows four slots per channel in chain order, filled ones first', () => {
    renderUi(<Harness />)
    expect(slots('Drums').map((b) => b.getAttribute('aria-label'))).toEqual([
      'Slot 1: Compressor, On',
      'Slot 2: Reverb, On',
      'Slot 3: empty',
      'Slot 4: empty',
    ])
    expect(slots('Chords')).toHaveLength(MAX_FX)
  })

  it('gives every effect type its own icon and empty slots a plus', () => {
    setChannel('bass', { fx: addAll(['compressor', 'drive', 'chorus', 'delay']) })
    setChannel('melody', { fx: addAll(['filter', 'tremolo', 'reverb']) })
    renderUi(<Harness />)
    const icons = [...slots('Bass'), ...slots('Melody').slice(0, 3)].map(iconOf)
    expect(new Set(icons).size).toBe(7)
    expect(icons.every((i) => !i.includes('tabler-icon-plus'))).toBe(true)
    expect(iconOf(slot('Melody', 4))).toContain('tabler-icon-plus')
    expect(slot('Melody', 4).hasAttribute('data-empty')).toBe(true)
  })

  it('names the preset and the state in the label', () => {
    const preset = FX_PRESETS.compressor.find((p) => p.name === 'Squash')!
    const fx = channelOf('drums').fx.map((s, i) =>
      i === 0 ? ({ ...s, on: false, params: { ...preset.params } } as FxSlot) : s,
    )
    setChannel('drums', { fx })
    renderUi(<Harness />)
    expect(slot('Drums', 1).getAttribute('aria-label')).toBe('Slot 1: Compressor, Squash, Bypassed')
  })

  it('dims a bypassed slot', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    expect(slot('Drums', 1).hasAttribute('data-bypassed')).toBe(false)
    await user.click(slot('Drums', 1))
    await user.click(screen.getByRole('switch', { name: 'On' }))
    expect(slot('Drums', 1).hasAttribute('data-bypassed')).toBe(true)
    expect(slot('Drums', 2).hasAttribute('data-bypassed')).toBe(false)
  })

  it('opens the panel of the slot that was clicked and marks it selected', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    expect(screen.getByText('Pick an effect slot on a channel to edit it.')).toBeTruthy()
    await user.click(slot('Drums', 2))
    const panel = screen.getByRole('region', { name: 'Drums, effect 2' })
    expect(within(panel).getByRole('combobox', { name: 'Effect type' }).getAttribute('value')).toBe('Reverb')
    expect(slot('Drums', 2).getAttribute('aria-pressed')).toBe('true')
    expect(slot('Drums', 1).getAttribute('aria-pressed')).toBe('false')
    expect(slot('Bass', 1).getAttribute('aria-pressed')).toBe('false')
    await user.click(slot('Drums', 1))
    expect(screen.getByRole('region', { name: 'Drums, effect 1' })).toBeTruthy()
  })

  it('selects the channel from its body without opening a slot', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    await user.click(within(strip('Bass')).getByText('Bass'))
    expect(strip('Bass').classList.contains('selected')).toBe(true)
    expect(screen.getByText('Pick an effect slot on a channel to edit it.')).toBeTruthy()
  })
})

describe('effect panel', () => {
  const panel = (name = 'Drums', n = 1) => screen.getByRole('region', { name: `${name}, effect ${n}` })
  const open = async (user: ReturnType<typeof userEvent.setup>, name: string, n: number) => {
    await user.click(within(strip(name)).getByRole('button', { name: new RegExp(`^Slot ${n}:`) }))
    return panel(name, n)
  }

  it('adds an effect from an empty slot through the type picker', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const empty = await open(user, 'Drums', 3)
    expect(within(empty).getByText(/Empty slot/)).toBeTruthy()
    await user.click(within(empty).getByRole('combobox', { name: 'Effect type' }))
    await user.click(await screen.findByRole('option', { name: /Delay/ }))
    expect(fxTypes('drums')).toEqual(['compressor', 'reverb', 'delay'])
    expect(panel('Drums', 3)).toBeTruthy()
    expect(within(strip('Drums')).getByRole('button', { name: 'Slot 3: Delay, On' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('sends a click on a later empty slot to the first free position', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    await user.click(within(strip('Drums')).getByRole('button', { name: 'Slot 4: empty' }))
    expect(panel('Drums', 3)).toBeTruthy()
    expect(within(strip('Drums')).getByRole('button', { name: 'Slot 3: empty' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('changes the type of the effect in place and keeps its position', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 1)
    await user.click(within(p).getByRole('combobox', { name: 'Effect type' }))
    await user.click(await screen.findByRole('option', { name: /Filter/ }))
    expect(fxTypes('drums')).toEqual(['filter', 'reverb'])
    expect(channelOf('drums').fx[0].id).toBe(1)
  })

  it('disables Reverb in the picker while another slot has one', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const empty = await open(user, 'Drums', 3)
    await user.click(within(empty).getByRole('combobox', { name: 'Effect type' }))
    expect((await screen.findByRole('option', { name: /Reverb/ })).getAttribute('data-combobox-disabled')).toBe('true')
    expect(screen.getByRole('option', { name: /Filter/ }).getAttribute('data-combobox-disabled')).toBeNull()
  })

  it('keeps Reverb selectable on the slot that holds it, and offers it again when none is left', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const own = await open(user, 'Drums', 2)
    await user.click(within(own).getByRole('combobox', { name: 'Effect type' }))
    expect((await screen.findByRole('option', { name: /Reverb/ })).getAttribute('data-combobox-disabled')).toBeNull()
    await user.keyboard('{Escape}')
    await user.click(within(own).getByRole('button', { name: 'Remove Reverb' }))
    const free = await open(user, 'Drums', 2)
    await user.click(within(free).getByRole('combobox', { name: 'Effect type' }))
    expect((await screen.findByRole('option', { name: /Reverb/ })).getAttribute('data-combobox-disabled')).toBeNull()
  })

  it('removes the effect and keeps the position, which shows the effect that moved in', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 1)
    await user.click(within(p).getByRole('button', { name: 'Remove Compressor' }))
    expect(fxTypes('drums')).toEqual(['reverb'])
    expect(
      within(strip('Drums')).getByRole('button', { name: 'Slot 1: Reverb, On' }).getAttribute('aria-pressed'),
    ).toBe('true')
    expect(within(strip('Drums')).getByRole('button', { name: 'Slot 2: empty' })).toBeTruthy()
    expect(within(panel('Drums', 1)).getByRole('button', { name: 'Remove Reverb' })).toBeTruthy()
  })

  it('shows the type picker after the last effect is removed', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 2)
    await user.click(within(p).getByRole('button', { name: 'Remove Reverb' }))
    expect(fxTypes('drums')).toEqual(['compressor'])
    expect(within(strip('Drums')).getByRole('button', { name: 'Slot 2: empty' }).getAttribute('aria-pressed')).toBe(
      'true',
    )
    expect(within(panel('Drums', 2)).getByText(/Empty slot/)).toBeTruthy()
  })

  it('moves the effect left and right and the selection follows it', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 1)
    expect(within(p).getByRole('button', { name: 'Move Compressor left' }).hasAttribute('disabled')).toBe(true)
    await user.click(within(p).getByRole('button', { name: 'Move Compressor right' }))
    expect(fxTypes('drums')).toEqual(['reverb', 'compressor'])
    expect(within(strip('Drums')).getByRole('button', { name: 'Slot 1: Reverb, On' })).toBeTruthy()
    const moved = panel('Drums', 2)
    expect(
      within(strip('Drums')).getByRole('button', { name: 'Slot 2: Compressor, On' }).getAttribute('aria-pressed'),
    ).toBe('true')
    expect(within(moved).getByRole('button', { name: 'Move Compressor right' }).hasAttribute('disabled')).toBe(true)
    await user.click(within(moved).getByRole('button', { name: 'Move Compressor left' }))
    expect(fxTypes('drums')).toEqual(['compressor', 'reverb'])
  })

  it('bypasses the effect', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 1)
    await user.click(within(p).getByRole('switch', { name: 'On' }))
    expect(channelOf('drums').fx.map((s) => s.on)).toEqual([false, true])
    expect(within(p).getByRole('switch', { name: 'Bypassed' })).toBeTruthy()
    expect(within(strip('Drums')).getByRole('button', { name: 'Slot 1: Compressor, Bypassed' })).toBeTruthy()
  })

  it('edits a number param from the keyboard, with the value in its unit', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 1)
    const threshold = within(p).getByRole('slider', { name: 'Threshold' })
    expect(threshold.getAttribute('aria-valuetext')).toBe('−22 dB')
    fireEvent.keyDown(threshold, { key: 'ArrowRight' })
    const slot = channelOf('drums').fx[0]
    expect(slot.type === 'compressor' && slot.params.threshold).toBe(-21)
    fireEvent.doubleClick(threshold)
    expect(channelOf('drums').fx[0].params).toMatchObject({ threshold: -20 })
  })

  it('edits an enum param', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 2)
    await user.click(within(p).getByRole('radio', { name: 'Plate' }))
    expect(channelOf('drums').fx[1].params).toMatchObject({ space: 'plate' })
  })

  it('applies a preset and shows its name on the slot', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    const p = await open(user, 'Drums', 1)
    await user.click(within(p).getByRole('button', { name: 'Presets' }))
    await user.click(await screen.findByRole('menuitem', { name: 'Squash' }))
    expect(channelOf('drums').fx[0].params).toMatchObject({ ratio: 12, threshold: -34 })
    expect(within(strip('Drums')).getByRole('button', { name: 'Slot 1: Compressor, Squash, On' })).toBeTruthy()
  })
})

describe('Open in mixer', () => {
  it('selects the channel and opens its first slot', async () => {
    const user = userEvent.setup()
    renderUi(<Harness />)
    expect(screen.getByText('Pick an effect slot on a channel to edit it.')).toBeTruthy()
    await user.click(screen.getAllByRole('button', { name: 'More' })[0])
    await user.click(await screen.findByRole('button', { name: 'Open in mixer' }))
    expect(screen.getByRole('region', { name: 'Drums, effect 1' })).toBeTruthy()
    expect(strip('Drums').classList.contains('selected')).toBe(true)
    expect(strip('Bass').classList.contains('selected')).toBe(false)
  })

  it('opens on the type picker when the channel has no effect', async () => {
    const user = userEvent.setup()
    setChannel('drums', { fx: [] })
    renderUi(<Harness />)
    await user.click(screen.getAllByRole('button', { name: 'More' })[0])
    await user.click(await screen.findByRole('button', { name: 'Open in mixer' }))
    expect(within(screen.getByRole('region', { name: 'Drums, effect 1' })).getByText(/Empty slot/)).toBeTruthy()
  })
})

describe('song page', () => {
  const song = songWith([[1, 2], [3], [1, 4]])
  const [first, second] = song.parts

  it('lists the fixed channels once and the tracks grouped by part, without duplicates', () => {
    renderUi(<Harness page="song" song={song} />)
    const names = [...document.querySelectorAll('.mx-cluster-name')].map((n) => n.textContent)
    expect(names).toEqual(['Instruments', 'Part 1', 'Part 2', 'Part 3'])
    const strips = [...document.querySelectorAll('.mx-strip[data-bus]')].map((n) => (n as HTMLElement).dataset.bus)
    expect(strips).toEqual(['chords', 'bass', 'drums', 'melody', 'track-1', 'track-2', 'track-3', 'track-4'])
    expect(screen.getAllByRole('group', { name: 'Piano roll 1' })).toHaveLength(1)
  })

  it('marks the part that plays and its tracks, and leaves the selection alone', () => {
    renderUi(<Harness page="song" song={song} playingPartId={second.id} initial="bass" />)
    const tags = screen.getAllByText('Now playing')
    expect(tags).toHaveLength(1)
    expect(tags[0].closest('.mx-cluster-head')?.textContent).toContain('Part 2')
    expect(document.querySelector('.mx-strip[data-playing]')?.getAttribute('data-bus')).toBe('track-3')
    expect(strip('Bass').classList.contains('selected')).toBe(true)
    expect(first.id).not.toBe(second.id)
  })

  it('marks a track in the part that plays even when it is listed under an earlier part', () => {
    renderUi(<Harness page="song" song={song} playingPartId={song.parts[2].id} />)
    const marked = [...document.querySelectorAll('.mx-strip[data-playing]')].map((n) => n.getAttribute('data-bus'))
    expect(marked).toEqual(['track-1', 'track-4'])
    expect(screen.getAllByText('Now playing')).toHaveLength(1)
  })

  it('shows no marker while the song is not playing', () => {
    renderUi(<Harness page="song" song={song} />)
    expect(screen.queryByText('Now playing')).toBeNull()
  })
})

describe('phone sheet', () => {
  it('lists rows with four slot buttons each and opens the panel of the slot that was tapped', async () => {
    const user = userEvent.setup()
    renderUi(<Harness compact tracks={[{ id: 7, name: 'Lead' }]} />)
    const dialog = await screen.findByRole('dialog', { name: 'Mixer' })
    expect(within(dialog).getByRole('group', { name: 'Master' })).toBeTruthy()
    const row = within(dialog).getByRole('group', { name: 'Drums' })
    expect(within(row).getAllByRole('button', { name: /^Slot \d/ })).toHaveLength(MAX_FX)
    expect(within(dialog).queryByRole('slider', { name: 'Drums pan' })).toBeNull()

    await user.click(within(row).getByRole('button', { name: 'Slot 2: Reverb, On' }))
    expect(within(dialog).getByRole('region', { name: 'Drums, effect 2' })).toBeTruthy()
    expect(within(dialog).getByRole('slider', { name: 'Drums pan' })).toBeTruthy()
    expect(within(dialog).queryByRole('group', { name: 'Lead' })).toBeNull()
    expect(within(dialog).getByRole('button', { name: 'Slot 2: Reverb, On' }).getAttribute('aria-pressed')).toBe('true')

    await user.click(within(dialog).getByRole('button', { name: 'Slot 1: Compressor, On' }))
    expect(within(dialog).getByRole('region', { name: 'Drums, effect 1' })).toBeTruthy()

    await user.click(within(dialog).getByRole('button', { name: 'Back' }))
    expect(within(dialog).getByRole('group', { name: 'Lead' })).toBeTruthy()
  })

  it('adds an effect to an empty slot from the panel', async () => {
    const user = userEvent.setup()
    renderUi(<Harness compact />)
    const dialog = await screen.findByRole('dialog', { name: 'Mixer' })
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Bass' })).getByRole('button', { name: 'Slot 2: empty' }),
    )
    await user.click(within(dialog).getByRole('combobox', { name: 'Effect type' }))
    await user.click(await screen.findByRole('option', { name: /Chorus/ }))
    expect(fxTypes('bass')).toEqual(['compressor', 'chorus'])
    expect(within(dialog).getByRole('region', { name: 'Bass, effect 2' })).toBeTruthy()
  })

  it('switches channel from the panel and lands on its first slot', async () => {
    const user = userEvent.setup()
    renderUi(<Harness compact />)
    const dialog = await screen.findByRole('dialog', { name: 'Mixer' })
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Drums' })).getByRole('button', { name: 'Slot 2: Reverb, On' }),
    )
    await user.click(within(dialog).getByRole('combobox', { name: 'Channel' }))
    await user.click(await screen.findByRole('option', { name: 'Bass' }))
    expect(within(dialog).getByRole('region', { name: 'Bass, effect 1' })).toBeTruthy()
  })

  it('opens straight on the first slot of the channel asked for', async () => {
    const user = userEvent.setup()
    renderUi(<Harness compact />)
    await user.click(screen.getAllByRole('button', { name: 'More' })[0])
    await user.click(await screen.findByRole('button', { name: 'Open in mixer' }))
    await waitFor(() => expect(screen.getByRole('region', { name: 'Drums, effect 1' })).toBeTruthy())
  })
})
