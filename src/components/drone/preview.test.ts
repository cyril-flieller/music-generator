import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultDrone } from '../../song/scene'
import { Preview } from './preview'

let frames: Map<number, FrameRequestCallback>
let next: number
const runFrame = () => {
  const run = [...frames.values()]
  frames.clear()
  run.forEach((cb) => cb(0))
}

beforeEach(() => {
  frames = new Map()
  next = 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frames.set(++next, cb)
    return next
  })
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id))
})

afterEach(() => vi.unstubAllGlobals())

const committed = defaultDrone()
const held = (puck: [number, number]) => ({ ...committed, puck })

function setup(sounding = true) {
  const send = vi.fn()
  const state = { sounding }
  const preview = new Preview(
    () => committed,
    () => state.sounding,
    send,
  )
  return { preview, send, state }
}

describe('Preview', () => {
  it('sends the latest patch once per frame while the scene plays', () => {
    const { preview, send } = setup()
    preview.preview(held([0.1, 0.1]))
    preview.preview(held([0.2, 0.2]))
    preview.preview(held([0.3, 0.3]))
    expect(send).not.toHaveBeenCalled()
    runFrame()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send).toHaveBeenCalledWith({ type: 'patch', patch: held([0.3, 0.3]), fade: 0.05 }, 0)
    preview.preview(held([0.4, 0.4]))
    runFrame()
    expect(send).toHaveBeenCalledTimes(2)
  })

  it('sends nothing while nothing sounds', () => {
    const { preview, send } = setup(false)
    preview.preview(held([0.1, 0.1]))
    preview.cancel()
    runFrame()
    expect(send).not.toHaveBeenCalled()
  })

  it('stops sending when the scene stops in the middle of a drag', () => {
    const { preview, send, state } = setup()
    preview.preview(held([0.1, 0.1]))
    state.sounding = false
    runFrame()
    expect(send).not.toHaveBeenCalled()
  })

  it('sends the committed patch again, on the next frame, when a drag is cancelled', () => {
    const { preview, send } = setup()
    preview.preview(held([0.1, 0.1]))
    runFrame()
    preview.preview(held([0.5, 0.5]))
    preview.cancel()
    runFrame()
    expect(send).toHaveBeenCalledTimes(2)
    expect(send).toHaveBeenLastCalledWith({ type: 'patch', patch: committed, fade: 0.05 }, 0)
  })

  it('sends the waiting patch at once when the drag ends, and nothing after', () => {
    const { preview, send } = setup()
    preview.preview(held([0.6, 0.6]))
    preview.settle()
    expect(send).toHaveBeenCalledTimes(1)
    expect(send.mock.calls[0][0].patch.puck).toEqual([0.6, 0.6])
    runFrame()
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('has nothing to send at the end of a drag that moved nothing', () => {
    const { preview, send } = setup()
    preview.settle()
    expect(send).not.toHaveBeenCalled()
  })

  it('drops a waiting patch when disposed', () => {
    const { preview, send } = setup()
    preview.preview(held([0.1, 0.1]))
    preview.dispose()
    runFrame()
    expect(send).not.toHaveBeenCalled()
  })
})
