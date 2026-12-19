import { describe, expect, it } from 'vitest'
import { IMPROV_RHYTHMS } from './improvLine'
import { generateMelody, rollRange, toggleNote } from './melody'

describe('melody', () => {
  it('writes the line on the sixteenth grid for the whole progression', () => {
    let midi = 60
    const calls: [number, number][] = []
    const notes = generateMelody([4, 2, 2], IMPROV_RHYTHMS.quarters, (chord, step, _p, dir) => {
      calls.push([chord, step])
      return { note: { midi: midi++ }, dir }
    })
    expect(notes.map((n) => [n.step, n.length])).toEqual([
      [0, 4],
      [4, 4],
      [8, 4],
      [12, 4],
      [16, 4],
      [20, 4],
      [24, 4],
      [28, 4],
    ])
    expect(calls.map(([c]) => c)).toEqual([0, 0, 0, 0, 1, 1, 2, 2])
    expect(calls[4][1]).toBe(0)
  })

  it('cuts notes at the chord change', () => {
    const notes = generateMelody([3, 5], IMPROV_RHYTHMS.halves, (_, __, ___, dir) => ({ note: { midi: 60 }, dir }))
    expect(notes[1]).toEqual({ step: 8, length: 4, midi: 60 })
  })

  it('adds and removes notes like the drum grid', () => {
    const one = toggleNote([], 4, 62)
    expect(one).toEqual([{ step: 4, length: 2, midi: 62 }])
    expect(toggleNote(one, 5, 62)).toEqual([])
    expect(toggleNote(one, 5, 62, 4)).toEqual([{ step: 4, length: 4, midi: 62 }])
  })

  it('spans at least two octaves around the notes', () => {
    const [lo, hi] = rollRange([{ step: 0, length: 1, midi: 64 }])
    expect(hi - lo).toBeGreaterThanOrEqual(24)
    expect(lo).toBeLessThanOrEqual(62)
  })
})
