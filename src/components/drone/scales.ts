import type { Scale } from '../mixer/scales'

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

// The stored 0 to 100 of a sound parameter. Arrows move by 2, Shift by 1, Page keys by 10.
export const unitScale: Scale = {
  min: 0,
  max: 100,
  reset: 50,
  toPos: (v) => clamp(v, 0, 100) / 100,
  fromPos: (pos) => Math.round(clamp(pos, 0, 1) * 100),
  next: (v, dir, size) => clamp(Math.round(v) + dir * (size === 'page' ? 10 : size === 'fine' ? 1 : 2), 0, 100),
}

const nearest = (steps: readonly number[], value: number) =>
  steps.reduce((best, s, i) => (Math.abs(s - value) < Math.abs(steps[best] - value) ? i : best), 0)

// A slider over a short list of values, such as the lengths in bars: every stop gets the same travel.
export function discreteScale(steps: readonly number[]): Scale {
  const last = steps.length - 1
  return {
    min: steps[0],
    max: steps[last],
    reset: steps[0],
    toPos: (v) => nearest(steps, v) / last,
    fromPos: (pos) => steps[Math.round(clamp(pos, 0, 1) * last)],
    next: (v, dir) => steps[clamp(nearest(steps, v) + dir, 0, last)],
  }
}

const FRACTIONS: Record<number, string> = { 0.25: '1/4 bar', 0.5: '1/2 bar' }

export function formatBars(bars: number, none = 'None') {
  if (bars === 0) return none
  return FRACTIONS[bars] ?? `${bars} ${bars === 1 ? 'bar' : 'bars'}`
}

export const formatPercent = (v: number) => `${Math.round(v)}%`

// A slider over a range that is heard as ratios, such as seconds or milliseconds. Every step multiplies the value by the
// same factor. Values keep one decimal below ten and are whole numbers above.
export function ratioScale(lo: number, hi: number, step = 1.12): Scale {
  const round = (v: number) => clamp(v < 10 ? Math.round(v * 10) / 10 : Math.round(v), lo, hi)
  const span = Math.log(hi / lo)
  return {
    min: lo,
    max: hi,
    reset: lo,
    toPos: (v) => clamp(Math.log(clamp(v, lo, hi) / lo) / span, 0, 1),
    fromPos: (pos) => round(lo * Math.exp(clamp(pos, 0, 1) * span)),
    next: (v, dir, size) => {
      const k = size === 'page' ? step ** 4 : size === 'fine' ? step ** 0.4 : step
      const next = dir > 0 ? v * k : v / k
      const moved = round(next)
      if (moved !== round(v)) return moved
      return clamp(round(v) + dir * (v < 10 ? 0.1 : 1), lo, hi)
    },
  }
}

// The amount of a route, -100 to +100. A pointer that lands near zero snaps to it, a key never does.
export const amountScale: Scale = {
  min: -100,
  max: 100,
  reset: 0,
  toPos: (v) => (clamp(v, -100, 100) + 100) / 200,
  fromPos: (pos) => Math.round(clamp(pos, 0, 1) * 200 - 100),
  next: (v, dir, size) => clamp(Math.round(v) + dir * (size === 'page' ? 20 : size === 'fine' ? 1 : 5), -100, 100),
  snap: { value: 0, radius: 0.03 },
}

// The same for the list of a modulator, where zero is not a route: a key steps over it.
export const activeAmountScale: Scale = {
  ...amountScale,
  next: (v, dir, size) => {
    const next = amountScale.next(v, dir, size)
    return next === 0 ? dir * (size === 'fine' ? 1 : 5) : next
  },
}

export const formatAmount = (v: number) => (v > 0 ? `+${Math.round(v)}` : String(Math.round(v)))

export const formatSeconds = (s: number) => `${s < 10 ? s.toFixed(1) : Math.round(s)} s`
export const formatMs = (ms: number) => `${Math.round(ms)} ms`
