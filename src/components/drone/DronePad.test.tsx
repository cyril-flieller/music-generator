// @vitest-environment jsdom
import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sendDrone } from '../../audio'
import { defaultDrone } from '../../song/scene'
import type { DroneAction } from '../../song/actions'
import type { SceneDrone } from '../../song/types'
import { renderUi } from '../../test/dom'
import { DroneContext, type DroneView } from './context'
import { DronePad } from './DronePad'
import { DroneLoop } from './loop'
import { Preview } from './preview'

vi.mock('../../audio', () => ({ sendDrone: vi.fn() }))

let frames: FrameRequestCallback[] = []
const runFrame = () => {
  const run = frames
  frames = []
  run.forEach((cb) => cb(0))
}

beforeEach(() => {
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
  frames = []
  vi.mocked(sendDrone).mockClear()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb))
  vi.stubGlobal('cancelAnimationFrame', () => {})
})

afterEach(() => vi.unstubAllGlobals())

function setup(puck: [number, number] = [0.5, 0.5], playing = false, over: Partial<SceneDrone> = {}) {
  const sent: DroneAction[] = []
  const drone = { ...defaultDrone(), puck, ...over }
  const view: DroneView = {
    drone,
    send: (a) => sent.push(a),
    corners: ['Calm', 'Glass', 'Swarm', 'Storm'],
    bars: () => (playing ? 3 : null),
    clock: () => (playing ? { bars: 3, seconds: 7, bpm: 100 } : null),
    canvases: { loop: new DroneLoop(), palette: () => ({}) as never, forgetPalette: () => {} },
    preview: new Preview(
      () => drone,
      () => playing,
    ),
    voicings: [],
    tracks: [],
  }
  renderUi(
    <DroneContext.Provider value={view}>
      <DronePad />
    </DroneContext.Provider>,
  )
  const pad = screen.getByRole('application', { name: 'Texture pad' })
  pad.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100 }) as DOMRect
  pad.setPointerCapture = () => {}
  pad.releasePointerCapture = () => {}
  return { pad, sent }
}

const pointer = (el: Element, type: string, x: number, y: number) =>
  fireEvent(el, new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }) as unknown as PointerEvent)

describe('DronePad keyboard', () => {
  it('moves the home point by 5% with an arrow key and by 1% with shift, one action per key', () => {
    const { pad, sent } = setup()
    fireEvent.keyDown(pad, { key: 'ArrowRight' })
    fireEvent.keyDown(pad, { key: 'ArrowUp', shiftKey: true })
    expect(sent).toEqual([
      { type: 'drone/patch', patch: { puck: [0.55, 0.5] } },
      { type: 'drone/patch', patch: { puck: [0.5, 0.49] } },
    ])
  })

  it('does nothing at the edge and for other keys', () => {
    const { pad, sent } = setup([1, 0])
    fireEvent.keyDown(pad, { key: 'ArrowRight' })
    fireEvent.keyDown(pad, { key: 'ArrowUp' })
    fireEvent.keyDown(pad, { key: 'a' })
    expect(sent).toEqual([])
  })
})

describe('DronePad pointer', () => {
  it('previews a drag and stores both coordinates once, on release', () => {
    const { pad, sent } = setup()
    pointer(pad, 'pointerdown', 20, 10)
    pointer(pad, 'pointermove', 100, 50)
    pointer(pad, 'pointermove', 150, 75)
    expect(sent).toEqual([])
    expect(screen.getByRole('slider', { name: 'Pad X, left to right' }).getAttribute('aria-valuenow')).toBe('75')
    pointer(pad, 'pointerup', 150, 75)
    expect(sent).toEqual([{ type: 'drone/patch', patch: { puck: [0.75, 0.75] } }])
  })

  it('puts the point back when the pointer is cancelled', () => {
    const { pad, sent } = setup()
    pointer(pad, 'pointerdown', 20, 10)
    pointer(pad, 'pointermove', 150, 75)
    pointer(pad, 'pointercancel', 150, 75)
    expect(sent).toEqual([])
    expect(screen.getByRole('slider', { name: 'Pad X, left to right' }).getAttribute('aria-valuenow')).toBe('50')
  })
})

describe('DronePad draw', () => {
  const draw = (): Partial<SceneDrone> => ({ path: { ...defaultDrone().path, mode: 'draw', drawn: null } })

  it('records a stroke and stores the path and its center once, on release', () => {
    const { pad, sent } = setup([0.5, 0.5], false, draw())
    pointer(pad, 'pointerdown', 40, 20)
    pointer(pad, 'pointermove', 120, 20)
    pointer(pad, 'pointermove', 120, 60)
    expect(sent).toEqual([])
    pointer(pad, 'pointerup', 40, 60)
    expect(sent).toHaveLength(1)
    const action = sent[0] as { type: string; patch: { path: SceneDrone['path']; puck: [number, number] } }
    expect(action.type).toBe('drone/patch')
    expect(action.patch.path.mode).toBe('draw')
    expect(action.patch.path.drawn).toHaveLength(64)
    for (const [x, y] of action.patch.path.drawn!) {
      expect(x).toBeGreaterThanOrEqual(0.2)
      expect(x).toBeLessThanOrEqual(0.6)
      expect(y).toBeGreaterThanOrEqual(0.2)
      expect(y).toBeLessThanOrEqual(0.6)
    }
    expect(action.patch.puck[0]).toBeCloseTo(0.4, 1)
    expect(action.patch.puck[1]).toBeCloseTo(0.4, 1)
  })

  it('does not move the home point while it draws', () => {
    const { pad } = setup([0.5, 0.5], false, draw())
    pointer(pad, 'pointerdown', 40, 20)
    pointer(pad, 'pointermove', 150, 75)
    expect(screen.getByRole('slider', { name: 'Pad X, left to right' }).getAttribute('aria-valuenow')).toBe('50')
  })

  it('keeps nothing from a tap or a stroke that is cancelled', () => {
    const { pad, sent } = setup([0.5, 0.5], false, draw())
    pointer(pad, 'pointerdown', 40, 20)
    pointer(pad, 'pointerup', 41, 20)
    pointer(pad, 'pointerdown', 40, 20)
    pointer(pad, 'pointermove', 150, 75)
    pointer(pad, 'pointercancel', 150, 75)
    expect(sent).toEqual([])
  })

  it('says how to draw, and offers the keyboard a way through the shapes', () => {
    setup([0.5, 0.5], false, draw())
    expect(screen.getByText('Draw a path here')).toBeTruthy()
    expect(document.body.textContent).toContain('pick a shape below')
  })
})

describe('DronePad audible preview', () => {
  it('sends the point the hand holds to the engine, once per frame, while the scene plays', () => {
    const { pad, sent } = setup([0.5, 0.5], true)
    pointer(pad, 'pointerdown', 20, 10)
    pointer(pad, 'pointermove', 100, 50)
    pointer(pad, 'pointermove', 150, 75)
    expect(sendDrone).not.toHaveBeenCalled()
    runFrame()
    expect(sendDrone).toHaveBeenCalledTimes(1)
    const [event, delay] = vi.mocked(sendDrone).mock.calls[0]
    expect(event).toMatchObject({ type: 'patch', fade: 0.05, patch: { puck: [0.75, 0.75] } })
    expect(delay).toBe(0)
    expect(sent).toEqual([])
  })

  it('keeps the last value the hand held in the engine when the drag ends, and stores it once', () => {
    const { pad, sent } = setup([0.5, 0.5], true)
    pointer(pad, 'pointerdown', 20, 10)
    pointer(pad, 'pointermove', 150, 75)
    pointer(pad, 'pointerup', 150, 75)
    expect(vi.mocked(sendDrone).mock.calls.at(-1)?.[0]).toMatchObject({ patch: { puck: [0.75, 0.75] } })
    expect(sent).toEqual([{ type: 'drone/patch', patch: { puck: [0.75, 0.75] } }])
  })

  it('sends the committed patch again when the pointer is cancelled', () => {
    const { pad } = setup([0.5, 0.5], true)
    pointer(pad, 'pointerdown', 20, 10)
    pointer(pad, 'pointermove', 150, 75)
    runFrame()
    pointer(pad, 'pointercancel', 150, 75)
    runFrame()
    expect(vi.mocked(sendDrone).mock.calls.at(-1)?.[0]).toMatchObject({ patch: { puck: [0.5, 0.5] } })
  })

  it('sends nothing while the scene is stopped', () => {
    const { pad } = setup([0.5, 0.5], false)
    pointer(pad, 'pointerdown', 20, 10)
    pointer(pad, 'pointermove', 150, 75)
    runFrame()
    pointer(pad, 'pointerup', 150, 75)
    expect(sendDrone).not.toHaveBeenCalled()
  })
})

describe('DronePad labels', () => {
  it('gives the axis sliders the corner weights as their value text', () => {
    setup([0.25, 0.5])
    const x = screen.getByRole('slider', { name: 'Pad X, left to right' })
    expect(x.getAttribute('aria-valuetext')).toBe('25%. Calm 38%, Glass 13%, Swarm 38%, Storm 13%')
    expect(screen.getByRole('slider', { name: 'Pad Y, top to bottom' }).getAttribute('aria-valuetext')).toContain(
      '50%.',
    )
  })

  it('shows the four corner names with the home mix', () => {
    setup([0, 0])
    expect(screen.getByText('Calm')).toBeTruthy()
    expect(screen.getByText('100%')).toBeTruthy()
    expect(screen.getByText(/mix at the home point/)).toBeTruthy()
  })

  it('moves with an axis slider key (up raises the value, which is lower on the pad) and stores the whole point', () => {
    const { sent } = setup([0.4, 0.6])
    fireEvent.keyDown(screen.getByRole('slider', { name: 'Pad Y, top to bottom' }), { key: 'ArrowUp' })
    expect(sent).toEqual([{ type: 'drone/patch', patch: { puck: [0.4, 0.65] } }])
  })
})

vi.mock('./useLoop', async () => ({
  useLoopCanvas: () => {},
}))
