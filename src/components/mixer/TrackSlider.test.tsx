// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../../test/dom'
import { unitScale } from '../drone/scales'
import { TrackSlider } from './TrackSlider'

function Harness({ onCommit, onCancel }: { onCommit?: (v: number) => void; onCancel?: () => void }) {
  const [value, setValue] = useState(50)
  return (
    <TrackSlider
      scale={unitScale}
      value={value}
      label="Test"
      valueText={String(value)}
      onChange={(v) => setValue(v)}
      onCommit={onCommit}
      onCancel={onCancel}
    />
  )
}

const slider = () => screen.getByRole('slider', { name: 'Test' })

function grabRail() {
  const rail = slider().querySelector('.mx-rail') as HTMLElement
  rail.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20 }) as DOMRect
  slider().setPointerCapture = () => {}
  slider().releasePointerCapture = () => {}
}

const pointer = (type: string, clientX: number) =>
  fireEvent(
    slider(),
    new MouseEvent(type, { clientX, clientY: 5, button: 0, bubbles: true }) as unknown as PointerEvent,
  )

describe('TrackSlider onCommit', () => {
  it('commits after every key press with the new value', () => {
    const onCommit = vi.fn()
    renderUi(<Harness onCommit={onCommit} />)
    fireEvent.keyDown(slider(), { key: 'ArrowRight' })
    fireEvent.keyDown(slider(), { key: 'ArrowRight', shiftKey: true })
    expect(onCommit.mock.calls).toEqual([[52], [53]])
  })

  it('commits once, with the last value, when a drag ends', () => {
    const onCommit = vi.fn()
    renderUi(<Harness onCommit={onCommit} />)
    grabRail()
    pointer('pointerdown', 20)
    pointer('pointermove', 40)
    pointer('pointermove', 70)
    expect(onCommit).not.toHaveBeenCalled()
    pointer('pointerup', 70)
    expect(onCommit).toHaveBeenCalledTimes(1)
    expect(onCommit).toHaveBeenCalledWith(70)
  })

  it('does not commit a drag the system cancels, and says so', () => {
    const onCommit = vi.fn()
    const onCancel = vi.fn()
    renderUi(<Harness onCommit={onCommit} onCancel={onCancel} />)
    grabRail()
    pointer('pointerdown', 20)
    pointer('pointermove', 60)
    pointer('pointercancel', 60)
    expect(onCommit).not.toHaveBeenCalled()
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('works as before without a commit callback', () => {
    renderUi(<Harness />)
    fireEvent.keyDown(slider(), { key: 'ArrowRight' })
    expect(slider().getAttribute('aria-valuenow')).toBe('52')
  })
})

describe('TrackSlider markers', () => {
  it('draws a modulation range and a live value only when given', () => {
    const { container, rerender } = renderUi(
      <TrackSlider scale={unitScale} value={50} label="Test" valueText="50" onChange={() => {}} />,
    )
    expect(container.querySelector('.mx-range, .mx-live')).toBeNull()
    rerender(
      <TrackSlider
        scale={unitScale}
        value={50}
        label="Test"
        valueText="50"
        onChange={() => {}}
        range={{ from: 20, to: 80 }}
        live={65}
      />,
    )
    expect(container.querySelector('.mx-range')).not.toBeNull()
    expect(container.querySelector('.mx-live')).not.toBeNull()
  })
})
