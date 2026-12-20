// @vitest-environment jsdom
import userEvent from '@testing-library/user-event'
import { screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { ProgressionPicker, type PickerGroup } from './ProgressionPicker'

const groups: PickerGroup[] = [
  {
    items: [
      { value: 'random', label: 'Randomize chords', detail: 'New chords from the scale', action: true },
      { value: 'Pop axis', label: 'Pop axis', detail: 'I V vi IV', romans: ['I', 'V', 'vi', 'IV'], feel: 'Pop' },
    ],
  },
]

async function open(value: string, hint?: string) {
  const user = userEvent.setup()
  const onChoose = vi.fn()
  renderUi(<ProgressionPicker value={value} label="Shown" groups={groups} hint={hint} onChoose={onChoose} />)
  await user.click(screen.getByRole('button', { name: 'Shown' }))
  return { user, onChoose }
}

describe('ProgressionPicker', () => {
  it('never marks the randomize action as the current choice', async () => {
    await open('random')
    expect(await screen.findByRole('option', { name: /Randomize chords/ })).toHaveProperty('ariaSelected', 'false')
    expect(screen.getByRole('option', { name: /Pop axis/ })).toHaveProperty('ariaSelected', 'false')
  })

  it('marks the current preset', async () => {
    await open('Pop axis')
    expect(await screen.findByRole('option', { name: /Pop axis/ })).toHaveProperty('ariaSelected', 'true')
    expect(screen.getByRole('option', { name: /Randomize chords/ })).toHaveProperty('ariaSelected', 'false')
  })

  it('hands the randomize action to the caller', async () => {
    const { user, onChoose } = await open('random')
    await user.click(await screen.findByRole('option', { name: /Randomize chords/ }))
    expect(onChoose).toHaveBeenCalledWith('random')
  })

  it('shows the hint it is given', async () => {
    await open('random', 'No presets for 12 chords')
    expect(await screen.findByText('No presets for 12 chords')).toBeTruthy()
  })
})
