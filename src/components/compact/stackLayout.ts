export interface StackInput {
  count: number
  // The width an item likes to have, in px.
  itemWidth: number
  // The narrowest an item can be and still be read: a chord with its degree, a note with its octave.
  minWidth: number
  // The room the row has, in px.
  available: number
  gap?: number
  // How much of an item stays in sight when another covers it, at the least.
  minSlice?: number
}

export type Regime = 'natural' | 'shrunk' | 'stacked'

export interface Stack {
  regime: Regime
  width: number
  // From the left of one item to the left of the next. Under the width, the next item covers this one.
  step: number
  overlap: number
  // The items, as laid out, fit in the room. False only when even the slices of the stack are too many for it.
  fits: boolean
}

// Items take their width while they fit. When they do not, they shrink together down to the width they can still be read
// at. Only when that is not enough either do they stack: each keeps its width and the next one covers a part of it, as much
// as the room asks and never more than leaves a slice in sight.
export function stackLayout({ count, itemWidth, minWidth, available, gap = 4, minSlice = 14 }: StackInput): Stack {
  const most = Math.max(itemWidth, minWidth)
  const least = Math.min(itemWidth, minWidth)
  const between = Math.max(0, count - 1) * gap
  if (count <= 0 || count * most + between <= available)
    return { regime: 'natural', width: most, step: most + gap, overlap: 0, fits: true }
  const shrunk = (available - between) / count
  if (shrunk >= least) return { regime: 'shrunk', width: shrunk, step: shrunk + gap, overlap: 0, fits: true }
  const fit = count > 1 ? (available - least) / (count - 1) : least + gap
  const step = Math.min(least + gap, Math.max(minSlice, fit))
  return {
    regime: 'stacked',
    width: least,
    step,
    overlap: Math.max(0, least - step),
    fits: least + (count - 1) * step <= available + 0.01,
  }
}
