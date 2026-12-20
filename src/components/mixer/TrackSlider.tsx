import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { clsx } from '../../util/clsx'
import { dbScale, dbToGain, formatDb, gainToDb, type Scale, type StepSize } from './scales'

export interface Mark {
  value: number
  major?: boolean
}

interface SliderProps {
  scale: Scale
  value: number
  // drag is true while a pointer moves the value, false for a key press or a reset.
  onChange: (value: number, drag: boolean) => void
  onReset?: () => void
  label: string
  valueText: string
  orientation?: 'horizontal' | 'vertical'
  marks?: Mark[]
  // Where the filled part of the rail starts. None leaves the rail bare.
  fill?: 'start' | 'center' | 'none'
  muted?: boolean
  className?: string
  // Called once with the final value when a drag ends, and after every keyboard change. A slider that previews a drag
  // locally commits here instead of on every move.
  onCommit?: (value: number) => void
  // Called when the system takes the pointer away mid drag, so a local preview can be dropped.
  onCancel?: () => void
  // The span a modulator moves the value over, drawn on the rail, in the unit of the scale.
  range?: { from: number; to: number }
  // The value as heard right now, drawn on the rail as a dot.
  live?: number
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const DOUBLE_TAP_MS = 320

const KEYS: Record<string, [1 | -1, StepSize]> = {
  ArrowRight: [1, 'step'],
  ArrowUp: [1, 'step'],
  ArrowLeft: [-1, 'step'],
  ArrowDown: [-1, 'step'],
  PageUp: [1, 'page'],
  PageDown: [-1, 'page'],
}

// One slider for the faders, the pan and the effect parameters. It works in the unit of its scale.
export function TrackSlider({
  scale,
  value,
  onChange,
  onReset,
  label,
  valueText,
  orientation = 'horizontal',
  marks = [],
  fill = 'none',
  muted,
  className,
  onCommit,
  onCancel,
  range,
  live,
}: SliderProps) {
  const vertical = orientation === 'vertical'
  const rail = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; grab: number; last: number | null } | null>(null)
  const lastTap = useRef(0)
  const pos = scale.toPos(value)

  const posOf = (e: PointerEvent) => {
    const rect = rail.current?.getBoundingClientRect()
    if (!rect || (vertical ? rect.height : rect.width) === 0) return null
    return clamp(vertical ? 1 - (e.clientY - rect.top) / rect.height : (e.clientX - rect.left) / rect.width)
  }

  const apply = (e: PointerEvent) => {
    const raw = posOf(e)
    if (raw === null || !drag.current) return
    const p = clamp(raw - drag.current.grab)
    const { snap } = scale
    const next = snap && Math.abs(p - scale.toPos(snap.value)) <= snap.radius ? snap.value : scale.fromPos(p)
    if (next === value) return
    drag.current.last = next
    onChange(next, true)
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    if (e.pointerType !== 'mouse' && onReset) {
      const now = e.timeStamp
      if (now - lastTap.current < DOUBLE_TAP_MS) {
        lastTap.current = 0
        onReset()
        return
      }
      lastTap.current = now
    }
    e.currentTarget.focus({ preventScroll: true })
    const onThumb = (e.target as HTMLElement).closest('.mx-thumb') !== null
    const raw = posOf(e)
    drag.current = { id: e.pointerId, grab: onThumb && raw !== null ? raw - pos : 0, last: null }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    apply(e)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.id === e.pointerId) apply(e)
  }

  const release = (e: PointerEvent<HTMLDivElement>) => {
    const held = drag.current
    if (held?.id !== e.pointerId) return null
    drag.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    return held
  }

  const end = (e: PointerEvent<HTMLDivElement>) => {
    const held = release(e)
    if (held?.last != null) onCommit?.(held.last)
  }

  const cancel = (e: PointerEvent<HTMLDivElement>) => {
    if (release(e)) onCancel?.()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    let next: number | null = null
    const step = KEYS[e.key]
    if (step) next = scale.next(value, step[0], e.shiftKey && step[1] === 'step' ? 'fine' : step[1])
    else if (e.key === 'Home') next = scale.min
    else if (e.key === 'End') next = scale.max
    else if ((e.key === 'Delete' || e.key === 'Backspace') && onReset) {
      e.preventDefault()
      return onReset()
    }
    if (next === null) return
    e.preventDefault()
    if (next === value) return
    onChange(next, false)
    onCommit?.(next)
  }

  const origin = fill === 'center' ? scale.toPos(0) : 0
  const from = Math.min(origin, pos)
  const to = Math.max(origin, pos)
  const style = { '--pos': pos, '--from': from, '--to': to } as CSSProperties

  return (
    <div
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation={orientation}
      aria-valuemin={scale.min}
      aria-valuemax={scale.max}
      aria-valuenow={value}
      aria-valuetext={valueText}
      className={clsx('mx-slider', className)}
      data-orientation={orientation}
      data-muted={muted || undefined}
      style={style}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={end}
      onPointerCancel={cancel}
      onDoubleClick={onReset}
      onKeyDown={onKeyDown}
    >
      <div className="mx-rail" ref={rail}>
        {fill !== 'none' && <div className="mx-fill" />}
        {marks.map((m) => (
          <span
            key={m.value}
            className={clsx('mx-mark', m.major && 'major')}
            style={{ '--at': scale.toPos(m.value) } as CSSProperties}
          />
        ))}
        {range && (
          <span
            className="mx-range"
            style={{ '--from': scale.toPos(range.from), '--to': scale.toPos(range.to) } as CSSProperties}
          />
        )}
        {live !== undefined && <span className="mx-live" style={{ '--at': scale.toPos(live) } as CSSProperties} />}
        <div className="mx-thumb" />
      </div>
    </div>
  )
}

const FADER_MARKS: Mark[] = [{ value: 0, major: true }, { value: -6 }, { value: -12 }, { value: -24 }, { value: -48 }]
const FADER_MARKS_FLAT: Mark[] = [{ value: 0, major: true }]

interface FaderProps {
  label: string
  gain: number
  onGain: (gain: number, drag: boolean) => void
  orientation?: 'horizontal' | 'vertical'
  muted?: boolean
  className?: string
}

// The level of a channel as a fader. The value is a gain, the fader shows and moves it in dB.
export function Fader({ label, gain, onGain, orientation = 'vertical', muted, className }: FaderProps) {
  const db = gainToDb(gain)
  return (
    <TrackSlider
      scale={dbScale}
      value={db}
      label={`${label} volume`}
      valueText={formatDb(db)}
      orientation={orientation}
      marks={orientation === 'vertical' ? FADER_MARKS : FADER_MARKS_FLAT}
      muted={muted}
      className={clsx('mx-fader', className)}
      onChange={(v, drag) => onGain(dbToGain(v), drag)}
      onReset={() => onGain(1, false)}
    />
  )
}
