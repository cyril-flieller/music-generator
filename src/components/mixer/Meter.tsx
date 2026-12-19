import { useContext, useEffect, useRef, useState, type RefObject } from 'react'
import { clsx } from '../../util/clsx'
import { MetersActive } from './meterActive'
import { watchMeter, type MeterTarget } from './meterLoop'

interface Props {
  target: MeterTarget
  orientation?: 'horizontal' | 'vertical'
  // A latching clip light, cleared by a click. For the master.
  clip?: boolean
  className?: string
}

const cut = (vertical: boolean, level: number) => {
  const rest = `${((1 - level) * 100).toFixed(1)}%`
  return vertical ? `inset(${rest} 0 0 0)` : `inset(0 ${rest} 0 0)`
}

function useVisible(ref: RefObject<HTMLElement | null>) {
  const [visible, setVisible] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver((entries) => setVisible(entries.some((e) => e.isIntersecting)))
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return visible
}

// Draws a level through the DOM only: the loop writes to the three bars, React never renders per frame.
export function Meter({ target, orientation = 'vertical', clip, className }: Props) {
  const vertical = orientation === 'vertical'
  const root = useRef<HTMLDivElement>(null)
  const peakBar = useRef<HTMLDivElement>(null)
  const rmsBar = useRef<HTMLDivElement>(null)
  const holdTick = useRef<HTMLDivElement>(null)
  const led = useRef<HTMLButtonElement>(null)
  const active = useContext(MetersActive)
  const visible = useVisible(root)
  const on = active && visible

  useEffect(() => {
    if (!on) return
    let shown = ''
    const stop = watchMeter(target, {
      levels: (rms, peak, hold) => {
        const key = `${Math.round(rms * 200)}:${Math.round(peak * 200)}:${Math.round(hold * 200)}`
        if (key === shown) return
        shown = key
        if (rmsBar.current) rmsBar.current.style.clipPath = cut(vertical, rms)
        if (peakBar.current) peakBar.current.style.clipPath = cut(vertical, peak)
        holdTick.current?.style.setProperty('--hold', hold.toFixed(3))
        if (holdTick.current) holdTick.current.style.opacity = hold > 0.02 ? '1' : '0'
      },
      clip: () => {
        if (led.current) led.current.dataset.on = 'true'
      },
    })
    return stop
  }, [on, target, vertical])

  return (
    <div className={clsx('mx-meter-wrap', className)} data-orientation={orientation}>
      {clip && (
        <button
          ref={led}
          type="button"
          className="mx-clip"
          aria-label="Clear clip light"
          title="Clip light, click to clear"
          onClick={(e) => {
            delete e.currentTarget.dataset.on
          }}
        />
      )}
      <div ref={root} className="mx-meter" aria-hidden="true">
        <div ref={peakBar} className="mx-meter-bar peak" style={{ clipPath: cut(vertical, 0) }} />
        <div ref={rmsBar} className="mx-meter-bar rms" style={{ clipPath: cut(vertical, 0) }} />
        <div ref={holdTick} className="mx-meter-hold" style={{ opacity: 0 }} />
      </div>
    </div>
  )
}
