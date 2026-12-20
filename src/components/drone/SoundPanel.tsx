import { SegmentedControl, Switch } from '@mantine/core'
import { useRef, type ReactNode } from 'react'
import type { DroneLayer, FilterType } from '../../theory/droneTypes'
import { drawFilter, drawSwarm, type LayerFrame } from './canvas'
import { useDrone } from './context'
import { ParamSlider } from './ParamSlider'
import { useLoopCanvas } from './useLoop'

const FILTER_NAMES: Record<FilterType, string> = {
  lowpass: 'Low pass',
  bandpass: 'Band pass',
  formant: 'Formant',
  comb: 'Comb',
}
// Formant and Comb come with the other filter modes. A patch that already uses one still shows it.
const OFFERED: FilterType[] = ['lowpass', 'bandpass']

interface CardProps {
  layer: DroneLayer
  title: string
  draw: typeof drawSwarm
  children: ReactNode
}

function LayerCard({ layer, title, draw, children }: CardProps) {
  const { drone, send, bars, canvases } = useDrone()
  const canvas = useRef<HTMLCanvasElement>(null)
  const on = drone.layers[layer]
  useLoopCanvas(canvases, canvas, (ctx, w, h, time) => {
    const frame: LayerFrame = { drone, home: drone.puck, bars: bars(), palette: canvases.palette(), on }
    draw(ctx, w, h, time, frame)
  })
  return (
    <div className="drone-layer" role="group" aria-label={title} data-off={!on || undefined}>
      <div className="drone-layer-head">
        <Switch
          size="sm"
          className="drone-switch"
          label={title}
          checked={on}
          onChange={(e) =>
            send({ type: 'drone/patch', patch: { layers: { ...drone.layers, [layer]: e.currentTarget.checked } } })
          }
        />
      </div>
      <canvas ref={canvas} className="drone-layer-canvas" aria-hidden />
      <div className="drone-sliders drone-layer-sliders">{children}</div>
    </div>
  )
}

export function SoundPanel({ title }: { title?: string }) {
  const { drone, send } = useDrone()
  const types = OFFERED.includes(drone.filter) ? OFFERED : [...OFFERED, drone.filter]
  return (
    <div className="drone-zone drone-sound" role="group" aria-label="Sound">
      {title && (
        <div className="drone-zone-head">
          <h4 className="drone-zone-title">{title}</h4>
        </div>
      )}
      <div className="drone-layers">
        <LayerCard layer="swarm" title="Swarm" draw={drawSwarm}>
          <ParamSlider param="swLevel" group="Swarm" />
          <ParamSlider param="swVoices" group="Swarm" />
          <ParamSlider param="swDetune" group="Swarm" />
          <ParamSlider param="swShape" group="Swarm" />
        </LayerCard>
        <LayerCard layer="filter" title="Filter" draw={drawFilter}>
          <SegmentedControl
            size="xs"
            fullWidth
            aria-label="Filter type"
            className="drone-segments"
            value={drone.filter}
            onChange={(filter) => send({ type: 'drone/patch', patch: { filter: filter as FilterType } })}
            data={types.map((t) => ({ value: t, label: FILTER_NAMES[t] }))}
          />
          <ParamSlider param="cutoff" group="Filter" />
          <ParamSlider param="res" group="Filter" />
          <ParamSlider param="drive" group="Filter" />
        </LayerCard>
      </div>
    </div>
  )
}
