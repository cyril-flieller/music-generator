import type { Corners, DroneParam, Point, SceneDrone } from '../droneTypes'

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

// lo * (hi / lo) ^ (v / 100): an even step in v is an even ratio, the way frequencies and times are heard.
export const expo = (v: number, lo: number, hi: number) => lo * Math.pow(hi / lo, v / 100)

const hz = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(1)} kHz` : `${Math.round(v)} Hz`)
const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '-' : ''}${Math.abs(v)}${unit}`
const percent = (v: number) => `${Math.round(v)}%`

export const SHAPE_NAMES = ['Sine', 'Triangle', 'Saw', 'Pulse'] as const

export interface ParamSpec {
  label: string
  // The value the engine uses, in its unit.
  value: (v: number) => number
  format: (v: number) => string
}

// Every sound parameter is stored 0 to 100. This is the only place that knows its unit.
export const DRONE_CATALOG: Record<DroneParam, ParamSpec> = {
  swLevel: { label: 'Level', value: (v) => v / 100, format: percent },
  swVoices: {
    label: 'Voices',
    value: (v) => Math.round(1 + v * 0.15),
    format: (v) => String(Math.round(1 + v * 0.15)),
  },
  swDetune: { label: 'Detune', value: (v) => v * 0.5, format: (v) => `${Math.round(v * 0.5)} ct` },
  // 0 to 3 across sine, triangle, saw and pulse. Fractions crossfade the two neighbours.
  swShape: {
    label: 'Shape',
    value: (v) => (v / 100) * 3,
    format: (v) => SHAPE_NAMES[Math.min(3, Math.round((v / 100) * 3))],
  },
  hLevel: { label: 'Level', value: (v) => v / 100, format: percent },
  hTilt: { label: 'Tilt', value: (v) => v * 0.24 - 18, format: (v) => signed(Math.round(v * 0.24 - 18), ' dB/oct') },
  // Partial n sits at n * (1 + stretch * (n - 1) / 100), so 100% puts the 16th partial a quarter above harmonic.
  hStretch: { label: 'Stretch', value: (v) => v / 100, format: percent },
  gLevel: { label: 'Level', value: (v) => v / 100, format: percent },
  gSize: {
    label: 'Size',
    value: (v) => expo(v, 8, 900),
    format: (v) => {
      const ms = expo(v, 8, 900)
      return `${ms >= 100 ? Math.round(ms / 10) * 10 : Math.round(ms)} ms`
    },
  },
  gDensity: { label: 'Density', value: (v) => expo(v, 1, 90), format: (v) => `${Math.round(expo(v, 1, 90))} /s` },
  gScatter: { label: 'Scatter', value: (v) => v * 0.24, format: (v) => `${Math.round(v * 0.24)} st` },
  aLevel: { label: 'Level', value: (v) => v / 100, format: percent },
  aColor: { label: 'Color', value: (v) => expo(v, 120, 9000), format: (v) => hz(expo(v, 120, 9000)) },
  aFlutter: { label: 'Flutter', value: (v) => v / 100, format: percent },
  cutoff: { label: 'Cutoff', value: (v) => expo(v, 40, 14000), format: (v) => hz(expo(v, 40, 14000)) },
  res: { label: 'Resonance', value: (v) => v / 100, format: percent },
  drive: { label: 'Drive', value: (v) => v * 0.24, format: (v) => signed(Math.round(v * 0.24), ' dB') },
  width: { label: 'Width', value: (v) => v * 0.015, format: (v) => `${Math.round(v * 1.5)}%` },
}

// Bilinear mix of the four corners. x runs left to right, y top to bottom.
export function cornerMix([tl, tr, bl, br]: Corners, [x, y]: Point): number {
  const top = tl + (tr - tl) * x
  const bottom = bl + (br - bl) * x
  return top + (bottom - top) * y
}

// The value at a pad position, retouch included. Unclamped before the offset, so a saturated slider has no dead zone.
export const paramAt = (drone: Pick<SceneDrone, 'corners' | 'offsets'>, param: DroneParam, at: Point) =>
  clamp(cornerMix(drone.corners[param], at) + (drone.offsets[param] ?? 0), 0, 100)

// The offset that makes a slider read `value` at the home position of the puck.
export const offsetFor = (drone: Pick<SceneDrone, 'corners' | 'puck'>, param: DroneParam, value: number) =>
  Math.round(clamp(value - cornerMix(drone.corners[param], drone.puck), -100, 100))

// The share of each corner at a position, in corner order. They add up to 1.
export const cornerWeights = ([x, y]: Point): Corners => [(1 - x) * (1 - y), x * (1 - y), (1 - x) * y, x * y]
