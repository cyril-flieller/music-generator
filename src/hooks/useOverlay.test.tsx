// @vitest-environment jsdom
import { fireEvent } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderUi } from '../test/dom'
import { claimedByOverlay, useOverlay } from './useOverlay'

function Probe({ opened }: { opened: boolean }) {
  useOverlay(opened)
  return null
}

// Whether the key press was claimed when it reached the document.
const press = () => {
  let claimed = false
  const read = (e: Event) => {
    claimed = claimedByOverlay(e)
  }
  document.addEventListener('keydown', read, true)
  fireEvent.keyDown(document.body, { key: 'Escape' })
  document.removeEventListener('keydown', read, true)
  return claimed
}

describe('useOverlay', () => {
  it('claims a key press while any registered overlay is open', () => {
    const view = renderUi(
      <>
        <Probe opened />
        <Probe opened={false} />
      </>,
    )
    expect(press()).toBe(true)
    view.rerender(<Probe opened={false} />)
    expect(press()).toBe(false)
  })

  it('lets go when the overlay unmounts', () => {
    const view = renderUi(<Probe opened />)
    expect(press()).toBe(true)
    view.unmount()
    expect(press()).toBe(false)
  })
})
