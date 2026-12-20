import { describe, expect, it } from 'vitest'
import { IMPROV_RHYTHMS, rhythmLength } from './improvLine'
import {
  gapToNext,
  generateMelody,
  noteGate,
  rollRange,
  toggleNote,
  untilSamePitch,
  type MelodyNote,
  type NextNote,
} from './melody'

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

  it('plays the onsets of the bar of the meter only', () => {
    const next: NextNote = (_, __, ___, dir) => ({ note: { midi: 60 }, dir })
    const quarters = generateMelody([3, 3], IMPROV_RHYTHMS.quarters, next, 3)
    expect(quarters.map((n) => [n.step, n.length])).toEqual([
      [0, 4],
      [4, 4],
      [8, 4],
      [12, 4],
      [16, 4],
      [20, 4],
    ])
    const eighths = generateMelody([3], IMPROV_RHYTHMS.eighths, next, 3)
    expect(eighths).toHaveLength(6)
    expect(generateMelody([4], IMPROV_RHYTHMS.quarters, next)).toHaveLength(4)
  })

  it('ends the last note of a bar at the bar line', () => {
    expect(rhythmLength(IMPROV_RHYTHMS.quarters, 3)).toBe(1)
    expect(rhythmLength(IMPROV_RHYTHMS.quarters, 2, 3)).toBe(1)
    expect(rhythmLength(IMPROV_RHYTHMS.halves, 1, 3)).toBe(1)
    expect(rhythmLength(IMPROV_RHYTHMS.tresillo, 1, 3)).toBe(1.5)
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

  it('keeps the expression of a note when its length changes', () => {
    const notes: MelodyNote[] = [{ step: 4, length: 2, midi: 62, velocity: 0.5, articulation: 'legato' }]
    expect(toggleNote(notes, 4, 62, 4)).toEqual([
      { step: 4, length: 4, midi: 62, velocity: 0.5, articulation: 'legato' },
    ])
  })

  describe('note gate', () => {
    const note = (articulation?: MelodyNote['articulation']): MelodyNote => ({
      step: 0,
      length: 4,
      midi: 60,
      articulation,
    })

    it('leaves a plain note with the usual gap', () => {
      expect(noteGate(note(), 2, 0.5, 0.95)).toBe(2 * 0.5 * 0.95)
    })

    it('holds a legato note to its full length and stops it at the same pitch struck again', () => {
      expect(noteGate(note('legato'), 2, 0.5, 0.95)).toBe(1)
      expect(noteGate(note('legato'), 2, 0.5, 0.95, 1.5)).toBe(0.75)
    })

    it('halves a staccato note and keeps a minimum', () => {
      expect(noteGate(note('staccato'), 2, 0.5, 0.95)).toBeCloseTo(0.475)
      expect(noteGate(note('staccato'), 0.25, 0.5, 0.95)).toBeCloseTo(0.5 * 0.125)
      expect(noteGate(note('staccato'), 0.1, 0.5, 0.95)).toBeCloseTo(0.1 * 0.5 * 0.95)
    })
  })

  it('measures the distance to the next onset of the same pitch', () => {
    const notes: MelodyNote[] = [
      { step: 0, length: 8, midi: 60 },
      { step: 2, length: 2, midi: 64 },
      { step: 6, length: 2, midi: 60 },
    ]
    expect(untilSamePitch(notes, notes[0])).toBe(1.5)
    expect(untilSamePitch(notes, notes[1])).toBe(Infinity)
  })

  it('measures the silence from a note to the next note of its track, whatever its pitch', () => {
    const notes: MelodyNote[] = [
      { step: 0, length: 2, midi: 60 },
      { step: 4, length: 2, midi: 67 },
      { step: 6, length: 2, midi: 62 },
      { step: 12, length: 2, midi: 64 },
    ]
    expect(gapToNext(notes, notes[0], 16)).toBe(2)
    expect(gapToNext(notes, notes[1], 16)).toBe(0)
    expect(gapToNext(notes, notes[2], 16)).toBe(4)
    expect(gapToNext(notes, notes[3], 16)).toBe(0)
  })

  it('draws no link over a silence longer than the cap or a note that overlaps the next one', () => {
    const notes: MelodyNote[] = [
      { step: 0, length: 2, midi: 60 },
      { step: 10, length: 2, midi: 64 },
      { step: 11, length: 4, midi: 65 },
    ]
    expect(gapToNext(notes, notes[0], 4)).toBe(0)
    expect(gapToNext(notes, notes[0], 8)).toBe(8)
    expect(gapToNext(notes, notes[1], 8)).toBe(0)
  })
})
