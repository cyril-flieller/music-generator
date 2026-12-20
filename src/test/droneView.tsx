import { vi } from 'vitest'
import { DroneContext, type DroneView } from '../components/drone/context'
import { DroneLoop } from '../components/drone/loop'
import { Preview } from '../components/drone/preview'
import type { DroneAction } from '../song/actions'
import { defaultDrone } from '../song/scene'
import type { SceneDrone } from '../song/types'
import { renderUi } from './dom'
import { useState, type ReactElement } from 'react'

// A drone module around one component: the actions it sends are collected, and `playing` says whether the scene sounds.
export function renderDrone(
  ui: ReactElement,
  options: { drone?: SceneDrone; playing?: boolean; tracks?: DroneView['tracks'] } = {},
) {
  const sent: DroneAction[] = []
  const drone = options.drone ?? defaultDrone()
  const playing = options.playing ?? false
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
    tracks: options.tracks ?? [],
  }
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
  const result = renderUi(<DroneContext.Provider value={view}>{ui}</DroneContext.Provider>)
  return { ...result, sent, drone, view, fire: vi.fn() }
}

// The same, with a drone that follows what is sent: a patch replaces its keys and an offset sets one retouch. For what a
// component does after its own action, such as where the focus goes.
export function renderLiveDrone(ui: ReactElement, options: { drone?: SceneDrone; playing?: boolean } = {}) {
  const sent: DroneAction[] = []
  function Host() {
    const [drone, setDrone] = useState(options.drone ?? defaultDrone())
    const playing = options.playing ?? false
    const view: DroneView = {
      drone,
      send: (a) => {
        sent.push(a)
        if (a.type === 'drone/patch') setDrone((d) => ({ ...d, ...a.patch }))
      },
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
    return <DroneContext.Provider value={view}>{ui}</DroneContext.Provider>
  }
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
  return { ...renderUi(<Host />), sent }
}
