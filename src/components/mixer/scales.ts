import type { NumberParam } from '../../audio/fx'
import { EPS } from '../../theory/time'

// A scale maps the value of a slider to a travel between 0 and 1 and says how the keyboard moves it.
export type StepSize = 'step' | 'fine' | 'page'

export interface Scale {
  min: number
  max: number
  toPos: (value: number) => number
  fromPos: (pos: number) => number
  // The next value of an arrow key (step), shift + arrow (fine) or page key (page).
  next: (value: number, dir: 1 | -1, size: StepSize) => number
  // A pointer that lands this close to the value, in travel, snaps onto it.
  snap?: { value: number; radius: number }
  reset: number
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n))

const decimals = (step: number) => {
  const s = String(step)
  return s.includes('.') ? s.split('.')[1].length : 0
}

export const roundTo = (n: number, step: number) => {
  const grain = decimals(step)
  return Number((Math.round(n / step) * step).toFixed(grain))
}

// The next multiple of `step` in the direction asked, so a value that sits between two stops lands on a stop.
function stepOnGrid(value: number, dir: 1 | -1, step: number) {
  const q = value / step
  const target = dir > 0 ? Math.floor(q + EPS) + 1 : Math.ceil(q - EPS) - 1
  return Number((target * step).toFixed(decimals(step) + 1))
}

export const FADER_FLOOR_DB = -60
export const FADER_MAX_GAIN = 1.5
export const FADER_MAX_DB = 20 * Math.log10(FADER_MAX_GAIN)

// Piece by piece in dB: the bottom of the travel covers the quiet range quickly, unity sits at four fifths.
const STOPS: [number, number][] = [
  [0, FADER_FLOOR_DB],
  [0.28, -24],
  [0.58, -9],
  [0.8, 0],
  [1, FADER_MAX_DB],
]

function interpolate(from: number, fromIndex: 0 | 1) {
  const to = fromIndex === 0 ? 1 : 0
  for (let i = 1; i < STOPS.length; i++) {
    const [a, b] = [STOPS[i - 1], STOPS[i]]
    if (from <= b[fromIndex] || i === STOPS.length - 1) {
      const t = (from - a[fromIndex]) / (b[fromIndex] - a[fromIndex])
      return a[to] + clamp(t, 0, 1) * (b[to] - a[to])
    }
  }
  return STOPS[0][to]
}

// The fader works in dB. The floor of the travel stands for silence.
export const dbScale: Scale = {
  min: FADER_FLOOR_DB,
  max: FADER_MAX_DB,
  reset: 0,
  toPos: (db) => interpolate(clamp(db, FADER_FLOOR_DB, FADER_MAX_DB), 1),
  fromPos: (pos) => interpolate(clamp(pos, 0, 1), 0),
  snap: { value: 0, radius: 0.012 },
  next(db, dir, size) {
    if (size === 'page') return clamp(Number((db + dir * 6).toFixed(1)), FADER_FLOOR_DB, FADER_MAX_DB)
    return clamp(stepOnGrid(db, dir, size === 'fine' ? 0.1 : 1), FADER_FLOOR_DB, FADER_MAX_DB)
  },
}

export const dbToGain = (db: number) => (db <= FADER_FLOOR_DB ? 0 : Math.min(FADER_MAX_GAIN, 10 ** (db / 20)))

export const gainToDb = (gain: number) =>
  gain <= 10 ** (FADER_FLOOR_DB / 20) ? FADER_FLOOR_DB : clamp(20 * Math.log10(gain), FADER_FLOOR_DB, FADER_MAX_DB)

export function formatDb(db: number) {
  if (db <= FADER_FLOOR_DB) return '−∞ dB'
  const n = Math.round(db * 10) / 10
  const text = Math.abs(n).toFixed(1)
  return `${n < 0 ? '−' : n > 0 ? '+' : ''}${text} dB`
}

export const panScale: Scale = {
  min: -1,
  max: 1,
  reset: 0,
  toPos: (v) => (clamp(v, -1, 1) + 1) / 2,
  fromPos: (pos) => clamp(pos, 0, 1) * 2 - 1,
  snap: { value: 0, radius: 0.03 },
  next(v, dir, size) {
    if (size === 'page') return clamp(Number((v + dir * 0.25).toFixed(2)), -1, 1)
    return clamp(stepOnGrid(v, dir, size === 'fine' ? 0.01 : 0.05), -1, 1)
  },
}

export function formatPan(pan: number) {
  const n = Math.round(Math.abs(pan) * 100)
  if (n === 0) return 'C'
  return `${pan < 0 ? 'L' : 'R'} ${n}`
}

// A parameter of an effect. A log scale spends the same travel on every octave.
export function paramScale(spec: NumberParam): Scale {
  const log = spec.scale === 'log' && spec.min > 0
  const { min, max, step } = spec
  const toPos = (v: number) => {
    const c = clamp(v, min, max)
    return log ? Math.log(c / min) / Math.log(max / min) : (c - min) / (max - min)
  }
  const fromPos = (pos: number) => {
    const p = clamp(pos, 0, 1)
    const raw = log ? min * (max / min) ** p : min + p * (max - min)
    return clamp(roundTo(raw, step), min, max)
  }
  return {
    min,
    max,
    reset: spec.default,
    toPos,
    fromPos,
    next(v, dir, size) {
      if (!log) {
        const grain = size === 'page' ? Math.max(step, roundTo((max - min) / 10, step)) : step
        return clamp(stepOnGrid(v, dir, grain), min, max)
      }
      const travel = size === 'page' ? 0.1 : size === 'fine' ? 0.005 : 0.02
      const moved = fromPos(toPos(v) + dir * travel)
      if (moved !== v) return moved
      return clamp(roundTo(v + dir * step, step), min, max)
    },
  }
}

function trimmed(n: number, step: number) {
  return Number(n.toFixed(decimals(step))).toString()
}

export function formatParam(spec: NumberParam, value: number) {
  switch (spec.unit) {
    case '%':
      return `${Math.round(value * 100)}%`
    case 'dB':
      return `${value > 0 ? '+' : value < 0 ? '−' : ''}${trimmed(Math.abs(value), spec.step)} dB`
    case 'ms':
      return `${Math.round(value)} ms`
    case 'Hz':
      return value >= 1000 ? `${trimmed(value / 1000, 0.1)} kHz` : `${trimmed(value, value < 10 ? 0.1 : 1)} Hz`
    case 'x':
      return `${trimmed(value, spec.step)}x`
    default:
      return trimmed(value, spec.step)
  }
}
