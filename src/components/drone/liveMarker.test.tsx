// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defaultDrone } from '../../song/scene'
import type { SceneDrone } from '../../song/types'
import { renderDrone } from '../../test/droneView'
import { ParamSlider } from './ParamSlider'
import { heardValue, withRoute } from './motion'
import { paramAt } from '../../theory/drone/patch'

vi.mock('../../audio', () => ({ sendDrone: vi.fn() }))

let frames: FrameRequestCallback[] = []
const runFrame = (now = 0) => {
  const run = frames
  frames = []
  run.forEach((cb) => cb(now))
}

beforeEach(() => {
  frames = []
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => {})
})
afterEach(() => vi.unstubAllGlobals())

const base = defaultDrone()
const drone: SceneDrone = {
  ...base,
  path: { ...base.path, mode: 'still' },
  mods: {
    ...base.mods,
    waves: [{ ...base.mods.waves[0], sync: false, seconds: 10, shape: 'sine', skew: 50 }, base.mods.waves[1]],
  },
  routes: withRoute([{}, {}, {}, {}], 0, 'cutoff', 40),
}

const marker = () => document.querySelector<HTMLElement>('.mx-live')!

describe('the marker of the value heard now', () => {
  it('is hidden while nothing sounds', () => {
    renderDrone(<ParamSlider param="cutoff" group="Filter" />, { drone })
    runFrame()
    expect(marker().hasAttribute('data-heard')).toBe(false)
  })

  it('shows at the modulated value while the scene plays, put there by the loop', () => {
    const { view } = renderDrone(<ParamSlider param="cutoff" group="Filter" />, { drone, playing: true })
    expect(marker().hasAttribute('data-heard')).toBe(false)
    view.canvases.loop.set({ playing: true })
    runFrame(0)
    expect(marker().hasAttribute('data-heard')).toBe(true)
    const heard = heardValue(drone, 'cutoff', { bars: 3, seconds: 7, bpm: 100 })!
    expect(Number(marker().style.getPropertyValue('--at'))).toBeCloseTo(heard / 100, 5)
    expect(heard).not.toBeCloseTo(paramAt(drone, 'cutoff', drone.puck), 1)
  })
})
