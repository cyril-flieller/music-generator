import { useRef, useState, type CSSProperties } from 'react'
import type { SceneDrone } from '../../theory/droneTypes'
import { clsx } from '../../util/clsx'
import { TrackSlider } from '../mixer/TrackSlider'
import type { Scale } from '../mixer/scales'
import { useDrone } from './context'
import type { Clock, ModIndex } from './motion'
import { useLoopEffect } from './useLoop'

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
  // The span a modulator sweeps the value over, in the color of the one that moves it most.
  range?: { from: number; to: number }
  mod?: ModIndex | null
  // The value heard at this clock, for the marker on the rail. The loop moves it, a render never does.
  liveOf?: (clock: Clock) => number | null
  // Where the filled part of the rail starts: at the left end, or at zero for a value that goes both ways.
  fill?: 'start' | 'center'
  // Only the value over the rail, for a cell of a table that names it already.
  compact?: boolean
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
  mod,
  liveOf,
  compact,
  fill = 'start',
  toPatch,
  className,
}: Props) {
  const { preview: heard, canvases, clock } = useDrone()
  const root = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const shown = preview ?? value
  useLoopEffect(canvases, () => {
    if (!liveOf) return
    const marker = root.current?.querySelector<HTMLElement>('.mx-live')
    if (!marker) return
    const now = clock()
    const at = now ? liveOf(now) : null
    if (at === null) marker.removeAttribute('data-heard')
    else {
      marker.setAttribute('data-heard', '')
      marker.style.setProperty('--at', String(scale.toPos(at)))
    }
  })
  const style = mod == null ? undefined : ({ '--mod-range': `var(--mod-${mod + 1})` } as CSSProperties)
  return (
    <div ref={root} className={clsx('drone-param', compact && 'compact', className)} style={style}>
      <div className="drone-param-head">
        {!compact && <span>{label}</span>}
        <span className="drone-param-value">{format(shown)}</span>
      </div>
      <TrackSlider
        scale={scale}
        value={shown}
        label={name ?? label}
        valueText={(valueText ?? format)(shown)}
        fill={fill}
        range={range}
        live={liveOf ? shown : undefined}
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
