import { vi } from 'vitest'
import { DroneContext, type DroneView } from '../components/drone/context'
import { DroneLoop } from '../components/drone/loop'
import { Preview } from '../components/drone/preview'
import type { DroneAction } from '../song/actions'
import { defaultDrone } from '../song/scene'
import type { SceneDrone } from '../song/types'
import { renderUi } from './dom'
import type { ReactElement } from 'react'

// A drone module around one component: the actions it sends are collected, and `playing` says whether the scene sounds.
export function renderDrone(ui: ReactElement, options: { drone?: SceneDrone; playing?: boolean } = {}) {
  const sent: DroneAction[] = []
  const drone = options.drone ?? defaultDrone()
  const playing = options.playing ?? false
  const view: DroneView = {
    drone,
    send: (a) => sent.push(a),
    corners: ['Calm', 'Glass', 'Swarm', 'Storm'],
    bars: () => (playing ? 3 : null),
    canvases: { loop: new DroneLoop(), palette: () => ({}) as never, forgetPalette: () => {} },
    preview: new Preview(
      () => drone,
      () => playing,
    ),
    voicings: [],
  }
  HTMLCanvasElement.prototype.getContext = (() => null) as typeof HTMLCanvasElement.prototype.getContext
  const result = renderUi(<DroneContext.Provider value={view}>{ui}</DroneContext.Provider>)
  return { ...result, sent, drone, fire: vi.fn() }
}
