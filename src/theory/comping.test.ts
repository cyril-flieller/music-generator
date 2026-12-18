import { describe, expect, it } from 'vitest'
import { CHORD_RHYTHMS, arpeggioOrder } from './comping'

describe('rhythms', () => {
  it('keeps every chord rhythm inside the bar', () => {
    for (const r of Object.values(CHORD_RHYTHMS)) {
      for (const h of r.hits) expect(h.beat + h.beats, r.name).toBeLessThanOrEqual(4 + 1e-9)
    }
  })

  it('orders arpeggios up, or up and down', () => {
    expect(arpeggioOrder(3, 8, 'up')).toEqual([0, 1, 2, 0, 1, 2, 0, 1])
    expect(arpeggioOrder(4, 8, 'upDown')).toEqual([0, 1, 2, 3, 2, 1, 0, 1])
  })
})
