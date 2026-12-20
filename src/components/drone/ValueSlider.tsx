import { useState } from 'react'
import { clsx } from '../../util/clsx'
import { TrackSlider } from '../mixer/TrackSlider'
import type { Scale } from '../mixer/scales'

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
  className,
}: Props) {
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
        onChange={(v, drag) => drag && setPreview(v)}
        onCommit={(v) => {
          setPreview(null)
          onCommit(v)
        }}
        onCancel={() => setPreview(null)}
        onReset={onReset}
      />
    </div>
  )
}
