import { SegmentedControl, Switch } from '@mantine/core'
import { useRef, useState, type ReactNode } from 'react'
import { usePhone } from '../../hooks/usePhone'
import { FILTER_TYPES, type DroneLayer, type FilterType } from '../../theory/droneTypes'
import { OptionSelect } from '../OptionSelect'
import { drawAir, drawFilter, drawSwarm, type LayerFrame } from './canvas'
import { useDrone } from './context'
import { ParamSlider } from './ParamSlider'
import { PartialsEditor } from './PartialsEditor'
import { useLoopCanvas } from './useLoop'

const FILTER_NAMES: Record<FilterType, string> = {
  lowpass: 'Low pass',
  bandpass: 'Band pass',
  formant: 'Formant',
  comb: 'Comb',
}

const FILTER_OPTIONS = FILTER_TYPES.map((t) => ({ value: t, label: FILTER_NAMES[t] }))

type Draw = typeof drawSwarm

interface CardProps {
  layer: DroneLayer
  title: string
  // The small picture of the layer, drawn by the loop. Harmonics has its bars instead.
  draw?: Draw
  children: ReactNode
}

function Picture({ draw, on }: { draw: Draw; on: boolean }) {
  const { drone, bars, canvases } = useDrone()
  const canvas = useRef<HTMLCanvasElement>(null)
  useLoopCanvas(canvases, canvas, (ctx, w, h, time) => {
    const frame: LayerFrame = { drone, home: drone.puck, bars: bars(), palette: canvases.palette(), on }
    draw(ctx, w, h, time, frame)
  })
  return <canvas ref={canvas} className="drone-layer-canvas" aria-hidden />
}

function LayerCard({ layer, title, draw, children }: CardProps) {
  const { drone, send } = useDrone()
  const on = drone.layers[layer]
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
      {draw && <Picture draw={draw} on={on} />}
      <div className="drone-sliders drone-layer-sliders">{children}</div>
    </div>
  )
}

const LAYER_TITLES = [
  ['swarm', 'Swarm'],
  ['harmonics', 'Harmonics'],
  ['air', 'Air'],
  ['filter', 'Filter'],
] as const

type Shown = (typeof LAYER_TITLES)[number][0]

export function SoundPanel({ title }: { title?: string }) {
  const { drone, send } = useDrone()
  const phone = usePhone()
  const [shown, setShown] = useState<Shown>('swarm')

  const cards: Record<Shown, ReactNode> = {
    swarm: (
      <LayerCard key="swarm" layer="swarm" title="Swarm" draw={drawSwarm}>
        <ParamSlider param="swLevel" group="Swarm" />
        <ParamSlider param="swVoices" group="Swarm" />
        <ParamSlider param="swDetune" group="Swarm" />
        <ParamSlider param="swShape" group="Swarm" />
      </LayerCard>
    ),
    harmonics: (
      <LayerCard key="harmonics" layer="harmonics" title="Harmonics">
        <PartialsEditor />
        <ParamSlider param="hLevel" group="Harmonics" />
        <ParamSlider param="hTilt" group="Harmonics" />
        <ParamSlider param="hStretch" group="Harmonics" />
      </LayerCard>
    ),
    air: (
      <LayerCard key="air" layer="air" title="Air" draw={drawAir}>
        <ParamSlider param="aLevel" group="Air" />
        <ParamSlider param="aColor" group="Air" />
        <ParamSlider param="aFlutter" group="Air" />
      </LayerCard>
    ),
    filter: (
      <LayerCard key="filter" layer="filter" title="Filter" draw={drawFilter}>
        <OptionSelect
          size="xs"
          aria-label="Filter type"
          classNames={{ input: 'drone-select' }}
          data={FILTER_OPTIONS}
          value={drone.filter}
          onChange={(filter) => send({ type: 'drone/patch', patch: { filter: filter as FilterType } })}
        />
        <ParamSlider param="cutoff" group="Filter" />
        <ParamSlider param="res" group="Filter" />
        <ParamSlider param="drive" group="Filter" />
      </LayerCard>
    ),
  }

  return (
    <div className="drone-zone drone-sound" role="group" aria-label="Sound">
      {title && (
        <div className="drone-zone-head">
          <h4 className="drone-zone-title">{title}</h4>
        </div>
      )}
      {phone ? (
        <>
          <SegmentedControl
            size="xs"
            fullWidth
            aria-label="Layer"
            className="drone-segments drone-layer-chips"
            value={shown}
            onChange={(value) => setShown(value as Shown)}
            data={LAYER_TITLES.map(([layer, name]) => ({
              value: layer,
              label: (
                <span className="drone-chip">
                  <i className="drone-chip-dot" data-on={drone.layers[layer] || undefined} aria-hidden />
                  {name}
                </span>
              ),
            }))}
          />
          <div className="drone-layers">{cards[shown]}</div>
        </>
      ) : (
        <div className="drone-layers">{LAYER_TITLES.map(([layer]) => cards[layer])}</div>
      )}
    </div>
  )
}
