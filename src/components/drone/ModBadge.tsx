import type { ModIndex } from './motion'

// The number of a modulator on its color. The number is always there: the color is never the only way to tell them apart.
export function ModBadge({ index }: { index: ModIndex }) {
  return (
    <span className="drone-mod-badge" data-mod={index + 1} aria-hidden>
      {index + 1}
    </span>
  )
}
