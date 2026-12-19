// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../../test/dom'
import { defaultMelody } from '../../song/scene'
import type { SceneMelody } from '../../song/types'
import { resolveMelodyState } from '../../theory/melodyState'
import { ImprovControls } from './ImprovControls'

function setup(patch: Partial<SceneMelody> = {}, { piano = false } = {}) {
  const options = { ...defaultMelody(), ...patch }
  const onChange = vi.fn()
  const onGenerate = vi.fn()
  const view = renderUi(
    <ImprovControls
      options={options}
      state={resolveMelodyState(options, { piano })}
      hasPenta
      keyPositions={[]}
      positionSystem="3nps"
      positionIndex={0}
      followHint="On: D Dorian over Dm. Off: C major throughout."
      onChange={onChange}
      onGenerate={onGenerate}
    />,
  )
  return { ...view, onChange, onGenerate }
}

const openMore = async () => {
  // jsdom keeps the icon tile and the text button of the pair in the DOM, one of them hidden by its breakpoint class.
  const more = screen.getAllByRole('button', { hidden: true }).find((b) => b.textContent === 'More')!
  await userEvent.click(more)
  await screen.findByText('Play', { selector: 'p, div, span' })
}

describe('ImprovControls', () => {
  it('puts the play mode, the pattern, Create track and More in the header, in that order', () => {
    setup({ neckMode: 'positions' })
    const header = screen.getByRole('radiogroup', { name: 'Play mode' }).closest('.mantine-Group-root')!
    const order = [...header.querySelectorAll('[role="radiogroup"], input[aria-label="Melody pattern"], button')]
      .filter((el) => !el.closest('[hidden], [data-hidden]') && !el.closest('[role="radiogroup"] label'))
      .map((el) => el.getAttribute('aria-label') ?? el.textContent)
    expect(order.indexOf('Play mode')).toBeLessThan(order.indexOf('Melody pattern'))
    expect(order.indexOf('Melody pattern')).toBeLessThan(order.indexOf('Create track'))
    expect(order.indexOf('Create track')).toBeLessThan(order.indexOf('More'))
    for (const name of ['Rhythm', 'Position']) expect(screen.queryByRole('combobox', { name })).toBeNull()
  })

  it('has the pattern in the header with no visible label, and Create track as a button', async () => {
    const { onChange, onGenerate } = setup()
    const pattern = screen.getByRole('combobox', { name: 'Melody pattern' })
    await userEvent.hover(pattern)
    expect(await screen.findByText('What Play does on each chord')).toBeTruthy()
    expect(screen.queryByText('Pattern')).toBeNull()
    const create = screen.getAllByRole('button', { name: 'Create track', hidden: true })
    expect(create.length).toBeGreaterThan(0)
    await userEvent.click(create[0])
    expect(onGenerate).toHaveBeenCalledOnce()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('has no Position play mode on a piano', () => {
    setup({ neckMode: 'positions' }, { piano: true })
    expect(screen.getByText('Whole keyboard')).toBeTruthy()
    expect(screen.queryByText('Position', { selector: 'label, span' })).toBeNull()
  })

  it('keeps the rhythm and the sound in More, and nothing of the pattern or Create track', async () => {
    setup()
    await openMore()
    for (const name of ['Rhythm', 'Melody sound']) expect(screen.getByRole('combobox', { name })).toBeTruthy()
    expect(screen.queryByText('What Play does on each chord')).toBeNull()
    expect(screen.queryByRole('combobox', { name: 'Pattern' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Add to piano roll' })).toBeNull()
    expect(screen.getAllByRole('combobox', { name: 'Melody pattern' })).toHaveLength(1)
  })

  it('shows Position and the outside notes choice in More, in the position mode only', async () => {
    const { onChange } = setup({ neckMode: 'positions' })
    await openMore()
    expect(screen.getByRole('combobox', { name: 'Position' })).toBeTruthy()
    expect(screen.getByText('Keeps notes in this fret area')).toBeTruthy()
    await userEvent.click(screen.getByRole('radio', { name: 'Hide', hidden: true }))
    expect(onChange).toHaveBeenCalledWith({ context: false })
  })

  it('does not offer Position in the whole neck', async () => {
    setup({ neckMode: 'scale' })
    await openMore()
    expect(screen.queryByRole('combobox', { name: 'Position' })).toBeNull()
    expect(screen.queryByText('Notes outside the position')).toBeNull()
  })

  describe('the More menu', () => {
    it('maps the follow switch to the stored follow', async () => {
      const { onChange } = setup({ follow: 'key' })
      await openMore()
      const toggle = screen.getByRole('switch', { name: /Scale follows chords/ })
      expect((toggle as HTMLInputElement).checked).toBe(false)
      await userEvent.click(toggle)
      expect(onChange).toHaveBeenCalledWith({ follow: 'chord' })
    })

    it('reads the switch as on when the scale follows the chords, and turns it off to the key', async () => {
      const { onChange } = setup({ follow: 'chord' })
      await openMore()
      const toggle = screen.getByRole('switch', { name: /Scale follows chords/ })
      expect((toggle as HTMLInputElement).checked).toBe(true)
      await userEvent.click(toggle)
      expect(onChange).toHaveBeenCalledWith({ follow: 'key' })
    })

    it('says what the switch does with the real chords', async () => {
      setup()
      await openMore()
      expect(screen.getByText('On: D Dorian over Dm. Off: C major throughout.')).toBeTruthy()
    })

    it('hides the scale settings in the triads', async () => {
      setup({ neckMode: 'triads' })
      await openMore()
      expect(screen.queryByText('Scale type')).toBeNull()
      expect(screen.queryByRole('switch', { name: /Scale follows chords/ })).toBeNull()
      expect(screen.getByText('String groups')).toBeTruthy()
    })

    it('shows the scale settings with the scale line, under Notes', async () => {
      setup({ neckMode: 'scale', arp: 'line' })
      await openMore()
      expect(screen.getByText('Scale type')).toBeTruthy()
      expect(screen.queryByText('Background scale')).toBeNull()
    })

    it('calls the scale settings a background scale for a free arpeggio on the whole neck', async () => {
      setup({ neckMode: 'scale', arp: 'alberti' })
      await openMore()
      expect(screen.getByText('Background scale')).toBeTruthy()
    })

    it('offers the other notes of the key in the triads on a guitar, and not on a piano', async () => {
      setup({ neckMode: 'triads' })
      await openMore()
      expect(screen.getByText('Other notes of the key')).toBeTruthy()
      cleanup()
      setup({ neckMode: 'triads' }, { piano: true })
      await openMore()
      expect(screen.queryByText('Other notes of the key')).toBeNull()
    })

    it('keeps at least one string group: the last one cannot be turned off', async () => {
      const { onChange } = setup({ neckMode: 'triads', stringSets: [2] })
      await openMore()
      const chips = within(document.body).getAllByRole('checkbox', { hidden: true })
      const last = chips.find((c) => (c as HTMLInputElement).checked) as HTMLInputElement
      expect(last.disabled).toBe(true)
      await userEvent.click(last)
      expect(onChange).not.toHaveBeenCalled()
      expect(screen.getByText('Triads are played on these strings. Keep at least one.')).toBeTruthy()
    })

    it('lets a string group go when another one stays', async () => {
      const { onChange } = setup({ neckMode: 'triads', stringSets: [1, 2] })
      await openMore()
      const checked = screen.getAllByRole('checkbox', { hidden: true }).filter((c) => (c as HTMLInputElement).checked)
      await userEvent.click(checked[0])
      expect(onChange).toHaveBeenCalledWith({ stringSets: [2] })
    })

    it('has no string groups or triad view on a piano', async () => {
      setup({ neckMode: 'triads' }, { piano: true })
      await openMore()
      expect(screen.queryByText('String groups')).toBeNull()
      expect(screen.queryByText('Triads on neck')).toBeNull()
    })
  })
})
