import { SegmentedControl } from '@mantine/core'
import { BAR_STEPS, type DronePath } from '../../theory/droneTypes'
import { useDrone } from './context'
import { DronePad } from './DronePad'
import { discreteScale, formatBars, formatPercent, unitScale } from './scales'
import { ValueSlider } from './ValueSlider'

const PATH_NAMES: Record<DronePath, string> = { still: 'Still', orbit: 'Orbit', wander: 'Wander', draw: 'Draw' }
// Wander and Draw come later. A patch that already uses one still shows it, so the control never reads blank.
const OFFERED: DronePath[] = ['still', 'orbit']

const lengthScale = discreteScale(BAR_STEPS)

export function TexturePanel({ title }: { title?: string }) {
  const { drone, send } = useDrone()
  const { path } = drone
  const modes = OFFERED.includes(path.mode) ? OFFERED : [...OFFERED, path.mode]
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
          data={modes.map((m) => ({ value: m, label: PATH_NAMES[m] }))}
        />
      </div>
      <DronePad />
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
