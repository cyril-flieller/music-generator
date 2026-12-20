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
