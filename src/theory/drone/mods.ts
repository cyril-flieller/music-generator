import type { DroneCycle, DroneDest, DroneDrift, DroneFollowMod, DroneRoutes, DroneWave } from '../droneTypes'
import { hash, noise } from './noise'

// Cycle length in seconds. A synced cycle follows the tempo.
export const cycleSeconds = (c: DroneCycle, bpm: number) => (c.sync ? (c.bars * 4 * 60) / bpm : c.seconds)

// A wave in -1..1 at `phase` cycles. Skew moves the middle of the cycle: below 50 it rises fast, above it slowly.
export function waveAt(wave: Pick<DroneWave, 'shape' | 'skew'>, phase: number): number {
  const p = phase - Math.floor(phase)
  const k = Math.min(96, Math.max(4, wave.skew)) / 100
  const q = p < k ? (p / k) * 0.5 : 0.5 + ((p - k) / (1 - k)) * 0.5
  if (wave.shape === 'sine') return -Math.cos(q * Math.PI * 2)
  if (wave.shape === 'triangle') return 1 - Math.abs(q * 4 - 2)
  return q < 0.5 ? 1 : -1
}

// Smoothed random in -1..1, three random targets per cycle. Smooth 100 glides between them, 0 steps.
export function driftAt(drift: Pick<DroneDrift, 'smooth'>, cycles: number, seed = 3): number {
  const x = cycles * 3
  const smooth = noise(x, seed)
  const step = hash(Math.floor(x), seed + 9) * 2 - 1
  const mix = Math.pow(1 - drift.smooth / 100, 2)
  return smooth + (step - smooth) * mix
}

// The envelope in 0..1 at time t for triggers at the given times, in seconds. Overlapping hits keep the highest.
export function followAt(follow: Pick<DroneFollowMod, 'rise' | 'fall'>, t: number, triggers: readonly number[]) {
  const rise = follow.rise / 1000
  const fall = follow.fall / 1000
  let env = 0
  for (const at of triggers) {
    const d = t - at
    if (d < 0) continue
    env = Math.max(env, d < rise ? d / rise : Math.exp(-(d - rise) / fall))
  }
  return env
}

// How far a route moves its destination at amount 100 and a modulator at 1.
export const PARAM_DEPTH = 50
export const PITCH_CENTS = 100
export const LEVEL_DB = 24

export type ModValues = readonly [number, number, number, number]

const sum = (routes: DroneRoutes, dest: DroneDest, mods: ModValues) =>
  routes.reduce((s, r, i) => s + (mods[i] * (r[dest] ?? 0)) / 100, 0)

// A sound parameter after modulation, still 0 to 100.
export const modulated = (base: number, dest: DroneDest, routes: DroneRoutes, mods: ModValues) =>
  Math.min(100, Math.max(0, base + sum(routes, dest, mods) * PARAM_DEPTH))

export const pitchOffsetCents = (routes: DroneRoutes, mods: ModValues) => sum(routes, 'pitch', mods) * PITCH_CENTS

// Level only ever turns the drone down, so a negative Follow amount ducks it like a sidechain.
export const levelGainDb = (routes: DroneRoutes, mods: ModValues) =>
  Math.max(-LEVEL_DB, Math.min(0, sum(routes, 'level', mods)) * LEVEL_DB)

// The range a route can sweep a parameter over, as 0..100 bounds around its base.
export function modRange(base: number, dest: DroneDest, routes: DroneRoutes): [number, number] {
  let lo = 0
  let hi = 0
  routes.forEach((r, i) => {
    const a = ((r[dest] ?? 0) / 100) * PARAM_DEPTH
    const bipolar = i < 3
    if (bipolar) {
      lo -= Math.abs(a)
      hi += Math.abs(a)
    } else if (a < 0) lo += a
    else hi += a
  })
  return [Math.max(0, base + lo), Math.min(100, base + hi)]
}
