import { VisuallyHidden } from '@mantine/core'
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { cornerWeights } from '../../theory/drone/patch'
import type { Point } from '../../theory/droneTypes'
import { TrackSlider } from '../mixer/TrackSlider'
import type { Scale } from '../mixer/scales'
import { drawPad } from './canvas'
import { useDrone } from './context'
import { clampPoint, nudge, weightsText } from './pad'
import { useLoopCanvas } from './useLoop'

const CORNER_CLASS = ['tl', 'tr', 'bl', 'br'] as const

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// The home position of one axis, in percent. Arrows move it by 5, Shift by 1.
const axisScale: Scale = {
  min: 0,
  max: 100,
  reset: 50,
  toPos: (v) => clamp(v, 0, 100) / 100,
  fromPos: (pos) => Math.round(clamp(pos, 0, 1) * 100),
  next: (v, dir, size) => clamp(Math.round(v) + dir * (size === 'page' ? 10 : size === 'fine' ? 1 : 5), 0, 100),
}

// The XY pad: the home position mixes the four textures. The point that sounds travels the path around it.
export function DronePad() {
  const { drone, send, corners, bars, canvases, preview: heard } = useDrone()
  const [preview, setPreview] = useState<Point | null>(null)
  const home = preview ?? drone.puck
  const surface = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const grab = useRef<number | null>(null)
  const hint = useId()

  useLoopCanvas(canvases, canvas, (ctx, w, h, time) =>
    drawPad(ctx, w, h, time, { drone, home, bars: bars(), palette: canvases.palette() }),
  )

  const pointAt = (e: PointerEvent): Point | null => {
    const rect = surface.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    return clampPoint([(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height])
  }

  // The point the hand holds: shown on the pad now and heard while the scene plays.
  const hold = (at: Point) => {
    setPreview(at)
    heard.preview({ ...drone, puck: at })
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const at = pointAt(e)
    if (!at) return
    grab.current = e.pointerId
    e.currentTarget.setPointerCapture?.(e.pointerId)
    e.currentTarget.focus({ preventScroll: true })
    hold(at)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current !== e.pointerId) return
    const at = pointAt(e)
    if (at) hold(at)
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current !== e.pointerId) return
    grab.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    const at = pointAt(e) ?? preview
    if (at) hold(at)
    heard.settle()
    setPreview(null)
    if (at && (at[0] !== drone.puck[0] || at[1] !== drone.puck[1])) send({ type: 'drone/patch', patch: { puck: at } })
  }

  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current !== e.pointerId) return
    grab.current = null
    setPreview(null)
    heard.cancel()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (grab.current !== null || e.altKey || e.ctrlKey || e.metaKey) return
    const next = nudge(drone.puck, e.key, e.shiftKey)
    if (!next) return
    e.preventDefault()
    if (next[0] !== drone.puck[0] || next[1] !== drone.puck[1]) send({ type: 'drone/patch', patch: { puck: next } })
  }

  const weights = weightsText(home, corners)
  const share = cornerWeights(home)
  const axis = (index: 0 | 1, name: string) => (
    <div className="drone-axis">
      <span className="drone-axis-name" aria-hidden>
        {index === 0 ? 'X' : 'Y'}
      </span>
      <TrackSlider
        scale={axisScale}
        value={home[index] * 100}
        label={name}
        valueText={`${Math.round(home[index] * 100)}%. ${weights}`}
        fill="start"
        className="drone-slider"
        onChange={(v, drag) => {
          if (!drag) return
          hold(index === 0 ? [v / 100, drone.puck[1]] : [drone.puck[0], v / 100])
        }}
        onCommit={(v) => {
          setPreview(null)
          heard.settle()
          send({
            type: 'drone/patch',
            patch: { puck: index === 0 ? [v / 100, drone.puck[1]] : [drone.puck[0], v / 100] },
          })
        }}
        onCancel={() => {
          setPreview(null)
          heard.cancel()
        }}
      />
    </div>
  )

  return (
    <div className="drone-pad">
      <div
        ref={surface}
        className="drone-pad-surface"
        role="application"
        aria-roledescription="XY pad"
        aria-label="Texture pad"
        aria-describedby={hint}
        tabIndex={0}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
      >
        <canvas ref={canvas} className="drone-pad-canvas" aria-hidden />
        {CORNER_CLASS.map((place, i) => (
          <span key={place} className={`drone-corner ${place}`} aria-hidden>
            {corners[i]} <b>{Math.round(share[i] * 100)}%</b>
          </span>
        ))}
        <span className="drone-puck" aria-hidden style={{ left: `${home[0] * 100}%`, top: `${home[1] * 100}%` }} />
      </div>
      <VisuallyHidden id={hint}>
        Home mix: {weights}. Arrow keys move the home point, Shift for small steps.
      </VisuallyHidden>
      <p className="drone-pad-note">
        Corner percentages are the mix at the home point (blue ring), not the moving one.
      </p>
      <div className="drone-axes" role="group" aria-label="Home point">
        {axis(0, 'Pad X, left to right')}
        {axis(1, 'Pad Y, top to bottom')}
      </div>
    </div>
  )
}
