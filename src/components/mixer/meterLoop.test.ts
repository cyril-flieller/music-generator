import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  ready: false,
  peak: 0.5,
  created: [] as { target: string; dispose: ReturnType<typeof vi.fn> }[],
}))

vi.mock('../../audio', () => ({
  createMeter: (target: string) => {
    if (!state.ready) return null
    const meter = { target, read: () => ({ peak: state.peak, rms: 0.25 }), dispose: vi.fn() }
    state.created.push(meter)
    return meter
  },
}))

import { levelOf, watchedMeters, watchMeter } from './meterLoop'

let frames: FrameRequestCallback[] = []
let now = 0

const runFrame = () => {
  const run = frames
  frames = []
  now += 16
  run.forEach((cb) => cb(now))
}

beforeEach(() => {
  state.ready = false
  state.peak = 0.5
  state.created = []
  frames = []
  now = 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => {
    frames = []
  })
})

afterEach(() => vi.unstubAllGlobals())

const view = () => ({ levels: vi.fn(), clip: vi.fn() })

describe('meter loop', () => {
  it('maps amplitude to a level along the meter', () => {
    expect(levelOf(0)).toBe(0)
    expect(levelOf(10 ** (-60 / 20))).toBeCloseTo(0, 6)
    expect(levelOf(1)).toBeCloseTo(60 / 63, 6)
    expect(levelOf(10)).toBe(1)
  })

  it('runs one frame loop for every meter and stops when the last one goes', () => {
    const a = watchMeter('bass', view())
    const b = watchMeter('drums', view())
    expect(watchedMeters()).toBe(2)
    expect(frames).toHaveLength(1)
    runFrame()
    expect(frames).toHaveLength(1)
    a()
    runFrame()
    expect(frames).toHaveLength(1)
    b()
    expect(watchedMeters()).toBe(0)
    expect(frames).toHaveLength(0)
  })

  it('keeps asking for a meter until the audio has started, then reads and disposes it', () => {
    const v = view()
    const stop = watchMeter('master', v)
    runFrame()
    expect(v.levels).toHaveBeenLastCalledWith(0, 0, 0)
    state.ready = true
    for (let i = 0; i < 25; i++) runFrame()
    expect(state.created).toHaveLength(1)
    const [rms, peak] = v.levels.mock.lastCall as number[]
    expect(rms).toBeCloseTo(levelOf(0.25), 6)
    expect(peak).toBeCloseTo(levelOf(0.5), 6)
    stop()
    expect(state.created[0].dispose).toHaveBeenCalledTimes(1)
  })

  it('lights the clip light at full scale only', () => {
    const v = view()
    state.ready = true
    const stop = watchMeter('master', v)
    runFrame()
    expect(v.clip).not.toHaveBeenCalled()
    state.peak = 1
    runFrame()
    expect(v.clip).toHaveBeenCalledTimes(1)
    stop()
  })
})
