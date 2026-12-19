// @vitest-environment jsdom
import { createEvent, fireEvent, screen } from '@testing-library/react'
import { useRef } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderUi } from '../test/dom'
import { useReorder } from './useReorder'

function List({ onMove }: { onMove: (from: number, to: number) => void }) {
  const list = useRef<HTMLUListElement>(null)
  const reorder = useReorder({ container: list, onMove, ignoreTouch: 'input' })
  return (
    <ul ref={list}>
      {['a', 'b', 'c'].map((name, i) => {
        const { dragOver, lifted, drag } = reorder.item(i)
        return (
          <li key={name} data-reorder-index={i} data-over={dragOver} data-lifted={lifted} draggable {...drag}>
            {name}
          </li>
        )
      })}
    </ul>
  )
}

const dragEvent = (type: 'dragStart' | 'dragOver' | 'drop' | 'dragEnd', el: Element) => {
  const event = createEvent[type](el)
  Object.defineProperty(event, 'dataTransfer', { value: { effectAllowed: '', setDragImage: vi.fn() } })
  fireEvent(el, event)
}

describe('useReorder with a mouse', () => {
  it('moves the dragged item to the one it is dropped on', () => {
    const onMove = vi.fn()
    renderUi(<List onMove={onMove} />)
    dragEvent('dragStart', screen.getByText('a'))
    dragEvent('dragOver', screen.getByText('c'))
    expect(screen.getByText('c').dataset.over).toBe('true')
    dragEvent('drop', screen.getByText('c'))
    expect(onMove).toHaveBeenCalledWith(0, 2)
    expect(screen.getByText('c').dataset.over).toBe('false')
  })

  it('does nothing when it is dropped on itself or when nothing was dragged', () => {
    const onMove = vi.fn()
    renderUi(<List onMove={onMove} />)
    dragEvent('dragOver', screen.getByText('b'))
    expect(screen.getByText('b').dataset.over).toBe('false')
    dragEvent('drop', screen.getByText('b'))
    dragEvent('dragStart', screen.getByText('b'))
    dragEvent('drop', screen.getByText('b'))
    expect(onMove).not.toHaveBeenCalled()
  })

  it('forgets the drag when it ends outside', () => {
    const onMove = vi.fn()
    renderUi(<List onMove={onMove} />)
    dragEvent('dragStart', screen.getByText('a'))
    dragEvent('dragEnd', screen.getByText('a'))
    dragEvent('drop', screen.getByText('c'))
    expect(onMove).not.toHaveBeenCalled()
  })
})

describe('useReorder with the keyboard', () => {
  const key = (name: string, k: string, init: object = { altKey: true }) =>
    fireEvent.keyDown(screen.getByText(name), { key: k, ...init })

  it('moves an item one place with Alt and an arrow key', () => {
    const onMove = vi.fn()
    renderUi(<List onMove={onMove} />)
    key('b', 'ArrowLeft')
    expect(onMove).toHaveBeenLastCalledWith(1, 0)
    key('b', 'ArrowRight')
    expect(onMove).toHaveBeenLastCalledWith(1, 2)
  })

  it('stays put at the ends and without Alt', () => {
    const onMove = vi.fn()
    renderUi(<List onMove={onMove} />)
    key('a', 'ArrowLeft')
    key('c', 'ArrowRight')
    key('b', 'ArrowLeft', {})
    key('b', 'ArrowLeft', { altKey: true, shiftKey: true })
    expect(onMove).not.toHaveBeenCalled()
  })
})
