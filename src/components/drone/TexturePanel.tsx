import { Button, SegmentedControl } from '@mantine/core'
import { BAR_STEPS, type DronePath } from '../../theory/droneTypes'
import { toneLook } from '../toolTones'
import { useDrone } from './context'
import { DronePad } from './DronePad'
import { SHAPES, SHAPE_NAMES, shapePath, type Shape } from './shapes'
import { discreteScale, formatBars, formatPercent, unitScale } from './scales'
import { ValueSlider } from './ValueSlider'

const PATH_NAMES: Record<DronePath, string> = { still: 'Still', orbit: 'Orbit', wander: 'Wander', draw: 'Draw' }
const MODES: DronePath[] = ['still', 'orbit', 'wander', 'draw']

const lengthScale = discreteScale(BAR_STEPS)

export function TexturePanel({ title }: { title?: string }) {
  const { drone, send } = useDrone()
  const { path } = drone
  const setPath = (patch: Partial<typeof path>) => send({ type: 'drone/patch', patch: { path: { ...path, ...patch } } })
  return (
    <div className="drone-zone" role="group" aria-label="Texture">
      <div className="drone-zone-head">
        {title && <h4 className="drone-zone-title">{title}</h4>}
        <SegmentedControl
          size="xs"
          aria-label="Path"
          className="drone-segments"
          value={path.mode}
          onChange={(mode) => setPath({ mode: mode as DronePath })}
          data={MODES.map((m) => ({ value: m, label: PATH_NAMES[m] }))}
        />
      </div>
      <DronePad />
      {path.mode === 'draw' && (
        <div className="drone-shapes" role="group" aria-label="Drawn path">
          {SHAPES.map((shape: Shape) => (
            <Button
              key={shape}
              size="xs"
              {...toneLook('action', false)}
              className="drone-shape"
              onClick={() => {
                const drawn = shapePath(shape)
                setPath({ mode: 'draw', drawn })
              }}
            >
              {SHAPE_NAMES[shape]}
            </Button>
          ))}
          <Button
            size="xs"
            {...toneLook('neutral', false)}
            className="drone-shape"
            onClick={() => setPath({ mode: 'orbit', drawn: null })}
          >
            Clear
          </Button>
        </div>
      )}
      <div className="drone-sliders" inert={path.mode === 'still'} data-idle={path.mode === 'still' || undefined}>
        <ValueSlider
          label="Path length"
          scale={lengthScale}
          value={path.bars}
          format={(v) => formatBars(v)}
          toPatch={(bars) => ({ ...drone, path: { ...path, bars } })}
          onCommit={(bars) => setPath({ bars })}
        />
        <ValueSlider
          label="Path size"
          scale={unitScale}
          value={path.size}
          format={formatPercent}
          toPatch={(size) => ({ ...drone, path: { ...path, size } })}
          onCommit={(size) => setPath({ size })}
        />
      </div>
    </div>
  )
}
