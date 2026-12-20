// @vitest-environment jsdom
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { InlineName } from './InlineName'

const setup = () => {
  const onCommit = vi.fn()
  renderUi(<InlineName label="Part name" maxLength={40} value="Verse" onCommit={onCommit} />)
  return { onCommit, pencil: () => screen.getByRole('button', { name: 'Rename Verse' }) }
}

describe('InlineName', () => {
  it('is plain text with a pencil, and no field', () => {
    const { pencil } = setup()
    expect(screen.getByText('Verse')).toBeTruthy()
    expect(screen.queryByLabelText('Part name')).toBeNull()
    expect(pencil()).toBeTruthy()
  })

  it('does not edit when the text is clicked', async () => {
    setup()
    await userEvent.click(screen.getByText('Verse'))
    expect(screen.queryByLabelText('Part name')).toBeNull()
  })

  it('turns into a focused field with its text selected when the pencil is clicked', async () => {
    const { pencil } = setup()
    await userEvent.click(pencil())
    const input = screen.getByLabelText<HTMLInputElement>('Part name')
    expect(document.activeElement).toBe(input)
    expect(input.value).toBe('Verse')
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(5)
  })

  it('commits on Enter and puts the focus back on the pencil', async () => {
    const { onCommit, pencil } = setup()
    await userEvent.click(pencil())
    await userEvent.keyboard('Chorus{Enter}')
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('Chorus')
    expect(screen.queryByLabelText('Part name')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(pencil()))
  })

  it('restores the name on Escape, commits nothing and puts the focus back on the pencil', async () => {
    const { onCommit, pencil } = setup()
    await userEvent.click(pencil())
    await userEvent.keyboard('Chorus{Escape}')
    expect(onCommit).not.toHaveBeenCalled()
    expect(screen.getByText('Verse')).toBeTruthy()
    await waitFor(() => expect(document.activeElement).toBe(pencil()))
  })

  it('commits on blur without taking the focus back', async () => {
    const { onCommit, pencil } = setup()
    await userEvent.click(pencil())
    await userEvent.keyboard('Bridge')
    await userEvent.tab()
    expect(onCommit).toHaveBeenCalledExactlyOnceWith('Bridge')
    expect(document.activeElement).not.toBe(pencil())
  })
})
