import { barBeats } from '../../theory/time'
import { cycleSeconds, driftAt, followAt, modRange, modulated, waveAt, type ModValues } from '../../theory/drone/mods'
import { paramAt } from '../../theory/drone/patch'
import { puckAt } from '../../theory/drone/path'
import {
  DRONE_DESTS,
  type DroneDest,
  type DroneParam,
  type DroneRoutes,
  type FollowSource,
  type SceneDrone,
} from '../../theory/droneTypes'

export type ModIndex = 0 | 1 | 2 | 3
export const MOD_INDEXES: readonly ModIndex[] = [0, 1, 2, 3]

// The name of each modulator with its number, which is also what a route is called: "Wave 1 to Pitch".
export const MOD_NAMES = ['Wave 1', 'Wave 2', 'Drift 3', 'Follow 4'] as const
// The same without the number, which a badge carries instead.
export const MOD_KINDS = ['Wave', 'Wave', 'Drift', 'Follow'] as const

export const DEST_NAMES: Record<DroneDest, string> = {
  pitch: 'Pitch',
  swDetune: 'Detune',
  hTilt: 'Tilt',
  gSize: 'Grain size',
  gScatter: 'Scatter',
  cutoff: 'Cutoff',
  res: 'Resonance',
  drive: 'Drive',
  width: 'Width',
  level: 'Level',
}

// The sound parameters a route can move. Pitch and Level have no slider of their own.
export const DEST_OF: Partial<Record<DroneParam, DroneDest>> = {
  swDetune: 'swDetune',
  hTilt: 'hTilt',
  gSize: 'gSize',
  gScatter: 'gScatter',
  cutoff: 'cutoff',
  res: 'res',
  drive: 'drive',
  width: 'width',
}

export const routeCount = (routes: DroneRoutes, mod?: ModIndex) =>
  (mod === undefined ? routes : [routes[mod]]).reduce((n, r) => n + Object.values(r).filter(Boolean).length, 0)

// The destinations a modulator moves now, in the order of the destination list.
export const activeDests = (routes: DroneRoutes, mod: ModIndex): DroneDest[] =>
  DRONE_DESTS.filter((dest) => (routes[mod][dest] ?? 0) !== 0)

// The routes with one amount set. Zero means absent: the key goes away.
export function withRoute(routes: DroneRoutes, mod: ModIndex, dest: DroneDest, amount: number): DroneRoutes {
  const next = routes.map((r) => ({ ...r })) as DroneRoutes
  const value = Math.round(Math.min(100, Math.max(-100, amount)))
  if (value === 0) delete next[mod][dest]
  else next[mod][dest] = value
  return next
}

// The modulator that moves a destination the most, or null when none does.
export function dominantMod(routes: DroneRoutes, dest: DroneDest): ModIndex | null {
  let best: ModIndex | null = null
  let size = 0
  for (const m of MOD_INDEXES) {
    const a = Math.abs(routes[m][dest] ?? 0)
    if (a > size) {
      size = a
      best = m
    }
  }
  return best
}

// The span a parameter is swept over at its slider, or null when no route moves it.
export function sweptRange(drone: SceneDrone, param: DroneParam, base: number): { from: number; to: number } | null {
  const dest = DEST_OF[param]
  if (!dest || dominantMod(drone.routes, dest) === null) return null
  const [from, to] = modRange(base, dest, drone.routes)
  return { from, to }
}

// The drone clock the modulators are read at: bars played and seconds on the audio clock, at a tempo. A bar lasts `beats`
// quarter notes, 4 when absent.
export interface Clock {
  bars: number
  seconds: number
  bpm: number
  beats?: number
}

// A clock at rest: the curves are drawn from the start of the cycle.
export const STILL: Clock = { bars: 0, seconds: 0, bpm: 100 }

// Where a source hits in a bar, in beats. A schematic of the source, not the beats of this song.
const BEATS: Record<FollowSource, readonly number[]> = {
  kick: [0, 2, 2.75],
  drums: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5],
  bass: [0, 0.75, 2, 2.5],
  chords: [0, 2],
}

// The hit times of a source, in seconds of the drone clock, between two times.
export function followHits(source: FollowSource, bpm: number, from: number, to: number, beats = barBeats()): number[] {
  const bar = (60 * beats) / bpm
  const hits: number[] = []
  for (let b = Math.floor(from / bar); b * bar <= to; b++)
    for (const beat of BEATS[source]) {
      if (beat >= beats) continue
      const at = b * bar + (beat * 60) / bpm
      if (at >= from && at <= to) hits.push(at)
    }
  return hits
}

// How many falls after a hit its envelope is still counted.
const TAIL = 6

// One modulator, `dt` seconds after the clock: -1..1 for a wave or drift, 0..1 for a follow.
export function modAt(drone: SceneDrone, index: ModIndex, clock: Clock, dt = 0): number {
  const { waves, drift, follow } = drone.mods
  const beats = clock.beats ?? barBeats()
  const bars = clock.bars + (dt * clock.bpm) / (60 * beats)
  const seconds = clock.seconds + dt
  if (index === 0 || index === 1) {
    const w = waves[index]
    return waveAt(w, w.sync ? bars / w.bars : seconds / cycleSeconds(w, clock.bpm))
  }
  if (index === 2) return driftAt(drift, drift.sync ? bars / drift.bars : seconds / cycleSeconds(drift, clock.bpm))
  const t = (bars * (60 * beats)) / clock.bpm
  const from = t - (follow.rise + follow.fall * TAIL) / 1000
  return followAt(follow, t, followHits(follow.source, clock.bpm, from, t, beats))
}

export const modValues = (drone: SceneDrone, clock: Clock): ModValues => [
  modAt(drone, 0, clock),
  modAt(drone, 1, clock),
  modAt(drone, 2, clock),
  modAt(drone, 3, clock),
]

// The value of a parameter as heard now, in 0..100: the pad mix at the sounding point, then the routes. Null when no route
// moves it.
export function heardValue(drone: SceneDrone, param: DroneParam, clock: Clock): number | null {
  const dest = DEST_OF[param]
  if (!dest || dominantMod(drone.routes, dest) === null) return null
  const at = puckAt(drone.path, drone.puck, clock.bars)
  return modulated(paramAt(drone, param, at), dest, drone.routes, modValues(drone, clock))
}
