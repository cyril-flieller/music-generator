import { describe, expect, it, vi } from 'vitest'
import { engage, ringingCount } from './ringing'

const ringer = (midi: number, start: number, until: number) => ({ midi, start, until, damp: vi.fn() })

describe('the notes of a string that still ring', () => {
  it('damps the note of the same pitch when it is played again, at the time of the new one', () => {
    const group = {}
    const first = ringer(55, 0, 3)
    engage(group, first, 6)
    engage(group, ringer(55, 0.5, 3.5), 6)
    expect(first.damp).toHaveBeenCalledWith(0.5)
    expect(ringingCount(group)).toBe(1)
  })

  it('leaves other pitches ringing', () => {
    const group = {}
    const first = ringer(55, 0, 3)
    engage(group, first, 6)
    engage(group, ringer(62, 0.5, 3.5), 6)
    expect(first.damp).not.toHaveBeenCalled()
    expect(ringingCount(group)).toBe(2)
  })

  it('forgets the notes that are over', () => {
    const group = {}
    engage(group, ringer(55, 0, 1), 6)
    engage(group, ringer(62, 2, 3), 6)
    expect(ringingCount(group)).toBe(1)
  })

  it('never keeps more voices than the budget, and damps the oldest ones first', () => {
    const group = {}
    const notes = Array.from({ length: 12 }, (_, i) => ringer(40 + i, i * 0.1, 10))
    for (const n of notes) engage(group, n, 4)
    expect(ringingCount(group)).toBe(4)
    for (const n of notes.slice(0, 8)) expect(n.damp).toHaveBeenCalled()
    for (const n of notes.slice(8)) expect(n.damp).not.toHaveBeenCalled()
  })

  it('keeps the groups of two instruments apart', () => {
    const a = {}
    const b = {}
    const first = ringer(55, 0, 3)
    engage(a, first, 6)
    engage(b, ringer(55, 0.5, 3.5), 6)
    expect(first.damp).not.toHaveBeenCalled()
  })
})
