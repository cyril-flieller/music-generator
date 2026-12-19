import type { Hit } from '../theory/drums'

// How a step of a drum pattern is named and which class dresses it. An empty step has no class.
export const HIT_LOOK: Record<Hit, { name: string; className: string }> = {
  '.': { name: 'off', className: '' },
  g: { name: 'ghost', className: 'hit-ghost' },
  x: { name: 'hit', className: 'hit-normal' },
  X: { name: 'accent', className: 'hit-accent' },
}
