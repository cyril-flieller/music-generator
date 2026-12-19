// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { DraftNumberInput, DraftTextInput } from './DraftInputs'

describe('DraftTextInput', () => {
  it('commits a changed name on Enter, trimmed', async () => {
    const onCommit = vi.fn()
    renderUi(<DraftTextInput aria-label="Name" value="Verse" onCommit={onCommit} />)
    const input = screen.getByLabelText('Name')
    await userEvent.type(input, ' two  {Enter}')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('Verse two')
  })

  it('commits on blur', async () => {
    const onCommit = vi.fn()
    renderUi(<DraftTextInput aria-label="Name" value="Verse" onCommit={onCommit} />)
    await userEvent.type(screen.getByLabelText('Name'), '!')
    await userEvent.tab()
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('Verse!')
  })

  it('drops the edit on Escape, and an empty or unchanged name', async () => {
    const onCommit = vi.fn()
    renderUi(<DraftTextInput aria-label="Name" value="Verse" onCommit={onCommit} />)
    const input = screen.getByLabelText<HTMLInputElement>('Name')
    await userEvent.type(input, '!{Escape}')
    expect(input.value).toBe('Verse')
    await userEvent.clear(input)
    await userEvent.tab()
    await userEvent.click(input)
    await userEvent.tab()
    expect(onCommit).not.toHaveBeenCalled()
  })
})

describe('DraftNumberInput', () => {
  const field = (props: Partial<Parameters<typeof DraftNumberInput>[0]> = {}) => {
    const onCommit = vi.fn()
    renderUi(<DraftNumberInput aria-label="Tempo" value={90} min={40} max={200} onCommit={onCommit} {...props} />)
    return { onCommit, input: screen.getByLabelText<HTMLInputElement>('Tempo') }
  }

  it('commits a number inside the range as it is typed', async () => {
    const { onCommit, input } = field()
    await userEvent.clear(input)
    await userEvent.type(input, '120')
    expect(onCommit).toHaveBeenLastCalledWith(120)
  })

  it('commits the clamped number when the field is left out of range', async () => {
    const { onCommit, input } = field()
    await userEvent.clear(input)
    await userEvent.type(input, '300')
    expect(onCommit).not.toHaveBeenCalled()
    await userEvent.tab()
    expect(onCommit).toHaveBeenLastCalledWith(200)
  })

  it('goes back to the value when the field is left empty', async () => {
    const { onCommit, input } = field()
    await userEvent.clear(input)
    await userEvent.tab()
    expect(onCommit).not.toHaveBeenCalled()
    expect(input.value).toBe('90')
  })
})
