import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DroneLoop } from './loop'

let queue: Map<number, FrameRequestCallback>
let next: number

const flush = (now = 16) => {
  const run = [...queue.values()]
  queue.clear()
  run.forEach((cb) => cb(now))
}

beforeEach(() => {
  queue = new Map()
  next = 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    queue.set(++next, cb)
    return next
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => queue.delete(id))
})

afterEach(() => vi.unstubAllGlobals())

describe('DroneLoop', () => {
  it('draws one still frame, however many redraws are asked, while nothing plays', () => {
    const loop = new DroneLoop()
    const draw = vi.fn()
    loop.add(draw)
    loop.redraw()
    loop.redraw()
    flush()
    expect(draw).toHaveBeenCalledTimes(1)
    expect(draw.mock.calls[0][0].playing).toBe(false)
    expect(queue.size).toBe(0)
  })

  it('keeps asking for frames while it plays, and stops when it does not', () => {
    const loop = new DroneLoop()
    const draw = vi.fn()
    loop.add(draw)
    flush()
    loop.set({ playing: true })
    flush(16)
    flush(32)
    flush(48)
    expect(draw.mock.calls.length).toBe(4)
    loop.set({ playing: false })
    flush(64)
    const calls = draw.mock.calls.length
    flush(80)
    expect(draw.mock.calls.length).toBe(calls)
    expect(queue.size).toBe(0)
  })

  it.each([
    ['the tab is hidden', { visible: false }],
    ['the module is off screen', { inView: false }],
    ['the player asks for less motion', { reduced: true }],
  ])('does not run when %s', (_name, gate) => {
    const loop = new DroneLoop()
    loop.add(vi.fn())
    loop.set({ playing: true })
    flush()
    loop.set(gate)
    flush()
    expect(loop.running).toBe(false)
    expect(queue.size).toBe(0)
  })

  it('paints one still frame of a playing drone under reduced motion, then rests', () => {
    const loop = new DroneLoop()
    const draw = vi.fn()
    loop.add(draw)
    loop.set({ playing: true, reduced: true })
    flush()
    expect(draw).toHaveBeenCalled()
    expect(draw.mock.calls.at(-1)?.[0].playing).toBe(true)
    expect(queue.size).toBe(0)
  })

  it('stops for good once disposed', () => {
    const loop = new DroneLoop()
    const draw = vi.fn()
    loop.add(draw)
    loop.set({ playing: true })
    loop.dispose()
    flush()
    expect(draw).not.toHaveBeenCalled()
  })
})
