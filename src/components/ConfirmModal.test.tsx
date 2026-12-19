// @vitest-environment jsdom
import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { ConfirmModal } from './ConfirmModal'

const open = () => {
  const onClose = vi.fn()
  const onConfirm = vi.fn()
  renderUi(
    <ConfirmModal opened title="Reset?" confirmLabel="Reset it" onClose={onClose} onConfirm={onConfirm}>
      Everything goes back.
    </ConfirmModal>,
  )
  return { onClose, onConfirm }
}

describe('ConfirmModal', () => {
  it('closes and runs the answer on confirm', async () => {
    const { onClose, onConfirm } = open()
    await userEvent.click(screen.getByRole('button', { name: 'Reset it' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('only closes on cancel', async () => {
    const { onClose, onConfirm } = open()
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalledOnce()
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
