import { seededRng, type Rng } from '../random'
import {
  BAR_STEPS,
  DRONE_PARAMS,
  PARTIALS,
  WAVE_SHAPES,
  type DroneLock,
  type DroneParam,
  type DroneRoutes,
  type SceneDrone,
} from '../droneTypes'

// The lock that protects each sound parameter.
export const LOCK_OF: Record<DroneParam, DroneLock> = {
  swLevel: 'swarm',
  swVoices: 'swarm',
  swDetune: 'swarm',
  swShape: 'swarm',
  hLevel: 'harmonics',
  hTilt: 'harmonics',
  hStretch: 'harmonics',
  gLevel: 'grain',
  gSize: 'grain',
  gDensity: 'grain',
  gScatter: 'grain',
  aLevel: 'air',
  aColor: 'air',
  aFlutter: 'air',
  cutoff: 'filter',
  res: 'filter',
  drive: 'filter',
  width: 'notes',
}

// How far Vary moves a retouch, a partial and a route amount.
const OFFSET_SPAN = 30
const PARTIAL_SPAN = 35
const ROUTE_SPAN = 25

const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)))
const around = (v: number, span: number, rng: Rng, lo: number, hi: number) => clamp(v + (rng() * 2 - 1) * span, lo, hi)
const pickOf = <T>(items: readonly T[], rng: Rng): T => items[Math.floor(rng() * items.length)]

// Changes everything that is not locked: retouches, the partials, the modulator settings and route amounts.
// The pad position, the corners, the notes and the layer switches stay. The same seed gives the same result.
export function varyDrone(drone: SceneDrone, seed: number): SceneDrone {
  const rng = seededRng(seed)
  const { locks } = drone
  const offsets = { ...drone.offsets }
  for (const param of DRONE_PARAMS) {
    if (locks[LOCK_OF[param]]) continue
    const v = around(offsets[param] ?? 0, OFFSET_SPAN, rng, -100, 100)
    if (v === 0) delete offsets[param]
    else offsets[param] = v
  }
  const partials = locks.harmonics
    ? drone.partials
    : Array.from({ length: PARTIALS }, (_, i) => around(drone.partials[i] ?? 0, PARTIAL_SPAN, rng, 0, 100))
  if (locks.motion) return { ...drone, offsets, partials }
  const { waves, drift, follow } = drone.mods
  const mods: SceneDrone['mods'] = {
    waves: waves.map((w) => ({
      ...w,
      shape: pickOf(WAVE_SHAPES, rng),
      bars: pickOf(BAR_STEPS.slice(2, 9), rng),
      skew: around(w.skew, 30, rng, 0, 100),
    })) as SceneDrone['mods']['waves'],
    drift: { ...drift, smooth: around(drift.smooth, 30, rng, 0, 100) },
    follow,
  }
  const routes = drone.routes.map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([dest, amount]) => {
        const v = around(amount ?? 0, ROUTE_SPAN, rng, -100, 100)
        return [dest, v === 0 ? Math.sign(amount ?? 1) : v]
      }),
    ),
  ) as DroneRoutes
  return { ...drone, offsets, partials, mods, routes }
}
