import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import { useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import { usePhone } from '../../hooks/usePhone'
import { PARTIALS } from '../../theory/droneTypes'
import { ToolButton } from '../ToolButton'
import { useDrone } from './context'
import { formatPercent, unitScale } from './scales'
import { ValueSlider } from './ValueSlider'

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// Arrow up and down move one partial by 2, by 1 with shift, and the page keys by 10.
function step(key: string, shift: boolean): number | null {
  if (key === 'ArrowUp') return shift ? 1 : 2
  if (key === 'ArrowDown') return shift ? -1 : -2
  if (key === 'PageUp') return 10
  if (key === 'PageDown') return -10
  return null
}

// The sixteen partials as bars. Drag across them to paint, or move between them with the left and right arrows and set
// each with up and down. On a phone a slider under the bars edits the selected partial at full width.
export function PartialsEditor() {
  const { drone, send, preview: heard } = useDrone()
  const phone = usePhone()
  const [draft, setDraft] = useState<number[] | null>(null)
  const [selected, setSelected] = useState(0)
  const surface = useRef<HTMLDivElement>(null)
  const grab = useRef<{ id: number; at: number; value: number; partials: number[] } | null>(null)
  const values = draft ?? drone.partials

  const place = (e: PointerEvent): { at: number; value: number } | null => {
    const rect = surface.current?.getBoundingClientRect()
    if (!rect || rect.width === 0 || rect.height === 0) return null
    return {
      at: clamp(Math.floor(((e.clientX - rect.left) / rect.width) * PARTIALS), 0, PARTIALS - 1),
      value: Math.round(clamp(1 - (e.clientY - rect.top) / rect.height, 0, 1) * 100),
    }
  }

  // Sets the partials from the last one touched to this one, so a fast drag leaves no gap.
  const paint = (to: { at: number; value: number }) => {
    const held = grab.current
    if (!held) return
    const next = [...held.partials]
    const span = Math.abs(to.at - held.at)
    for (let k = 0; k <= span; k++) {
      const i = held.at + Math.sign(to.at - held.at) * k
      next[i] = span === 0 ? to.value : Math.round(held.value + ((to.value - held.value) * k) / span)
    }
    grab.current = { ...held, at: to.at, value: to.value, partials: next }
    setSelected(to.at)
    setDraft(next)
    heard.preview({ ...drone, partials: next })
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return
    const at = place(e)
    if (!at) return
    e.preventDefault()
    grab.current = { id: e.pointerId, ...at, partials: drone.partials }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    ;(e.currentTarget.children[at.at] as HTMLElement | undefined)?.focus({ preventScroll: true })
    paint(at)
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current?.id !== e.pointerId) return
    const at = place(e)
    if (at) paint(at)
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const held = grab.current
    if (held?.id !== e.pointerId) return
    const at = place(e)
    if (at) paint(at)
    const done = grab.current?.partials ?? held.partials
    grab.current = null
    e.currentTarget.releasePointerCapture?.(e.pointerId)
    heard.settle()
    setDraft(null)
    if (done.some((v, i) => v !== drone.partials[i])) send({ type: 'drone/patch', patch: { partials: done } })
  }

  const onPointerCancel = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current?.id !== e.pointerId) return
    grab.current = null
    setDraft(null)
    heard.cancel()
  }

  const set = (index: number, value: number) => {
    const v = clamp(Math.round(value), 0, 100)
    if (v === drone.partials[index]) return
    send({ type: 'drone/patch', patch: { partials: drone.partials.map((p, i) => (i === index ? v : p)) } })
  }

  const focusPartial = (index: number) => {
    const next = clamp(index, 0, PARTIALS - 1)
    setSelected(next)
    ;(surface.current?.children[next] as HTMLElement | undefined)?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>, index: number) => {
    if (grab.current || e.altKey || e.ctrlKey || e.metaKey) return
    const by = step(e.key, e.shiftKey)
    if (by !== null) set(index, values[index] + by)
    else if (e.key === 'Home') set(index, 0)
    else if (e.key === 'End') set(index, 100)
    else if (e.key === 'ArrowLeft') focusPartial(index - 1)
    else if (e.key === 'ArrowRight') focusPartial(index + 1)
    else return
    e.preventDefault()
  }

  return (
    <div className="drone-partials-wrap">
      <div
        ref={surface}
        className="drone-partials"
        role="group"
        aria-label="Partials"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
      >
        {values.map((value, i) => (
          <div
            key={i}
            role="slider"
            tabIndex={i === selected ? 0 : -1}
            aria-label={`Partial ${i + 1}`}
            aria-orientation="vertical"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={value}
            aria-valuetext={`${value}%`}
            className="drone-partial"
            data-selected={i === selected || undefined}
            style={{ '--v': value / 100 } as CSSProperties}
            onFocus={() => setSelected(i)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className="drone-partial-bar" />
          </div>
        ))}
      </div>
      {phone && (
        <div className="drone-partial-edit">
          <div className="drone-partial-pick" role="group" aria-label="Choose a partial">
            <ToolButton
              label="Previous partial"
              icon={IconChevronLeft}
              size="lg"
              tone="neutral"
              className="drone-step"
              disabled={selected === 0}
              onClick={() => setSelected(selected - 1)}
            />
            <span className="drone-partial-name">
              Partial {selected + 1} of {PARTIALS}
            </span>
            <ToolButton
              label="Next partial"
              icon={IconChevronRight}
              size="lg"
              tone="neutral"
              className="drone-step"
              disabled={selected === PARTIALS - 1}
              onClick={() => setSelected(selected + 1)}
            />
          </div>
          <ValueSlider
            label={`Partial ${selected + 1}`}
            name={`Edit partial ${selected + 1}`}
            scale={unitScale}
            value={values[selected]}
            format={formatPercent}
            toPatch={(v) => ({ ...drone, partials: drone.partials.map((p, i) => (i === selected ? v : p)) })}
            onCommit={(v) => set(selected, v)}
          />
        </div>
      )}
    </div>
  )
}
