// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendDrone } from '../../audio'
import { defaultDrone } from '../../song/scene'
import { renderDrone } from '../../test/droneView'
import { PartialsEditor } from './PartialsEditor'

vi.mock('../../audio', () => ({ sendDrone: vi.fn() }))
vi.mock('./useLoop', () => ({ useLoopCanvas: () => {}, useLoopEffect: () => {} }))

let frames: FrameRequestCallback[] = []
const runFrame = () => {
  const run = frames
  frames = []
  run.forEach((cb) => cb(0))
}

beforeEach(() => {
  frames = []
  vi.mocked(sendDrone).mockClear()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => vi.unstubAllGlobals())

const partial = (n: number) => screen.getByRole('slider', { name: `Partial ${n}` })

const rect = () => {
  const group = screen.getByRole('group', { name: 'Partials' })
  group.getBoundingClientRect = () => ({ left: 0, top: 0, width: 160, height: 100, right: 160, bottom: 100 }) as DOMRect
  group.setPointerCapture = () => {}
  group.releasePointerCapture = () => {}
  return group
}

const pointer = (el: Element, type: string, x: number, y: number) =>
  fireEvent(el, new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }) as unknown as PointerEvent)

describe('PartialsEditor', () => {
  it('names sixteen bars with their value', () => {
    renderDrone(<PartialsEditor />)
    expect(screen.getAllByRole('slider')).toHaveLength(16)
    expect(partial(3).getAttribute('aria-valuetext')).toBe(`${defaultDrone().partials[2]}%`)
    expect(partial(1).getAttribute('aria-valuenow')).toBe('96')
  })

  it('has one bar in the tab order, the selected one', () => {
    renderDrone(<PartialsEditor />)
    const tabbable = screen.getAllByRole('slider').filter((s) => s.tabIndex === 0)
    expect(tabbable).toEqual([partial(1)])
  })

  it('sets a bar with up and down, one action per key, by 2, 1 with shift and 10 with the page keys', () => {
    const { sent } = renderDrone(<PartialsEditor />)
    fireEvent.keyDown(partial(2), { key: 'ArrowDown' })
    fireEvent.keyDown(partial(2), { key: 'ArrowUp', shiftKey: true })
    fireEvent.keyDown(partial(2), { key: 'PageUp' })
    const base = defaultDrone().partials
    expect(sent.map((a) => (a as { patch: { partials: number[] } }).patch.partials[1])).toEqual([
      base[1] - 2,
      base[1] + 1,
      base[1] + 10,
    ])
    expect(sent.every((a) => a.type === 'drone/patch')).toBe(true)
  })

  it('goes to the ends with Home and End, and does nothing past them', () => {
    const { sent } = renderDrone(<PartialsEditor />)
    fireEvent.keyDown(partial(1), { key: 'Home' })
    fireEvent.keyDown(partial(1), { key: 'End' })
    const values = sent.map((a) => (a as { patch: { partials: number[] } }).patch.partials[0])
    expect(values).toEqual([0, 100])
  })

  it('does not send a key that changes nothing', () => {
    const drone = { ...defaultDrone(), partials: Array.from({ length: 16 }, () => 100) }
    const { sent } = renderDrone(<PartialsEditor />, { drone })
    fireEvent.keyDown(partial(4), { key: 'ArrowUp' })
    expect(sent).toEqual([])
  })

  it('moves to the next and previous bar with the side arrows', () => {
    renderDrone(<PartialsEditor />)
    partial(1).focus()
    fireEvent.keyDown(partial(1), { key: 'ArrowRight' })
    expect(document.activeElement).toBe(partial(2))
    expect(partial(2).tabIndex).toBe(0)
    expect(partial(1).tabIndex).toBe(-1)
    fireEvent.keyDown(partial(2), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(partial(1))
    fireEvent.keyDown(partial(1), { key: 'ArrowLeft' })
    expect(document.activeElement).toBe(partial(1))
  })

  it('paints across bars and stores the whole table once, on release', () => {
    const { sent } = renderDrone(<PartialsEditor />)
    const group = rect()
    pointer(group, 'pointerdown', 5, 50)
    pointer(group, 'pointermove', 45, 20)
    pointer(group, 'pointermove', 95, 20)
    expect(sent).toEqual([])
    expect(partial(10).getAttribute('aria-valuenow')).toBe('80')
    pointer(group, 'pointerup', 95, 20)
    expect(sent).toHaveLength(1)
    const partials = (sent[0] as { patch: { partials: number[] } }).patch.partials
    expect(partials[0]).toBe(50)
    expect(partials[9]).toBe(80)
    expect(partials[4]).toBe(80)
    expect(partials[2]).toBeGreaterThan(50)
    expect(partials[2]).toBeLessThan(80)
    expect(partials[12]).toBe(defaultDrone().partials[12])
  })

  it('puts the bars back when the pointer is cancelled', () => {
    const { sent } = renderDrone(<PartialsEditor />)
    const group = rect()
    pointer(group, 'pointerdown', 5, 50)
    pointer(group, 'pointermove', 95, 20)
    pointer(group, 'pointercancel', 95, 20)
    expect(sent).toEqual([])
    expect(partial(1).getAttribute('aria-valuenow')).toBe('96')
  })

  it('is heard while it is painted when the scene plays, and not when it is stopped', () => {
    const playing = renderDrone(<PartialsEditor />, { playing: true })
    const group = rect()
    pointer(group, 'pointerdown', 5, 50)
    pointer(group, 'pointermove', 45, 20)
    runFrame()
    expect(sendDrone).toHaveBeenCalledTimes(1)
    expect(vi.mocked(sendDrone).mock.calls[0][0]).toMatchObject({ type: 'patch', fade: 0.05 })
    playing.unmount()
    vi.mocked(sendDrone).mockClear()
    renderDrone(<PartialsEditor />, { playing: false })
    const idle = rect()
    pointer(idle, 'pointerdown', 5, 50)
    pointer(idle, 'pointermove', 45, 20)
    runFrame()
    expect(sendDrone).not.toHaveBeenCalled()
  })
})
