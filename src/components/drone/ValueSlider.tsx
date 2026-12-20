import { useState } from 'react'
import type { SceneDrone } from '../../theory/droneTypes'
import { clsx } from '../../util/clsx'
import { TrackSlider } from '../mixer/TrackSlider'
import type { Scale } from '../mixer/scales'
import { useDrone } from './context'

interface Props {
  // The visible name, and the accessible one when `name` is not given.
  label: string
  name?: string
  scale: Scale
  value: number
  format: (value: number) => string
  // Read by screen readers instead of the formatted value.
  valueText?: (value: number) => string
  onCommit: (value: number) => void
  onReset?: () => void
  range?: { from: number; to: number }
  live?: number
  // The whole patch with this value in it. Given, a drag is heard while the scene plays, before it is stored.
  toPatch?: (value: number) => SceneDrone
  className?: string
}

// A labelled slider that previews a drag in place and tells the module once, when the drag ends or a key is pressed.
export function ValueSlider({
  label,
  name,
  scale,
  value,
  format,
  valueText,
  onCommit,
  onReset,
  range,
  live,
  toPatch,
  className,
}: Props) {
  const { preview: heard } = useDrone()
  const [preview, setPreview] = useState<number | null>(null)
  const shown = preview ?? value
  return (
    <div className={clsx('drone-param', className)}>
      <div className="drone-param-head">
        <span>{label}</span>
        <span className="drone-param-value">{format(shown)}</span>
      </div>
      <TrackSlider
        scale={scale}
        value={shown}
        label={name ?? label}
        valueText={(valueText ?? format)(shown)}
        fill="start"
        range={range}
        live={live}
        className="drone-slider"
        onChange={(v, drag) => {
          if (!drag) return
          setPreview(v)
          if (toPatch) heard.preview(toPatch(v))
        }}
        onCommit={(v) => {
          setPreview(null)
          heard.settle()
          onCommit(v)
        }}
        onCancel={() => {
          setPreview(null)
          heard.cancel()
        }}
        onReset={onReset}
      />
    </div>
  )
}
