import { describe, expect, it } from 'vitest'
import type { Corners, DronePathState, Point } from '../droneTypes'
import { cycleSeconds, driftAt, followAt, levelGainDb, modRange, modulated, pitchOffsetCents, waveAt } from './mods'
import { hash, noise } from './noise'
import { DRONE_CATALOG, cornerMix, cornerWeights, offsetFor, paramAt } from './patch'
import { centroid, puckAt, resamplePath } from './path'

const CORNERS: Corners = [0, 100, 40, 60]

describe('corner mix', () => {
  it('reads each corner at its position and blends bilinearly in between', () => {
    expect(cornerMix(CORNERS, [0, 0])).toBe(0)
    expect(cornerMix(CORNERS, [1, 0])).toBe(100)
    expect(cornerMix(CORNERS, [0, 1])).toBe(40)
    expect(cornerMix(CORNERS, [1, 1])).toBe(60)
    expect(cornerMix(CORNERS, [0.5, 0.5])).toBe(50)
    expect(cornerMix(CORNERS, [0.25, 0])).toBe(25)
  })

  it('gives corner weights that add up to one', () => {
    const w = cornerWeights([0.3, 0.8])
    expect(w.reduce((a, b) => a + b, 0)).toBeCloseTo(1)
    expect(w[2]).toBeCloseTo(0.7 * 0.8)
  })

  it('stores a retouch as an offset from the home mix, with no dead zone past the edge', () => {
    const drone = { corners: { cutoff: [90, 90, 90, 90] as Corners } as never, puck: [0.5, 0.5] as Point }
    const up = offsetFor(drone, 'cutoff', 100)
    expect(up).toBe(10)
    expect(paramAt({ ...drone, offsets: { cutoff: up } }, 'cutoff', drone.puck)).toBe(100)
    const down = offsetFor(drone, 'cutoff', 50)
    expect(paramAt({ ...drone, offsets: { cutoff: down } }, 'cutoff', drone.puck)).toBe(50)
    expect(paramAt({ ...drone, offsets: { cutoff: 30 } }, 'cutoff', drone.puck)).toBe(100)
  })

  it('keeps the pad working after a retouch', () => {
    const drone = { corners: { res: CORNERS } as never, offsets: { res: 10 } }
    expect(paramAt(drone, 'res', [0, 0])).toBe(10)
    expect(paramAt(drone, 'res', [1, 0])).toBe(100)
  })

  it('maps parameters to their units', () => {
    expect(DRONE_CATALOG.cutoff.value(0)).toBeCloseTo(40)
    expect(DRONE_CATALOG.cutoff.value(100)).toBeCloseTo(14000)
    expect(DRONE_CATALOG.swVoices.value(100)).toBe(16)
    expect(DRONE_CATALOG.hTilt.format(0)).toBe('-18 dB/oct')
    expect(DRONE_CATALOG.swShape.format(100)).toBe('Pulse')
    expect(DRONE_CATALOG.width.format(100)).toBe('150%')
  })
})

const path = (patch: Partial<DronePathState>): DronePathState => ({
  mode: 'orbit',
  bars: 4,
  size: 50,
  drawn: null,
  ...patch,
})

describe('puckAt', () => {
  const home: Point = [0.5, 0.5]

  it('stays home on Still', () => {
    expect(puckAt(path({ mode: 'still' }), home, 3)).toEqual(home)
  })

  it('loops every path length on Orbit and Wander', () => {
    for (const mode of ['orbit', 'wander'] as const) {
      const p = path({ mode })
      const a = puckAt(p, home, 1)
      const b = puckAt(p, home, 5)
      expect(b[0]).toBeCloseTo(a[0])
      expect(b[1]).toBeCloseTo(a[1])
      expect(puckAt(p, home, 1)).not.toEqual(puckAt(p, home, 2))
    }
  })

  it('stays on the pad', () => {
    for (let t = 0; t < 8; t += 0.25) {
      const [x, y] = puckAt(path({ mode: 'wander', size: 100 }), [0, 1], t)
      expect(x).toBeGreaterThanOrEqual(0)
      expect(y).toBeLessThanOrEqual(1)
    }
  })

  it('replays a drawn stroke around the puck, scaled by the path size', () => {
    const drawn = resamplePath([
      [0.2, 0.2],
      [0.8, 0.2],
      [0.8, 0.8],
      [0.2, 0.8],
    ])
    const c = centroid(drawn)
    const start = puckAt(path({ mode: 'draw', drawn }), c, 0)
    expect(start[0]).toBeCloseTo(drawn[0][0])
    expect(start[1]).toBeCloseTo(drawn[0][1])
    const half = puckAt(path({ mode: 'draw', drawn, size: 25 }), c, 0)
    expect(half[0]).toBeCloseTo(c[0] + (drawn[0][0] - c[0]) / 2)
  })

  it('resamples a stroke into evenly spaced points, capped', () => {
    const stroke: Point[] = Array.from({ length: 500 }, (_, i) => [i / 499, 0.5])
    const out = resamplePath(stroke)
    expect(out).toHaveLength(64)
    expect(out.every(([x, y]) => x >= 0 && x <= 1 && y === 0.5)).toBe(true)
  })
})

describe('modulators', () => {
  it('shapes waves in -1..1 and follows the skew', () => {
    expect(waveAt({ shape: 'sine', skew: 50 }, 0)).toBeCloseTo(-1)
    expect(waveAt({ shape: 'sine', skew: 50 }, 0.5)).toBeCloseTo(1)
    expect(waveAt({ shape: 'triangle', skew: 50 }, 0.25)).toBeCloseTo(0)
    expect(waveAt({ shape: 'square', skew: 50 }, 0.1)).toBe(1)
    expect(waveAt({ shape: 'square', skew: 50 }, 0.6)).toBe(-1)
    expect(waveAt({ shape: 'sine', skew: 20 }, 0.2)).toBeCloseTo(1)
    expect(waveAt({ shape: 'sine', skew: 50 }, 1.5)).toBeCloseTo(waveAt({ shape: 'sine', skew: 50 }, 0.5))
  })

  it('drifts deterministically within bounds, smoothly at full smooth', () => {
    const values = Array.from({ length: 200 }, (_, i) => driftAt({ smooth: 100 }, i / 50))
    expect(values.every((v) => v >= -1 && v <= 1)).toBe(true)
    for (let i = 1; i < values.length; i++) expect(Math.abs(values[i] - values[i - 1])).toBeLessThan(0.2)
    expect(driftAt({ smooth: 30 }, 1.37)).toBe(driftAt({ smooth: 30 }, 1.37))
  })

  it('rises and falls after each trigger and keeps the highest of overlapping hits', () => {
    const f = { rise: 10, fall: 100 }
    expect(followAt(f, 0, [1])).toBe(0)
    expect(followAt(f, 1.005, [1])).toBeCloseTo(0.5)
    expect(followAt(f, 1.01, [1])).toBeCloseTo(1)
    expect(followAt(f, 1.11, [1])).toBeCloseTo(Math.exp(-1))
    expect(followAt(f, 1.11, [1, 1.1])).toBeGreaterThan(followAt(f, 1.11, [1]))
  })

  it('times a synced cycle in bars and a free one in seconds', () => {
    expect(cycleSeconds({ sync: true, bars: 2, seconds: 9 }, 120)).toBe(4)
    expect(cycleSeconds({ sync: false, bars: 2, seconds: 9 }, 120)).toBe(9)
  })

  it('sums routes, bounds the result and only ever turns the level down', () => {
    const routes = [{ cutoff: 100 }, { cutoff: -50 }, { pitch: 50 }, { level: -50 }] as never
    expect(modulated(50, 'cutoff', routes, [1, 1, 0, 0])).toBe(75)
    expect(modulated(90, 'cutoff', routes, [1, 0, 0, 0])).toBe(100)
    expect(pitchOffsetCents(routes, [0, 0, -1, 0])).toBe(-50)
    expect(levelGainDb(routes, [0, 0, 0, 1])).toBe(-12)
    expect(levelGainDb([{}, {}, {}, { level: 80 }], [0, 0, 0, 1])).toBe(0)
  })

  it('reports the sweep of a route around its base', () => {
    expect(modRange(50, 'cutoff', [{ cutoff: 40 }, {}, {}, {}])).toEqual([30, 70])
    expect(modRange(50, 'cutoff', [{}, {}, {}, { cutoff: -40 }])).toEqual([30, 50])
    expect(modRange(95, 'cutoff', [{ cutoff: 40 }, {}, {}, {}])).toEqual([75, 100])
  })
})

describe('noise', () => {
  it('hashes integers into 0..1 the same way every time', () => {
    const values = Array.from({ length: 100 }, (_, i) => hash(i, 4))
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true)
    expect(hash(17, 4)).toBe(hash(17, 4))
    expect(hash(17, 4)).not.toBe(hash(17, 5))
  })

  it('loops with a period', () => {
    expect(noise(0.3, 1, 6)).toBeCloseTo(noise(6.3, 1, 6))
  })
})
