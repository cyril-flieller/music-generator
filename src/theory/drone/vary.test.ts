import { describe, expect, it } from 'vitest'
import { defaultDrone } from '../../song/scene'
import { DRONE_PARAMS } from '../droneTypes'
import { LOCK_OF, varyDrone } from './vary'

const base = () => ({ ...defaultDrone(), routes: [{ cutoff: 40 }, {}, {}, { level: -42 }] as never })

describe('varyDrone', () => {
  it('gives the same result for the same seed and another for another seed', () => {
    expect(varyDrone(base(), 7)).toEqual(varyDrone(base(), 7))
    expect(varyDrone(base(), 7)).not.toEqual(varyDrone(base(), 8))
  })

  it('never moves the pad, the corners, the notes or the layer switches', () => {
    const before = base()
    const after = varyDrone(before, 3)
    expect(after.puck).toEqual(before.puck)
    expect(after.corners).toEqual(before.corners)
    expect(after.notes).toEqual(before.notes)
    expect(after.layers).toEqual(before.layers)
  })

  it('leaves locked layers alone', () => {
    const d = { ...base(), locks: { ...base().locks, filter: true, harmonics: true, motion: true } }
    const after = varyDrone(d, 11)
    for (const p of DRONE_PARAMS)
      if (LOCK_OF[p] === 'filter' || LOCK_OF[p] === 'harmonics') expect(after.offsets[p]).toBe(d.offsets[p])
    expect(after.partials).toEqual(d.partials)
    expect(after.mods).toEqual(d.mods)
    expect(after.routes).toEqual(d.routes)
  })

  it('keeps every value in bounds and every existing route alive', () => {
    for (let seed = 0; seed < 50; seed++) {
      const after = varyDrone(base(), seed)
      for (const v of Object.values(after.offsets)) expect(Math.abs(v!)).toBeLessThanOrEqual(100)
      for (const v of after.partials) expect(v >= 0 && v <= 100).toBe(true)
      expect(Object.keys(after.routes[0])).toEqual(['cutoff'])
      expect(after.routes[3].level).not.toBe(0)
    }
  })
})
