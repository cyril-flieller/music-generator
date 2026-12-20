import { describe, expect, it } from 'vitest'
import { defaultDrone } from '../../song/scene'
import { paramAt } from '../../theory/drone/patch'
import type { DroneRoutes, SceneDrone } from '../../theory/droneTypes'
import {
  STILL,
  activeDests,
  dominantMod,
  followHits,
  heardValue,
  modAt,
  routeCount,
  sweptRange,
  withRoute,
} from './motion'

const empty = (): DroneRoutes => [{}, {}, {}, {}]
const withRoutes = (routes: DroneRoutes): SceneDrone => ({ ...defaultDrone(), routes })

describe('routes', () => {
  it('sets an amount without touching the others, and never changes what it was given', () => {
    const before = empty()
    const next = withRoute(before, 1, 'cutoff', 40)
    expect(next[1]).toEqual({ cutoff: 40 })
    expect(before[1]).toEqual({})
    expect(next[0]).toEqual({})
  })

  it('drops the key at zero, so zero means absent', () => {
    const routes = withRoute(withRoute(empty(), 0, 'pitch', 30), 0, 'cutoff', -20)
    const next = withRoute(routes, 0, 'pitch', 0)
    expect(next[0]).toEqual({ cutoff: -20 })
    expect('pitch' in next[0]).toBe(false)
  })

  it('keeps an amount between -100 and 100', () => {
    expect(withRoute(empty(), 0, 'drive', 400)[0].drive).toBe(100)
    expect(withRoute(empty(), 0, 'drive', -400)[0].drive).toBe(-100)
  })

  it('lists the routes of a modulator in the order of the destinations and counts them all', () => {
    const routes = withRoute(withRoute(withRoute(empty(), 2, 'level', 10), 2, 'pitch', 10), 3, 'res', -5)
    expect(activeDests(routes, 2)).toEqual(['pitch', 'level'])
    expect(routeCount(routes)).toBe(3)
    expect(routeCount(routes, 3)).toBe(1)
  })

  it('names the modulator that moves a destination the most', () => {
    const routes = withRoute(withRoute(empty(), 0, 'cutoff', 20), 3, 'cutoff', -60)
    expect(dominantMod(routes, 'cutoff')).toBe(3)
    expect(dominantMod(routes, 'drive')).toBeNull()
  })
})

describe('the range a modulator sweeps', () => {
  it('is null for a parameter nothing moves, and for Pitch and Level, which have no slider', () => {
    const drone = withRoutes(withRoute(empty(), 0, 'pitch', 50))
    expect(sweptRange(drone, 'cutoff', 50)).toBeNull()
    expect(sweptRange(drone, 'swLevel', 50)).toBeNull()
  })

  it('spreads around the value by the route amount', () => {
    const drone = withRoutes(withRoute(empty(), 0, 'cutoff', 100))
    expect(sweptRange(drone, 'cutoff', 50)).toEqual({ from: 0, to: 100 })
    const half = withRoutes(withRoute(empty(), 0, 'cutoff', 40))
    expect(sweptRange(half, 'cutoff', 50)).toEqual({ from: 30, to: 70 })
  })
})

describe('modAt', () => {
  const drone = defaultDrone()

  it('reads a synced wave from the bars and a free one from the seconds', () => {
    const synced = {
      ...drone,
      mods: {
        ...drone.mods,
        waves: [
          { ...drone.mods.waves[0], sync: true, bars: 4, shape: 'sine' as const, skew: 50 },
          drone.mods.waves[1],
        ] as SceneDrone['mods']['waves'],
      },
    }
    const clock = { bars: 2, seconds: 999, bpm: 120 }
    expect(modAt(synced, 0, clock)).toBeCloseTo(1, 5)
    expect(modAt(synced, 0, { ...clock, bars: 0 })).toBeCloseTo(-1, 5)
    const free = {
      ...synced,
      mods: {
        ...synced.mods,
        waves: [
          { ...synced.mods.waves[0], sync: false, seconds: 10 },
          synced.mods.waves[1],
        ] as SceneDrone['mods']['waves'],
      },
    }
    expect(modAt(free, 0, { bars: 99, seconds: 5, bpm: 120 })).toBeCloseTo(1, 5)
  })

  it('moves ahead with dt at the tempo of the clock', () => {
    const synced = {
      ...drone,
      mods: {
        ...drone.mods,
        waves: [
          { ...drone.mods.waves[0], sync: true, bars: 4, shape: 'sine' as const, skew: 50 },
          drone.mods.waves[1],
        ] as SceneDrone['mods']['waves'],
      },
    }
    const bar = (60 / 120) * 4
    expect(modAt(synced, 0, { bars: 0, seconds: 0, bpm: 120 }, 2 * bar)).toBeCloseTo(1, 5)
  })

  it('stays in -1..1 for a wave and a drift, and 0..1 for a follow', () => {
    for (let t = 0; t < 60; t += 0.7) {
      const clock = { bars: t / 2, seconds: t, bpm: 100 }
      for (const i of [0, 1, 2] as const) expect(Math.abs(modAt(drone, i, clock))).toBeLessThanOrEqual(1)
      const f = modAt(drone, 3, clock)
      expect(f).toBeGreaterThanOrEqual(0)
      expect(f).toBeLessThanOrEqual(1)
    }
  })

  it('has a follow that rises at a hit of its source and falls after it', () => {
    const at = (dt: number) => modAt(drone, 3, { bars: 1, seconds: 0, bpm: STILL.bpm }, dt)
    const rise = drone.mods.follow.rise / 1000
    expect(at(rise)).toBeGreaterThan(0.99)
    expect(at(rise + 0.5)).toBeLessThan(at(rise + 0.1))
  })
})

describe('followHits', () => {
  it('lists the hits of a source inside a window, in order', () => {
    const bar = 240 / 100
    const hits = followHits('chords', 100, 0, bar * 2 - 0.001)
    expect(hits).toEqual([0, bar / 2, bar, bar * 1.5])
  })

  it('differs by source', () => {
    expect(followHits('drums', 100, 0, 2.4).length).toBeGreaterThan(followHits('kick', 100, 0, 2.4).length)
  })
})

describe('heardValue', () => {
  it('is null for a parameter no route moves', () => {
    expect(heardValue(defaultDrone(), 'cutoff', { bars: 1, seconds: 1, bpm: 100 })).toBeNull()
  })

  it('is the pad value moved by the routes at the clock, inside 0..100', () => {
    const drone = withRoutes(withRoute(empty(), 0, 'cutoff', 100))
    for (let t = 0; t < 30; t += 1.3) {
      const v = heardValue(drone, 'cutoff', { bars: t / 2, seconds: t, bpm: 100 })!
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThanOrEqual(100)
    }
  })

  it('reaches both ends of the swept range when the wave peaks and when it bottoms out', () => {
    const base = defaultDrone()
    const drone: SceneDrone = {
      ...base,
      path: { ...base.path, mode: 'still' },
      mods: {
        ...base.mods,
        waves: [{ ...base.mods.waves[0], sync: false, seconds: 10, shape: 'sine', skew: 50 }, base.mods.waves[1]],
      },
      routes: withRoute(empty(), 0, 'cutoff', 40),
    }
    const home = paramAt(drone, 'cutoff', drone.puck)
    const peak = heardValue(drone, 'cutoff', { bars: 0, seconds: 5, bpm: 100 })!
    const trough = heardValue(drone, 'cutoff', { bars: 0, seconds: 0, bpm: 100 })!
    expect(peak).toBeCloseTo(Math.min(100, home + 20), 5)
    expect(trough).toBeCloseTo(Math.max(0, home - 20), 5)
    const range = sweptRange(drone, 'cutoff', home)!
    expect(range.from).toBeCloseTo(Math.max(0, home - 20), 5)
    expect(range.to).toBeCloseTo(Math.min(100, home + 20), 5)
  })
})
