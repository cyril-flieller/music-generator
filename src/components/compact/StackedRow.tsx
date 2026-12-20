import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { clsx } from '../../util/clsx'
import { stackLayout } from './stackLayout'

interface Props {
  items: ReactNode[]
  // What an item is worth before it is measured, in px: the width it likes and the narrowest it can be read at. The widest
  // item of the row sets both once the row is on screen. See stackLayout.
  itemWidth: number
  minWidth: number
  // The narrowest one item can be read at, from the item as laid out for measuring.
  minOf?: (item: HTMLElement) => number
  gap?: number
  minSlice?: number
  label: string
  className?: string
  // Lets a keyboard reach an item that is covered, for items that are not controls themselves.
  focusable?: boolean
}

interface Sizes {
  natural: number
  least: number
}

// One line of items in the room it has: at their width while they fit, shrunk together down to the width they can be read
// at, and stacked only past that, each covering the one before it. The widths come from the items themselves, so an item
// is never cut while the row has room. The item under the pointer or the focus comes to the front. The order of the items is
// the order in the document, the later on top.
export function StackedRow({
  items,
  itemWidth,
  minWidth,
  minOf,
  gap = 4,
  minSlice,
  label,
  className,
  focusable,
}: Props) {
  const list = useRef<HTMLOListElement>(null)
  const [available, setAvailable] = useState(Infinity)
  const [sizes, setSizes] = useState<Sizes>({ natural: itemWidth, least: minWidth })
  const measured = useRef('')

  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const measure = () => setAvailable(el.clientWidth)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    const el = list.current
    const key = `${itemWidth}|${minWidth}|${el?.innerHTML}`
    if (!el || measured.current === key) return
    measured.current = key
    const fit = () => {
      el.setAttribute('data-measure', '')
      const cells = [...el.children] as HTMLElement[]
      const natural = Math.max(0, ...cells.map((c) => c.getBoundingClientRect().width))
      const least = Math.max(0, ...cells.map((c) => minOf?.(c) ?? 0))
      el.removeAttribute('data-measure')
      if (natural <= 0) return
      const next = {
        natural: Math.ceil(natural),
        least: minOf ? Math.ceil(least) : Math.min(minWidth, Math.ceil(natural)),
      }
      setSizes((was) => (was.natural === next.natural && was.least === next.least ? was : next))
    }
    fit()
    void document.fonts?.ready.then(fit)
  })

  const stack = stackLayout({
    count: items.length,
    itemWidth: sizes.natural,
    minWidth: sizes.least,
    available,
    gap,
    minSlice,
  })
  const stacked = stack.regime === 'stacked' && stack.overlap > 0
  return (
    <ol
      ref={list}
      className={clsx('cs-stack', className)}
      aria-label={label}
      data-regime={stack.regime}
      data-overlap={stacked || undefined}
      data-roomy={stack.width >= sizes.natural - 0.5 || undefined}
      style={{ '--item-w': `${stack.width}px`, '--item-gap': `${stack.step - stack.width}px` } as CSSProperties}
    >
      {items.map((item, i) => (
        <li key={i} className="cs-stack-item" tabIndex={focusable && stacked ? 0 : undefined}>
          {item}
        </li>
      ))}
    </ol>
  )
}
