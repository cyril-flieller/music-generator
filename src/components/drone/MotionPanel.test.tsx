// @vitest-environment jsdom
import { fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendDrone } from '../../audio'
import { defaultDrone } from '../../song/scene'
import type { DroneRoutes, SceneDrone } from '../../theory/droneTypes'
import { renderDrone, renderLiveDrone } from '../../test/droneView'
import { MotionPanel } from './MotionPanel'
import { withRoute } from './motion'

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

const empty = (): DroneRoutes => [{}, {}, {}, {}]
const routed = (...routes: [number, Parameters<typeof withRoute>[2], number][]): SceneDrone => ({
  ...defaultDrone(),
  routes: routes.reduce((r, [m, dest, amount]) => withRoute(r, m as 0, dest, amount), empty()),
})

const slider = (name: string) => screen.getByRole('slider', { name })

function grab(name: string) {
  const el = slider(name)
  const rail = el.querySelector('.mx-rail') as HTMLElement
  rail.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 20, right: 200, bottom: 20 }) as DOMRect
  el.setPointerCapture = () => {}
  el.releasePointerCapture = () => {}
  return el
}

const pointer = (el: Element, type: string, x: number) =>
  fireEvent(el, new MouseEvent(type, { clientX: x, clientY: 5, button: 0, bubbles: true }) as unknown as PointerEvent)

describe('MotionPanel modulators', () => {
  it('shows the four modulators, each with its number and its route count', () => {
    renderDrone(<MotionPanel title="Motion" />, {
      drone: routed([0, 'cutoff', 40], [0, 'pitch', 10], [3, 'level', -50]),
    })
    for (const name of ['Wave 1', 'Wave 2', 'Drift 3', 'Follow 4'])
      expect(screen.getByRole('group', { name })).toBeTruthy()
    const card = (name: string) => screen.getByRole('group', { name })
    expect(within(card('Wave 1')).getByText('1')).toBeTruthy()
    expect(within(card('Wave 1')).getByText('2 routes')).toBeTruthy()
    expect(within(card('Wave 2')).getByText('0 routes')).toBeTruthy()
    expect(within(card('Follow 4')).getByText('1 route')).toBeTruthy()
    expect(within(card('Drift 3')).getByText('3')).toBeTruthy()
  })

  it('draws every curve as an image with a name', () => {
    renderDrone(<MotionPanel />)
    for (const name of ['Wave 1', 'Wave 2', 'Drift 3', 'Follow 4'])
      expect(screen.getByRole('img', { name: `${name} over time` })).toBeTruthy()
  })

  it('changes the shape of a wave with one patch of the modulators', () => {
    const { sent, drone } = renderDrone(<MotionPanel />)
    const shape = screen.getByRole('radiogroup', { name: 'Wave 2 shape' })
    fireEvent.click(within(shape).getByLabelText('Square'))
    expect(sent).toEqual([
      {
        type: 'drone/patch',
        patch: { mods: { ...drone.mods, waves: [drone.mods.waves[0], { ...drone.mods.waves[1], shape: 'square' }] } },
      },
    ])
  })

  it('switches a cycle between bars and seconds, and each shows its own unit', () => {
    const { sent, drone } = renderDrone(<MotionPanel />)
    expect(slider('Wave 1 cycle').getAttribute('aria-valuetext')).toBe('4 bars')
    expect(slider('Wave 2 cycle').getAttribute('aria-valuetext')).toBe('9.0 s')
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Wave 1 timing' })).getByLabelText('Seconds'))
    expect(sent).toEqual([
      {
        type: 'drone/patch',
        patch: { mods: { ...drone.mods, waves: [{ ...drone.mods.waves[0], sync: false }, drone.mods.waves[1]] } },
      },
    ])
  })

  it('moves a cycle one stop per key press and stores each one', () => {
    const { sent, drone } = renderDrone(<MotionPanel />)
    fireEvent.keyDown(slider('Wave 1 cycle'), { key: 'ArrowRight' })
    expect(sent).toEqual([
      {
        type: 'drone/patch',
        patch: { mods: { ...drone.mods, waves: [{ ...drone.mods.waves[0], bars: 6 }, drone.mods.waves[1]] } },
      },
    ])
  })

  it('sets the source, rise and fall of Follow, and the smoothing of Drift', () => {
    const { sent, drone } = renderDrone(<MotionPanel />)
    expect(slider('Follow 4 rise').getAttribute('aria-valuetext')).toBe('10 ms')
    expect(slider('Follow 4 fall').getAttribute('aria-valuetext')).toBe('600 ms')
    fireEvent.keyDown(slider('Follow 4 rise'), { key: 'ArrowRight' })
    const rise = (sent[0] as { patch: { mods: SceneDrone['mods'] } }).patch.mods.follow.rise
    expect(rise).toBeGreaterThan(10)
    expect(rise).toBeLessThanOrEqual(400)
    fireEvent.keyDown(slider('Drift 3 smooth'), { key: 'ArrowRight' })
    expect((sent[1] as { patch: { mods: SceneDrone['mods'] } }).patch.mods.drift.smooth).toBe(
      drone.mods.drift.smooth + 2,
    )
  })

  it('hears a modulator drag while the scene plays, and stores it once on release', () => {
    const { sent } = renderDrone(<MotionPanel />, { playing: true })
    const el = grab('Wave 1 skew')
    pointer(el, 'pointerdown', 20)
    pointer(el, 'pointermove', 150)
    runFrame()
    expect(sendDrone).toHaveBeenCalledTimes(1)
    expect(vi.mocked(sendDrone).mock.calls[0][0]).toMatchObject({ type: 'patch', fade: 0.05 })
    expect(sent).toEqual([])
    pointer(el, 'pointerup', 150)
    expect(sent).toHaveLength(1)
  })

  it('locks the motion against Vary', () => {
    const { sent, drone } = renderDrone(<MotionPanel />)
    const lock = screen.getByRole('button', { name: /^Lock Motion: Vary keeps the modulators and their routes$/ })
    expect(lock.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(lock)
    expect(sent).toEqual([{ type: 'drone/patch', patch: { locks: { ...drone.locks, motion: true } } }])
  })
})

describe('MotionPanel routes', () => {
  it('lists only the active routes of a modulator, with their amounts', () => {
    renderDrone(<MotionPanel />, { drone: routed([0, 'cutoff', 40], [0, 'pitch', -10]) })
    const list = screen.getByRole('list', { name: 'Wave 1 routes' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(slider('Wave 1 to Pitch').getAttribute('aria-valuetext')).toBe('-10')
    expect(slider('Wave 1 to Cutoff').getAttribute('aria-valuetext')).toBe('+40')
    expect(screen.getAllByText('No route yet.')).toHaveLength(3)
  })

  it('adds a route from the menu at +30, with one patch, and puts the focus on its slider', () => {
    const { sent } = renderLiveDrone(<MotionPanel />)
    fireEvent.click(screen.getByRole('button', { name: 'Add route to Drift 3' }))
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent)
    expect(items).toEqual([
      'Pitch',
      'Detune',
      'Tilt',
      'Grain size',
      'Scatter',
      'Cutoff',
      'Resonance',
      'Drive',
      'Width',
      'Level',
    ])
    fireEvent.click(screen.getByRole('menuitem', { name: 'Resonance' }))
    expect(sent).toEqual([{ type: 'drone/patch', patch: { routes: [{}, {}, { res: 30 }, {}] } }])
    expect(document.activeElement).toBe(slider('Drift 3 to Resonance'))
  })

  it('leaves out of the menu what the modulator already moves', () => {
    renderDrone(<MotionPanel />, { drone: routed([2, 'res', 30]) })
    fireEvent.click(screen.getByRole('button', { name: 'Add route to Drift 3' }))
    expect(screen.queryByRole('menuitem', { name: 'Resonance' })).toBeNull()
    expect(screen.getAllByRole('menuitem')).toHaveLength(9)
  })

  it('removes a route with its button and drops the key', () => {
    const { sent } = renderLiveDrone(<MotionPanel />, { drone: routed([0, 'cutoff', 40], [0, 'pitch', -10]) })
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wave 1 to Pitch' }))
    expect(sent).toEqual([{ type: 'drone/patch', patch: { routes: [{ cutoff: 40 }, {}, {}, {}] } }])
    expect(screen.queryByRole('slider', { name: 'Wave 1 to Pitch' })).toBeNull()
  })

  it('moves the focus to the next route when one goes, then to the previous, then to the menu button', () => {
    renderLiveDrone(<MotionPanel />, { drone: routed([0, 'pitch', 10], [0, 'cutoff', 20], [0, 'drive', 30]) })
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wave 1 to Pitch' }))
    expect(document.activeElement).toBe(slider('Wave 1 to Cutoff'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wave 1 to Drive' }))
    expect(document.activeElement).toBe(slider('Wave 1 to Cutoff'))
    fireEvent.click(screen.getByRole('button', { name: 'Remove Wave 1 to Cutoff' }))
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add route to Wave 1' }))
  })

  it('removes a route with Delete on its slider', () => {
    const { sent } = renderLiveDrone(<MotionPanel />, { drone: routed([1, 'width', 60]) })
    fireEvent.keyDown(slider('Wave 2 to Width'), { key: 'Delete' })
    expect(sent).toEqual([{ type: 'drone/patch', patch: { routes: empty() } }])
  })

  it('steps an amount by 5 and over zero, so a key never removes a route', () => {
    const { sent } = renderLiveDrone(<MotionPanel />, { drone: routed([0, 'cutoff', 5]) })
    fireEvent.keyDown(slider('Wave 1 to Cutoff'), { key: 'ArrowLeft' })
    expect(sent).toEqual([{ type: 'drone/patch', patch: { routes: [{ cutoff: -5 }, {}, {}, {}] } }])
    fireEvent.keyDown(slider('Wave 1 to Cutoff'), { key: 'ArrowRight' })
    expect(sent[1]).toEqual({ type: 'drone/patch', patch: { routes: [{ cutoff: 5 }, {}, {}, {}] } })
  })

  it('snaps a dragged amount to zero near the middle, and a drag that ends there removes the route', () => {
    const { sent } = renderLiveDrone(<MotionPanel />, { drone: routed([0, 'cutoff', 60]) })
    const el = grab('Wave 1 to Cutoff')
    pointer(el, 'pointerdown', 160)
    pointer(el, 'pointermove', 103)
    expect(el.getAttribute('aria-valuenow')).toBe('0')
    expect(sent).toEqual([])
    pointer(el, 'pointerup', 103)
    expect(sent).toEqual([{ type: 'drone/patch', patch: { routes: empty() } }])
  })

  it('stores a dragged amount once, on release, and hears it before while the scene plays', () => {
    const { sent } = renderLiveDrone(<MotionPanel />, { drone: routed([0, 'cutoff', 60]), playing: true })
    const el = grab('Wave 1 to Cutoff')
    pointer(el, 'pointerdown', 150)
    pointer(el, 'pointermove', 180)
    runFrame()
    expect(sendDrone).toHaveBeenCalledTimes(1)
    expect(sent).toEqual([])
    pointer(el, 'pointerup', 180)
    expect(sent).toEqual([{ type: 'drone/patch', patch: { routes: [{ cutoff: 80 }, {}, {}, {}] } }])
  })
})

describe('MotionPanel all routes', () => {
  const open = () => fireEvent.click(screen.getByText('All routes'))

  it('is closed at first and holds every modulator against every destination once opened', () => {
    renderDrone(<MotionPanel />)
    expect(screen.queryByRole('slider', { name: 'Wave 1 to Pitch (all routes)' })).toBeNull()
    open()
    expect(screen.getAllByRole('slider', { name: /\(all routes\)$/ })).toHaveLength(40)
  })

  it('sets an empty cell as a new route, and a cell back at zero drops it', () => {
    const { sent } = renderLiveDrone(<MotionPanel />)
    open()
    fireEvent.keyDown(slider('Follow 4 to Level (all routes)'), { key: 'ArrowLeft' })
    expect(sent[0]).toEqual({ type: 'drone/patch', patch: { routes: [{}, {}, {}, { level: -5 }] } })
    fireEvent.keyDown(slider('Follow 4 to Level (all routes)'), { key: 'ArrowRight' })
    expect(sent[1]).toEqual({ type: 'drone/patch', patch: { routes: empty() } })
  })

  it('shows the same amounts as the active lists, with the same value text', () => {
    renderDrone(<MotionPanel />, { drone: routed([2, 'drive', -35]) })
    open()
    expect(slider('Drift 3 to Drive (all routes)').getAttribute('aria-valuetext')).toBe('-35')
    expect(slider('Drift 3 to Drive').getAttribute('aria-valuetext')).toBe('-35')
    expect(slider('Drift 3 to Pitch (all routes)').getAttribute('aria-valuetext')).toBe('0')
  })
})

describe('MotionPanel on a phone', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('max-width'),
      media: query,
      onchange: null,
      addEventListener() {},
      removeEventListener() {},
      addListener() {},
      removeListener() {},
      dispatchEvent: () => false,
    }))
    window.matchMedia = globalThis.matchMedia
  })

  it('shows one modulator at a time under chips that carry the number and the route count', () => {
    renderLiveDrone(<MotionPanel />, { drone: routed([0, 'cutoff', 40], [3, 'level', -20], [3, 'drive', 10]) })
    const chips = screen.getByRole('radiogroup', { name: 'Modulator' })
    expect(within(chips).getAllByRole('radio')).toHaveLength(4)
    expect(within(chips).getByRole('radio', { name: 'Follow 4, 2 routes' })).toBeTruthy()
    expect(within(chips).getByRole('radio', { name: 'Wave 2, 0 routes' })).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Wave 1' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Follow 4' })).toBeNull()
    fireEvent.click(within(chips).getByRole('radio', { name: 'Follow 4, 2 routes' }))
    expect(screen.getByRole('group', { name: 'Follow 4' })).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'Wave 1' })).toBeNull()
    expect(slider('Follow 4 to Level').getAttribute('aria-valuetext')).toBe('-20')
  })

  it('has no table of all routes, only the active ones and the menu', () => {
    renderDrone(<MotionPanel />)
    expect(screen.queryByText('All routes')).toBeNull()
    expect(screen.getByRole('button', { name: 'Add route to Wave 1' })).toBeTruthy()
  })
})
