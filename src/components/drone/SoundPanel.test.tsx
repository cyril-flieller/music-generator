// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendDrone } from '../../audio'
import { defaultDrone } from '../../song/scene'
import type { SceneDrone } from '../../song/types'
import { offsetFor } from '../../theory/drone/patch'
import { renderDrone } from '../../test/droneView'
import { SoundPanel } from './SoundPanel'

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

const slider = (name: string) => screen.getByRole('slider', { name })

function grab(name: string) {
  const el = slider(name)
  const rail = el.querySelector('.mx-rail') as HTMLElement
  rail.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 20, right: 100, bottom: 20 }) as DOMRect
  el.setPointerCapture = () => {}
  el.releasePointerCapture = () => {}
  return el
}

const pointer = (el: Element, type: string, x: number) =>
  fireEvent(el, new MouseEvent(type, { clientX: x, clientY: 5, button: 0, bubbles: true }) as unknown as PointerEvent)

describe('SoundPanel layers', () => {
  it('shows Swarm, Harmonics, Air and Filter, each with a switch', () => {
    renderDrone(<SoundPanel />)
    for (const name of ['Swarm', 'Harmonics', 'Air', 'Filter']) {
      expect(screen.getByRole('group', { name })).toBeTruthy()
      expect((screen.getByRole('switch', { name }) as HTMLInputElement).checked).toBe(true)
    }
  })

  it('turns Air off with one patch of the layers', () => {
    const { sent, drone } = renderDrone(<SoundPanel />)
    fireEvent.click(screen.getByRole('switch', { name: 'Air' }))
    expect(sent).toEqual([{ type: 'drone/patch', patch: { layers: { ...drone.layers, air: false } } }])
  })

  it('writes Level, Tilt, Stretch and the Air controls as offsets, in the units of the catalog', () => {
    const { sent, drone } = renderDrone(<SoundPanel />)
    expect(slider('Harmonics tilt').getAttribute('aria-valuetext')).toMatch(/^[+-]\d+ dB\/oct$/)
    expect(slider('Harmonics stretch').getAttribute('aria-valuetext')).toMatch(/^\d+%$/)
    expect(slider('Air color').getAttribute('aria-valuetext')).toMatch(/^\d+(\.\d)? (Hz|kHz)$/)
    expect(slider('Air flutter').getAttribute('aria-valuetext')).toMatch(/^\d+%$/)
    fireEvent.keyDown(slider('Air color'), { key: 'ArrowRight' })
    const now = Number(slider('Air color').getAttribute('aria-valuenow'))
    expect(sent).toEqual([{ type: 'drone/offset', param: 'aColor', offset: offsetFor(drone, 'aColor', now + 2) }])
  })

  it('offers the four filter types', () => {
    const { sent } = renderDrone(<SoundPanel />)
    fireEvent.click(screen.getByRole('combobox', { name: 'Filter type' }))
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual(['Low pass', 'Band pass', 'Formant', 'Comb'])
    fireEvent.click(options[3])
    expect(sent).toEqual([{ type: 'drone/patch', patch: { filter: 'comb' } }])
  })

  it('shows a comb filter as Comb and not as a special extra option', () => {
    renderDrone(<SoundPanel />, { drone: { ...defaultDrone(), filter: 'comb' } })
    expect((screen.getByRole('combobox', { name: 'Filter type' }) as HTMLInputElement).value).toBe('Comb')
  })
})

describe('SoundPanel audible preview', () => {
  it('sends the preview patch to the engine while a slider is dragged and the scene plays, once per frame', () => {
    const { sent, drone } = renderDrone(<SoundPanel />, { playing: true })
    const el = grab('Swarm level')
    pointer(el, 'pointerdown', 20)
    pointer(el, 'pointermove', 40)
    pointer(el, 'pointermove', 70)
    expect(sendDrone).not.toHaveBeenCalled()
    runFrame()
    expect(sendDrone).toHaveBeenCalledTimes(1)
    const [event] = vi.mocked(sendDrone).mock.calls[0]
    expect(event).toMatchObject({ type: 'patch', fade: 0.05 })
    expect((event as { patch: typeof drone }).patch.offsets.swLevel).toBe(offsetFor(drone, 'swLevel', 70))
    expect(sent).toEqual([])
    pointer(el, 'pointerup', 70)
    expect(sent).toEqual([{ type: 'drone/offset', param: 'swLevel', offset: offsetFor(drone, 'swLevel', 70) }])
  })

  it('sends the committed patch again when the drag is cancelled', () => {
    const { drone } = renderDrone(<SoundPanel />, { playing: true })
    const el = grab('Swarm level')
    pointer(el, 'pointerdown', 20)
    pointer(el, 'pointermove', 70)
    runFrame()
    pointer(el, 'pointercancel', 70)
    runFrame()
    expect(vi.mocked(sendDrone).mock.calls.at(-1)?.[0]).toMatchObject({ type: 'patch', patch: drone })
  })

  it('sends nothing to the engine while the scene is stopped', () => {
    renderDrone(<SoundPanel />, { playing: false })
    const el = grab('Swarm level')
    pointer(el, 'pointerdown', 20)
    pointer(el, 'pointermove', 70)
    runFrame()
    pointer(el, 'pointerup', 70)
    expect(sendDrone).not.toHaveBeenCalled()
  })
})

describe('SoundPanel grain', () => {
  const tracks = [
    { id: 4, name: 'Lead' },
    { id: 7, name: 'Pad line' },
  ]

  it('has a Grain card with its switch, lock and four sliders in the units of the catalog', () => {
    renderDrone(<SoundPanel />)
    expect(screen.getByRole('group', { name: 'Grain' })).toBeTruthy()
    expect((screen.getByRole('switch', { name: 'Grain' }) as HTMLInputElement).checked).toBe(true)
    expect(slider('Grain size').getAttribute('aria-valuetext')).toMatch(/^\d+ ms$/)
    expect(slider('Grain density').getAttribute('aria-valuetext')).toMatch(/^\d+ \/s$/)
    expect(slider('Grain scatter').getAttribute('aria-valuetext')).toMatch(/^\d+ st$/)
    expect(slider('Grain level').getAttribute('aria-valuetext')).toMatch(/^\d+%$/)
  })

  it('offers Harmonics, Swarm, Chords module and one entry per track of the scene', () => {
    renderDrone(<SoundPanel />, { tracks })
    fireEvent.click(screen.getByRole('combobox', { name: 'Grain source' }))
    const options = within(screen.getByRole('listbox')).getAllByRole('option')
    expect(options.map((o) => o.textContent)).toEqual([
      'Harmonics',
      'Swarm',
      'Chords module',
      'Track: Lead',
      'Track: Pad line',
    ])
  })

  it('stores a track source with its id, and a fixed one without', () => {
    const { sent } = renderDrone(<SoundPanel />, { tracks })
    fireEvent.click(screen.getByRole('combobox', { name: 'Grain source' }))
    fireEvent.click(screen.getByRole('option', { name: 'Track: Pad line' }))
    expect(sent).toEqual([{ type: 'drone/patch', patch: { grain: { source: 'track', track: 7 } } }])
    fireEvent.click(screen.getByRole('combobox', { name: 'Grain source' }))
    fireEvent.click(screen.getByRole('option', { name: 'Chords module' }))
    expect(sent[1]).toEqual({ type: 'drone/patch', patch: { grain: { source: 'chords', track: null } } })
  })

  it('shows the track that is stored', () => {
    renderDrone(<SoundPanel />, { tracks, drone: { ...defaultDrone(), grain: { source: 'track', track: 4 } } })
    expect((screen.getByRole('combobox', { name: 'Grain source' }) as HTMLInputElement).value).toBe('Track: Lead')
  })
})

describe('SoundPanel locks', () => {
  it('has a lock per layer, named for what Vary keeps in it', () => {
    renderDrone(<SoundPanel />)
    expect(
      screen.getByRole('button', { name: 'Lock Swarm: Vary keeps its level, voices, detune and shape' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Lock Harmonics: Vary keeps its partials, level, tilt and stretch' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Lock Grain: Vary keeps its level, size, density and scatter' }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lock Air: Vary keeps its level, color and flutter' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Lock Filter: Vary keeps its cutoff, resonance and drive' })).toBeTruthy()
  })

  it('writes the locks as one patch, and shows a locked layer as pressed', () => {
    const { sent, drone } = renderDrone(<SoundPanel />)
    fireEvent.click(screen.getByRole('button', { name: /^Lock Air/ }))
    expect(sent).toEqual([{ type: 'drone/patch', patch: { locks: { ...drone.locks, air: true } } }])
  })

  it('shows a locked layer as pressed', () => {
    const base = defaultDrone()
    renderDrone(<SoundPanel />, { drone: { ...base, locks: { ...base.locks, filter: true } } })
    expect(screen.getByRole('button', { name: /^Lock Filter/ }).getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByRole('button', { name: /^Lock Swarm/ }).getAttribute('aria-pressed')).toBe('false')
  })
})

describe('SoundPanel modulated sliders', () => {
  const base = defaultDrone()
  const moved: SceneDrone = { ...base, routes: [{ cutoff: 60 }, {}, {}, { cutoff: -20, res: 10 }] }

  it('draws the swept range of a slider in the color of the modulator that moves it most', () => {
    const { container } = renderDrone(<SoundPanel />, { drone: moved })
    const param = slider('Filter cutoff').closest('.drone-param') as HTMLElement
    expect(param.querySelector('.mx-range')).not.toBeNull()
    expect(param.style.getPropertyValue('--mod-range')).toBe('var(--mod-1)')
    const res = slider('Filter resonance').closest('.drone-param') as HTMLElement
    expect(res.style.getPropertyValue('--mod-range')).toBe('var(--mod-4)')
    expect((slider('Swarm level').closest('.drone-param') as HTMLElement).querySelector('.mx-range')).toBeNull()
    expect(container.querySelectorAll('.mx-live')).toHaveLength(2)
  })

  it('has no range and no marker on a slider nothing moves', () => {
    const { container } = renderDrone(<SoundPanel />)
    expect(container.querySelector('.mx-range, .mx-live')).toBeNull()
  })
})
